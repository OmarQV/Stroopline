/** Saves the public ledger data behind each case. Public Horizon only keeps one year of history. */
import { readFileSync, writeFileSync } from 'node:fs'
import { HorizonSource, issuerPowers, trace, type Fixture, type TraceInput } from '../engine/src/index.ts'

const folder = new URL('../fixtures/', import.meta.url)
const cases: Record<string, { input: TraceInput }> = JSON.parse(readFileSync(new URL('cases.json', folder), 'utf8'))
const only = process.argv[2]

for (const [name, { input }] of Object.entries(cases)) {
  if (only && only !== name) continue
  const source = await HorizonSource.open('mainnet')
  await issuerPowers(source, await trace(source, input))
  const fixture: Fixture & { savedAt: string } = {
    savedAt: new Date().toISOString(),
    network: source.network,
    ledger: source.asOfLedger,
    accounts: Object.fromEntries(source.accounts),
    histories: Object.fromEntries(source.histories),
    labels: Object.fromEntries(source.labels),
    frozenByVote: [...await source.frozenByVote()],
  }
  const text = JSON.stringify(fixture)
  writeFileSync(new URL(`${name}.json`, folder), text + '\n')
  console.log(`${name}: ${source.histories.size} accounts, ${Math.round(text.length / 1024)} KB`)
}
