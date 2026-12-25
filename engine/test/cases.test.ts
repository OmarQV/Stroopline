/** The two real incidents, from saved public data. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatStroops, type Trace } from '../src/index.ts'
import { runCase } from './real.ts'

const code = (asset: string) => asset.split(':')[0]

function assertMatchesLedger(result: Trace) {
  for (const balance of result.balances) assert.equal(balance.unexplained, 0n, `${balance.asset} has unexplained funds`)
  for (const holding of result.holdings) assert.equal(holding.computed, holding.actual, `${holding.account} ${holding.asset}`)
  assert.deepEqual(result.unsupported, [])
}

test('Mercado Bitcoin: every stroop is accounted for and the issued assets are frozen', async () => {
  const result = await runCase('mercado-bitcoin')
  assertMatchesLedger(result)
  assert.deepEqual(
    result.holdings.map((h) => [code(h.asset), formatStroops(h.actual!), h.authorized]).sort(),
    [['EURC', '10468.1435366', false], ['USDC', '979527.0363342', false], ['XLM', '6712500.0013700', null]],
  )
  assert.equal(result.stops.length, 0)
})

test('YieldBlox: every stroop is accounted for across the followed accounts', async () => {
  const result = await runCase('yieldblox')
  assertMatchesLedger(result)
  assert.equal(formatStroops(result.balances.find((b) => b.asset === 'XLM')!.received), '61249278.3064502')

  const delivered = (label: string) => {
    const stop = result.stops.find((s) => s.label?.name === label)!
    return [formatStroops(stop.stroops), stop.deliveries.length, new Set(stop.deliveries.map((d) => d.memo)).size]
  }
  assert.deepEqual(delivered('ChangeNow'), ['3920000.0000000', 17, 17])
  // Most of this went through an account that no directory labels.
  assert.deepEqual(delivered('Binance Deposits'), ['3609999.9999100', 11, 7])
})
