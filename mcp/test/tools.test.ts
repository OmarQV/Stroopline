/** A real MCP client talks to the server, with the saved public data instead of the network. */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { FixtureSource } from '../../engine/src/index.ts'
import cases from '../../fixtures/cases.json' with { type: 'json' }
import { createServer } from '../src/tools.ts'

const saved = JSON.parse(await readFile(new URL('../../fixtures/mercado-bitcoin.json', import.meta.url), 'utf8'))
const { victims, receiver, since } = cases['mercado-bitcoin'].input
const client = new Client({ name: 'test', version: '1.0.0' })
let folder: string

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'stroopline-'))
  const [ours, theirs] = InMemoryTransport.createLinkedPair()
  await createServer(async () => new FixtureSource(saved)).connect(theirs)
  await client.connect(ours)
})
after(async () => {
  await client.close()
  await rm(folder, { recursive: true })
})

async function call(name: string, args: Record<string, unknown>): Promise<{ failed: boolean; text: string }> {
  const { isError, content } = await client.callTool({ name, arguments: args })
  const [first] = content as { type: string; text: string }[]
  return { failed: isError === true, text: first!.text }
}
const follow = async () => JSON.parse((await call('trace_theft', { victims, receiver, since })).text)

test('only the tool that writes a file says that it changes something', async () => {
  const { tools } = await client.listTools()
  assert.deepEqual(tools.filter(({ annotations }) => !annotations?.readOnlyHint).map(({ name }) => name), ['save_case'])
})

test('follows a theft and says what to do with each part', async () => {
  const found = await follow()
  assert.deepEqual(found.taken_from, victims)
  assert.ok(found.who_can_act_most_urgent_first.length > 0)
  for (const part of found.who_can_act_most_urgent_first) assert.ok(part.amount && part.what_to_do && part.account)
  for (const asset of found.balance_per_asset) assert.equal(asset.unexplained, '0')
})

test('starts from a transaction, drafts the vote and sees nothing new in saved data', async () => {
  const theft = '869b6976c19eb51e41d266aa4b5945ad1a63719c8a4dc70e19e41181be898238'
  const found = JSON.parse((await call('trace_theft', { transactions: [theft] })).text)
  assert.deepEqual([found.taken_from, found.first_received_by], [victims, receiver])
  assert.ok((await call('propose_freeze', { sha256: found.sha256 })).text.includes(cases['mercado-bitcoin'].voted.entry))
  assert.match((await call('check_news', { sha256: found.sha256 })).text, /^No new movements/)
})

test('saves a case that can be checked, and never replaces a file', async () => {
  const { sha256 } = await follow(), path = join(folder, 'case.json')
  assert.equal((await call('save_case', { sha256, path })).failed, false)
  const written = await readFile(path, 'utf8')
  assert.equal((await call('save_case', { sha256, path })).failed, true)
  assert.equal(await readFile(path, 'utf8'), written)

  const good = JSON.parse((await call('check_case', { path })).text)
  assert.deepEqual([good.changed_after_it_was_written, good.signature, good.ledger_gives_the_same_case], [false, 'nobody signed it', true])
})

test('notices a case whose amounts were changed', async () => {
  const { sha256 } = await follow(), path = join(folder, 'original.json'), changed = join(folder, 'changed.json')
  await call('save_case', { sha256, path })
  const file = JSON.parse(await readFile(path, 'utf8'))
  file.case.balances[0].received = '1'
  await writeFile(changed, JSON.stringify(file))
  const bad = JSON.parse((await call('check_case', { path: changed })).text)
  assert.deepEqual([bad.changed_after_it_was_written, bad.ledger_gives_the_same_case], [true, false])
  assert.ok(bad.first_differences.length > 0)
})

test('refuses what it cannot use, and says why', async () => {
  assert.match((await call('trace_theft', { victims: ['me'], receiver, since })).text, /victims/)
  assert.match((await call('trace_theft', { victims, since })).text, /Give the transactions/)
  assert.match((await call('trace_theft', { victims, receiver, since: 'yesterday' })).text, /since/)
  assert.match((await call('save_case', { sha256: 'a'.repeat(64), path: join(folder, 'x.json') })).text, /Run trace_theft first/)
  assert.match((await call('save_case', { sha256: 'a'.repeat(64), path: 'x.json' })).text, /full path/)
  await writeFile(join(folder, 'junk.json'), '{"password":"hunter2"}')
  const junk = await call('check_case', { path: join(folder, 'junk.json') })
  assert.equal(junk.failed, true)
  assert.doesNotMatch(junk.text, /hunter2/)
})
