import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { coverage, exposure, maskedSummary } from '../src/review.ts'
import { eventExample, sampleFile, simulate } from '../src/sandbox.ts'

const text = readFileSync(new URL('../public/lab.recovery.json', import.meta.url), 'utf8')
const file = await sampleFile(text)
const subject = file.case
const balance = subject.balances[0]!

test('reconciliation includes conversions and fees, without counting them as recovery', () => {
  assert.equal(coverage(balance).percent, 100)
  const b = { ...balance, received: 0n, convertedIn: 100n, convertedOut: 30n, held: 22n, delivered: 35n, fees: 3n, unexplained: 10n }
  assert.deepEqual(coverage(b), { input: 100n, accounted: 90n, percent: 90 })
  assert.equal(coverage({ ...b, unexplained: 0n }).percent, null)
  assert.equal(coverage({ ...b, convertedIn: 0n }).percent, null)
})

test('account restrictions cover other assets and mark estimated or inconsistent balances', () => {
  const h = subject.holdings.find(x => x.held > 0n)!
  const list = [h, { ...h, asset: 'XLM', actual: null, computed: h.held + 12n, frozenByVote: true }, { ...h, account: 'other' }]
  assert.equal(exposure(list, h, 'observe').length, 0)
  assert.equal(exposure(list, h, 'asset').length, 1)
  const vote = exposure(list, h, 'account')
  assert.equal(vote.length, 2)
  assert.deepEqual(vote[1], { asset: 'XLM', traced: h.held, outside: 12n, restricted: true, estimated: true })
  assert.equal(exposure([{ ...h, actual: 0n }], h, 'asset')[0]?.outside, null)
})

test('redaction omits identifiers even in untrusted text, receipt fields and asset codes', () => {
  const copy = structuredClone(subject)
  copy.movements[0]!.memo = 'DO_NOT_SHARE'
  copy.stops[0]!.label = { name: 'DO_NOT_SHARE', tags: [] }
  const result = maskedSummary(copy, [{ asset: balance.asset, amount: 9000000000n, operation: 'DO_NOT_SHARE', to: 'DO_NOT_SHARE', at: null, tx: 'DO_NOT_SHARE' }], 1)
  assert.match(result, /900 \/ 100/)
  assert.match(result, /excluded · 1/)
  assert.doesNotMatch(result, /DO_NOT_SHARE|TESTUSD|https?:|[a-f0-9]{64}|[GC][A-Z2-7]{55}|48151|6496587/)
})

test('practice space checks the original and edits a disposable copy only', async () => {
  await assert.rejects(sampleFile(text.replace('order 48151', 'order 48152')))
  assert.deepEqual(await simulate('POST /verify', file, true), { hashMatches: false, signature: 'invalid', signedByVictim: false })
  assert.deepEqual(await simulate('POST /verify', file, false), { hashMatches: true, signature: 'valid', signedByVictim: true })
  assert.deepEqual(await simulate('GET /cases/{id}/timeline', file, false), subject.movements)
  assert.deepEqual(await simulate('GET /recovery/{id}', file, false), { unit: 'stroops', receipts: [],
    balances: [{asset:balance.asset,received:balance.received,returned:0n,outstanding:balance.received}] })
  assert.match(JSON.stringify(await simulate('POST /tickets', file, false)), /"draft":true/)
})

test('simulated receiver checks exact bytes and freshness before deduplication', async () => {
  const now = 1800000000000
  const e = await eventExample('case.created', now)
  assert.match(e.signature, /^[0-9a-f]{64}$/)
  assert.equal(await e.accept(e.body + ' ', now), 'invalid')
  assert.equal(await e.accept(e.body, now + 301000), 'expired')
  assert.equal(await e.accept(e.body, now), 'accepted')
  assert.equal(await e.accept(e.body, now), 'duplicate')
  assert.equal(await e.accept(e.body + ' ', now), 'invalid')
})
