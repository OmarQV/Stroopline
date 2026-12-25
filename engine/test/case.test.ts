import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCase, canonicalJson } from '../src/index.ts'
import { realInput, realSource } from './real.ts'

test('the text of a value does not depend on the order of its keys', () => {
  assert.equal(canonicalJson({ b: 1n, a: [{ d: null, c: 'x' }] }), '{"a":[{"c":"x","d":null}],"b":"1"}')
  assert.equal(canonicalJson({ a: [{ c: 'x', d: null }], b: 1n }), canonicalJson({ b: 1n, a: [{ d: null, c: 'x' }] }))
  assert.notEqual(canonicalJson([1, 2]), canonicalJson([2, 1]), 'the order of a list is part of its meaning')
})

for (const name of ['mercado-bitcoin', 'yieldblox']) {
  test(`${name}: two people who ask the same get the same case, byte by byte`, async () => {
    const [first, second] = await Promise.all([buildCase(realSource(name), realInput(name)), buildCase(realSource(name), realInput(name))])
    assert.equal(canonicalJson(first), canonicalJson(second))
    assert.equal(first.network, 'mainnet')
    assert.ok(first.asOfLedger > 0)
  })
}
