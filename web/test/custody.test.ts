import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account, Asset, Keypair, Networks, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { verifiedEnvelope } from '../../demo/signed.ts'
import { findCase, identifyAsset, matchRecord, ORIGINAL_REGISTRY, REGISTRY, type RegisteredCase } from '../../demo/registry.ts'
import { buildCase, hashCase, readEvidence, writeCaseFile, writeRecovery, fromHex } from '../../engine/src/index.ts'
import { realInput, realSource } from '../../engine/test/real.ts'
import { FROZEN_LIST, compareFreezeSources, recovery } from '../../engine/src/index.ts'

test('independent RPC comparison reports disagreement, partial coverage and failures', async t => {
  const empty = xdr.LedgerEntryData.configSetting(xdr.ConfigSettingEntry.configSettingFrozenLedgerKeys(
    new xdr.FrozenLedgerKeys({ keys: [] }))).toXDR('base64')
  const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: Keypair.random().xdrAccountId() }))
  const other = xdr.LedgerEntryData.configSetting(xdr.ConfigSettingEntry.configSettingFrozenLedgerKeys(
    new xdr.FrozenLedgerKeys({ keys: [key.toXDR()] }))).toXDR('base64')
  let replies: string[] = []
  t.mock.method(globalThis, 'fetch', async () => {
    const entry = replies.shift()
    if (!entry) throw new Error('offline')
    return Response.json({ result: { entries: [{ key: FROZEN_LIST, xdr: entry }], latestLedger: 1000 } })
  })
  for (const [state, data] of Object.entries({ match: [empty, empty], different: [empty, other],
    single: [empty, 'bad'], unavailable: [] })) {
    replies = data
    assert.equal((await compareFreezeSources('mainnet')).status, state)
  }
})

test('receipt permutations and repetitions preserve exact totals for each asset', async () => {
  const subject = await buildCase(realSource('mercado-bitcoin'), realInput('mercado-bitcoin'))
  const base = recovery(subject, [])
  const asset = base[0]!.asset
  for (let seed = 1; seed <= 100; seed++) {
    const items = Array.from({ length: seed }, (_, n) => ({ tx: 'a'.repeat(64), operation: String(n),
      amount: BigInt(n + 1), to: subject.input.victims[0]!, asset, at: null }))
    const totals = recovery(subject, [...items, ...items.reverse()])
    assert.equal(totals[0]!.returned - base[0]!.returned, BigInt(seed * (seed + 1) / 2))
    assert.deepEqual(totals.slice(1), base.slice(1))
    for (const row of totals) assert.equal(row.returned + row.outstanding, row.received)
  }
})
import { bridge, similarAddresses } from '../../engine/src/safety.ts'

const owner = Keypair.random(), issuer = Keypair.random().publicKey()
function payment(amount = '1', networkPassphrase = Networks.TESTNET) {
  return new TransactionBuilder(new Account(owner.publicKey(), '9'), { fee: '100', networkPassphrase })
    .addOperation(Operation.payment({ asset: Asset.native(), destination: issuer, amount }))
    .setTimebounds(0, 1900000000).build()
}

test('the lab accepts only the original testnet transaction signed with the chosen key', () => {
  const original = payment()
  const signed = payment()
  signed.sign(owner)
  const check = (tx: typeof signed) => verifiedEnvelope(original, tx.toXDR(), owner.publicKey())
  assert.equal(check(signed).toXDR(), signed.toXDR())
  assert.throws(() => check(original))
  for (const other of [payment('1.0000001'), payment('1', Networks.PUBLIC)]) {
    other.sign(owner)
    assert.throws(() => check(other))
  }
  const wrong = payment()
  wrong.sign(Keypair.random())
  assert.throws(() => check(wrong))
  signed.sign(owner)
  assert.throws(() => check(signed))
})

test('portable references preserve the original and reject network changes, duplicate receipts and injected totals', async () => {
  const subject = await buildCase(realSource('aquarius'), realInput('aquarius'))
  const file = { case: subject, hash: await hashCase(subject), signature: null }
  const tx = 'a'.repeat(64)
  const portable = writeRecovery(file, [tx], null)
  assert.deepEqual(readEvidence(portable).file, file)
  assert.deepEqual(readEvidence(portable).references?.payments, [tx])
  assert.equal(readEvidence(writeCaseFile(file)).references, undefined)
  for (const change of [{ caseHash: tx }, { network: 'testnet' }, { payments: [tx, tx] }, { payments: ['x'] },
    { payments: Array.from({ length: 26 }, (_, i) => String(i).padStart(64, '0')) },
    { returned: '900' }, { registryId: tx }]) {
    assert.throws(() => readEvidence(JSON.stringify({ ...JSON.parse(portable), ...change })))
  }
})

test('new lab cases use the verified instance and previous case IDs remain readable', async () => {
  assert.equal(REGISTRY, 'CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM')
  assert.equal(ORIGINAL_REGISTRY, 'CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC')
  const id = 'ab'.repeat(32)
  const record: RegisteredCase = { reporter: 'reporter', responder: 'issuer', case_hash: fromHex(id),
    status: { tag: 'Closed' }, opened_at: 1n, asset: 'asset', account: 'holder' }
  const reads: string[] = []
  const lookup = (target: string) => findCase(id, async (address, caseId) => {
    assert.equal(caseId, id)
    reads.push(address)
    return address === target ? record : null
  })
  assert.equal((await lookup(REGISTRY))?.registryAddress, REGISTRY)
  assert.deepEqual(reads.splice(0), [REGISTRY])
  assert.equal((await lookup(ORIGINAL_REGISTRY))?.registryAddress, ORIGINAL_REGISTRY)
  assert.deepEqual(reads.splice(0), [REGISTRY, ORIGINAL_REGISTRY])
  assert.equal(await lookup('absent'), null)
  assert.deepEqual(reads.splice(0), [REGISTRY, ORIGINAL_REGISTRY])
  await assert.rejects(findCase(id, async address => { reads.push(address); throw Error('RPC offline') }), /RPC offline/)
  assert.deepEqual(reads, [REGISTRY])
})

test('registry binding checks testnet, hash, reporter, holding, asset and issuer separately', async () => {
  const subject = await buildCase(realSource('mercado-bitcoin'), realInput('mercado-bitcoin'))
  subject.network = 'testnet'
  const reporter = subject.input.victims[0]!
  const holding = subject.holdings.find(h => h.asset.includes(':') && h.held > 0n)!
  const [code, responder] = holding.asset.split(':') as [string, string]
  const hash = await hashCase(subject)
  const file = { case: subject, hash, signature: { account: reporter, value: '' } }
  const record: RegisteredCase = { reporter, responder, case_hash: fromHex(hash), status: { tag: 'Closed' },
    opened_at: 1n, asset: new Asset(code, responder).contractId(Networks.TESTNET), account: holding.account }
  assert.equal(matchRecord(file, record)?.issuerResponds, true)
  assert.equal(matchRecord(file, { ...record, responder: issuer })?.issuerResponds, false)
  assert.equal(identifyAsset(record, ['bad:name', code + ':' + issuer]), null)
  for (const edit of [{ asset: new Asset(code, responder).contractId(Networks.PUBLIC) },
    { account: issuer }, { case_hash: new Uint8Array(32) }, { reporter: issuer }]) {
    assert.equal(matchRecord(file, { ...record, ...edit }), null)
  }
  subject.network = 'mainnet'
  assert.equal(matchRecord(file, record), null)
})

test('bridge matches require exact deployment and network. Similar addresses remain separate', () => {
  const cctp = 'CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP'
  const endpoint = 'CALTBA5S6GRJEHAXFP45LGGLKWWAF7HTZCPNUBUJF2HWWRRLQNV35AIV'
  assert.match(bridge('testnet', cctp)!.name, /CCTP/)
  assert.match(bridge('testnet', endpoint)!.name, /LayerZero/)
  assert.equal(bridge('mainnet', endpoint), undefined)
  const similar = cctp.slice(0, 15) + 'Z' + cctp.slice(16)
  assert.equal(bridge('testnet', similar), undefined)
  assert.deepEqual(similarAddresses([cctp, endpoint, cctp, similar]), [new Set([cctp, similar])])
})
