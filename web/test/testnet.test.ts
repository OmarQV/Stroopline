import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Account, BadResponseError, Keypair, NotFoundError, Operation, TransactionBuilder, Asset } from '@stellar/stellar-sdk'
import { horizon, NETWORK, Rejected, submit, Unconfirmed } from '../../demo/testnet.ts'

const timeout = () => new BadResponseError('Gateway Timeout', { status: 504 })
const missing = () => new NotFoundError('Not Found', {})
const recorded = { ledger_attr: 123, created_at: '2026-12-28T15:43:21Z', successful: true }

function prepare(t: TestContext) {
  const signer = Keypair.random()
  const tx = new TransactionBuilder(new Account(signer.publicKey(), '1'), { fee: '100', networkPassphrase: NETWORK })
    .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), amount: '1', asset: Asset.native() }))
    .setTimeout(900).build()
  tx.sign(signer)
  const hash = Buffer.from(tx.hash()).toString('hex')
  const envelope = tx.toXDR()
  const submissions: string[] = []
  t.mock.method(globalThis, 'setTimeout', (fn: () => void) => queueMicrotask(fn))
  t.mock.method(horizon, 'submitTransaction', async (signed: typeof tx) => {
    submissions.push(signed.toXDR())
    throw timeout()
  })
  return { tx, hash, envelope, submissions }
}

test('a timeout after inclusion continues at the recorded ledger without another submission', async t => {
  const { tx, hash, submissions } = prepare(t)
  let reads = 0
  t.mock.method(horizon, 'transactions', () => ({ transaction: (id: string) => ({
    call: async () => {
      assert.equal(id, hash)
      if (++reads === 1) throw missing()
      return { ...recorded, hash }
    },
  }) }))
  assert.deepEqual(await submit(tx), { hash, at: recorded.created_at })
  assert.equal(submissions.length, 1)
})

test('a missing transaction is retried with the exact same signed envelope', async t => {
  const { tx, hash, submissions, envelope } = prepare(t)
  t.mock.method(horizon, 'transactions', () => ({ transaction: () => ({
    call: async () => {
      if (submissions.length === 1) throw missing()
      return { ...recorded, hash }
    },
  }) }))
  await submit(tx)
  assert.deepEqual(submissions, [envelope, envelope])
})

test('an unavailable lookup stops with a hash for manual review', async t => {
  const { tx, hash, submissions } = prepare(t)
  t.mock.method(horizon, 'transactions', () => ({ transaction: () => ({ call: async () => { throw timeout() } }) }))
  await assert.rejects(submit(tx), (error: unknown) => error instanceof Unconfirmed && error.hash === hash)
  assert.equal(submissions.length, 1)
})

test('a failed ledger record never advances the demo', async t => {
  const { tx, hash, submissions } = prepare(t)
  t.mock.method(horizon, 'transactions', () => ({ transaction: () => ({ call: async () => ({
    ...recorded, hash, successful: false, result_xdr: 'AAAAAAAAAGT////6AAAAAA==',
  }) }) }))
  await assert.rejects(submit(tx), Rejected)
  assert.equal(submissions.length, 1)
})
