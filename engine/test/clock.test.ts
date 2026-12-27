import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrivedAfter, whoCanAct } from '../src/index.ts'
import { runCase } from './real.ts'

test('counts from the theft to the payments a service received', async () => {
  const result = await runCase('yieldblox')
  const change = whoCanAct({ ...result, powers: [] }).find(({ name }) => name === 'ChangeNow')!
  const { first, last } = arrivedAfter(result, change)!
  const [theft, times] = [Date.parse(result.movements[0]!.at), change.payments.map(({ at }) => Date.parse(at))]
  assert.deepEqual([first, last], [Math.min(...times) - theft, Math.max(...times) - theft])
  assert.ok(first > 0 && last > first)
  assert.equal(arrivedAfter(result, { payments: [] }), null)
})
