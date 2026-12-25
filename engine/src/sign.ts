import type { Keypair } from '@stellar/stellar-sdk'
import type { CaseSignature } from './file.ts'

/** What the reporter reads in their wallet before signing. */
export const messageFor = (hash: string): string => `Stroopline case ${hash}`

/** Signs a case hash as SEP-53 does, the way wallets sign messages. It moves no funds. */
export function signHash(hash: string, key: Keypair): CaseSignature {
  const signature = key.signMessage(messageFor(hash))
  return { account: key.publicKey(), value: btoa(String.fromCharCode(...signature)) }
}
