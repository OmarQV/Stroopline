import { readFileSync, writeFileSync } from 'node:fs'
import {
  buildCase, checkFile, FixtureSource, hashCase, HorizonSource, proposeFreeze, readCaseFile, recheck, writeCaseFile, type Case, type TraceInput,
} from './index.ts'
import { printCase } from './report.ts'

const USAGE = `Usage:
  npm run trace <case>                 show where the money is and who can act
  npm run case:save <case> <file>      write the case to a file
  npm run case:verify <file>           check a file and repeat it from the ledger
  npm run case:propose <file>          write the proposal to freeze by a vote of the validators

Add "-- --live" to trace or save to read the network instead of the saved data.`

const folder = new URL('../../fixtures/', import.meta.url)
const read = (file: string) => JSON.parse(readFileSync(new URL(file, folder), 'utf8'))
const cases: Record<string, { title: string; input: TraceInput }> = read('cases.json')

async function load(name: string, live: boolean): Promise<Case> {
  const chosen = Object.hasOwn(cases, name) ? cases[name] : undefined
  if (!chosen) throw new Error(`Unknown case "${name}". Cases: ${Object.keys(cases).join(', ')}`)
  console.log(`${chosen.title} (${live ? 'live' : 'saved data'})`)
  return buildCase(live ? await HorizonSource.open('mainnet') : new FixtureSource(read(`${name}.json`)), chosen.input)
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
const fromFile = (path: string) => readCaseFile(readFileSync(path, 'utf8')).case
try {
  if (command === 'trace' && first) printCase(await load(first, live))
  else if (command === 'save' && first && second) await save(await load(first, live), second)
  else if (command === 'verify' && first) process.exitCode = (await verify(first)) ? 0 : 1
  else if (command === 'propose' && first) {
    const subject = fromFile(first), proposal = proposeFreeze(subject, await hashCase(subject))
    if (!proposal) throw new Error('There is no account to propose in this case')
    console.log(proposal.document)
  } else throw new Error(USAGE)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
