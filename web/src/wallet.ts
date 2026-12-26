/** Signs with the browser extension of the person. The key never leaves it. */
import * as varial from '@stellar/varial-sdk'
import { TransactionBuilder } from '@stellar/stellar-sdk'
import { horizon, NETWORK, submit, type Signer } from '../../demo/testnet.ts'
import { isSignatureValid, messageFor, type CaseSignature } from '../../engine/src/index.ts'

/** The wallet answers with an error field instead of throwing. */
async function ask<T extends object>(answer: Promise<T & { error?: { message: string } }>): Promise<T> {
  const { error, ...result } = await answer
  if (error) throw new Error(`Your wallet said: ${error.message}`)
  return result as T
}

export async function connect(): Promise<string> {
  const { isConnected } = await varial.isConnected()
  if (!isConnected) throw new Error('No Stellar wallet answered. Open this page in a browser with the Varial (Freighter) extension.')
  const { address } = await ask(varial.requestAccess())
  return address
}

export async function signCase(hash: string, address?: string): Promise<CaseSignature> {
  const account = address ?? await connect()
  const { signedMessage } = await ask(varial.signMessage(messageFor(hash), { address: account }))
  // Older versions answer with bytes, newer ones with base64.
  const value = typeof signedMessage === 'string' ? signedMessage : btoa(String.fromCharCode(...(signedMessage ?? [])))
  const signature = { account, value }
  if (!isSignatureValid(hash, signature)) throw new Error(`That is not a signature of this case by ${account}. Choose that account in your wallet and try again.`)
  return signature
}

/** Shows a request to the person and resolves with the answer once the wallet gives a good one. */
export type Prompt = <T>(text: string, run: () => Promise<T>) => Promise<T>

/** The person as the victim of the staged theft. Only testnet. */
export async function victimWithWallet(prompt: Prompt): Promise<Signer> {
  const address = await connect()
  const { networkPassphrase } = await ask(varial.getNetwork())
  if (networkPassphrase !== NETWORK) throw new Error('Your wallet is on another network. Switch it to Test Net and try again.')
  if (!(await horizon.loadAccount(address).then(() => true, () => false))) await horizon.friendbot(address).call()
  return {
    address,
    async send(tx) {
      const signed = await prompt('Approve this transaction in your wallet, on Test Net. It only moves test money.', () =>
        ask(varial.signTransaction(tx.toXDR(), { networkPassphrase: NETWORK, address })))
      const transaction = TransactionBuilder.fromXDR(signed.signedTxXdr, NETWORK)
      if (!('source' in transaction)) throw new Error('The wallet changed the transaction')
      return submit(transaction)
    },
    signCase: (hash) => prompt('Sign the case in your wallet. A signed message moves no money.', () => signCase(hash, address)),
  }
}
