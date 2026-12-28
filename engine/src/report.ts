/** Prints a case as tables, for the terminal. */
import { formatStroops, possibleServices, whoCanAct, type Case } from './index.ts'

export const amount = (stroops: bigint | null) =>
  stroops === null ? '?' : formatStroops(stroops).replace(/\B(?=(\d{3})+(?=\.))/g, ',')
const code = (asset: string) => asset.split(':')[0]
export const short = (account: string) => (account.length === 56 ? `${account.slice(0, 8)}…${account.slice(-4)}` : account)

export function printCase(subject: Case): void {
  console.log(`Up to ledger ${subject.asOfLedger}\n\nBALANCE`)
  console.table(subject.balances.map((b) => ({
    asset: code(b.asset), received: amount(b.received), 'converted in': amount(b.convertedIn), held: amount(b.held),
    delivered: amount(b.delivered), 'converted out': amount(b.convertedOut), fees: amount(b.fees), unexplained: amount(b.unexplained),
  })))
  console.log('STILL IN ACCOUNTS')
  console.table(subject.holdings.filter((h) => h.held > 0n || h.computed !== h.actual).map((h) => ({
    account: short(h.account), hop: h.hop, asset: code(h.asset), reported: amount(h.held), computed: amount(h.computed),
    ledger: amount(h.actual), difference: h.actual === null ? '?' : amount(h.actual - h.computed), label: h.label?.name ?? '',
  })))
  console.log('WHO CAN ACT')
  console.table(whoCanAct(subject).map((a) => ({
    step: a.step, who: a.who, name: a.name ?? '', certainty: a.certainty, account: short(a.account), asset: code(a.asset),
    amount: amount(a.stroops), payments: a.payments.length, memos: new Set(a.payments.map(({ memo }) => memo).filter(Boolean)).size,
  })))
  if (subject.review) {
    console.log('ACCOUNT HISTORY BEFORE THE INCIDENT')
    console.table(subject.review.accounts)
    if (subject.review.contracts.length) {
      console.log('FROZEN CONTRACT DATA KEYS (individual entries, not entire contracts)')
      console.table(subject.review.contracts.map(c => ({ address: c.address, keys: c.frozenKeys.join(', ') || 'none listed' })))
    }
  }
  const services = possibleServices(subject)
  if (services.length) {
    console.log('UNLABELLED, BUT PAID LIKE A SERVICE')
    console.table(services.map((service) => ({ ...service, account: short(service.account) })))
  }
  if (subject.unsupported.length) console.log(`Not read: ${subject.unsupported.join(', ')}`)
}
