import { command, config, replyMarkup, monitor, pair, telegram, verify, type State, type Update } from './bot.ts'

type Runtime = { env: { get: (key: string) => string | undefined }; serve: (handler: (req: Request) => Promise<Response>) => void }
const runtime = (globalThis as unknown as { Deno: Runtime }).Deno
const env = (name: string) => runtime.env.get(name)
type Row = { trigger_key: string; state: State; lease: string | null; busy_until: string }

// The scheduler authenticates with a random per-project key. Database access
// stays in the function. No browser or Telegram user can select this table.
async function database(filter = '', update?: object): Promise<Row | undefined> {
  const key = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY')
  if (!key) throw new Error('Storage unavailable')
  const url = env('SUPABASE_URL') + '/rest/v1/stroopline_monitor?id=eq.1' + filter
  const headers = new Headers({ apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation' })
  if (!key.startsWith('sb_secret_')) headers.set('Authorization', 'Bearer ' + key)
  const result = await fetch(url, {
    method: update ? 'PATCH' : 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(4500),
    body: update ? JSON.stringify(update) : undefined,
  })
  if (!result.ok) throw new Error('Storage unavailable')
  return (await result.json())[0]
}

const reply = (status: number, result: string) => Response.json({ result }, { status })
runtime.serve(async request => {
  const token = request.headers.get('x-stroopline-trigger')
  if (request.method !== 'POST' || !token || !/^[a-f0-9]{64}$/.test(token)) return reply(401, 'unauthorized')
  let lease: string | undefined
  let stage = 'storage'
  try {
    const row = await database()
    if (!row || row.trigger_key !== token) return reply(401, 'unauthorized')
    stage = 'settings'
    const settings = config(env('TELEGRAM_BOT_TOKEN'), env('TELEGRAM_CHAT_ID'))
    const api = telegram(settings.token)
    const path = new URL(request.url).pathname
    if (path.endsWith('/pair')) {
      stage = 'telegram'
      return reply(200, await pair(api, (await request.json()).code, settings.id))
    }
    if (path.endsWith('/check')) {
      stage = 'telegram'
      await verify(api, settings.id)
      return reply(200, 'ready')
    }

    stage = 'storage'
    const worker = crypto.randomUUID()
    const acquired = await database('&busy_until=lt.' + encodeURIComponent(new Date().toISOString()), {
      lease: worker, busy_until: new Date(Date.now() + 90000).toISOString(),
    })
    if (!acquired) return reply(202, 'busy')
    lease = worker
    const state = acquired.state
    const save = async () => {
      if (!await database('&lease=eq.' + worker, { state, last_ok: new Date().toISOString() })) throw new Error('Lease expired')
    }
    const send = (text: string, interactive = true) => api('sendMessage', {
      chat_id: settings.id, text, reply_markup: interactive ? replyMarkup(text, state) : undefined, link_preview_options: { is_disabled: true },
    })
    stage = 'telegram'
    await verify(api, settings.id)
    const updates = await api<Update[]>('getUpdates', {
      offset: state.offset, limit: 20, timeout: 0, allowed_updates: ['message'],
    })
    const started = Date.now()
    for (const update of updates) {
      if (Date.now() - started > 18000) break
      if (state.offset !== undefined && update.update_id < state.offset) continue
      const answer = await command(state, update, settings.id)
      if (answer) await send(answer)
      state.offset = update.update_id + 1
      if (answer) await save()
    }
    if (updates.length) await save()
    stage = 'payments'
    await monitor(state, text => send(text, false), undefined, save)
    await save()
    return reply(200, 'ok')
  } catch (error) {
    if (error instanceof Error && /^(Wrong bot|Wrong chat|Webhook already active|Telegram unavailable: [a-zA-Z]+ [0-9]{1,3})$/.test(error.message)) {
      return reply(503, error.message)
    }
    return reply(503, stage)
  } finally {
    if (lease) await database('&lease=eq.' + lease, { lease: null, busy_until: 'epoch' }).catch(() => {})
  }
})
