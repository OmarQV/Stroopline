import assert from 'node:assert/strict'
import { test } from 'node:test'
import { command, config, keyboard, monitor, pair, replyMarkup, telegram, verify, type Update, type State } from '../../supabase/functions/stroopline-bot/bot.ts'

const id = '12345'
const address = 'G' + 'A'.repeat(55)
const message = (text: string, from = 12345, chat = 12345, type = 'private'): Update =>
  ({ update_id: 1, message: { chat: { id: chat, type }, from: { id: from }, text } })
const payment = (n: number) => ({ paging_token: String(n), transaction_hash: 'a'.repeat(64), type: 'payment', to: address })
const read = async () => [payment(81)]

test('Vigilar asks for a public address with native ForceReply, then accepts a paste without a command', async () => {
  const state: State = {}
  for (const input of ['🔎 Vigilar', '/vigilar', '/vigilar@StrooplineBot', 'G123', '/vigilar ' + address + ' extra']) {
    const answer = await command(state, message(input), id, async () => assert.fail())
    assert.deepEqual(replyMarkup(answer!), { force_reply: true, input_field_placeholder: 'Pega aquí tu dirección pública G…' })
    assert.match(replyMarkup(answer!).input_field_placeholder, /Pega/)
  }
  assert.deepEqual(state, {})
  assert.equal(replyMarkup((await command(state, message('/cancelar'), id))!), keyboard)
  const answer = await command(state, message('  ' + address + '\n'), id, read)
  assert.equal(replyMarkup(answer!), keyboard)
  assert.deepEqual(state, { address, cursor: '81', paused: false })
  for (const input of ['🔎 Vigilar', address, 'G' + 'B'.repeat(55)]) {
    await command(state, message(input), id, async () => assert.fail())
    assert.equal(state.cursor, '81')
    assert.equal(state.address, address)
  }
})

test('pasting a secret, unknown account or empty history leaves no watch', async () => {
  const state: State = {}
  const secret = 'S' + 'A'.repeat(55)
  const error = await command(state, message(secret), id, async () => assert.fail())
  assert.ok(!error!.includes(secret))
  for (const lookup of [async () => [], async () => { throw new Error('offline') }]) {
    assert.ok('force_reply' in replyMarkup((await command(state, message(address), id, lookup))!))
  }
  assert.deepEqual(state, {})
})

test('payment alert shows direction, exact amount and Testnet explorer link', async () => {
  for (const incoming of [true, false]) {
    const state = { address, cursor: '81' }
    const row = { ...payment(82), amount: incoming ? '0.0100000' : '900.0000000',
      asset_type: incoming ? 'native' : 'credit_alphanum12', asset_code: 'TESTUSD',
      from: incoming ? 'other' : address, to: incoming ? address : 'other' }
    let text = ''
    await monitor(state, async msg => { text = msg }, async () => [row])
    assert.ok(text.includes(incoming ? 'Pago recibido · 0.01 XLM' : 'Pago enviado · 900 TESTUSD'))
    assert.ok(text.endsWith('https://stellar.expert/explorer/testnet/tx/' + row.transaction_hash))
    assert.equal(state.cursor, '82')
  }
})

test('Telegram rejects wrong chat, wrong user, groups and malformed credentials', async () => {
  for (const update of [message('/estado', 1), message('/estado', 12345, 2), message('/estado', 12345, 12345, 'group')]) {
    assert.equal(await command({}, update, id), undefined)
  }
  assert.throws(() => config(undefined, id))
  assert.throws(() => config('123456:' + 'a'.repeat(35), '-41'))
  assert.match((await command({}, message('/start'), id))!, /Testnet/)
})

test('Telegram does not echo secrets, inspect private keys or overwrite an active watch', async () => {
  const state: State = {}
  const secret = 'S' + 'A'.repeat(55)
  const result = await command(state, message('/vigilar ' + secret), id, async () => assert.fail())
  assert.ok(!result!.includes(secret))
  assert.deepEqual(state, {})
  await command(state, message('/vigilar ' + address), id, read)
  assert.equal(state.cursor, '81')
  await command(state, message('/vigilar G' + 'B'.repeat(55)), id, read)
  assert.equal(state.address, address)
})

test('Telegram pauses and resumes, ignores old payments, and checkpoints only after delivery', async () => {
  const state: State = { address, cursor: '81' }
  await command(state, message('⏸ Pausar'), id)
  await monitor(state, async () => assert.fail(), async () => assert.fail())
  await command(state, message('/reanudar'), id)
  const rows = async () => [payment(81), payment(82)]
  await assert.rejects(monitor(state, async () => { throw new Error('offline') }, rows))
  assert.equal(state.cursor, '81')
  const sent: string[] = []
  await monitor(state, async text => sent.push(text), rows)
  await monitor(state, async text => sent.push(text), rows)
  assert.equal(sent.length, 1)
  assert.ok(!sent[0]!.includes(address))
  assert.equal(state.cursor, '82')
  await command(state, message('/quitar'), id)
  assert.deepEqual(state, {})
})

test('Telegram check is read-only, validates identity, leaves other webhooks untouched and hides credentials', async () => {
  const token = '123456:' + 'x'.repeat(35)
  const methods: string[] = []
  const api = telegram(token, async url => {
    const method = String(url).split('/').at(-1)!
    methods.push(method)
    return Response.json({ ok: true, result: method === 'getMe' ? { is_bot: true, username: 'StrooplineBot' } :
      method === 'getChat' ? { id: Number(id), type: 'private' } : { url: '' } })
  })
  await verify(api, id)
  assert.deepEqual(methods, ['getMe', 'getWebhookInfo', 'getChat'])
  await assert.rejects(verify(api, '9'), /Wrong chat/)
  await assert.rejects(verify(telegram(token, async () => { throw new Error(token) }), id),
    error => error instanceof Error && !error.message.includes(token))
})

test('only a unique recent private pairing request can receive its own ID', async () => {
  const now = Math.floor(Date.now() / 1000)
  const update = (id: number, date: number, type = 'private') => ({
    message: { text: '/vincular 123456', chat: { id, type }, from: { id }, date },
  })
  const updates = [update(14, now - 3600), update(15, now, 'group')]
  const recipients: string[] = []
  const api = telegram('fake', async (url, init) => {
    if (String(url).endsWith('/sendMessage')) recipients.push(JSON.parse(String(init!.body)).chat_id)
    const result = String(url).endsWith('/getUpdates') ? updates : { username: 'StrooplineBot', is_bot: true, url: '' }
    return Response.json({ ok: true, result })
  })
  assert.equal(await pair(api, '123456', id), 'expired')
  updates.push(update(16, now))
  updates[2]!.message.text = '/start 123456'
  assert.equal(await pair(api, '123456', id), 'update_secret')
  updates.push(update(17, now))
  updates[3]!.message.text = '123456'
  assert.equal(await pair(api, '123456', id), 'no_unique_match')
  assert.deepEqual(recipients, ['16'])
})
