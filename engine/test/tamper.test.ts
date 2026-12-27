/** Changes every value of a real case, one at a time, and expects each change to be noticed. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCase, checkFile, hashCase, readCaseFile, recheck, writeCaseFile, type CaseFile, type Source } from '../src/index.ts'
import { realInput, realSource } from './real.ts'

/** They choose the question, so another value can be equally true. Only the hash and the signature protect them. */
const QUESTION = new Set(['network', 'asOfLedger', 'input.since', 'input.maxHops'])

type Path = (string | number)[]
const pathsOf = (value: unknown, path: Path = []): Path[] =>
  value !== null && typeof value === 'object'
    ? Object.entries(value).flatMap(([key, part]) => pathsOf(part, [...path, key]))
    : [path]

// Real addresses, so that a forged one has a valid checksum.
const ACCOUNTS = ['GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L', 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN']

/** Another value of the same kind, so that the file still looks right. */
function forge(value: unknown, key: string | number): unknown {
  if (key === 'label') return { name: 'Forged', tags: [] }
  if (value === null) return key === 'actual' ? '1' : key === 'authorized' ? false : key === 'to' ? ACCOUNTS[0] : 'a'.repeat(64)
  if (typeof value === 'boolean') return !value
  if (typeof value === 'number') return value + 1
  const text = String(value)
  const address = /[GC][A-Z2-7]{55}/.exec(text)?.[0]
  if (address) return text.replace(address, ACCOUNTS.find((account) => account !== address)!)
  if (text === 'XLM') return `XLM:${ACCOUNTS[0]}`
  if (/^\d+$/.test(text)) return String(BigInt(text) + 1n)
  return text.replace(/[^Z](?=Z?$)/, (last) => (last === '0' ? '1' : '0')) // the last digit of a hash or a time
}

/** Saved data, except that an invented account does not exist, as on the network. */
function networkOf(name: string): Source {
  const saved = realSource(name)
  const empty = { operations: [], transactions: [], effects: [], movedLater: false }
  return {
    network: saved.network,
    asOfLedger: saved.asOfLedger,
    account: (account) => saved.account(account).catch(() => null),
    history: (account) => saved.history(account).catch(() => empty),
    label: (account) => saved.label(account),
    frozenByVote: () => saved.frozenByVote(),
  }
}

/** Tries one of every `step` values. */
async function unnoticed(name: string, step: number): Promise<{ tried: number; refused: number; missed: string[] }> {
  const source = networkOf(name)
  const subject = await buildCase(source, realInput(name))
  const original = writeCaseFile({ case: subject, hash: await hashCase(subject), signature: null })
  const paths = pathsOf(JSON.parse(original).case).filter((_, index) => index % step === 0)
  const missed: string[] = []
  let refused = 0

  for (const path of paths) {
    const file = JSON.parse(original)
    const parent = path.slice(0, -1).reduce((part, key) => part[key], file.case)
    const key = path.at(-1)!
    parent[key] = forge(parent[key], key)

    let forged: CaseFile
    try {
      forged = readCaseFile(JSON.stringify(file))
    } catch {
      refused++ // it does not even look like a case
      continue
    }
    const where = path.join('.')
    if ((await checkFile(forged)).hashMatches) missed.push(`${where} (hash)`)
    if (QUESTION.has(where)) continue
    // Whoever forges a case can also write a new hash. The ledger still has to notice.
    const { differences, changes } = await recheck(source, forged.case)
    if (differences.length + changes.length === 0) missed.push(`${where} (ledger)`)
  }
  return { tried: paths.length, refused, missed }
}

test('Mercado Bitcoin: no value can be changed without being noticed', async () => {
  const { tried, refused, missed } = await unnoticed('mercado-bitcoin', 1)
  assert.ok(tried - refused > 150)
  assert.deepEqual(missed, [])
})

test('YieldBlox: the same, on a sample of its values', async () => {
  const { tried, refused, missed } = await unnoticed('yieldblox', 70)
  assert.ok(tried - refused > 50)
  assert.deepEqual(missed, [])
})
