import assert from 'node:assert/strict'
import { createHash, createPublicKey, verify } from 'node:crypto'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { messageFor, signHash } from '../src/index.ts'

test('signs what SEP-53 defines, checked without the Stellar library', () => {
  const key = Keypair.random()
  const hash = 'a'.repeat(64)
  const signature = signHash(hash, key)
  assert.equal(signature.account, key.publicKey())

  // SEP-53: Ed25519 over SHA-256 of the prefix and the message.
  const digest = createHash('sha256').update(`Stellar Signed Message:\n${messageFor(hash)}`).digest()
  const publicKey = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(key.rawPublicKey()).toString('base64url') }, format: 'jwk' })
  assert.ok(verify(null, digest, publicKey, Buffer.from(signature.value, 'base64')))
})
