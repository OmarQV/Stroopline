// Operator-only smoke test. Run from repo root with the authenticated Supabase CLI.
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { base } from '../supabase/functions/enterprise/contract.ts'

const url = new URL(base)
const ref = url.hostname.split('.')[0]!
if (process.argv[2] !== ref) throw new Error('Supply the exact project ref to opt into hosted tests')
function sql(text: string) {
  // Only generated IDs, digests and fixed SQL are passed to the CLI. No plaintext tokens.
  const args = ['--yes', 'supabase@3.8.0', 'db', 'query', '--yes', '--remote=' + ref, text]
  const stdout =
    process.platform === 'win32'
      ? execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            'npx.cmd --yes supabase@3.8.0 db query --yes --remote=' +
              ref +
              ' "' +
              text +
              '"; exit $LASTEXITCODE',
          ],
          { encoding: 'utf8' },
        )
      : execFileSync('npx', args, { encoding: 'utf8' })
  return JSON.parse(stdout.slice(stdout.indexOf('{'))).rows
}
const a = randomUUID(),
  b = randomUUID()
const tokens = Array.from({ length: 3 }, () => 'sl_' + randomBytes(32).toString('hex'))
const [first, other, reader] = tokens as [string, string, string]
const records = tokens
  .map(
    (t, i) =>
      "('" +
      (i === 1 ? b : a) +
      "','" +
      createHash('sha256').update(t).digest('hex') +
      "','" +
      (i === 2 ? 'viewer' : 'analyst') +
      "','QA',now()+interval '10 minutes')",
  )
  .join(',')
const fixture = JSON.parse(readFileSync('web/public/lab.recovery.json', 'utf8'))
const file = fixture.original
async function request(
  token: string,
  path: string,
  status = 200,
  body?: object,
  method = body ? 'POST' : 'GET',
) {
  const r = await fetch(base + '/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(100000),
  })
  const value = await r.json()
  console.log(method, path.split('/')[0], r.status, value.error || '')
  assert.equal(r.status, status)
  return value
}
try {
  sql(
    "with tenants as (insert into stroopline.orgs(id,name) values ('" +
      a +
      "','Stroopline QA'),('" +
      b +
      "','Stroopline QA')) insert into stroopline.keys(org,digest,role,label,expires_at) values " +
      records +
      ' returning role',
  )
  await request('invalid', 'usage', 401)
  assert.equal((await request(first, 'usage')).role, 'analyst')
  await request(reader, 'cases', 403, { file })
  await request(first, 'keys', 403)
  await request(first, 'audit', 403)
  await request(first, 'trace', 422, { network: 'testnet', transaction: 'bad' })
  assert.equal((await request(first, 'verify', 200, { file })).signedByVictim, true)
  const bad = { ...file, hash: 'a'.repeat(64) }
  assert.equal((await request(reader, 'verify', 200, { file: bad })).hashMatches, false)
  await request(first, 'cases', 422, { file: bad })
  const { id } = await request(first, 'cases', 200, { file })
  assert.equal((await request(first, 'cases', 200, { file })).created, false)
  assert.equal((await request(reader, 'cases')).length, 1)
  assert.equal((await request(other, 'cases')).length, 0)
  for (const path of ['cases/' + id, 'cases/' + id + '/timeline', 'reports/' + id, 'recovery/' + id])
    await request(other, path, 404)
  assert.equal((await request(first, 'cases/' + id)).file.hash, file.hash)
  assert.ok((await request(reader, 'cases/' + id + '/timeline')).length)
  assert.equal((await request(reader, 'reports/' + id)).hash, file.hash)
  await request(other, 'tickets', 404, { id })
  assert.ok((await request(first, 'tickets', 200, { id })).draft)
  await request(first, 'webhooks', 403, { enabled: true })
  const address = file.case.input.victims[0]
  const watch = await request(first, 'watch', 200, { address })
  await request(other, 'watch/' + watch.id, 404, undefined, 'DELETE')
  await request(first, 'watch/' + watch.id, 200, undefined, 'DELETE')
  assert.equal((await request(reader, 'watch')).length, 0)
  const recovered = await request(first, 'recovery/' + id, 200, { transaction: fixture.payments[0] })
  assert.equal(recovered.balances[0].returned, '9000000000')
  assert.equal((await request(first, 'recovery/' + id)).receipts.length, 1)
  assert.ok((await request(first, 'events')).length >= 2)
  const report = await request(first, 'trace', 200, {
    transaction: file.case.movements[0].tx,
    network: 'testnet',
  })
  assert.ok((await request(first, 'verify', 200, report)).hashMatches)
  sql("update stroopline.keys set revoked_at=now() where org='" + b + "' returning role")
  await request(other, 'usage', 401)
  console.log('Enterprise smoke test passed')
} finally {
  const cleaned = sql(
    "delete from stroopline.orgs where id in ('" +
      a +
      "','" +
      b +
      "') and name='Stroopline QA' returning name",
  )
  console.log('Disposable organizations removed', cleaned.length)
}
