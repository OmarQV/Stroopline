import { reviewTrace, type Review } from './review.ts'
import { issuerPowers, type IssuerPower } from './issuers.ts'
import type { Source } from './source.ts'
import { trace, type Trace, type TraceInput } from './trace.ts'

/** Change it whenever the same ledger data could give a different case. */
export const ENGINE_VERSION = '0.3.0'

/**
 * Everything the report says, and enough to repeat it.
 * Labels, balances today, freezes and issuer powers are kept as they were read, because they change over time.
 */
export interface Case extends Trace {
  version: 2 | 3
  review?: Review
  engine: string
  powers: IssuerPower[]
}

export async function buildCase(source: Source, input: TraceInput, version: 2 | 3 = 3): Promise<Case> {
  const result = await trace(source, input)
  const powers = await issuerPowers(source, result)
  if (version === 2) return { version, engine: '0.2.0', ...result, powers }
  return { version, engine: ENGINE_VERSION, ...result, powers, review: await reviewTrace(source, result) }
}

/** The only text form of a value: keys sorted, no spaces, stroops as decimal strings. Equal values give equal text. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, part: unknown) => {
    if (typeof part === 'bigint') return part.toString()
    if (part === null || typeof part !== 'object' || Array.isArray(part)) return part
    return Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
  })
}
