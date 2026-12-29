import { payments } from '../stroopline-bot/bot.ts'

type Env = (name: string) => string | undefined
type Event = { id: string; org: string; kind: string; resource: string; created_at: string }
type Batch = { jobs: { id: string; address: string; cursor: string }[]; events: Event[] }
type Queue = (op: string, job?: string | null, value?: string | null) => Promise<Batch | null>
export function destination(org: string, env: Env) {
  const key = org.replaceAll('-', '_').toUpperCase()
  const url = env('HOOK_URL_' + key),
    secret = env('HOOK_SECRET_' + key)
  if (!url || !secret || secret.length < 32) return
  try {
    const parsed = new URL(url)
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port &&
      !parsed.search &&
      !parsed.hash &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/.test(parsed.hostname) &&
      !/[.](?:internal|local|localhost)$/.test(parsed.hostname)
    )
      return { url, secret }
  } catch {
    /* fail closed */
  }
}
export async function deliver(event: Event, env: Env, send = fetch) {
  const dest = destination(event.org, env)
  if (!dest) throw new Error('No approved destination')
  const { id, kind, resource, created_at } = event
  const body = JSON.stringify({ id, kind, resource, created_at }),
    time = String(Math.floor(Date.now() / 1000))
  const bytes = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    bytes.encode(dest.secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign('HMAC', key, bytes.encode(time + '.' + body))
  const signature = Array.from(new Uint8Array(mac), (x) => x.toString(16).padStart(2, '0')).join('')
  const res = await send(dest.url, {
    method: 'POST',
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: {
      'Content-Type': 'application/json',
      'X-Stroopline-Time': time,
      'X-Stroopline-Signature': signature,
      'Idempotency-Key': id,
    },
  })
  await res.body?.cancel()
  if (!res.ok) throw new Error('Delivery failed')
}
export async function worker(queue: Queue, env: Env) {
  const batch = await queue('claim')
  if (!batch) return null
  const outcomes = await Promise.allSettled([
    ...batch.jobs.map(async (j) => {
      const last = (await payments(j.address, j.cursor)).at(-1)
      if (last) await queue('advance', j.id, last.paging_token)
    }),
    ...batch.events.map(async (e) => {
      await deliver(e, env)
      await queue('sent', e.id)
    }),
  ])
  return { processed: outcomes.length, failed: outcomes.filter((r) => r.status === 'rejected').length }
}
