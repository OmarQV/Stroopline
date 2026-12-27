import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatStroops, toStroops, trace } from '../src/index.ts'
import { EXCHANGE, FRIEND, MIDDLE, THIEF, VICTIM, call, exchange, input, ledger, pay, swap, units } from './ledger.ts'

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

test('a trade inside a contract is followed like any other, and a payment to a contract is not a trade', async () => {
  const stolen = pay(VICTIM, THIEF, '50'), rich = { [THIEF]: { XLM: '0', 'USD:GISSUER': '9' } }
  const usdOf = async (...changes: Parameters<typeof call>[1][]) => {
    const result = await trace(ledger([stolen, call(THIEF, ...changes)], rich), input)
    return [units(result.balances.find(({ asset }) => asset === 'USD:GISSUER')?.convertedIn ?? 0n), result.stops.map(({ account, reason }) => [account, reason])]
  }
  // The pool gives back the 10 it did not need.
  assert.deepEqual(await usdOf([THIEF, 'CPOOL', '60', 'XLM'], ['CPOOL', THIEF, '9', 'USD:GISSUER'], ['CPOOL', THIEF, '10', 'XLM']), ['9', []])
  assert.deepEqual(await usdOf([THIEF, 'CPOOL', '50', 'XLM']), ['0', [['CPOOL', 'contract']]])
})

test('what a robbed contract paid is the theft, even when the thief traded with it', async () => {
  const result = await trace(ledger([call(THIEF, [THIEF, 'CPOOL', '1', 'XLM'], ['CPOOL', THIEF, '50', 'USD:GISSUER'])], { [THIEF]: { XLM: '0', 'USD:GISSUER': '50' } }), { ...input, victims: ['CPOOL'] })
  assert.deepEqual(result.balances.map(({ asset, received, held }) => [asset, units(received), units(held)]), [['USD:GISSUER', '50', '50']])
})

test('follows the money of several victims together, and refuses one who paid nothing', async () => {
  const source = () => ledger([pay(VICTIM, THIEF, '50'), pay(FRIEND, THIEF, '20')], { [THIEF]: { XLM: '70' } })
  assert.equal(units((await trace(source(), { ...input, victims: [VICTIM, FRIEND, VICTIM] })).balances[0]!.received), '70')
  await assert.rejects(trace(source(), { ...input, victims: [VICTIM, MIDDLE] }), /No transfers from GMIDDLE/)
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
  const source = ledger([pay(VICTIM, THIEF, '50'), pay(THIEF, EXCHANGE, '50')], { [THIEF]: { XLM: '0' } }, { labels: exchange, asOfLedger: 1 })
  const result = await trace(source, input)
  assert.equal(result.asOfLedger, 1)
  assert.equal(units(result.balances[0]!.held), '50')
  assert.equal(result.holdings[0]!.actual, null)
})

test('refuses to answer when the victim never paid the receiver', async () => {
  await assert.rejects(trace(ledger([pay(FRIEND, THIEF, '50')], { [THIEF]: { XLM: '50' } }), input), /No transfers/)
})
