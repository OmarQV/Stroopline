import { readFileSync, writeFileSync } from 'node:fs'
import {
  buildCase, checkFile, FixtureSource, formatStroops, hashCase, HorizonSource, possibleServices, readCaseFile, recheck, whoCanAct, writeCaseFile,
  type Case, type TraceInput,
} from './index.ts'

const USAGE = `Usage:
  npm run trace <case>                 show where the money is and who can act
  npm run case:save <case> <file>      write the case to a file
  npm run case:verify <file>           check a file and repeat it from the ledger

Add "-- --live" to trace or save to read the network instead of the saved data.`

const folder = new URL('../../fixtures/', import.meta.url)
const read = (file: string) => JSON.parse(readFileSync(new URL(file, folder), 'utf8'))
const cases: Record<string, { title: string; input: TraceInput }> = read('cases.json')

const amount = (stroops: bigint | null) =>
  stroops === null ? '?' : formatStroops(stroops).replace(/\B(?=(\d{3})+(?=\.))/g, ',')
const code = (asset: string) => asset.split(':')[0]
const short = (account: string) => (account.length === 56 ? `${account.slice(0, 8)}…${account.slice(-4)}` : account)

async function load(name: string, live: boolean): Promise<Case> {
  const chosen = Object.hasOwn(cases, name) ? cases[name] : undefined
  if (!chosen) throw new Error(`Unknown case "${name}". Cases: ${Object.keys(cases).join(', ')}`)
  console.log(`${chosen.title} (${live ? 'live' : 'saved data'})`)
  return buildCase(live ? await HorizonSource.open('mainnet') : new FixtureSource(read(`${name}.json`)), chosen.input)
}

function show(subject: Case): void {
  console.log(`Up to ledger ${subject.asOfLedger}\n\nBALANCE`)
  console.table(subject.balances.map((b) => ({
    asset: code(b.asset), received: amount(b.received), 'converted in': amount(b.convertedIn), held: amount(b.held),
    delivered: amount(b.delivered), 'converted out': amount(b.convertedOut), fees: amount(b.fees), unexplained: amount(b.unexplained),
  })))
  console.log('STILL IN ACCOUNTS')
  console.table(subject.holdings.filter((h) => h.held > 0n || h.computed !== h.actual).map((h) => ({
    account: short(h.account), hop: h.hop, asset: code(h.asset), reported: amount(h.held), computed: amount(h.computed),
    ledger: amount(h.actual), difference: h.actual === null ? '?' : amount(h.actual - h.computed), label: h.label?.name ?? '',
  })))
  console.log('WHO CAN ACT')
  console.table(whoCanAct(subject).map((a) => ({
    step: a.step, who: a.who, name: a.name ?? '', certainty: a.certainty, account: short(a.account), asset: code(a.asset),
    amount: amount(a.stroops), payments: a.payments.length, memos: new Set(a.payments.map(({ memo }) => memo).filter(Boolean)).size,
  })))
  const services = possibleServices(subject)
  if (services.length) {
    console.log('UNLABELLED, BUT PAID LIKE A SERVICE')
    console.table(services.map((service) => ({ ...service, account: short(service.account) })))
  }
  if (subject.unsupported.length) console.log(`Not read: ${subject.unsupported.join(', ')}`)
}

async function save(subject: Case, path: string): Promise<void> {
  const hash = await hashCase(subject)
  writeFileSync(path, writeCaseFile({ case: subject, hash, signature: null }), { flag: 'wx' }) // never overwrite a case
  console.log(`Saved ${path}\nSHA-256 ${hash}\nNot signed`)
}

/** True when nothing in the file contradicts itself or the ledger. */
async function verify(path: string): Promise<boolean> {
  const file = readCaseFile(readFileSync(path, 'utf8'))
  const { hashMatches, signature, signedByVictim } = await checkFile(file)
  const signer = signature !== 'valid' ? '' : signedByVictim ? ', by the key of the account that lost the money' : `, by another key: ${file.signature!.account}`
  console.log(`Contents   ${hashMatches ? 'match the hash' : 'CHANGED after the hash was written'}\nSignature  ${signature}${signer}`)

  console.log(`Ledger     repeating the case on ${file.case.network} up to ledger ${file.case.asOfLedger}…`)
  const { differences, changes } = await recheck(await HorizonSource.open(file.case.network, file.case.asOfLedger), file.case)
  console.log(differences.length ? `Ledger     DOES NOT MATCH in ${differences.length} place(s)` : 'Ledger     gives the same case')
  if (differences.length) console.table(differences.slice(0, 20))
  if (changes.length) {
    console.log('Different today from what the case recorded:')
    console.table(changes)
  }
  return hashMatches && signature !== 'invalid' && differences.length === 0
}

const [command, ...rest] = process.argv.slice(2)
const [first, second] = rest.filter((arg) => arg !== '--live')
const live = rest.includes('--live')
try {
  if (command === 'trace' && first) show(await load(first, live))
  else if (command === 'save' && first && second) await save(await load(first, live), second)
  else if (command === 'verify' && first) process.exitCode = (await verify(first)) ? 0 : 1
  else throw new Error(USAGE)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
