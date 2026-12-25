import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { buildCase, canonicalJson, hashCase } from '../src/index.ts'
import { realInput, realSource } from './real.ts'

test('the hash is plain SHA-256 of the case text, so any tool can repeat it', async () => {
  const subject = await buildCase(realSource('mercado-bitcoin'), realInput('mercado-bitcoin'))
  assert.equal(await hashCase(subject), createHash('sha256').update(canonicalJson(subject)).digest('hex'))
})

test('one stroop changes the hash', async () => {
  const subject = await buildCase(realSource('mercado-bitcoin'), realInput('mercado-bitcoin'))
  const before = await hashCase(subject)
  subject.balances[0]!.held += 1n
  assert.notEqual(await hashCase(subject), before)
})
