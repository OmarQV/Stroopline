import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { endpoints, openapi, route } from '../../supabase/functions/enterprise/contract.ts'
import { deliver, destination, worker } from '../../supabase/functions/enterprise/worker.ts'

const id = 'abbccdee-0000-4666-8555-abcdef012345'
test('every operation is published under exactly its documented verb and resource', () => {
  const spec = openapi()
  for (const [method, path] of endpoints) {
    const actual = path.replace('{id}', id)
    assert.ok(spec.paths['/' + path]![method.toLowerCase()])
    assert.equal(route(method, actual)?.target, path.includes('{id}') ? id : null)
    assert.equal(route(method, actual + '/other'), undefined)
    assert.equal(route('PATCH', actual), undefined)
  }
  assert.equal(route('GET', 'cases/invalid'), undefined)
  assert.equal(route('POST', 'jobs'), undefined)
})
const secret = 'A'.repeat(40)
const config = (url: string) => (k: string) => (k.startsWith('HOOK_URL_') ? url : secret)
const env = config('https://notify.example.org/received')
const event = { org: id, id, resource: 'record', kind: 'case.created', created_at: '2026-12-29T10:00:00Z' }
test('delivery is limited to configured HTTPS receivers and signed over exact bytes', async () => {
  for (const u of [
    'http://example.org',
    'https://localhost',
    'https://127.0.0.1',
    'https://u:p@example.org',
    'https://api.example.org?token=unsafe',
  ]) {
    assert.equal(destination(id, config(u)), undefined)
  }
  await deliver(event, env, async (url, opts) => {
    assert.equal(url, 'https://notify.example.org/received')
    assert.equal(opts?.redirect, 'error')
    const headers = new Headers(opts?.headers)
    const body = String(opts?.body)
    const signed = headers.get('X-Stroopline-Time') + '.' + body
    assert.equal(
      headers.get('X-Stroopline-Signature'),
      createHmac('sha256', secret).update(signed).digest('hex'),
    )
    assert.deepEqual(Object.keys(JSON.parse(body)), ['id', 'kind', 'resource', 'created_at'])
    assert.equal(headers.get('Idempotency-Key'), event.id)
    return new Response(null, { status: 204 })
  })
  await assert.rejects(deliver(event, env, async () => new Response(null, { status: 500 })))
})
test('unapproved events are never marked delivered and unauthenticated jobs stop', async () => {
  const calls: string[] = []
  assert.equal(await worker(async () => null, env), null)
  const stats = await worker(
    async (op) => {
      calls.push(op)
      return { jobs: [], events: [event] }
    },
    () => undefined,
  )
  assert.deepEqual(calls, ['claim'])
  assert.deepEqual(stats, { processed: 1, failed: 1 })
})
