import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FixtureSource, formatStroops, toStroops, trace, type AccountHistory, type HorizonRecord, type Label } from '../src/index.ts'

const VICTIM = 'GVICTIM', THIEF = 'GTHIEF', FRIEND = 'GFRIEND', MIDDLE = 'GMIDDLE', EXCHANGE = 'GEXCHANGE'
const input = { victim: VICTIM, receiver: THIEF, since: '2026-01-01T00:00:00Z' }

const asset = (name: string, prefix = '') => {
  const [code, issuer] = name.split(':')
  return issuer
    ? { [`${prefix}asset_type`]: 'credit_alphanum4', [`${prefix}asset_code`]: code, [`${prefix}asset_issuer`]: issuer }
    : { [`${prefix}asset_type`]: 'native' }
}

type Step = [type: string, from: string, to: string, fields: HorizonRecord]
const pay = (from: string, to: string, amount: string, name = 'XLM'): Step => ['payment', from, to, { amount, ...asset(name) }]
const swap = (account: string, sold: string, soldName: string, bought: string, boughtName: string): Step =>
  ['path_payment_strict_send', account, account, { source_amount: sold, amount: bought, ...asset(soldName, 'source_'), ...asset(boughtName) }]

/** A tiny ledger: step N happens in ledger N. Balances are what Horizon would report today. */
function ledger(steps: Step[], balances: Record<string, Record<string, string>>, extra: {
  labels?: Record<string, Label>
  data?: Record<string, Record<string, string>>
} = {}) {
  const histories: Record<string, AccountHistory> = {}
  for (const account of new Set([...Object.keys(balances), ...steps.flatMap(([, from, to]) => [from, to])])) {
    const lines = Object.entries(balances[account] ?? {}).map(([name, balance]) => ({ balance, ...asset(name) }))
    histories[account] = { account: { balances: lines, data: extra.data?.[account] ?? {} }, operations: [], transactions: [], effects: [] }
  }
  steps.forEach(([type, from, to, fields], index) => {
    const id = String((BigInt(index + 1) << 32n) + 1n)
    const operation = { id, type, from, to, transaction_hash: `tx${index + 1}`, created_at: '2026-01-02T00:00:00Z', ...fields }
    for (const account of new Set([from, to])) histories[account]!.operations.push(operation)
  })
  return new FixtureSource({ histories, labels: extra.labels ?? {} })
}

const exchange = { [EXCHANGE]: { name: 'Exchange', tags: ['exchange'] } }
const units = (stroops: bigint) => formatStroops(stroops).replace(/\.?0+$/, '')

test('amounts keep every stroop and reject anything that is not a plain amount', () => {
  assert.equal(toStroops('922337203685.4775807'), 9223372036854775807n)
  assert.equal(formatStroops(toStroops('0.0000001')), '0.0000001')
  assert.equal(formatStroops(-5n), '-0.0000005')
  for (const bad of ['', '-1', '1e7', '1.00000001', '1,000']) assert.throws(() => toStroops(bad), /Invalid/)
})

test('money that arrived first leaves first, so earlier funds are not blamed', async () => {
  const result = await trace(ledger([
    pay(FRIEND, THIEF, '100'),
    pay(VICTIM, THIEF, '50'),
    pay(THIEF, EXCHANGE, '120'),
  ], { [THIEF]: { XLM: '30' } }, { labels: exchange }), input)

  assert.equal(units(result.balances[0]!.delivered), '20')
  assert.equal(units(result.balances[0]!.held), '30')
  assert.equal(result.stops[0]!.reason, 'labelled-service')
})

test('a conversion splits reported and other money without losing a stroop', async () => {
  const result = await trace(ledger([
    pay(FRIEND, THIEF, '1'),
    pay(VICTIM, THIEF, '2'),
    swap(THIEF, '3', 'XLM', '1', 'USD:GISSUER'),
  ], { [THIEF]: { XLM: '0', 'USD:GISSUER': '1' } }), input)

  const usd = result.balances.find((balance) => balance.asset === 'USD:GISSUER')!
  assert.equal(formatStroops(usd.convertedIn), '0.6666667')
  assert.equal(result.holdings.find((holding) => holding.asset === 'USD:GISSUER')!.computed, toStroops('1'))
})

test('money the ledger does not show is reported as unexplained, never as held', async () => {
  const result = await trace(ledger([pay(VICTIM, THIEF, '50')], { [THIEF]: { XLM: '35' } }), input)
  assert.equal(units(result.balances[0]!.held), '35')
  assert.equal(units(result.balances[0]!.unexplained), '15')
})

test('the same code from another issuer is a different asset', async () => {
  const result = await trace(ledger([
    pay(VICTIM, THIEF, '50', 'USD:GREAL'),
    pay(FRIEND, THIEF, '50', 'USD:GFAKE'),
    pay(THIEF, EXCHANGE, '50', 'USD:GFAKE'),
  ], { [THIEF]: { 'USD:GREAL': '50', 'USD:GFAKE': '0' } }, { labels: exchange }), input)

  assert.deepEqual(result.balances.map((balance) => [balance.asset, units(balance.held)]), [['USD:GREAL', '50']])
  assert.equal(result.stops.length, 0)
})

test('follows an unlabelled account and stops where memos are required', async () => {
  const result = await trace(ledger([
    pay(VICTIM, THIEF, '50'),
    pay(THIEF, MIDDLE, '50'),
    pay(MIDDLE, EXCHANGE, '40'),
    pay(MIDDLE, THIEF, '10'),
  ], { [THIEF]: { XLM: '10' }, [MIDDLE]: { XLM: '0' } }, { data: { [EXCHANGE]: { 'config.memo_required': 'MQ==' } } }), input)

  assert.deepEqual(result.stops.map((stop) => [stop.account, stop.reason, units(stop.stroops)]), [[EXCHANGE, 'memo-required', '40']])
  assert.equal(units(result.balances[0]!.held), '10')
})

test('money sent back to its issuer is redeemed, not lost', async () => {
  const result = await trace(ledger([
    pay(VICTIM, THIEF, '50', 'USD:GISSUER'),
    pay(THIEF, 'GISSUER', '20', 'USD:GISSUER'),
  ], { [THIEF]: { 'USD:GISSUER': '30' } }), input)

  assert.deepEqual(result.stops.map((stop) => [stop.account, stop.reason, units(stop.stroops)]), [['GISSUER', 'issuer', '20']])
  assert.equal(result.balances[0]!.unexplained, 0n)
})

test('asOfLedger ignores later movements and does not compare with today’s balance', async () => {
  const source = ledger([pay(VICTIM, THIEF, '50'), pay(THIEF, EXCHANGE, '50')], { [THIEF]: { XLM: '0' } }, { labels: exchange })
  const result = await trace(source, { ...input, asOfLedger: 1 })
  assert.equal(units(result.balances[0]!.held), '50')
  assert.equal(result.holdings[0]!.actual, null)
})

test('refuses to answer when the victim never paid the receiver', async () => {
  await assert.rejects(trace(ledger([pay(FRIEND, THIEF, '50')], { [THIEF]: { XLM: '50' } }), input), /No transfers/)
})
