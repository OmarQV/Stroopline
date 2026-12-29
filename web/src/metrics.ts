import type { RegisteredCase } from '../../demo/registry.ts'
import type { Receipt } from '../../engine/src/recovery.ts'

export function responseTimes(first: string, record: Pick<RegisteredCase, 'opened_at' | 'closed_at' | 'freeze_confirmed_at' | 'acknowledged_at'> | undefined, receipts: Pick<Receipt, 'at'>[]) {
  const start = Date.parse(first)
  const time = (at?: bigint) => at === undefined ? NaN : Number(at) * 1000
  const delta = (end: number, origin = start) => Number.isFinite(end - origin) && end >= origin ? end - origin : null
  const opened = time(record?.opened_at)
  const paid = receipts.flatMap(r => r.at && Date.parse(r.at) >= start ? [Date.parse(r.at)] : [])
  return {
    opening: delta(opened), acknowledgement: delta(time(record?.acknowledged_at), opened),
    confirmation: delta(time(record?.freeze_confirmed_at)),
    afterOpening: delta(time(record?.freeze_confirmed_at), opened),
    firstPayment: delta(Math.min(...paid)), closing: delta(time(record?.closed_at)),
  }
}
