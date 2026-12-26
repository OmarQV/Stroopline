/** A real MCP client talks to the server, with the saved public data instead of the network. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { FixtureSource } from '../../engine/src/index.ts'
import cases from '../../fixtures/cases.json' with { type: 'json' }
import { createServer } from '../src/tools.ts'

const saved = JSON.parse(await readFile(new URL('../../fixtures/mercado-bitcoin.json', import.meta.url), 'utf8'))
const { victim, receiver, since } = cases['mercado-bitcoin'].input
const client = new Client({ name: 'test', version: '1.0.0' })

before(async () => {
  const [ours, theirs] = InMemoryTransport.createLinkedPair()
  await createServer(async () => new FixtureSource(saved)).connect(theirs)
  await client.connect(ours)
})
after(() => client.close())

async function call(name: string, args: Record<string, unknown>): Promise<{ failed: boolean; text: string }> {
  const { isError, content } = await client.callTool({ name, arguments: args })
  const [first] = content as { type: string; text: string }[]
  return { failed: isError === true, text: first!.text }
}
const follow = async () => JSON.parse((await call('trace_theft', { victim, receiver, since })).text)

test('follows a theft and says what to do with each part', async () => {
  const found = await follow()
  assert.equal(found.taken_from, victim)
  assert.ok(found.who_can_act_most_urgent_first.length > 0)
  for (const part of found.who_can_act_most_urgent_first) assert.ok(part.amount && part.what_to_do && part.account)
  for (const asset of found.balance_per_asset) assert.equal(asset.unexplained, '0')
})

test('refuses what it cannot use, and says why', async () => {
  assert.match((await call('trace_theft', { victim: 'me', receiver, since })).text, /victim/)
  assert.match((await call('trace_theft', { victim, receiver, since: 'yesterday' })).text, /since/)
})
