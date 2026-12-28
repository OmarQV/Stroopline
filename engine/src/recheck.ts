import { formatStroops } from './amounts.ts'
import { buildCase, canonicalJson, type Case } from './case.ts'
import { issuerPowers, type IssuerPower } from './issuers.ts'
import { XLM } from './movements.ts'
import type { HorizonRecord, Label, Source } from './source.ts'
import { balanceToday, TraceError, type HeldBalance } from './trace.ts'
import { isFrozenByVote } from './vote.ts'

/** Something the case says that the ledger does not support. */
export interface Difference {
  where: string
  inCase: string
  onLedger: string
}

/** Something the case recorded that reads differently today. It may have changed, or the case may have misreported it. */
export interface Change {
  account: string
  what: 'balance' | 'freeze' | 'label' | 'issuer'
  inCase: string
  today: string
}

export interface Recheck {
  /** Empty when the ledger gives the same case. */
  differences: Difference[]
  changes: Change[]
}

/**
 * The ledger as the case saw it. Histories are read again. What Horizon only gives for today
 * (balances, freezes, labels, issuer powers) comes from the case, and `changesSince` compares it.
 */
function asRecorded(source: Source, { holdings, stops, powers, review }: Case): Source {
  const labels = new Map([...holdings, ...stops].map(({ account, label }) => [account, label]))
  return {
    network: source.network,
    asOfLedger: source.asOfLedger,
    frozenByVote: async () => new Set([...(review?.contracts.flatMap(c => c.frozenKeys.map(key => `${c.address}|${key}`)) ?? []),
      ...holdings.filter((holding) => holding.frozenByVote).map(({ account, asset }) => `${account}|${asset}`)]),
    label: async (account) => (labels.has(account) ? labels.get(account)! : source.label(account)),
    async history(account) {
      const history = await source.history(account)
      if (history === 'too-busy' || !labels.has(account)) return history
      return { ...history, movedLater: holdings.some((holding) => holding.account === account && holding.actual === null) }
    },
    async account(account) {
      const issued = powers.find(({ issuer }) => issuer === account)
      if (!labels.has(account) && !issued) return source.account(account)
      return {
        balances: holdings.filter((holding) => holding.account === account).map(({ asset, actual, authorized }) => {
          const [code, issuer] = asset.split(':')
          return {
            ...(asset === XLM ? { asset_type: 'native' } : { asset_code: code, asset_issuer: issuer }),
            balance: formatStroops(actual ?? 0n),
            is_authorized: authorized,
            is_clawback_enabled: powers.some((power) => power.account === account && power.asset === asset && power.canClawBack),
          }
        }),
        data: stops.some((stop) => stop.account === account && stop.reason === 'memo-required') ? { 'config.memo_required': 'MQ==' } : {},
        flags: { auth_revocable: issued?.canFreeze },
        home_domain: issued?.homeDomain,
      }
    },
  }
}

function compare(inCase: unknown, onLedger: unknown, where: string): Difference[] {
  if (Array.isArray(inCase) && Array.isArray(onLedger) && inCase.length !== onLedger.length) {
    return [{ where, inCase: `${inCase.length} entries`, onLedger: `${onLedger.length} entries` }]
  }
  if (inCase !== null && onLedger !== null && typeof inCase === 'object' && typeof onLedger === 'object') {
    return Object.keys({ ...inCase, ...onLedger }).flatMap((key) =>
      compare((inCase as HorizonRecord)[key], (onLedger as HorizonRecord)[key], where ? `${where}.${key}` : key))
  }
  return inCase === onLedger ? [] : [{ where, inCase: String(inCase), onLedger: String(onLedger) }]
}

const describeLabel = (label: Label | null) => (label ? `${label.name} (${label.tags.join(', ')})` : 'none')
function describeFreeze({ authorized, frozenByVote }: Pick<HeldBalance, 'authorized' | 'frozenByVote'>): string {
  const by = [authorized === false && 'its issuer', frozenByVote && 'the validators'].filter(Boolean)
  return by.length ? `frozen by ${by.join(' and ')}` : 'not frozen'
}
const describePower = ({ homeDomain, canFreeze, canClawBack }: IssuerPower) =>
  `${homeDomain ?? 'no domain'}, ${canFreeze ? 'can' : 'cannot'} freeze, ${canClawBack ? 'can' : 'cannot'} claw back`

async function changesSince(source: Source, original: Case): Promise<Recheck> {
  const differences: Difference[] = [], changes: Change[] = []
  const note = (account: string, what: Change['what'], inCase: string, today: string) => {
    if (inCase !== today) changes.push({ account, what, inCase, today })
  }

  const voted = await source.frozenByVote()
  for (const { address, frozenKeys } of original.review?.contracts ?? []) {
    const today = [...voted].filter(key => key.startsWith(address + '|')).map(key => key.slice(address.length + 1)).sort()
    note(address, 'freeze', JSON.stringify(frozenKeys), JSON.stringify(today))
  }
  for (const [index, holding] of original.holdings.entries()) {
    const { account, asset, actual } = holding
    const [record, history] = [await source.account(account), await source.history(account)]
    const today = balanceToday(record, asset)
    const code = asset.split(':')[0]
    if (actual !== null && history !== 'too-busy') {
      if (history.movedLater) note(account, 'balance', `${formatStroops(actual)} ${code}`, `${formatStroops(today.stroops)} ${code}`)
      // Nothing happened since, so the balance the case recorded must still be there.
      else differences.push(...compare(actual, today.stroops, `holdings.${index}.actual`))
    }
    note(account, 'freeze', `${code} ${describeFreeze(holding)}`,
      `${code} ${describeFreeze({ ...today, frozenByVote: isFrozenByVote(voted, account, asset) })}`)
  }

  const labels = new Map([...original.holdings, ...original.stops].map(({ account, label }) => [account, label]))
  // Contracts and claimable balances are never looked up in the directory.
  for (const [account, label] of labels) if (account.startsWith('G')) note(account, 'label', describeLabel(label), describeLabel(await source.label(account)))

  for (const [index, power] of (await issuerPowers(source, original)).entries()) {
    const recorded = original.powers[index]
    if (recorded) note(power.issuer, 'issuer', describePower(recorded), describePower(power))
  }
  return { differences, changes }
}

/** Repeats a case from the ledger. The source must be open at the ledger of the case. */
export async function recheck(source: Source, original: Case): Promise<Recheck> {
  if (source.network !== original.network || source.asOfLedger !== original.asOfLedger) {
    throw new Error(`This case is about ${original.network} up to ledger ${original.asOfLedger}`)
  }
  const plain = (subject: Case): unknown => JSON.parse(canonicalJson(subject))
  try {
    const again = await buildCase(asRecorded(source, original), original.input, original.version)
    const { differences, changes } = await changesSince(source, original)
    return { differences: [...compare(plain(original), plain(again), ''), ...differences], changes }
  } catch (error) {
    // The ledger does not support the question itself. Any other error, like a lost connection, is not an answer.
    if (error instanceof TraceError) return { differences: [{ where: 'input', inCase: 'a theft to follow', onLedger: error.message }], changes: [] }
    throw error
  }
}
