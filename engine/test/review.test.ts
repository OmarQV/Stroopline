import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Address, xdr } from '@stellar/stellar-sdk'
import {
  buildCase, checkFile, hashCase, isFrozenByVote, paymentsBack, proposeFreeze, readCaseFile, readFrozenList,
  recheck, recovery, whoCanAct, writeCaseFile, type AccountHistory,
} from '../src/index.ts'
import { realInput, realSource } from './real.ts'
import { exchange, EXCHANGE, input, ledger, pay, THIEF, VICTIM } from './ledger.ts'

test('legacy cases keep their hash and replay without signed review fields', async () => {
  const source = realSource('mercado-bitcoin')
  const subject = await buildCase(source, realInput('mercado-bitcoin'), 2)
  const file = readCaseFile(writeCaseFile({ case: subject, hash: await hashCase(subject), signature: null }))
  assert.equal((await checkFile(file)).hashMatches, true)
  assert.equal(file.case.review, undefined)
  assert.deepEqual((await recheck(source, file.case)).differences, [])
  assert.equal(proposeFreeze(file.case, file.hash), null)
})

test('missing and older account creations are set aside, including when the amount is material', async () => {
  const subject = await buildCase(realSource('mercado-bitcoin'), realInput('mercado-bitcoin'))
  const account = subject.review!.accounts[0]!
  assert.ok(account.created)
  assert.ok(proposeFreeze(subject, await hashCase(subject)))
  for (const created of [null, '2025-10-01T00:00:00Z']) {
    account.created = created
    assert.equal(proposeFreeze(subject, await hashCase(subject)), null)
  }
})

test('a frozen contract data entry is kept distinct from a frozen address, and a later change is visible', async () => {
  const source = realSource('aquarius'), input = realInput('aquarius')
  const contract = input.victims[0]!
  const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: Address.fromString(contract).toScAddress(), key: xdr.ScVal.scvU32(7),
    durability: xdr.ContractDataDurability.persistent,
  }))
  const entry = xdr.LedgerEntryData.configSetting(xdr.ConfigSettingEntry.configSettingFrozenLedgerKeys(
    new xdr.FrozenLedgerKeys({ keys: [key.toXDR()] })))
  const frozen = new Set(readFrozenList(entry.toXDR('base64')))
  assert.equal(isFrozenByVote(frozen, contract, 'XLM'), false)
  source.frozenByVote = async () => frozen
  const subject = await buildCase(source, input)
  const matches = subject.review!.contracts.filter(c => c.frozenKeys.length)
  assert.deepEqual(matches, [{ address: contract, frozenKeys: ['persistent|' + xdr.ScVal.scvU32(7).toXDR('base64')] }])
  assert.ok(subject.review!.contracts.some(c => c.address.startsWith('CAU6D6')))
  assert.deepEqual(readCaseFile(writeCaseFile({ case: subject, signature: null, hash: await hashCase(subject) })).case, subject)
  frozen.clear()
  const compared = await recheck(source, subject)
  assert.equal(compared.differences.length, 0)
  assert.ok(compared.changes.some(c => c.account === contract && c.what === 'freeze'))
})

test('two identical payments in one transaction have separate operation IDs', async () => {
  const source = ledger([pay(VICTIM, THIEF, '10'), pay(THIEF, EXCHANGE, '5'), pay(THIEF, EXCHANGE, '5')], {}, { labels: exchange })
  const subject = await buildCase(source, input)
  for (const m of subject.movements) if (m.to === EXCHANGE) m.tx = 'shared'
  for (const d of subject.stops[0]!.deliveries) d.tx = 'shared'
  const ids = whoCanAct(subject)[0]!.payments.map(p => p.operation)
  assert.equal(ids.length, 2)
  assert.ok(ids.every(id => id?.match(/^\d+:\d+$/)))
  assert.equal(new Set(ids).size, 2)
})

test('impact uses the observed balance including other funds rather than the reported sum', async () => {
  const subject = await buildCase(ledger([pay(VICTIM, THIEF, '1')], { [THIEF]: { XLM: '50' } }), input)
  assert.equal(whoCanAct(subject)[0]!.otherMoney, 490_000_000n)
})

test('returns require a later successful direct payment, exact asset, distinct sender and a victim', async () => {
  const subject = await buildCase(ledger([pay(VICTIM, THIEF, '1000', 'USD:GISSUER')], {
    [THIEF]: { 'USD:GISSUER': '1000' }, GISSUER: {},
  }, { fields: { GISSUER: { flags: { auth_revocable: true } } } }), input)
  const tx = 'e'.repeat(64)
  const op = { id: '12', type: 'payment', transaction_hash: tx, amount: '900', asset_code: 'USD', asset_issuer: 'GISSUER', from: 'GISSUER', to: VICTIM }
  const h: AccountHistory = { movedLater: false, effects: [], transactions: [{ hash: tx, successful: true, ledger: 2 }],
    operations: [op, { ...op, id: '14', to: THIEF }, { ...op, id: '15', asset_issuer: 'GFAKE' }, { ...op, id: '16', from: VICTIM }] }
  const found = paymentsBack(subject, tx, h)
  assert.equal(found.length, 1)
  assert.equal(recovery(subject, [...found, ...found])[0]!.outstanding, 1_000_000_000n)
  assert.equal(recovery(subject, [])[0]!.returned, 0n)
  h.transactions[0]!.successful = false
  assert.deepEqual(paymentsBack(subject, tx, h), [])
  h.transactions[0] = { successful: true, ledger: 1, hash: tx }
  assert.deepEqual(paymentsBack(subject, tx, h), [])
})

test('the service can look up a whole mixed deposit without claiming all of it', async () => {
  const subject = await buildCase(realSource('aquarius'), realInput('aquarius'))
  const service = whoCanAct(subject).find(a => a.name === 'NearIntents')!
  assert.equal(service.payments.length, 1)
  const payment = service.payments[0]!
  assert.equal(payment.paid, 236626_4056416n)
  assert.equal(payment.stroops, 143116_6142139n)
  assert.match(payment.operation!, /^\d+:\d+$/)
})
