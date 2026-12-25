import assert from 'node:assert/strict'
import { test } from 'node:test'
import { possibleServices, trace } from '../src/index.ts'
import { EXCHANGE, MIDDLE, THIEF, VICTIM, exchange, input, ledger, pay } from './ledger.ts'
import { runCase } from './real.ts'

test('several memos point to a service, repeated ones do not', async () => {
  const memos = async (names: string[], to: string) => possibleServices(await trace(ledger(
    [pay(VICTIM, THIEF, '30'), ...names.map((memo) => pay(THIEF, to, '10', 'XLM', memo))],
    { [THIEF]: { XLM: '0' }, [MIDDLE]: { XLM: '30' } }, { labels: exchange },
  ), input))

  assert.deepEqual(await memos(['1', '2', '3'], MIDDLE), [{ account: MIDDLE, payments: 3, memos: 3 }])
  assert.deepEqual(await memos(['1', '1', '1'], MIDDLE), [])
  assert.deepEqual(await memos(['1', '2', '3'], EXCHANGE), [], 'a labelled account is already known')
})

test('YieldBlox: finds the two unlabelled accounts that were paid with a new memo every time', async () => {
  const found = possibleServices(await runCase('yieldblox'))
  assert.deepEqual(found.map(({ account, ...counts }) => [account.slice(0, 8), counts]), [
    ['GDTSFMKT', { payments: 9, memos: 9 }],
    ['GC2XJKN5', { payments: 5, memos: 5 }],
  ])
})
