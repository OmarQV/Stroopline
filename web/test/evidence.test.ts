import assert from 'node:assert/strict'
import { test } from 'node:test'
import { realInput, realSource } from '../../engine/test/real.ts'
import { buildCase, hashCase, whoCanAct } from '../../engine/src/index.ts'
import { sampleEvidence } from '../src/evidence.ts'
import { request } from '../src/words.ts'

test('a copied case fails verification even when the edited copy has a new hash', async () => {
  const subject = await buildCase(realSource('aquarius'), realInput('aquarius'))
  const demo = await sampleEvidence(subject)
  assert.equal(demo.hash, await hashCase(subject))
  assert.equal(demo.original.signature, 'valid')
  assert.equal(demo.altered.hashMatches, false)
  assert.equal(demo.rewritten.hashMatches, true)
  assert.equal(demo.rewritten.signature, 'invalid')
  assert.equal(demo.after - demo.before, 1n)
})

test('a request identifies each of the 17 deposits and the exact memo', async () => {
  const subject = await buildCase(realSource('yieldblox'), realInput('yieldblox'))
  const service = whoCanAct(subject).find(a => a.name === 'ChangeNow')!
  const text = request(service, subject, await hashCase(subject))
  assert.equal(new Set(service.payments.map(p => p.operation)).size, 17)
  for (const p of service.payments) {
    assert.ok(p.operation && text.includes(p.operation))
    assert.ok(p.memo && text.includes(p.memo))
  }
})
