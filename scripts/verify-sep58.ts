/** Read-only unless the explicit --demo flag is supplied. Testnet only. */
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { contract, rpc } from '@stellar/stellar-sdk'
import { SEP58_REGISTRY } from '../demo/registry.ts'
import { NETWORK, RPC_URL } from '../demo/testnet.ts'
import { runTheft } from '../demo/theft.ts'

const name = 'stroopline-case-registry-sep58'
const version = '0.1.0'
const hash = '13d1ad61c7ad7fff8d848bb19a1866cd0057aa0ee11c8e0e242af8e14a59301b'
const owner = 'GBYRB4PZIAY3DTEEK5HOB4PEB5C5QHLG5JSJWR2AE75UBZPFEEK7OOIJ'
type Read<T> = Promise<contract.AssembledTransaction<contract.Result<T>>>
interface Catalog {
  fetch_contract_id(args: { contract_name: string }): Read<string>
  fetch_contract_owner(args: { contract_name: string }): Read<string>
  fetch_hash(args: { wasm_name: string; version: string }): Read<Uint8Array>
}
const cfg = { networkPassphrase: NETWORK, rpcUrl: RPC_URL }
const root = await contract.Client.from<Catalog>({ ...cfg, contractId: 'CAAXJETKPYAATU4HVVQUTE2FFBULNFGZNEOC3MS635U5K3GZLAY2HI4M' })
const channel = (await root.fetch_contract_id({ contract_name: 'unverified' })).result.unwrap()
assert.equal(channel, 'CDBL7MNO7UI5OAAIC67UIWKQ4P3S6RVQSFCQXUHUW6TOFCXSYRPNHY4S')
const catalog = await contract.Client.from<Catalog>({ ...cfg, contractId: channel })
const [instance, holder, code, bytes] = await Promise.all([
  catalog.fetch_contract_id({ contract_name: name }),
  catalog.fetch_contract_owner({ contract_name: name }),
  catalog.fetch_hash({ wasm_name: name, version }),
  new rpc.Server(RPC_URL).getContractWasmByContractId(SEP58_REGISTRY),
])
assert.equal(instance.result.unwrap(), SEP58_REGISTRY)
assert.equal(holder.result.unwrap(), owner)
assert.equal(Buffer.from(code.result.unwrap()).toString('hex'), hash)
assert.equal(createHash('sha256').update(bytes).digest('hex'), hash)
console.log('Testnet registry and deployed Wasm match', name, version, SEP58_REGISTRY, hash)

if (process.argv.length === 3 && process.argv[2] === '--demo') {
  let complete = false
  for await (const event of runTheft(undefined, SEP58_REGISTRY)) {
    if (event.kind === 'transaction') console.log(event.what, event.hash)
    if (event.kind === 'opened') console.log('Case', event.caseId)
    if (event.kind === 'closed') {
      assert.equal(event.returned, 900n * 10_000_000n)
      console.log('Closed, 900 TESTUSD returned. Seconds from theft to freeze', event.frozenAfterTheft)
      complete = true
    }
  }
  assert.ok(complete, 'The testnet case did not close')
}
