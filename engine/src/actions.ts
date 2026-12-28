import type { IssuerPower } from './issuers.ts'
import { possibleServices } from './services.ts'
import type { Delivery, HeldBalance, Stop, Trace } from './trace.ts'

/** Most urgent first. */
const STEPS = [
  'freeze', // the issuer can still stop it
  'claw-back', // frozen, and the issuer can take it back
  'locate-orders', // a service can look up these payments and memos
  'watch', // no issuer can stop it: be ready if it moves
  'keep-frozen', // the issuer already stopped it
  'frozen-by-vote', // the validators of the network already stopped it
  'review', // the trail stops here and a person has to look
  'none', // already back with the victim
] as const

export type Step = (typeof STEPS)[number]

export interface Action {
  step: Step
  who: 'issuer' | 'service' | 'validators' | 'nobody' | 'unknown'
  /** Domain or name of who can act, as the ledger or the public directory states it. */
  name: string | null
  /** 'unconfirmed' is a pattern or the account's own claim, not a fact about who runs it. */
  certainty: 'observed' | 'labelled' | 'unconfirmed'
  account: string
  asset: string
  stroops: bigint
  /** Money in the same balance that is not part of the report, or null when the trail does not follow it. */
  otherMoney: bigint | null
  /** Payments to look up, with their memos. */
  payments: (Delivery & { operation?: string })[]
}

function forHolding({ account, asset, held, computed, actual, authorized, frozenByVote }: HeldBalance, power: IssuerPower | undefined): Action {
  const part = { account, asset, stroops: held, otherMoney: (actual ?? computed) - held, payments: [], certainty: 'observed' as const }
  const validators = { ...part, who: 'validators' as const, name: null }
  if (power && authorized === false) {
    return { ...part, who: 'issuer', name: power.homeDomain, step: power.canClawBack ? 'claw-back' : 'keep-frozen' }
  }
  if (frozenByVote) return { ...validators, step: 'frozen-by-vote' }
  return power?.canFreeze ? { ...part, who: 'issuer', name: power.homeDomain, step: 'freeze' } : { ...validators, step: 'watch' }
}

function forStop({ account, asset, stroops, reason, label, deliveries }: Stop, looksLikeService: boolean): Action {
  const part = { account, asset, stroops, otherMoney: null, payments: deliveries, name: label?.name ?? null }
  if (reason === 'returned') return { ...part, step: 'none', who: 'nobody', certainty: 'observed' }
  if (reason === 'issuer') return { ...part, step: 'locate-orders', who: 'issuer', certainty: 'observed' }
  if (reason === 'labelled-service') return { ...part, step: 'locate-orders', who: 'service', certainty: 'labelled' }
  if (reason === 'memo-required' || looksLikeService) return { ...part, step: 'locate-orders', who: 'service', certainty: 'unconfirmed' }
  return { ...part, step: 'review', who: 'unknown', certainty: 'unconfirmed' }
}

/** One entry for every part of the reported funds, held or delivered. */
export function whoCanAct(trace: Trace & { powers: IssuerPower[] }): Action[] {
  const services = new Set(possibleServices(trace).map(({ account }) => account))
  // Join in ledger order. Multiple identical payments can share a transaction and memo.
  // Derive the reference from signed movements so older case files keep their original hash.
  const references = new Map<string, string[]>()
  const key = (from: string, to: string, asset: string, tx: string | null, paid: bigint, at: string) =>
    JSON.stringify([from, to, asset, tx, String(paid), at])
  for (const m of trace.movements) {
    if (!m.to) continue
    const k = key(m.from, m.to, m.received.asset, m.tx, m.received.stroops, m.at)
    const ids = references.get(k) ?? []
    ids.push(`${m.order[0]}:${m.order[1]}`)
    references.set(k, ids)
  }
  return [
    ...trace.holdings.filter(({ held }) => held > 0n).map((holding) =>
      forHolding(holding, trace.powers.find(({ account, asset }) => account === holding.account && asset === holding.asset))),
    ...trace.stops.map((stop) => {
      const action = forStop(stop, services.has(stop.account))
      action.payments = action.payments.map(p => ({
        ...p, operation: references.get(key(p.from, stop.account, stop.asset, p.tx, p.paid, p.at))?.shift(),
      }))
      return action
    }),
  ].sort((a, b) => STEPS.indexOf(a.step) - STEPS.indexOf(b.step))
}
