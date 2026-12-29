// One private Telegram conversation, one public Stellar Testnet account.
// No seeds, transaction submission, memos or wallet access.
export interface State {
  offset?: number
  address?: string
  cursor?: string
  paused?: boolean
}
export interface Update {
  update_id: number
  message?: { chat: { id: number; type: string }; from?: { id: number; is_bot?: boolean }; text?: string; date?: number }
}
type Payment = { paging_token: string; transaction_hash: string; type: string; from?: string; to?: string }
type Read = (address: string, cursor?: string) => Promise<Payment[]>
const short = (value: string) => value.slice(0, 6) + '…' + value.slice(-5)
const guide = '🔎 Para empezar, escribe /vigilar y después tu dirección pública de Testnet.\n\nEjemplo  /vigilar G…  (56 caracteres)\n🔒 Nunca envíes tu clave secreta.'
export const keyboard = {
  keyboard: [['🔎 Vigilar', '📊 Estado'], ['⏸ Pausar', '▶️ Reanudar'], ['🧪 Prueba', '🗑 Quitar']],
  resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Comando o dirección pública con /vigilar',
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
  const input = m.text.trim()
  if (/^\/(?:vincular|start)\s/i.test(input) || /^\d+$/.test(input)) return
  const [verb, address, extra] = input.split(/\s+/)
  if (input === '/start' || input === '/help') return '🟢 Stroopline  ·  Stellar Testnet\n\nRecibe avisos de pagos en este chat aunque cierres la web.\n\n' + guide
  if (input === '/prueba' || input === '🧪 Prueba') return '✅ Stroopline conectado.\n\n🧪 Prueba privada · Stellar Testnet\nLa conexión funciona. No se movieron fondos.'
  if (input === '/estado' || input === '📊 Estado') return state.address ?
    'Testnet · ' + short(state.address) + (state.paused ? ' · En pausa' : ' · Vigilancia de pagos activa') : '⚪ Sin cuentas vigiladas.\n\n' + guide
  if (input === '/quitar' || input === '🗑 Quitar') {
    delete state.address
    delete state.cursor
    delete state.paused
    return 'Se ha quitado la cuenta de esta vigilancia.'
  }
  if (['/pausar', '/reanudar', '⏸ Pausar', '▶️ Reanudar'].includes(input)) {
    if (!state.address) return guide
    state.paused = input === '/pausar' || input === '⏸ Pausar'
    return state.paused ? 'Avisos en pausa.' : 'Vigilancia reanudada. Revisaré también los pagos durante la pausa.'
  }
  if (verb !== '/vigilar' || !address || extra || !/^G[A-Z2-7]{55}$/.test(address)) return guide
  if (state.address && state.address !== address) return 'Ya vigilas otra cuenta. Usa /quitar antes de cambiarla.'
  if (state.address === address) return 'Esta cuenta ya está registrada. Consulta /estado.'
  try {
    const latest = await read(address)
    if (!latest.length) return 'No encontré pagos de esta cuenta en Testnet. Verifica la dirección y la red.'
    state.cursor = latest[0]!.paging_token
    state.address = address
    state.paused = false
    return '🟢 Vigilando ' + short(address) + ' en Testnet desde ahora. Te avisaré de los nuevos pagos.'
  } catch {
    return 'No pude confirmar la cuenta en Testnet. Comprueba la dirección e inténtalo de nuevo.'
  }
}

export async function monitor(state: State, send: (text: string) => Promise<unknown>, read: Read = payments) {
  if (!state.address || !state.cursor || state.paused) return
  const rows = await read(state.address, state.cursor)
  const fresh = rows.filter(p => BigInt(p.paging_token) > BigInt(state.cursor!))
  if (!fresh.length) return
  const last = fresh.at(-1)!
  const incoming = fresh.filter(p => p.to === state.address).length
  const outgoing = fresh.filter(p => p.from === state.address).length
  await send('🔔 Pagos · Testnet\n' + short(state.address) + '\n' +
    fresh.length + ' operaciones nuevas\n↙ Entradas ' + incoming + '   ↗ Salidas ' + outgoing +
    '\nÚltima operación\nhttps://stellar.expert/explorer/testnet/tx/' + last.transaction_hash)
  state.cursor = last.paging_token
}
