import { Keypair } from '@stellar/stellar-sdk'
import type { CaseFile, CaseSignature } from './file.ts'
import { hashCase } from './hash.ts'
import { messageFor } from './sign.ts'

export interface FileCheck {
  /** False if the case was changed after its hash was written. */
  hashMatches: boolean
  signature: 'valid' | 'invalid' | 'missing'
  /**
   * True if the key of an account that lost the money signed it.
   * It proves control of that key, not ownership: whoever stole the key could sign too.
   */
  signedByVictim: boolean
}

/** True if the account signed this case hash. */
export function isSignatureValid(hash: string, { account, value }: CaseSignature): boolean {
  try {
    const signature = Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
    return Keypair.fromPublicKey(account).verifyMessage(messageFor(hash), signature)
  } catch {
    return false // not a public key, or not a signature
  }
}

/** Checks a file by itself, without the network. It says nothing about whether the case is true. */
export async function checkFile({ case: subject, hash, signature }: CaseFile): Promise<FileCheck> {
  // Always against the hash of the contents, never the one the file claims.
  const actual = await hashCase(subject)
  const valid = signature !== null && isSignatureValid(actual, signature)
  return {
    hashMatches: actual === hash,
    signature: signature === null ? 'missing' : valid ? 'valid' : 'invalid',
    signedByVictim: valid && subject.input.victims.includes(signature.account),
  }
}
