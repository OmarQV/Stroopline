/** npm run trace -- mercado-bitcoin [--live] */
import { readFileSync } from 'node:fs'
import { formatStroops, FixtureSource, HorizonSource, trace, type TraceInput } from './index.ts'

const folder = new URL('../../fixtures/', import.meta.url)
const read = (file: string) => JSON.parse(readFileSync(new URL(file, folder), 'utf8'))

const cases: Record<string, { title: string; input: TraceInput }> = read('cases.json')
const [name = ''] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const chosen = cases[name]
if (!chosen) {
  console.error(`Usage: npm run trace -- <case> [--live]\nCases: ${Object.keys(cases).join(', ')}`)
  process.exit(1)
}

const live = process.argv.includes('--live')
const result = await trace(live ? await HorizonSource.open('mainnet') : new FixtureSource(read(`${name}.json`)), chosen.input)

const amount = (stroops: bigint | null) =>
  stroops === null ? '?' : formatStroops(stroops).replace(/\B(?=(\d{3})+(?=\.))/g, ',')
const code = (asset: string) => asset.split(':')[0]
const short = (account: string) => (account.length === 56 ? `${account.slice(0, 8)}…${account.slice(-4)}` : account)

console.log(`${chosen.title} (${live ? 'live' : 'saved data'})\n\nBALANCE`)
console.table(result.balances.map((b) => ({
  asset: code(b.asset), received: amount(b.received), 'converted in': amount(b.convertedIn), held: amount(b.held),
  delivered: amount(b.delivered), 'converted out': amount(b.convertedOut), fees: amount(b.fees), unexplained: amount(b.unexplained),
})))
console.log('STILL IN ACCOUNTS')
console.table(result.holdings.filter((h) => h.held > 0n || h.computed !== h.actual).map((h) => ({
  account: short(h.account), hop: h.hop, asset: code(h.asset), reported: amount(h.held), computed: amount(h.computed),
  ledger: amount(h.actual), difference: h.actual === null ? '?' : amount(h.actual - h.computed),
  status: h.authorized === false ? 'FROZEN' : '', label: h.label?.name ?? '',
})))
console.log('WHERE THE TRAIL STOPS')
console.table(result.stops.map((s) => ({
  account: short(s.account), label: s.label?.name ?? '', asset: code(s.asset), amount: amount(s.stroops), reason: s.reason,
  payments: s.deliveries.length, memos: new Set(s.deliveries.map((d) => d.memo).filter(Boolean)).size,
})))
if (result.unsupported.length) console.log(`Not read: ${result.unsupported.join(', ')}`)
