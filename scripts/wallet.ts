/** Signs with a person's own wallet through Stellar Lab. The key never leaves the wallet. */
import { createInterface } from 'node:readline/promises'
import type { Transaction } from '@stellar/stellar-sdk'
import { isSignatureValid, messageFor } from '../engine/src/index.ts'
import { horizon, included, NETWORK, Rejected, SECONDS_TO_SIGN, sleep, type Sent, type Signer } from '../demo/testnet.ts'

const LAB = 'https://lab.stellar.org'

/** Lab may simulate again. Stop if that changed the signed body. A sequence
 * number alone is not evidence that this particular transaction landed. */
async function findSent(tx: Transaction): Promise<Sent | undefined> {
  const { source, sequence } = tx
  const { records } = await horizon.transactions().forAccount(source).includeFailed(true).order('desc').limit(20).call()
  const record = records.find((sent) => sent.source_account === source && sent.source_account_sequence === sequence)
  if (record && record.hash !== Buffer.from(tx.hash()).toString('hex')) {
    throw new Error('A different transaction used this sequence. Check Stellar Lab before continuing.')
  }
  if (record && !record.successful) throw new Rejected(record.hash, ['see it in the explorer'])
  return record && included(record)
}

export const withWallet = (address: string): Signer => ({
  address,
  async send(tx) {
    const query = new URLSearchParams({ xdr: tx.toXDR(), networkPassphrase: NETWORK })
    console.log(`   Open this link, sign with ${address} on Test Net and submit it:\n\n${LAB}/transaction/cli-sign?${query}\n`)
    const deadline = Date.now() + SECONDS_TO_SIGN * 1000
    while (Date.now() < deadline) {
      const sent = await findSent(tx)
      if (sent) return sent
      await sleep(3000)
    }
    throw new Error('Nobody signed the transaction in time')
  },
  async signCase(hash) {
    console.log(`   Open ${LAB}/sign-message and sign this message with ${address}:\n\n${messageFor(hash)}\n`)
    const terminal = createInterface({ input: process.stdin, output: process.stdout })
    try {
      for (;;) {
        const signature = { account: address, value: (await terminal.question('   Paste the signature: ')).trim() }
        if (isSignatureValid(hash, signature)) return signature
        console.log('   That is not the signature of this message by this account.')
      }
    } finally {
      terminal.close()
    }
  },
})
