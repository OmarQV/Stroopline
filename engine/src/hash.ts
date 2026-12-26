import { canonicalJson, type Case } from './case.ts'

export const toHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
export const fromHex = (hex: string): Uint8Array => Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16))

/** SHA-256 of the whole case, in hexadecimal. Web Crypto works the same in Node and in the browser. */
export async function hashCase(subject: Case): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(subject)))
  return toHex(new Uint8Array(digest))
}
