/** The same question about the same ledger must get the same answer on any day. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HorizonSource, trace } from '../src/index.ts'
import { EXCHANGE, FRIEND, MIDDLE, THIEF, VICTIM, exchange, input, ledger, pay } from './ledger.ts'

test('later activity does not change a trace at a fixed ledger', async () => {
  const steps = [pay(FRIEND, THIEF, '5'), pay(VICTIM, THIEF, '50'), pay(THIEF, MIDDLE, '30'), pay(MIDDLE, EXCHANGE, '10')]
  const later = [pay(THIEF, EXCHANGE, '25'), pay(FRIEND, MIDDLE, '7')]
  const before = await trace(ledger(steps, { [THIEF]: { XLM: '25' }, [MIDDLE]: { XLM: '20' } }, { labels: exchange }), input)
  const after = await trace(ledger([...steps, ...later], { [THIEF]: { XLM: '0' }, [MIDDLE]: { XLM: '27' } }, { labels: exchange, asOfLedger: steps.length }), input)

  assert.deepEqual(after.balances, before.balances)
  assert.deepEqual(after.stops, before.stops)
  assert.deepEqual(after.movements, before.movements)
  assert.deepEqual(after.holdings.map((holding) => holding.actual), [null, null])
})

/** Answers like Horizon for one account that made one operation per ledger. */
function fakeHorizon(ledgers: number) {
  const records = Array.from({ length: ledgers }, (_, index) => ({ id: String(BigInt(index + 1) << 32n), paging_token: String(BigInt(index + 1) << 32n), type: 'set_options' }))
  return async (address: string | URL | Request) => {
    const url = new URL(String(address))
    if (url.pathname === '/') return Response.json({ history_latest_ledger: ledgers })
    const start = records.findIndex((record) => record.paging_token === url.searchParams.get('cursor')) + 1
    return Response.json({ _embedded: { records: records.slice(start, start + Number(url.searchParams.get('limit'))) } })
  }
}

test('an account does not become too busy for an old ledger', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', fakeHorizon(999))
  const before = await (await HorizonSource.open('testnet')).history('GBUSY')
  network.mock.mockImplementation(fakeHorizon(1500))
  assert.equal(await (await HorizonSource.open('testnet')).history('GBUSY'), 'too-busy')
  const after = await (await HorizonSource.open('testnet', 999)).history('GBUSY')

  assert.ok(before !== 'too-busy' && after !== 'too-busy')
  assert.equal(after.operations.length, 999)
  assert.deepEqual({ ...after, movedLater: false }, before)
  assert.equal(after.movedLater, true)
  await assert.rejects(HorizonSource.open('testnet', 2000), /not on testnet yet/)
})
