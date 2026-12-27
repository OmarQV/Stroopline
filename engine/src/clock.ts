import type { Action } from './actions.ts'
import type { Trace } from './trace.ts'

/** Milliseconds from the theft to the first and the last payment that arrived, or null when there is none. */
export function arrivedAfter({ movements }: Pick<Trace, 'movements'>, { payments }: Pick<Action, 'payments'>): { first: number; last: number } | null {
  // Reported money starts with the theft itself.
  const taken = Date.parse(movements[0]!.at)
  const times = payments.map(({ at }) => Date.parse(at) - taken)
  return times.length ? { first: Math.min(...times), last: Math.max(...times) } : null
}
