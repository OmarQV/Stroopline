import type { Source } from './source.ts'
import type { Trace } from './trace.ts'

export interface AccountReview {
  account: string
  firstSeen: string | null
  created: string | null
  priorOperations: number
}
export interface Review {
  accounts: AccountReview[]
  contracts: { address: string; frozenKeys: string[] }[]
}

/** A missing creation record never means that an account is new. */
export async function reviewTrace(source: Source, trace: Trace): Promise<Review> {
  const accounts: AccountReview[] = []
  const contracts = new Set<string>()
  const add = (id: unknown) => {
    if (typeof id === 'string' && /^C[A-Z2-7]{55}$/.test(id)) contracts.add(id)
  }
  trace.input.victims.forEach(add)
  const traced = new Set<string>()
  for (const movement of trace.movements) {
    add(movement.from)
    add(movement.to)
    traced.add(String(movement.order[0]))
  }
  const start = Date.parse(trace.movements[0]?.at ?? trace.input.since)
  for (const account of new Set(trace.holdings.map(h => h.account))) {
    const history = await source.history(account)
    const ops = history === 'too-busy' ? [] : history.operations
    const creation = ops.find(op => op.type === 'create_account' && op.account === account)
    accounts.push({
      account, firstSeen: ops[0]?.created_at ?? null, created: creation?.created_at ?? null,
      priorOperations: ops.filter(op => Date.parse(op.created_at) < start).length,
    })
    // A swap may touch a contract even when its output goes back to the same account.
    for (const op of ops) if (traced.has(String(op.id))) {
      for (const change of op.asset_balance_changes ?? []) {
        add(change.from)
        add(change.to)
      }
    }
  }
  const keys = [...await source.frozenByVote()].sort()
  return { accounts, contracts: [...contracts].sort().map(address => ({
    address, frozenKeys: keys.filter(k => k.startsWith(address + '|')).map(k => k.slice(address.length + 1)),
  })) }
}

/** Time between a recorded creation and the first reported transfer, in whole days. */
export function ageAtIncident(record: AccountReview, trace: Trace): number | null {
  if (!record.created) return null
  const elapsed = Date.parse(trace.movements[0]?.at ?? trace.input.since) - Date.parse(record.created)
  return Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed / 86_400_000)) : null
}
