import { StrKey } from '@stellar/stellar-sdk'
import { canonicalJson, type Case } from './case.ts'
import { CLAIMABLE, XLM } from './movements.ts'
import type { Label } from './source.ts'
import type { StopReason } from './trace.ts'

export interface CaseSignature {
  account: string
  /** Base64. */
  value: string
}

/** What travels from the person who reports to the person who receives. */
export interface CaseFile {
  case: Case
  hash: string
  signature: CaseSignature | null
}

export const writeCaseFile = (file: CaseFile): string => canonicalJson(file) + '\n'

/** Checks one value and returns it typed, or throws with the place where it is wrong. */
type Reader<T> = (value: unknown, at: string) => T

function fail(at: string, expected: string): never {
  throw new Error(`Not a valid case file: ${at || 'the file'} should be ${expected}`)
}

const text = (expected: string, pattern = /^/): Reader<string> => (value, at) =>
  typeof value === 'string' && pattern.test(value) ? value : fail(at, expected)
const stroops: Reader<bigint> = (value, at) => BigInt(text('a whole number of stroops', /^(0|[1-9]\d{0,29})$/)(value, at))
const count: Reader<number> = (value, at) => (Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : fail(at, 'a whole number'))
const flag: Reader<boolean> = (value, at) => (typeof value === 'boolean' ? value : fail(at, 'true or false'))
const oneOf = <const T extends string | number>(...options: T[]): Reader<T> => (value, at) =>
  options.find((option) => option === value) ?? fail(at, options.join(' or '))
const orNull = <T>(read: Reader<T>): Reader<T | null> => (value, at) => (value === null ? null : read(value, at))
const list = <T>(read: Reader<T>): Reader<T[]> => (value, at) =>
  Array.isArray(value) ? value.map((item, index) => read(item, `${at}[${index}]`)) : fail(at, 'a list')

/** Unknown fields are refused: the hash would not cover them, so a reader could trust something nobody signed. */
const object = <T extends object>(readers: { [K in keyof T]-?: Reader<T[K]> }): Reader<T> => (value, at) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail(at, 'an object')
  const extra = Object.keys(value).find((key) => !Object.hasOwn(readers, key))
  if (extra !== undefined) fail(at ? `${at}.${extra}` : extra, 'absent')
  return Object.fromEntries(Object.entries<Reader<unknown>>(readers).map(([key, read]) =>
    [key, read((value as Record<string, unknown>)[key], at ? `${at}.${key}` : key)])) as T
}

/** Accounts, contracts, and the balances and pools that contracts can also pay. The checksum is verified. */
const isAddress = (value: string) =>
  [StrKey.isValidEd25519PublicKey, StrKey.isValidContract, StrKey.isValidClaimableBalance, StrKey.isValidLiquidityPool].some((isValid) => isValid(value))
const address: Reader<string> = (value, at) =>
  typeof value === 'string' && (value === CLAIMABLE || isAddress(value)) ? value : fail(at, 'a Stellar address')
const asset: Reader<string> = (value, at) => {
  const [code = '', issuer = '', ...rest] = typeof value === 'string' ? value.split(':') : []
  const issued = /^[A-Za-z0-9]{1,12}$/.test(code) && StrKey.isValidEd25519PublicKey(issuer) && rest.length === 0
  return value === XLM || issued ? value as string : fail(at, 'XLM or CODE:ISSUER')
}
const time = text('a UTC time', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/)
const sha256 = text('64 hexadecimal digits', /^[0-9a-f]{64}$/)
const anyText = text('text')
const money = object({ asset, stroops })
const label = orNull(object<Label>({ name: anyText, tags: list(anyText) }))
const order: Reader<[bigint, number]> = (value, at) =>
  Array.isArray(value) && value.length === 2 ? [stroops(value[0], `${at}[0]`), count(value[1], `${at}[1]`)] : fail(at, 'a pair')
const reason = oneOf<StopReason>('returned', 'labelled-service', 'memo-required', 'issuer', 'contract', 'claimable-balance',
  'too-busy', 'below-minimum', 'max-hops', 'account-limit')

const fields = {
  engine: text('a version', /^\d+\.\d+\.\d+$/),
  network: oneOf('mainnet', 'testnet'),
  asOfLedger: count,
  input: object({ victims: list(address), receiver: address, since: time, maxHops: count }),
  balances: list(object({
    asset, received: stroops, convertedIn: stroops, held: stroops, delivered: stroops, convertedOut: stroops, fees: stroops, unexplained: stroops,
  })),
  holdings: list(object({
    account: address, hop: count, asset, held: stroops, computed: stroops, actual: orNull(stroops), authorized: orNull(flag), frozenByVote: flag, label,
  })),
  stops: list(object({
    account: address, asset, stroops, reason, label,
    deliveries: list(object({ tx: orNull(sha256), at: time, from: address, stroops, paid: stroops, memo: orNull(anyText) })),
  })),
  movements: list(object({
    order, tx: orNull(sha256), at: time, from: address, to: orNull(address), sent: money, received: money, reported: stroops, memo: orNull(anyText),
  })),
  powers: list(object({ account: address, asset, issuer: address, homeDomain: orNull(anyText), canFreeze: flag, canClawBack: flag })),
  unsupported: list(anyText),
}
const legacy = object({ version: oneOf(2), ...fields })
const current = object({
  version: oneOf(3), ...fields,
  review: object({
    accounts: list(object({ account: address, firstSeen: orNull(time), created: orNull(time), priorOperations: count })),
    contracts: list(object({
      address: text('a contract', /^C[A-Z2-7]{55}$/),
      frozenKeys: list(text('a contract data key', /^(temporary|persistent)\|[A-Za-z0-9+/]+=*$/)),
    })),
  }),
})
const caseFile = object<CaseFile>({
  case: (value, at) => {
    const version = oneOf(2, 3)((value as Case | null)?.version, at + '.version')
    return version === 3 ? current(value, at) : legacy(value, at)
  },
  hash: sha256,
  signature: orNull(object<CaseSignature>({ account: address, value: text('base64', /^[A-Za-z0-9+/]+={0,2}$/) })),
})

/** Reads a case file from someone else. It checks the shape only: the contents still have to be verified. */
export function readCaseFile(contents: string): CaseFile {
  let value: unknown
  try {
    value = JSON.parse(contents)
  } catch {
    fail('', 'JSON')
  }
  return caseFile(value, '')
}

/** A separate, unsigned cover. Never accept amounts, labels, server URLs or
 * timestamps from it. Every reference must be looked up on the file's network. */
export const MAX_RECEIPTS = 25
const bundle = object({
  format: oneOf('stroopline-recovery/1'),
  original: caseFile,
  caseHash: sha256,
  network: oneOf('testnet', 'mainnet'),
  registryId: orNull(sha256),
  payments: list(sha256),
})

export function writeRecovery(file: CaseFile, payments: string[], registryId: string | null): string {
  const contents = canonicalJson({ format: 'stroopline-recovery/1', original: file,
    caseHash: file.hash, network: file.case.network, registryId, payments })
  readEvidence(contents)
  return contents + '\n'
}

export function readEvidence(contents: string) {
  const value = JSON.parse(contents)
  if (value?.format === undefined) return { file: caseFile(value, ''), references: undefined }
  const { original, registryId, network, payments, caseHash } = bundle(value, '')
  if (caseHash !== original.hash || network !== original.case.network) fail('original', 'the referenced case on the same network')
  if (registryId && network !== 'testnet') fail('registryId', 'null outside testnet')
  if (payments.length > MAX_RECEIPTS || new Set(payments).size !== payments.length) fail('payments', 'up to 25 distinct transactions')
  return { file: original, references: { payments, registryId } }
}
