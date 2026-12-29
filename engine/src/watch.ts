import type { Case } from './case.ts'
import { readMovements, type Movement } from './movements.ts'
import { HorizonSource, type Label, type Source } from './source.ts'
import { balanceLine, balanceToday } from './trace.ts'
import { isFrozenByVote } from './vote.ts'

export type News =
  /** Money left. `movement.to` is the same account when it was traded for another asset. */
  | { kind: 'moved'; account: string; movement: Movement; label: Label | null }
  | { kind: 'frozen'; account: string; asset: string; by: 'issuer' | 'validators' }
  | { kind: 'released'; account: string; asset: string; by: 'issuer' | 'validators' }

const ledgerOf = ({ order }: Movement): number => Number(order[0] >> 32n)

/**
 * Keeps an eye on the accounts that still hold reported money.
 * Each call gives what happened since the case, or since the last call. It asks for one record per account until something changes.
 */
export function watchCase(subject: Case, open: () => Promise<Source> = () => HorizonSource.open(subject.network)): () => Promise<News[]> {
  const held = subject.holdings.filter(({ held }) => held > 0n)
  let frozen = new Set(held.flatMap(({ account, asset, authorized, frozenByVote }) =>
    [...(authorized === false ? [`${account}|${asset}|issuer`] : []), ...(frozenByVote ? [`${account}|${asset}|validators`] : [])]))
  let seen = subject.asOfLedger

  return async () => {
    const source = await open(), voted = await source.frozenByVote(), news: News[] = [], still = new Set<string>()
    if (source.network !== subject.network || source.asOfLedger < seen) throw new Error('Stale or incorrect watch network')
    for (const account of new Set(held.map(({ account }) => account))) {
      const record = await source.account(account)
      for (const { asset } of held.filter((holding) => holding.account === account)) {
        const line = balanceLine(record, asset)
        const authorization = balanceToday(record, asset).authorized
        const now = { issuer: authorization === null ? null : !authorization, validators: isFrozenByVote(voted, account, asset) }
        for (const by of ['issuer', 'validators'] as const) {
          const key = `${account}|${asset}|${by}`
          // Unknown is not an authorization. Preserve the last observation until a real line returns.
          if (now[by] === null || (!line && !now[by])) {
            if (frozen.has(key)) still.add(key)
            continue
          }
          if (!now[by]) {
            if (frozen.has(key)) news.push({ kind: 'released', account, asset, by })
            continue
          }
          still.add(key)
          if (!frozen.has(key)) news.push({ kind: 'frozen', account, asset, by })
        }
      }
      const lastChange = record ? Math.max(record.last_modified_ledger ?? Infinity, ...record.balances.map((line: { last_modified_ledger?: number }) => line.last_modified_ledger ?? 0)) : Infinity
      if (lastChange <= seen) continue
      const history = await source.history(account)
      if (history === 'too-busy') throw new Error(`${account} now has too much activity to read`)
      for (const movement of readMovements(account, history, subject.input.victims).movements) {
        if (movement.from !== account || movement.to === null || ledgerOf(movement) <= seen) continue
        if (!held.some((holding) => holding.account === account && holding.asset === movement.sent.asset)) continue
        news.push({ kind: 'moved', account, movement, label: movement.to === account ? null : await source.label(movement.to) })
      }
    }
    // Only now: if something failed on the way, the next call finds it again.
    frozen = still
    seen = source.asOfLedger
    return news
  }
}
