import {
  buildCase,
  TraceError,
  canonicalJson,
  checkFile,
  hashCase,
  HorizonSource,
  paymentsBack,
  readCaseFile,
  recovery,
  theftIn,
  toHex,
  type CaseFile,
  type Receipt,
} from '../../../engine/src/index.ts'
import { payments } from '../stroopline-bot/bot.ts'
import { openapi, route } from './contract.ts'
import { destination, worker } from './worker.ts'

const runtime = (
  globalThis as unknown as {
    Deno: {
      env: { get: (k: string) => string | undefined }
      serve: (f: (req: Request) => Promise<Response>) => void
    }
  }
).Deno
const env = (k: string) => runtime.env.get(k)
const url = env('SUPABASE_URL')!
const key: string =
  JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY')
const sha = async (s: string) =>
  toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
class Reject extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
const fail = (s: number, msg: string): never => {
  throw new Reject(s, msg)
}

async function rpc(name: string, data: object) {
  const headers = new Headers({ apikey: key, 'Content-Type': 'application/json' })
  if (!key.startsWith('sb_secret_')) headers.set('Authorization', 'Bearer ' + key)
  const response = await fetch(url + '/rest/v1/rpc/sl_' + name, {
    method: 'POST',
    headers,
    redirect: 'error',
    body: canonicalJson(data),
    signal: AbortSignal.timeout(6500),
  })
  if (!response.ok) throw new Error('storage')
  const result = await response.json()
  if (result?.error)
    fail(
      result.error,
      (
        { 401: 'unauthorized', 403: 'forbidden', 409: 'duplicate_or_limit', 429: 'quota' } as Record<
          number,
          string
        >
      )[result.error] || 'request_failed',
    )
  return result
}
async function authenticate(req: Request) {
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S{1,4096})$/)?.[1] || ''
  if (/^sl_[a-f0-9]{64}$/.test(token)) return { uid: null, fingerprint: await sha(token) }
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return fail(401, 'unauthorized')
  const response = await fetch(url + '/auth/v1/user', {
    headers: { apikey: key, Authorization: 'Bearer ' + token },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) return fail(401, 'unauthorized')
  const user = await response.json()
  if (!user.id || !user.email_confirmed_at || user.is_anonymous) return fail(403, 'unconfirmed')
  return { uid: user.id, fingerprint: null }
}

async function body(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json') || !req.body)
    return fail(400, 'json_required')
  const reader = req.body.getReader(),
    decoder = new TextDecoder()
  let text = '',
    size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 400000) {
      await reader.cancel()
      return fail(413, 'too_large')
    }
    text += decoder.decode(value, { stream: true })
  }
  try {
    const parsed = JSON.parse(text + decoder.decode())
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  } catch {
    /* generic error, never echo evidence */
  }
  return fail(400, 'invalid_json')
}
function evidence(value: unknown): CaseFile {
  try {
    return readCaseFile(JSON.stringify(value))
  } catch {
    return fail(422, 'invalid_case_file')
  }
}
async function handle(req: Request, path: string) {
  if (req.method === 'GET' && path === 'openapi.json') return openapi()
  if (req.method === 'POST' && path === 'jobs') {
    const secret = req.headers.get('x-stroopline-worker') || ''
    if (!/^[a-f0-9]{64}$/.test(secret)) return fail(401, 'unauthorized')
    const outcome = await worker(
      (op, job = null, value = null) => rpc('work', { secret, op, job, value }),
      env,
    )
    return outcome ?? fail(401, 'unauthorized')
  }
  const match = route(req.method, path)
  if (!match) return fail(404, 'unknown_endpoint')
  const { action, target } = match
  const identity = await authenticate(req)
  const access = await rpc('access', { ...identity, action, target })
  const tenant = access.org
  async function data(operation = action, payload: unknown = {}, id = target) {
    return (await rpc('data', { tenant, action: operation, target: id, payload })) ?? fail(404, 'not_found')
  }
  const input = req.method === 'POST' ? await body(req) : {}
  const tx = () =>
    typeof input.transaction === 'string' && /^[a-f0-9]{64}$/.test(input.transaction)
      ? input.transaction
      : fail(422, 'invalid_transaction')
  switch (action) {
    case 'GET usage':
      return access
    case 'POST keys': {
      if (
        !['analyst', 'viewer'].includes(input.role) ||
        typeof input.label !== 'string' ||
        !/^[-\w .]{1,48}$/.test(input.label) ||
        !input.label.trim()
      )
        return fail(422, 'invalid_key_options')
      const token = 'sl_' + toHex(crypto.getRandomValues(new Uint8Array(32)))
      const issued = await data(action, { digest: await sha(token), label: input.label, role: input.role })
      return { ...issued, token }
    }
    case 'POST trace': {
      const hash = tx()
      if (!['testnet', 'mainnet'].includes(input.network)) return fail(422, 'invalid_network')
      const source = await HorizonSource.open(input.network)
      let start
      try {
        start = await theftIn(source, [hash])
      } catch (e) {
        if (e instanceof TraceError) return fail(422, 'no_single_trace')
        throw e
      }
      const subject = await buildCase(source, start).catch((e) => {
        if (e instanceof TraceError) return fail(422, 'cannot_follow')
        const detail = String(e)
        if (detail.includes('validators')) return fail(503, 'freeze_list_unavailable')
        if (detail.includes('stellar.expert')) return fail(503, 'directory_unavailable')
        if (detail.includes('horizon-') || detail.includes('horizon.'))
          return fail(503, 'history_unavailable')
        if (detail.includes('Buffer')) return fail(503, 'sdk_buffer')
        if (detail.includes('not a function')) return fail(503, 'sdk_runtime')
        return fail(503, 'engine_unavailable')
      })
      return { file: { case: subject, hash: await hashCase(subject), signature: null } }
    }
    case 'POST verify':
    case 'POST cases': {
      const file = evidence(input.file),
        check = await checkFile(file)
      if (action === 'POST verify') return check
      if (!check.hashMatches || check.signature === 'invalid') return fail(422, 'invalid_evidence')
      if (new TextEncoder().encode(canonicalJson(file)).length > 320000) return fail(413, 'too_large')
      return data(action, file)
    }
    case 'POST tickets': {
      if (typeof input.id !== 'string' || !route('GET', 'cases/' + input.id))
        return fail(422, 'invalid_case_id')
      const { file } = await data('GET case', {}, input.id)
      const title = 'Review Stellar ' + file.case.network + ' · ' + file.hash.slice(0, 12)
      const description = 'Private review requested. Verify the original evidence before taking action.'
      return {
        title,
        description,
        draft: true,
        linear: 'https://linear.new?' + new URLSearchParams({ title, description }),
      }
    }
    case 'GET timeline':
    case 'GET reports':
    case 'POST recovery':
    case 'GET recovery': {
      const record = await data('GET case')
      if (action === 'GET reports') return record.file
      const subject = evidence(record.file).case
      if (action === 'GET timeline')
        return subject.movements.toSorted((a, b) =>
          a.order[0] < b.order[0] ? -1 : a.order[0] > b.order[0] ? 1 : a.order[1] - b.order[1],
        )
      if (action === 'POST recovery') {
        const hash = tx(),
          source = await HorizonSource.open(subject.network)
        const rows = paymentsBack(subject, hash, await source.transaction(hash))
        if (!rows.length) return fail(422, 'no_matching_payment')
        await data(action, rows)
        record.receipts = (await data('GET case')).receipts
      }
      const receipts: Receipt[] = record.receipts.map((r: Receipt) => ({ ...r, amount: BigInt(r.amount) }))
      return { unit: 'stroops', balances: recovery(subject, receipts), receipts }
    }
    case 'POST watch': {
      if (typeof input.address !== 'string' || !/^G[A-Z2-7]{55}$/.test(input.address))
        return fail(422, 'invalid_address')
      const latest = (await payments(input.address))[0]
      if (!latest) return fail(422, 'no_payments')
      return data(action, { address: input.address, cursor: latest.paging_token })
    }
    case 'GET webhooks':
      return { ...(await data()), configured: !!destination(tenant, env) }
    case 'POST webhooks':
      if (typeof input.enabled !== 'boolean' || Object.keys(input).length !== 1)
        return fail(422, 'expected_enabled_only')
      if (input.enabled && !destination(tenant, env)) return fail(409, 'destination_not_approved')
      return data(action, { enabled: input.enabled })
    default:
      return data()
  }
}
runtime.serve(async (req) => {
  const origin = req.headers.get('origin') || ''
  const allowed =
    origin === 'https://stroopline.vercel.app' || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  })
  if (allowed) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Headers', 'authorization,content-type')
    headers.set('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS')
  }
  if (req.method === 'OPTIONS') return new Response(null, { headers, status: allowed ? 204 : 403 })
  try {
    const path = new URL(req.url).pathname.match(/^\/enterprise\/v1\/(.+)$/)?.[1] || ''
    const output = await handle(req, path)
    if (path.startsWith('reports/'))
      headers.set('Content-Disposition', 'attachment; filename="stroopline.case.json"')
    return new Response(canonicalJson(output), { headers })
  } catch (e) {
    const status = e instanceof Reject ? e.status : 503
    if (status === 429) headers.set('Retry-After', '60')
    return new Response(JSON.stringify({ error: e instanceof Reject ? e.message : 'upstream_unavailable' }), {
      status,
      headers,
    })
  }
})
