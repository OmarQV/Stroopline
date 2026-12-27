/** The network settings that Stellar's validators really voted on, against what a case proposes. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildCase, freezeEntry, hashCase, proposeFreeze, readFrozenList, FROZEN_LIST } from '../src/index.ts'
import { realInput, realSource } from './real.ts'

const cases = JSON.parse(readFileSync(new URL('../../fixtures/cases.json', import.meta.url), 'utf8'))
const propose = async (name: string, frozenByVote?: string[]) => {
  const source = realSource(name)
  if (frozenByVote) source.frozenByVote = async () => new Set(frozenByVote)
  const subject = await buildCase(source, realInput(name))
  return proposeFreeze(subject, await hashCase(subject))
}

for (const name of ['yieldblox', 'mercado-bitcoin']) {
  test(`${name}: proposes, byte for byte, what the validators voted for`, async () => {
    const { entry, document } = (await propose(name))!
    assert.equal(entry, cases[name].voted.entry)
    assert.ok(document.includes(entry))
    assert.equal((await propose(name, []))!.entry, entry, 'and does not need to know that they did')
  })
}

test('proposes nothing when nothing is left, and never the account of a service', async () => {
  assert.equal(await propose('aquarius'), null)
  const { accounts, document } = (await propose('yieldblox'))!
  const change = 'GDBIXGZ3EKI3M4DBM65ADLHVNYIOG7JXGOHW5DHUZQAXPORY3QNO2PNY'
  assert.ok(!accounts.includes(change))
  assert.match(document.split('### Not proposed')[1]!, new RegExp(change))
})

test('reads the list the network keeps', () => {
  // The answer of mainnet on 27 December 2026, and the key it was asked with.
  assert.equal(FROZEN_LIST, 'AAAACAAAABE=')
  const accounts = realSource('yieldblox').frozenByVote()
  const entry = 'AAAACAAAABEAAAAEAAAAKAAAAAAAAAAAJjgv/v5ZpMJhIbgYdsp0GmAa2R0bw2J6ohryU3GeqAYAAAAoAAAAAAAAAABd+tF6m5T7FBZQJot9W4YB+0PbqPHRAJ4BaUv4J8hcLQAAACgAAAAAAAAAAJLnyg1I6YZaqd0+vFrHZxv2vs0u4zccP/PB77T+GuzhAAAAKAAAAAAAAAAA74ijyHNgDuJmiuHnbKZOg2u9M5wfS5XyJeUVBysqmZk='
  return accounts.then((saved) => assert.deepEqual(readFrozenList(entry).sort(), [...saved].sort()))
})

test('an address with a typo is refused', () => {
  assert.throws(() => freezeEntry(['GDXYRI6IONQA5YTGRLQ6O3FGJ2BWXPJTTQPUXFPSEXSRKBZLFKMZSOLQ']))
})
