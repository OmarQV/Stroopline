/** How much each case depends on the two limits we chose: how many hops to follow, and how small a part to ignore. Reads mainnet. */
import { readFileSync } from 'node:fs'
import { freezeEntry, HorizonSource, trace, XLM, type TraceInput } from '../engine/src/index.ts'
import { amount } from '../engine/src/report.ts'

const cases: Record<string, { title: string; input: TraceInput }> = JSON.parse(readFileSync(new URL('../fixtures/cases.json', import.meta.url), 'utf8'))
const HOPS = [1, 2, 3, 4, 5], SHARES = [100n, 1000n, 10_000n]

for (const [name, { title, input }] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue
  const source = await HorizonSource.open('mainnet') // keeps what it reads, so each account is asked for once
  console.log(`\n### ${title}\n\nUp to ledger ${source.asOfLedger}.\n`)
  console.log('| Hops | Ignores under | Accounts | Still held, XLM | Delivered, XLM | Unexplained | Accounts holding XLM |\n|---|---|---|---|---|---|---|')
  const usual = await trace(source, input)
  const holders = (result: typeof usual) => result.holdings.filter(({ asset, held }) => asset === XLM && held * 1000n >= result.balances.find((b) => b.asset === XLM)!.received + result.balances.find((b) => b.asset === XLM)!.convertedIn).map(({ account }) => account)
  const entry = freezeEntry(holders(usual))
  for (const maxHops of HOPS) for (const share of SHARES) {
    const result = await trace(source, { ...input, maxHops }, share)
    const xlm = result.balances.find(({ asset }) => asset === XLM), found = holders(result)
    const same = freezeEntry(found) === entry
    console.log(`| ${maxHops} | 1/${share} | ${new Set(result.holdings.map(({ account }) => account)).size} | ${amount(xlm?.held ?? 0n)} | ${amount(xlm?.delivered ?? 0n)} | ${result.balances.reduce((sum, b) => sum + b.unexplained, 0n)} | ${found.length}${same ? ', the same' : ', different'} |`)
  }
}
