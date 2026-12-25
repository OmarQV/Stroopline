import type { IssuerPower } from './issuers.ts'
import { XLM } from './movements.ts'
import { possibleServices } from './services.ts'
import type { Delivery, HeldBalance, Stop, Trace } from './trace.ts'

/** Most urgent first. */
const STEPS = [
  'freeze', // the issuer can still stop it
  'claw-back', // frozen, and the issuer can take it back
  'locate-orders', // a service can look up these payments and memos
  'keep-frozen', // the issuer already stopped it
  'watch', // nobody can stop it: be ready if it moves
  'review', // the trail stops here and a person has to look
  'none', // already back with the victim
] as const

export type Step = (typeof STEPS)[number]

export interface Action {
  step: Step
  who: 'issuer' | 'service' | 'nobody' | 'unknown'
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
  payments: Delivery[]
}

function forHolding({ account, asset, held, computed, authorized }: HeldBalance, power: IssuerPower | undefined): Action {
  const part = { account, asset, stroops: held, otherMoney: computed - held, payments: [], certainty: 'observed' as const }
  if (asset === XLM || !power) return { ...part, step: 'watch', who: 'nobody', name: null }
  const issuer = { ...part, who: 'issuer' as const, name: power.homeDomain }
  if (authorized === false) return { ...issuer, step: power.canClawBack ? 'claw-back' : 'keep-frozen' }
  return power.canFreeze ? { ...issuer, step: 'freeze' } : { ...part, step: 'watch', who: 'nobody', name: null }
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
  return [
    ...trace.holdings.filter(({ held }) => held > 0n).map((holding) =>
      forHolding(holding, trace.powers.find(({ account, asset }) => account === holding.account && asset === holding.asset))),
    ...trace.stops.map((stop) => forStop(stop, services.has(stop.account))),
  ].sort((a, b) => STEPS.indexOf(a.step) - STEPS.indexOf(b.step))
}
