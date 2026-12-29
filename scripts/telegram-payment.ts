/** Opt-in Telegram smoke test. Only new disposable keys sign on Stellar Testnet. */
import { Asset, Keypair, Operation, StrKey } from '@stellar/stellar-sdk'
import { build, horizon, withKey } from '../demo/testnet.ts'

const [action, destination, ...extra] = process.argv.slice(2)
if (action === 'prepare' && !destination) {
  const address = Keypair.random().publicKey()
  await horizon.friendbot(address).call()
  await horizon.loadAccount(address)
  console.log('Testnet only. Paste this public account into the private bot, then wait for confirmation.')
  console.log(address)
} else if (action === 'send' && destination && StrKey.isValidEd25519PublicKey(destination) && !extra.length) {
  await horizon.loadAccount(destination)
  const sender = withKey(Keypair.random())
  await horizon.friendbot(sender.address).call()
  const tx = await build(sender.address, [
    Operation.payment({ destination, asset: Asset.native(), amount: '0.01' }),
  ])
  console.log('Testnet · 0.01 XLM ·', destination, '·', Buffer.from(tx.hash()).toString('hex'))
  const sent = await sender.send(tx)
  console.log(sent.at, 'https://stellar.expert/explorer/testnet/tx/' + sent.hash)
} else {
  throw new Error('Use prepare or send <public Testnet account>')
}
