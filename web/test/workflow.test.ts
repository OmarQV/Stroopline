import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkFile, readEvidence } from '../../engine/src/index.ts'
import { responseTimes } from '../src/metrics.ts'
import { csvField, movementCsv, supportTicket } from '../src/ticket.ts'

const sample = readFileSync(new URL('../public/lab.recovery.json', import.meta.url), 'utf8')
const { file, references } = readEvidence(sample)

test('portable sample is an intact, victim-signed testnet case and contains no secret seed', async () => {
  assert.equal(file.case.network, 'testnet')
  assert.deepEqual(await checkFile(file), { hashMatches: true, signature: 'valid', signedByVictim: true })
  assert.equal(references?.payments.length, 1)
  assert.doesNotMatch(sample, /S[A-Z2-7]{55}/)
})

test('timings distinguish opening, first later payment, freeze confirmation and closure', () => {
  const first = '2026-12-29T01:09:46Z'
  const record = { opened_at: 1798506606n, acknowledged_at: 1798506611n, freeze_confirmed_at: 1798506621n, closed_at: 1798506636n }
  assert.deepEqual(responseTimes(first, record, [{ at: null }, { at: '2026-12-29T01:10:35Z' }, { at: '2026-12-29T01:10:31Z' }]),
    { opening: 20000, acknowledgement: 5000, confirmation: 35000, afterOpening: 15000, firstPayment: 45000, closing: 50000 })
  assert.equal(responseTimes(first, undefined, []).confirmation, null)
  assert.equal(responseTimes(first, { ...record, acknowledged_at: 0n }, [{ at: 'invalid' }]).acknowledgement, null)
  assert.equal(responseTimes(first, undefined, [{ at: '2020-01-01' }]).firstPayment, null)
})

test('internal ticket keeps the deposit, memo and exact operation separate from unverified returns', () => {
  const ticket = supportTicket(file.case, file.hash, [], 1)
  assert.equal(ticket.data.excludedPayments, 1)
  assert.equal(ticket.data.amounts[0]?.reported, '1000')
  assert.equal(ticket.data.amounts[0]?.outstanding, '1000')
  assert.equal(ticket.data.amounts[0]?.returned, '0')
  const deposit = ticket.data.targets[0]?.payments[0]
  assert.equal(deposit?.operation, '27902628700647425:0')
  assert.equal(deposit?.memo, 'order 48151')
  assert.equal(deposit?.paid, '100')
  assert.match(ticket.text, /order 48151/)
  assert.match(ticket.markdown, /    Stroopline/)
})

test('CSV escapes quotes, neutralizes formulas, and keeps movement subindices', () => {
  assert.equal(csvField('a",b'), '"a"",b"')
  for (const attack of ['=1+1', ' @a', '\t-2', '+SUM(A1)', '\r\n=1']) assert.equal(csvField(attack)[1], "'")
  const csv = movementCsv(file.case)
  assert.ok(csv.includes('27902628700647425:0'))
  assert.equal(csv.trim().split('\r\n').length, file.case.movements.length + 1)
})
