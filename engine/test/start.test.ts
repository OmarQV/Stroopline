import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashesIn, theftIn, type HorizonRecord } from '../src/index.ts'
import { EXCHANGE, FRIEND, THIEF, VICTIM, call, ledger, pay } from './ledger.ts'
import { realInput, realSource } from './real.ts'

/** Transactions made of the steps of a small ledger, all by the same author. */
function network(transactions: Record<string, { author: string; steps: ReturnType<typeof pay>[]; successful?: boolean }>) {
  return {
    async transaction(hash: string) {
      const found = transactions[hash]
      if (!found) return null
      const operations = found.steps.map(([type, from, to, fields], index): HorizonRecord => ({ id: String((1n << 32n) + BigInt(index + 1)), paging_token: String((1n << 32n) + BigInt(index + 1)), type, from, to, transaction_hash: hash, created_at: '2026-01-02T00:00:00Z', ...fields }))
      const transaction = { hash, source_account: found.author, successful: found.successful ?? true, created_at: '2026-01-02T00:00:00Z', fee_account: found.author, fee_charged: '100', paging_token: String(1n << 32n) }
      return { operations, transactions: [transaction], effects: [], movedLater: false }
    },
  }
}

test('Aquarius: three transactions give the question of the saved case', async () => {
  const hashes = hashesIn(`https://stellar.expert/explorer/public/tx/0decf98c0ebae9b320d8e30e356aebfa058b63c64dd70cbe2b3806dc3e0c5136,
    2F174A617DB27666742EF062E94EFEFA05167E9B09D3B3FF1CABABCBB203237D bc9564ef0aa276a225ab5a84e9277e6fdb0c760e14ab538fa255058ea77a6b8c`)
  assert.equal(hashes.length, 3)
  const { since, ...found } = await theftIn(realSource('aquarius'), hashes)
  assert.deepEqual({ ...found, since: Date.parse(since) }, { ...realInput('aquarius'), since: Date.parse(realInput('aquarius').since) })
})

test('knows who lost money when a key was stolen, and when a contract was tricked', async () => {
  const ask = async (author: string, ...steps: ReturnType<typeof pay>[]) => {
    const { victims, receiver } = await theftIn(network({ a: { author, steps } }), ['a'])
    return [victims, receiver]
  }
  assert.deepEqual(await ask(VICTIM, pay(VICTIM, THIEF, '50')), [[VICTIM], THIEF])
  assert.deepEqual(await ask(THIEF, call(THIEF, [THIEF, 'CPOOL', '1', 'XLM'], ['CPOOL', THIEF, '50', 'USD:GISSUER'])), [['CPOOL'], THIEF])
  // A flash loan that was paid back.
  assert.deepEqual(await ask(THIEF, call(THIEF, ['CBANK', THIEF, '100', 'XLM'], ['CPOOL', THIEF, '50', 'USD:GISSUER'], [THIEF, 'CBANK', '101', 'XLM'])), [['CPOOL'], THIEF])
})

test('says why it cannot start', async () => {
  const source = network({
    failed: { author: VICTIM, steps: [pay(VICTIM, THIEF, '1')], successful: false },
    two: { author: VICTIM, steps: [pay(VICTIM, THIEF, '1'), pay(VICTIM, EXCHANGE, '1')] },
    nothing: { author: FRIEND, steps: [] },
    contract: { author: VICTIM, steps: [call(VICTIM, [VICTIM, 'CPOOL', '5', 'XLM'])] },
  })
  await assert.rejects(theftIn(source, []), /No transaction/)
  await assert.rejects(theftIn(source, ['missing']), /not on this network/)
  await assert.rejects(theftIn(source, ['failed']), /moved nothing/)
  await assert.rejects(theftIn(source, ['two']), /paid 2 accounts .*GTHIEF, GEXCHANGE.*one case for each/)
  await assert.rejects(theftIn(source, ['nothing']), /Nobody received/)
  await assert.rejects(theftIn(source, ['contract']), /went to a contract/)
  assert.deepEqual(hashesIn('a'.repeat(65)), [], 'part of something longer is not a hash')
})

test('a funded claim and its sponsorship removal do not hide the payment in the same lab transaction', async () => {
  const source = network({ tx: { author: VICTIM, steps: [pay(VICTIM, THIEF, '1000')] } })
  const result = await theftIn({ async transaction(hash) {
    const h = (await source.transaction(hash))!
    h.operations.unshift({ id: '10', type: 'claim_claimable_balance', transaction_hash: hash })
    return { ...h, effects: [
      { id: '10-1', type: 'account_credited', amount: '1000', asset_type: 'native' },
      { id: '10-2', type: 'claimable_balance_sponsorship_removed' },
    ] }
  } }, ['tx'])
  assert.equal(result.receiver, THIEF)
  assert.deepEqual(result.victims, [VICTIM])
})
