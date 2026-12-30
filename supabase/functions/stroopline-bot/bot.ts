import { chooseLanguage, languages, messages, type Language } from './language.ts'
// One private Telegram conversation, up to five public Stellar Testnet accounts.
// No seeds, transaction submission, memos or wallet access.
export type Watch = { address: string; cursor: string; paused: boolean }
const capacity = 5
export interface State {
  language?: Language
  watches?: Watch[]
  // Upgrade the old single-account row on its next successful poll.
  offset?: number
  address?: string
  cursor?: string
  paused?: boolean
}
export interface Update {
  update_id: number
  message?: { chat: { id: number; type: string }; from?: { id: number; is_bot?: boolean }; text?: string; date?: number }
}
type Payment = {
  paging_token: string; transaction_hash: string; type: string; from?: string; to?: string
  amount?: string; asset_type?: string; asset_code?: string
}
type Read = (address: string, cursor?: string) => Promise<Payment[]>
const short = (value: string) => value.slice(0, 6) + '…' + value.slice(-5)
function menu(lang: Language) {
  const t = messages[lang]
  return { keyboard: t.keys, resize_keyboard: true, is_persistent: true, input_field_placeholder: t.placeholder }
}
export const keyboard = menu('es')
const englishKeyboard = menu('en')
function accounts(state: State): Watch[] {
  if (!state.watches && state.address && state.cursor) {
    state.watches = [{ address: state.address, cursor: state.cursor, paused: !!state.paused }]
    delete state.address
    delete state.cursor
    delete state.paused
  }
  return state.watches ?? []
}

const controls = [
  ['/pausar', '/pause', 2], ['/reanudar', '/resume', 3], ['/quitar', '/remove', 5],
] as const
const label = (watch: Watch, all: Watch[]) => all.some(other =>
  other.address !== watch.address && short(other.address) === short(watch.address))
  ? watch.address : short(watch.address)

export function replyMarkup(text: string, state: State = {}) {
  if (text === chooseLanguage) return { keyboard: [languages], resize_keyboard: true,
    one_time_keyboard: true, input_field_placeholder: 'Español / English' }
  const t = messages[state.language ?? 'es']
  if (text === t.prompt || text.endsWith(t.retry)) {
    return { force_reply: true, input_field_placeholder: t.address }
  }
  const names = t.keys.flat()
  const action = controls.find(([, , index]) => text === t.pick + names[index])
  if (action) {
    const all = accounts(state)
    return { keyboard: [...all.map(w => [names[action[2]] + ' · ' + label(w, all)]), [t.menu]],
      resize_keyboard: true, one_time_keyboard: true, input_field_placeholder: t.pickHint }
  }
  return state.language === 'en' ? englishKeyboard : keyboard
}

export function config(token: string | undefined, id: string | undefined) {
  if (!token || !/^\d{5,15}:[\w-]{25,100}$/.test(token) || !id || !/^[1-9]\d{0,15}$/.test(id) || !Number.isSafeInteger(Number(id))) {
    throw new Error('Missing or invalid Telegram configuration')
  }
  return { token, id }
}

export function telegram(token: string, request = fetch) {
  return async function call<T>(method: 'getMe' | 'getChat' | 'getWebhookInfo' | 'getUpdates' | 'sendMessage', data: object = {}): Promise<T> {
    // Do not propagate network failures containing the URL (it includes the token).
    let status = 0
    try {
      const response = await request('https://api.telegram.org/bot' + token + '/' + method, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      })
      status = response.status
      if (response.ok) {
        const result = await response.json()
        if (result.ok === true) return result.result as T
      }
    } catch { /* Report only the operation below. */ }
    throw new Error('Telegram unavailable: ' + method + ' ' + status)
  }
}

async function checkBot(api: ReturnType<typeof telegram>) {
  const me = await api<{ username: string; is_bot: boolean }>('getMe')
  if (!me.is_bot || me.username.toLowerCase() !== 'strooplinebot') throw new Error('Wrong bot')
  if ((await api<{ url: string }>('getWebhookInfo')).url) throw new Error('Webhook already active')
}

export async function verify(api: ReturnType<typeof telegram>, id: string) {
  await checkBot(api)
  const chat = await api<{ id: number; type: string }>('getChat', { chat_id: id })
  if (String(chat.id) !== id || chat.type !== 'private') throw new Error('Wrong chat')
}

// Admin-only, on demand. Never return an ID to the caller or save it in a log.
export async function pair(api: ReturnType<typeof telegram>, code: unknown, expected: string) {
  if (typeof code !== 'string' || !/^[0-9]{6,12}$/.test(code)) return 'invalid'
  await checkBot(api)
  const updates = await api<Update[]>('getUpdates', { timeout: 0, limit: 100, allowed_updates: ['message'] })
  const now = Math.floor(Date.now() / 1000)
  const matches = new Set<string>()
  let reason = 'no_updates'
  for (const { message: m } of updates) {
    if (m?.chat.type !== 'private' || m.from?.is_bot || m.from?.id !== m.chat.id || !m.date) continue
    if (reason === 'no_updates') reason = 'no_command'
    const text = m.text?.trim().replace(/^\/(?:vincular|start)(?:@strooplinebot)?\s+/i, '')
    if (text !== code) continue
    if (m.date < now - 900 || m.date > now + 10) { reason = 'expired'; continue }
    matches.add(String(m.chat.id))
  }
  if (matches.size === 0) return reason
  if (matches.size !== 1) return 'no_unique_match'
  const [id] = [...matches]
  await api('sendMessage', { chat_id: id, text: 'Tu TELEGRAM_CHAT_ID para Stroopline es ' + id +
    '. Guárdalo en los secretos de Supabase. No compartas el token de BotFather.', protect_content: true })
  return id === expected ? 'matched' : 'update_secret'
}

export const payments: Read = async (address, cursor) => {
  if (!/^G[A-Z2-7]{55}$/.test(address)) throw new Error('Invalid public address')
  const url = new URL('https://horizon-testnet.stellar.org/accounts/' + address + '/payments')
  url.searchParams.set('order', cursor === undefined ? 'desc' : 'asc')
  url.searchParams.set('limit', cursor === undefined ? '1' : '100')
  if (cursor !== undefined) url.searchParams.set('cursor', cursor)
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error('Testnet unavailable')
  const events = (await response.json())._embedded.records as Payment[]
  if (!Array.isArray(events) || !events.every(p => /^\d+$/.test(p.paging_token) && /^[a-f0-9]{64}$/.test(p.transaction_hash))) {
    throw new Error('Incomplete Testnet response')
  }
  return events
}

export async function command(state: State, update: Update, id: string, read: Read = payments): Promise<string | undefined> {
  const m = update.message
  if (!m?.text || m.chat.type !== 'private' || m.from?.is_bot || String(m.chat.id) !== id || String(m.from?.id) !== id) return
  const input = m.text.trim().replace(/^(\/\w+)@strooplinebot(?=\s|$)/i, '$1')
  if (/^\/(?:vincular|start)\s/i.test(input) || /^\d+$/.test(input)) return
  if (['/start', '/idioma', '/language', '🌐 Idioma', '🌐 Language'].includes(input)) return chooseLanguage
  const selection = [languages[0], 'Español', '/es'].includes(input) ? 'es' :
    [languages[1], 'English', '/en'].includes(input) ? 'en' : undefined
  if (selection) state.language = selection
  const t = messages[state.language ?? 'es']
  const keys = t.keys.flat()
  const [verb, arg, extra] = input.split(/\s+/)
  const all = accounts(state)
  if (selection || input === '/help' || input === '/ayuda') return '🟢 Stroopline · Stellar Testnet\n\n' + t.welcome + '\n\n' + t.guide
  if (['/cancelar','/cancel', t.menu].includes(input)) return t.cancel
  if (input === keys[0] || /^\/(?:vigilar|watch)$/i.test(input)) return all.length >= capacity ? t.full : t.prompt
  if (input === '/prueba' || input === '/test' || input === keys[4]) return t.test
  if (input === '/estado' || input === '/status' || input === keys[1]) return all.length ?
    '📊 Stellar Testnet · ' + all.length + '/' + capacity + '\n\n' +
    all.map(w => (w.paused ? t.paused : t.active) + ' · ' + label(w, all)).join('\n') : t.empty + '\n\n' + t.guide
  for (const [cmd, alias, index] of controls) {
    const name = keys[index]!
    if (input !== cmd && input !== alias && input !== name && !input.startsWith(name + ' · ')) continue
    if (!all.length) return t.guide
    const selected = input.startsWith(name + ' · ')
    if (!selected && all.length > 1) return t.pick + name
    const watch = selected ? all.find(w => input === name + ' · ' + label(w, all)) : all[0]
    if (!watch) return t.changed
    const account = label(watch, all)
    if (cmd === '/quitar') {
      state.watches = all.filter(w => w !== watch)
      if (!state.watches.length) delete state.watches
      return t.removed + ' · ' + account
    }
    watch.paused = cmd === '/pausar'
    return account + ' · ' + (watch.paused ? t.pause : t.resume)
  }
  const address = /^\/(?:vigilar|watch)$/i.test(verb!) ? arg : input
  if (!address || extra || !/^G[A-Z2-7]{55}$/.test(address)) {
    return /^(?:\/(?:vigilar|watch)|[GS])/i.test(input) ? t.retry : t.guide
  }
  if (all.some(w => w.address === address)) return t.duplicate
  if (all.length >= capacity) return t.full
  try {
    const latest = await read(address)
    if (!latest.length) return t.inactive + '\n\n' + t.retry
    const added = { address, cursor: latest[0]!.paging_token, paused: false }
    state.watches = [...all, added]
    return t.added + ' · Stellar Testnet\n' + label(added, state.watches) + '\n\n' + t.detail
  } catch {
    return t.error + '\n\n' + t.retry
  }
}

export async function monitor(state: State, send: (text: string) => Promise<unknown>, read: Read = payments,
  checkpoint: () => Promise<void> = async () => {}) {
  const all = accounts(state)
  const active = all.filter(w => !w.paused)
  const results = await Promise.allSettled(active.map(w => read(w.address, w.cursor)))
  let failed = false
  for (const [i, result] of results.entries()) {
    if (result.status === 'rejected') { failed = true; continue }
    const watch = active[i]!
    const next = notice(watch, result.value, label(watch, all), state.language ?? 'es')
    if (!next) continue
    try {
      await send(next.text)
    } catch {
      failed = true
      continue
    }
    watch.cursor = next.cursor
    await checkpoint()
  }
  if (failed) throw new Error('Some Testnet watches could not be processed')
}

function notice(state: Watch, rows: Payment[], account: string, language: Language) {
  const t = messages[language]
  const fresh = rows.filter(p => BigInt(p.paging_token) > BigInt(state.cursor))
  if (!fresh.length) return
  const last = fresh.at(-1)!
  const incoming = fresh.filter(p => p.to === state.address).length
  const outgoing = fresh.filter(p => p.from === state.address).length
  const asset = last.asset_type === 'native' ? 'XLM' :
    last.asset_type?.startsWith('credit_') && /^[A-Za-z0-9]{1,12}$/.test(last.asset_code ?? '') ? last.asset_code : undefined
  const amount = last.amount && /^\d+(?:\.\d{1,7})?$/.test(last.amount) && asset
    ? last.amount.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') + ' ' + asset : undefined
  const summary = fresh.length === 1 && last.type === 'payment' && incoming + outgoing === 1 && amount
    ? (incoming ? t.received : t.sent) + ' · ' + amount
    : fresh.length === 1 ? t.movement :
      '🔔 ' + fresh.length + ' ' + t.count + '\n↙ ' + t.incoming + ' ' + incoming + '   ↗ ' + t.outgoing + ' ' + outgoing
  const text = summary + '\nStellar Testnet · ' + account +
    '\n\n' + (fresh.length === 1 ? t.view : t.last) +
    '\nhttps://stellar.expert/explorer/testnet/tx/' + last.transaction_hash
  return { text, cursor: last.paging_token }
}
