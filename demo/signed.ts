import { Keypair, TransactionBuilder, type Transaction } from '@stellar/stellar-sdk'
import { NETWORK } from './testnet.ts'

/** Varial signs a single-source lab transaction. Its signature must be
 * the only change. The transaction hash includes the network passphrase. */
export function verifiedEnvelope(prepared: Transaction, signedXdr: string, account: string): Transaction {
  const signed = TransactionBuilder.fromXDR(signedXdr, NETWORK)
  const expected = prepared.hash()
  if (!('source' in signed) || prepared.source !== account || signed.source !== account ||
      prepared.networkPassphrase !== NETWORK || prepared.signatures.length !== 0 ||
      signed.signatures.length !== 1 || !signed.hash().every((byte, i) => byte === expected[i])) {
    throw new Error('The wallet returned a different transaction')
  }
  const key = Keypair.fromPublicKey(account)
  const signature = signed.signatures[0]!
  if (!signature.hint.value.every((byte, i) => byte === key.signatureHint()[i]) ||
      !key.verify(signed.hash(), signature.signature)) throw new Error('Invalid wallet signature')
  return signed
}
