import { readFileSync, writeFileSync } from 'node:fs'
import {
  buildCase, checkFile, FixtureSource, hashCase, hashesIn, HorizonSource, proposeFreeze, readCaseFile, recheck, theftIn, watchCase, writeCaseFile,
  type Case, type TraceInput,
} from './index.ts'
import { printCase } from './report.ts'
import { newsLine } from '../../web/src/words.ts'

const usage = () => `Usage:
  npm run trace <theft>                show where the money is and who can act
  npm run case:save <theft> <file>     write the case to a file
  npm run case:verify <file>           check a file and repeat it from the ledger
  npm run case:propose <file>          write the proposal to freeze by a vote of the validators
  npm run watch <file>                 wait for the money of a case to move

A theft is one or more transactions of mainnet, or a saved case: ${Object.keys(cases).join(', ')}.
Add "-- --live" to read the network instead of the saved data of that case.`

const folder = new URL('../../fixtures/', import.meta.url)
const read = (file: string) => JSON.parse(readFileSync(new URL(file, folder), 'utf8'))
const cases: Record<string, { title: string; input: TraceInput }> = read('cases.json')

async function load(name: string, live: boolean): Promise<Case> {
  const hashes = hashesIn(name)
  if (hashes.length) {
    const source = await HorizonSource.open('mainnet')
    return buildCase(source, await theftIn(source, hashes))
  }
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

const EVERY = 20_000

async function watch(subject: Case): Promise<never> {
  const accounts = new Set(subject.holdings.filter(({ held }) => held > 0n).map(({ account }) => account)).size
  if (accounts === 0) throw new Error('No account of this case holds reported money')
  console.log(`Watching ${accounts} account(s) since ledger ${subject.asOfLedger}. Press Ctrl+C to stop.`)
  for (const look = watchCase(subject); ; await new Promise((resolve) => setTimeout(resolve, EVERY))) {
    const time = new Date().toISOString().slice(11, 19)
    try {
      const news = await look()
      console.log(news.length ? news.map(newsLine).join('\n') : `${time} nothing new`)
    } catch (error) {
      console.log(`${time} could not look, trying again: ${error instanceof Error ? error.message : error}`)
    }
  }
}

const [command, ...rest] = process.argv.slice(2)
const names = rest.filter((arg) => arg !== '--live'), last = names.at(-1)
const live = rest.includes('--live')
const fromFile = async (path: string) => {
  const file = readCaseFile(readFileSync(path, 'utf8'))
  const check = await checkFile(file)
  if (!check.hashMatches || check.signature === 'invalid') throw new Error('Case integrity or signature check failed')
  return file.case
}
try {
  if (command === 'trace' && last) printCase(await load(names.join(' '), live))
  else if (command === 'save' && last && names.length > 1) await save(await load(names.slice(0, -1).join(' '), live), last)
  else if (command === 'verify' && last) process.exitCode = (await verify(last)) ? 0 : 1
  else if (command === 'propose' && last) {
    const subject = await fromFile(last), proposal = proposeFreeze(subject, await hashCase(subject))
    if (!proposal) throw new Error('No eligible account. Check issuer powers, amounts and creation history. Trace legacy cases again.')
    console.log(proposal.document)
  } else if (command === 'watch' && last) await watch(await fromFile(last))
  else throw new Error(usage())
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
