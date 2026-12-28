/** Signs with the browser extension of the person. The key never leaves it. */
import { signMessage, signTransaction } from '@stellar/varial-sdk'
import { verifiedEnvelope } from '../../demo/signed.ts'
import { horizon, NETWORK, submit, type Signer } from '../../demo/testnet.ts'
import { isSignatureValid, messageFor, type CaseSignature } from '../../engine/src/index.ts'
import { ask, connect, network } from './connect.ts'
import { Said } from './dom.ts'
import { say } from './lang.ts'

export async function signCase(hash: string, address?: string): Promise<CaseSignature> {
  const account = address ?? await connect()
  const { signedMessage } = await ask(signMessage(messageFor(hash), { address: account }))
  // Older versions answer with bytes, newer ones with base64.
  const value = typeof signedMessage === 'string' ? signedMessage : btoa(String.fromCharCode(...(signedMessage ?? [])))
  const signature = { account, value }
  if (!isSignatureValid(hash, signature)) {
    throw new Said(say(
      `That is not a signature of this case by ${account}. Choose that account in your wallet and try again.`,
      `Esa no es una firma de este caso hecha por ${account}. Elige esa cuenta en tu cartera e inténtalo otra vez.`,
    ))
  }
  return signature
}

/** Shows a request to the person and resolves with the answer once the wallet gives a good one. */
export type Prompt = <T>(en: string, es: string, run: () => Promise<T>) => Promise<T>

/** The person as the victim of the staged theft. Only testnet. */
export async function victimWithWallet(prompt: Prompt): Promise<Signer> {
  const address = await connect()
  if (await network() !== NETWORK) {
    throw new Said(say('Your wallet is on another network. Switch it to Test Net and try again.', 'Tu cartera está en otra red. Cámbiala a Test Net e inténtalo otra vez.'))
  }
  if (!(await horizon.loadAccount(address).then(() => true, () => false))) await horizon.friendbot(address).call()
  return {
    address,
    async send(tx) {
      const signed = await prompt('Approve this transaction in your wallet, on Test Net. It only moves test money.', 'Aprueba esta transacción en tu cartera, en Test Net. Solo mueve dinero de prueba.', () =>
        ask(signTransaction(tx.toXDR(), { networkPassphrase: NETWORK, address })))
      if (await network() !== NETWORK) throw new Said(say('Switch back to Test Net.', 'Vuelve a Test Net.'))
      let transaction
      try {
        transaction = verifiedEnvelope(tx, signed.signedTxXdr, address)
      } catch {
        throw new Said(say('The transaction or signature did not match. Nothing sent.',
          'La transacción o la firma no coincide. No se envió nada.'))
      }
      return submit(transaction)
    },
    signCase: (hash) => prompt('Sign the case in your wallet. A signed message moves no money.', 'Firma el caso en tu cartera. Un mensaje firmado no mueve dinero.', () => signCase(hash, address)),
  }
}
