import { toStroops } from './amounts.ts'
import type { Case } from './case.ts'
import type { AccountHistory } from './source.ts'

export interface Receipt {
  at: string | null
  asset: string
  amount: bigint
  tx: string
  operation: string
  to: string
}

/** Only direct payments after the snapshot. The operator must establish their relation to the case. */
export function paymentsBack(subject: Case, tx: string, history: AccountHistory | null): Receipt[] {
  const record = history?.transactions.find(t => t.hash === tx)
  if (!history || !record?.successful || !Number.isSafeInteger(record.ledger) || record.ledger <= subject.asOfLedger) return []
  const result: Receipt[] = []
  for (const op of history.operations) {
    if (op.type !== 'payment' || op.transaction_hash !== tx || op.transaction_successful === false ||
      !subject.input.victims.includes(op.to) || subject.input.victims.includes(op.from) || !/^\d+$/.test(op.id)) continue
    const asset = op.asset_type === 'native' ? 'XLM' : `${op.asset_code}:${op.asset_issuer}`
    if (!subject.balances.some(b => b.asset === asset && b.received > 0n)) continue
    const at = record.created_at
    result.push({ asset, amount: toStroops(op.amount), tx, operation: String(op.id), to: op.to,
      at: typeof at === 'string' && Number.isFinite(Date.parse(at)) ? at : null })
  }
  return result
}

/** One currency at a time. A freeze never counts as a payment. */
export function recovery(subject: Case, receipts: Receipt[]) {
  return subject.balances.filter(b => b.received > 0n).map(({ asset, received }) => {
    const inCase = subject.stops.filter(s => s.reason === 'returned' && s.asset === asset).reduce((sum, s) => sum + s.stroops, 0n)
    const unique = new Map(receipts.filter(r => r.asset === asset).map(r => [r.operation, r.amount]))
    const returned = [...unique.values()].reduce((sum, x) => sum + x, inCase)
    return { asset, received, returned, outstanding: received - returned }
  })
}
