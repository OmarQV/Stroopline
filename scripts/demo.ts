/**
 * A whole theft on testnet: the stolen payment, the case, the freeze and the money back.
 * With an address, the victim is that account and signs with its own wallet.
 */
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { Asset, AuthClawbackEnabledFlag, AuthRevocableFlag, Claimant, Keypair, Operation } from '@stellar/stellar-sdk'
import { buildCase, checkFile, formatStroops, hashCase, HorizonSource, whoCanAct, writeCaseFile, type CaseFile } from '../engine/src/index.ts'
import { amount, printCase, short } from '../engine/src/report.ts'
import { openRegistry, REGISTRY, send } from '../demo/registry.ts'
import { build, horizon, NETWORK, prepare, Rejected, withKey } from '../demo/testnet.ts'
import { withWallet } from './wallet.ts'

const STOLEN = '1000', MOVED = '900', DEPOSITED = '100', ORDER = 'order 48151'

let steps = 0
const step = (title: string) => console.log(`\n${++steps}. ${title}`)
const link = ({ hash }: { hash: string }) => console.log(`   https://stellar.expert/explorer/testnet/tx/${hash}`)
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')

// Disposable accounts. Their keys live only while this runs.
const issuerKey = Keypair.random(), thiefKey = Keypair.random(), hideoutKey = Keypair.random(), exchangeKey = Keypair.random()
const issuer = withKey(issuerKey), thief = withKey(thiefKey), hideout = withKey(hideoutKey), exchange = withKey(exchangeKey)
const wallet = process.argv[2]
const victim = wallet ? withWallet(wallet) : withKey(Keypair.random())
const dollar = new Asset('TESTUSD', issuer.address)

if (wallet && !(await horizon.loadAccount(wallet).then(() => true, () => false))) {
  console.error(`Could not find the account ${wallet} on testnet`)
  process.exit(1)
}

step('Create the accounts and a test dollar that its issuer can freeze and claw back')
await horizon.friendbot(issuer.address).call()
const setup = await build(issuer.address, [
  Operation.setOptions({ setFlags: AuthRevocableFlag | AuthClawbackEnabledFlag }),
  ...[...(wallet ? [] : [victim]), thief, hideout, exchange].map(({ address }) => Operation.createAccount({ destination: address, startingBalance: '20' })),
  ...[thief, hideout, exchange].map(({ address }) => Operation.changeTrust({ asset: dollar, source: address })),
  // SEP-29: this account asks for a memo with every payment, as exchanges do.
  Operation.manageData({ name: 'config.memo_required', value: '1', source: exchange.address }),
  // Waits for the victim, so that the next transaction needs no signature but theirs.
  Operation.createClaimableBalance({ asset: dollar, amount: STOLEN, claimants: [new Claimant(victim.address)] }),
])
setup.sign(thiefKey, hideoutKey, exchangeKey)
link(await issuer.send(setup))
link(await issuer.send(await prepare(await build(issuer.address, [Operation.createStellarAssetContract({ asset: dollar })]))))
console.table({ victim: victim.address, issuer: issuer.address, thief: thief.address, hideout: hideout.address, exchange: exchange.address })

step(`${STOLEN} ${dollar.code} leave the victim's account, and the thief moves them on`)
const theft = await build(victim.address, [
  Operation.changeTrust({ asset: dollar }),
  Operation.claimClaimableBalance({ balanceId: setup.getClaimableBalanceId(setup.operations.length - 1) }),
  Operation.payment({ destination: thief.address, asset: dollar, amount: STOLEN }),
])
const stolen = await victim.send(theft)
link(stolen)
link(await thief.send(await build(thief.address, [Operation.payment({ destination: hideout.address, asset: dollar, amount: MOVED })])))
link(await thief.send(await build(thief.address, [Operation.payment({ destination: exchange.address, asset: dollar, amount: DEPOSITED })], ORDER)))

step('Follow the money and see who can act')
const subject = await buildCase(await HorizonSource.open('testnet'), { victim: victim.address, receiver: thief.address, since: stolen.at })
printCase(subject)
assert.ok(subject.balances.every(({ unexplained }) => unexplained === 0n), 'Some of the money is unexplained')
const target = whoCanAct(subject).find((action) => action.step === 'freeze')
assert.ok(target, 'There is nothing to freeze')

step('The victim signs the case')
const hash = await hashCase(subject)
const file: CaseFile = { case: subject, hash, signature: await victim.signCase(hash) }
assert.deepEqual(await checkFile(file), { hashMatches: true, signature: 'valid', signedByVictim: true })
const path = `demo-${hash.slice(0, 8)}.case.json`
writeFileSync(path, writeCaseFile(file), { flag: 'wx' })
console.log(`   Saved ${path}`)

const forged = structuredClone(file)
forged.case.balances[0]!.received += 1n
forged.hash = await hashCase(forged.case)
assert.equal((await checkFile(forged)).signature, 'invalid')
console.log('   A copy with one stroop more and a new hash: its signature is not valid')

step('The victim opens the case in the registry')
const registry = await openRegistry()
const report = {
  reporter: victim.address, case_hash: Buffer.from(hash, 'hex'), asset: dollar.contractId(NETWORK), account: target.account, responder: issuer.address,
}
const opened = await send(victim, (options) => registry.open(report, options))
const caseId = { case_id: opened.value }
link(opened)
console.log(`   Registry ${REGISTRY}\n   Case     ${hex(opened.value)}`)

step('The issuer sees it and freezes the account')
link(await send(issuer, (options) => registry.acknowledge(caseId, options)))
link(await issuer.send(await build(issuer.address, [
  Operation.setTrustLineFlags({ trustor: target.account, asset: dollar, flags: { authorized: false } }),
])))

step('Someone with no part in the case asks the registry to check the freeze')
const confirmed = await send(exchange, (options) => registry.confirm_freeze(caseId, options))
link(confirmed)
console.log(`   The asset itself says ${amount(confirmed.value)} ${dollar.code} are frozen`)

step('The thief tries to move the money')
const escape = await build(hideout.address, [Operation.payment({ destination: thief.address, asset: dollar, amount: MOVED })])
const refused = await hideout.send(escape).then(() => assert.fail('The money moved after the freeze'), (error) => {
  if (error instanceof Rejected && error.codes.includes('op_src_not_authorized')) return error
  throw error
})
link(refused)
console.log(`   Refused by the network: ${refused.codes.join(', ')}`)

step('The issuer claws the money back and returns it to the victim')
const recovered = formatStroops(target.stroops)
link(await issuer.send(await build(issuer.address, [
  Operation.clawback({ asset: dollar, from: target.account, amount: recovered }),
  Operation.payment({ destination: victim.address, asset: dollar, amount: recovered }),
])))

step('The victim closes the case')
link(await send(victim, (options) => registry.close(caseId, options)))
const closed = (await registry.get(caseId, {})).result.unwrap()
assert.equal(closed.status.tag, 'Closed')
assert.equal(hex(closed.case_hash), hash)
const after = (time?: bigint) => `${time! - closed.opened_at} s after opening`
console.table({
  acknowledged: after(closed.acknowledged_at),
  'freeze confirmed': after(closed.freeze_confirmed_at),
  closed: after(closed.closed_at),
  returned: `${amount(target.stroops)} ${dollar.code}`,
  'still to claim': `${DEPOSITED} ${dollar.code} from ${short(exchange.address)}, "${ORDER}"`,
})
console.log(`Check the case yourself: npm run case:verify ${path}`)
