import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { buildCase, checkFile, hashCase, readCaseFile, signHash, writeCaseFile, type CaseFile } from '../src/index.ts'
import { ledger, pay } from './ledger.ts'

const victim = Keypair.random(), thief = Keypair.random()

async function signedFile(signer: Keypair): Promise<CaseFile> {
  const input = { victims: [victim.publicKey()], receiver: thief.publicKey(), since: '2026-01-01T00:00:00Z' }
  const [type, from, to, fields] = pay(victim.publicKey(), input.receiver, '50')
  const theft: ReturnType<typeof pay> = [type, from, to, { ...fields, transaction_hash: 'b'.repeat(64) }]
  const subject = await buildCase(ledger([theft], { [input.receiver]: { XLM: '50' } }), input)
  const hash = await hashCase(subject)
  return { case: subject, hash, signature: signHash(hash, signer) }
}

test('accepts a file signed by the victim, also after sending it', async () => {
  const file = await signedFile(victim)
  const good = { hashMatches: true, signature: 'valid', signedByVictim: true }
  assert.deepEqual(await checkFile(file), good)
  assert.deepEqual(await checkFile(readCaseFile(writeCaseFile(file))), good)
})

test('says when someone else signed, or nobody did', async () => {
  const file = await signedFile(thief)
  assert.deepEqual(await checkFile(file), { hashMatches: true, signature: 'valid', signedByVictim: false })
  assert.deepEqual(await checkFile({ ...file, signature: null }), { hashMatches: true, signature: 'missing', signedByVictim: false })
  const borrowed = { account: victim.publicKey(), value: file.signature!.value }
  assert.deepEqual(await checkFile({ ...file, signature: borrowed }), { hashMatches: true, signature: 'invalid', signedByVictim: false })
})

test('one changed digit breaks the hash and the signature, even with a new hash', async () => {
  const file = await signedFile(victim)
  file.case.balances[0]!.received += 1n
  assert.deepEqual(await checkFile(file), { hashMatches: false, signature: 'invalid', signedByVictim: false })
  file.hash = await hashCase(file.case)
  assert.deepEqual(await checkFile(file), { hashMatches: true, signature: 'invalid', signedByVictim: false })
})

test('a broken signature is invalid, not a crash', async () => {
  const file = await signedFile(victim)
  for (const signature of [{ account: victim.publicKey(), value: 'AAAA' }, { account: 'GNOTAKEY', value: file.signature!.value }, { account: victim.publicKey(), value: 'A' }]) {
    assert.equal((await checkFile({ ...file, signature })).signature, 'invalid')
  }
})

test('accepts the official SEP-53 example', () => {
  const signature = Buffer.from('fO5dbYhXUhBMhe6kId/cuVq/AfEnHRHEvsP8vXh03M1uLpi5e46yO2Q8rEBzu3feXQewcQE5GArp88u6ePK6BA==', 'base64')
  assert.ok(Keypair.fromPublicKey('GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L').verifyMessage('Hello, World!', signature))
})
