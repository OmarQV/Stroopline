/** Build exactly one unsigned testnet transaction for the deployer's wallet.
 * No identity file, private key, signing or submission is needed here. */
import { contract, Networks } from '@stellar/stellar-sdk'
import { ORIGINAL_REGISTRY } from '../demo/registry.ts'
import { RPC_URL } from '../demo/testnet.ts'

const owner = 'GBYRB4PZIAY3DTEEK5HOB4PEB5C5QHLG5JSJWR2AE75UBZPFEEK7OOIJ'
const name = 'stroopline-case-registry'
const version = '0.1.0'
const wasm = '46bfd1f077694f831a81cd39a3277cb2cf5a8cc72717aafb8e432774f7d8e02b'
// Root derived by stellar-registry/cli, crates/stellar-registry-build/src/registry.rs
const rootId = 'CAAXJETKPYAATU4HVVQUTE2FFBULNFGZNEOC3MS635U5K3GZLAY2HI4M'
const channel = 'CDBL7MNO7UI5OAAIC67UIWKQ4P3S6RVQSFCQXUHUW6TOFCXSYRPNHY4S'
const cfg = { networkPassphrase: Networks.TESTNET, rpcUrl: RPC_URL }
const mode = process.argv[2]
if (mode !== 'code' && mode !== 'instance') throw new Error('Choose code or instance')
type Prepared<T> = Promise<contract.AssembledTransaction<contract.Result<T>>>
interface Catalog {
  fetch_contract_id: (args: { contract_name: string }) => Prepared<string>
  publish_hash: (args: { wasm_name: string; author: string; wasm_hash: Uint8Array; version: string }, options: contract.MethodOptions) => Prepared<void>
  register_contract: (args: { contract_name: string; owner: string; contract_address: string }, options: contract.MethodOptions) => Prepared<void>
}

const root = await contract.Client.from<Catalog>({ ...cfg, contractId: rootId })
const resolved = (await root.fetch_contract_id({ contract_name: 'unverified' })).result.unwrap()
if (resolved !== channel) throw new Error('Registry changed. Check the current testnet deployment first.')
const client = await contract.Client.from<Catalog>({ ...cfg, contractId: channel })
const options = { publicKey: owner, timeoutInSeconds: 600 }
const tx = mode === 'code'
  ? await client.publish_hash({ wasm_name: name, author: owner, wasm_hash: Buffer.from(wasm, 'hex'), version }, options)
  : await client.register_contract({ contract_name: name, owner, contract_address: ORIGINAL_REGISTRY }, options)
tx.result.unwrap()
if (!tx.built || tx.built.source !== owner || tx.built.operations.length !== 1 || tx.built.signatures.length) {
  throw new Error('Unexpected envelope')
}
console.log('TESTNET only · unsigned · valid for up to ten minutes')
console.log({ owner, channel, name: 'unverified/' + name, feeStroops: tx.built.fee,
  ...(mode === 'code' ? { method: 'publish_hash', wasm, version } : { method: 'register_contract', contract: ORIGINAL_REGISTRY }) })
const query = new URLSearchParams({ xdr: tx.built.toXDR(), networkPassphrase: Networks.TESTNET })
console.log('Review and sign in Stellar Lab on Testnet:')
console.log('https://lab.stellar.org/transaction/cli-sign?' + query)
