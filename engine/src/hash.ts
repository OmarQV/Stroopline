import { canonicalJson, type Case } from './case.ts'

/** SHA-256 of the whole case, in hexadecimal. Web Crypto works the same in Node and in the browser. */
export async function hashCase(subject: Case): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(subject)))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
