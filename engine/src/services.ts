import type { Trace } from './trace.ts'

export interface PossibleService {
  account: string
  payments: number
  memos: number
}

const MIN_MEMOS = 3

/**
 * Unlabelled accounts that received payments with several different memos.
 * Services tell customers apart that way, so they may be able to find the order. It is a pattern, not proof.
 */
export function possibleServices({ holdings, stops, movements }: Trace): PossibleService[] {
  const labelled = new Set([...holdings, ...stops].filter(({ label }) => label).map(({ account }) => account))
  const memos = new Map<string, string[]>()
  for (const { from, to, memo } of movements) {
    if (to === null || to === from || memo === null || labelled.has(to)) continue
    memos.set(to, [...(memos.get(to) ?? []), memo])
  }
  return [...memos]
    .map(([account, seen]) => ({ account, payments: seen.length, memos: new Set(seen).size }))
    .filter((service) => service.memos >= MIN_MEMOS)
}
