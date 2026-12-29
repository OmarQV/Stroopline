import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCase, watchCase, type News } from '../src/index.ts'
import { EXCHANGE, FRIEND, THIEF, VICTIM, exchange, input, ledger, pay, swap, units } from './ledger.ts'

const stolen = [pay(VICTIM, THIEF, '50'), pay(VICTIM, THIEF, '10', 'USD:GISSUER')]
const at = (ledger: number) => ({ last_modified_ledger: ledger })
const GISSUER = { flags: { auth_revocable: true } }
const told = (news: News[]) => news.map((item) => (item.kind !== 'moved' ? [item.asset, item.by] : [units(item.movement.sent.stroops), item.movement.to, item.label?.name ?? null]))

test('says once what left, what was traded and what was frozen, and nothing else', async () => {
  const before = ledger(stolen, { [THIEF]: { XLM: '50', 'USD:GISSUER': '10' }, GISSUER: {} }, { fields: { GISSUER, [THIEF]: at(2) } })
  let now = before
  const look = watchCase(await buildCase(before, input), async () => now)
  assert.deepEqual(told(await look()), [])

  now = ledger([...stolen, pay(FRIEND, THIEF, '1'), pay(THIEF, EXCHANGE, '20', 'XLM', 'order-1'), swap(THIEF, '5', 'XLM', '1', 'EUR:GISSUER')],
    { [THIEF]: { XLM: '26', 'USD:GISSUER': '10' }, GISSUER: {} },
    { labels: exchange, frozenByVote: [THIEF], fields: { [THIEF]: at(5), [`${THIEF} USD:GISSUER`]: { is_authorized: false } } })
  assert.deepEqual(told(await look()), [
    ['XLM', 'validators'], ['USD:GISSUER', 'issuer'], ['USD:GISSUER', 'validators'], ['20', EXCHANGE, 'Exchange'], ['5', THIEF, null],
  ])
  assert.deepEqual(told(await look()), [])
})

test('what could not be read is told the next time', async () => {
  const before = ledger(stolen, { [THIEF]: { XLM: '50', 'USD:GISSUER': '10' }, GISSUER: {} }, { fields: { GISSUER, [THIEF]: at(2) } })
  const after = ledger([...stolen, pay(THIEF, FRIEND, '20')], { [THIEF]: { XLM: '30', 'USD:GISSUER': '10' }, GISSUER: {} }, { frozenByVote: [THIEF], fields: { [THIEF]: at(3) } })
  const look = watchCase(await buildCase(before, input), async () => after), history = after.history
  after.history = async () => { throw new Error('connection lost') }
  await assert.rejects(look(), /connection lost/)
  after.history = history
  assert.equal((await look()).length, 3)
})

test('release needs an observed line and is specific to the authority', async () => {
  const snapshot = (auth: boolean | null, voted: boolean) => ledger(stolen,
    { [THIEF]: auth === null ? { XLM: '50' } : { XLM: '50', 'USD:GISSUER': '10' }, GISSUER: {} },
    { fields: { GISSUER, [THIEF]: at(2), [THIEF + ' USD:GISSUER']: { is_authorized: auth } },
      frozenByVote: voted ? [THIEF + '|USD:GISSUER'] : [] })
  let source = snapshot(false, true)
  const look = watchCase(await buildCase(source, input), async () => source)
  source = snapshot(null, false)
  assert.deepEqual(await look(), [])
  source = snapshot(true, true)
  assert.deepEqual(await look(), [{ kind: 'released', by: 'issuer', account: THIEF, asset: 'USD:GISSUER' }])
  assert.deepEqual(await look(), [])
  source = snapshot(true, false)
  source.frozenByVote = async () => { throw new Error('offline') }
  await assert.rejects(look(), /offline/)
  source = snapshot(true, false)
  assert.deepEqual(await look(), [{ kind: 'released', by: 'validators', account: THIEF, asset: 'USD:GISSUER' }])
  assert.deepEqual(await look(), [])
})
