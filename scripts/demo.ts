/** A whole theft on testnet: the stolen payment, the case, the freeze and the money back. */
import { Asset, AuthClawbackEnabledFlag, AuthRevocableFlag, Keypair, Operation } from '@stellar/stellar-sdk'
import { build, horizon, prepare, withKey } from './testnet.ts'

let steps = 0
const step = (title: string) => console.log(`\n${++steps}. ${title}`)
const link = ({ hash }: { hash: string }) => console.log(`   https://stellar.expert/explorer/testnet/tx/${hash}`)

// Disposable accounts. Their keys live only while this runs.
const issuerKey = Keypair.random(), thiefKey = Keypair.random(), hideoutKey = Keypair.random(), exchangeKey = Keypair.random()
const issuer = withKey(issuerKey), thief = withKey(thiefKey), hideout = withKey(hideoutKey), exchange = withKey(exchangeKey)
const victim = withKey(Keypair.random())
const dollar = new Asset('TESTUSD', issuer.address)

step('Create the accounts and a test dollar that its issuer can freeze and claw back')
await horizon.friendbot(issuer.address).call()
const setup = await build(issuer.address, [
  Operation.setOptions({ setFlags: AuthRevocableFlag | AuthClawbackEnabledFlag }),
  ...[victim, thief, hideout, exchange].map(({ address }) => Operation.createAccount({ destination: address, startingBalance: '20' })),
  ...[thief, hideout, exchange].map(({ address }) => Operation.changeTrust({ asset: dollar, source: address })),
  // SEP-29: this account asks for a memo with every payment, as exchanges do.
  Operation.manageData({ name: 'config.memo_required', value: '1', source: exchange.address }),
])
setup.sign(thiefKey, hideoutKey, exchangeKey)
link(await issuer.send(setup))
link(await issuer.send(await prepare(await build(issuer.address, [Operation.createStellarAssetContract({ asset: dollar })]))))
console.table({ victim: victim.address, issuer: issuer.address, thief: thief.address, hideout: hideout.address, exchange: exchange.address })
