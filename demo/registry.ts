/** The case registry on testnet. Anyone can open a case in it. */
import { Account, Asset, Contract, Keypair, TransactionBuilder, contract, rpc, scValToNative } from '@stellar/stellar-sdk'
import { fromHex, toHex } from '../engine/src/hash.ts'
import type { CaseFile } from '../engine/src/file.ts'
import { NETWORK, RPC_URL, rpcReady, SECONDS_TO_SIGN, type Sent, type Signer } from './testnet.ts'

// New lab cases use the exact WASM verified by Stellar Expert. Never retry writes on a different instance.
export const REGISTRY = 'CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM'
export const ORIGINAL_REGISTRY = 'CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC'
// The SEP-58 reproduction exercise has independent storage.
export const SEP58_REGISTRY = 'CA5JNZUM2FQO4YMUJPNYFXB26O2HJJKTHLMR4BLRJOFTP4ZS6H35CU7S'

type Prepared<T> = Promise<contract.AssembledTransaction<contract.Result<T>>>
type Method<Args, T> = (args: Args, options: contract.MethodOptions) => Prepared<T>
interface CaseId {
  case_id: Uint8Array
}
export interface RegisteredCase {
  reporter: string
  responder: string
  status: { tag: 'Open' | 'Acknowledged' | 'Frozen' | 'Closed' }
  case_hash: Uint8Array
  /** Contract of the asset, and the account that holds the money. */
  asset: string
  account: string
  /** Ledger times, in seconds. */
  opened_at: bigint
  acknowledged_at?: bigint
  freeze_confirmed_at?: bigint
  /** In stroops, when the freeze was confirmed. */
  frozen_amount?: bigint
  closed_at?: bigint
}

/** A contract's name is only a hint. Recompute its reserved Stellar address
 * with the testnet passphrase before trusting any answer from it. */
export function identifyAsset(found: RegisteredCase, candidates: string[]) {
  for (const asset of candidates) {
    const [code, issuer, ...extra] = asset.split(':')
    if (!issuer || !code || extra.length) continue
    try {
      if (new Asset(code, issuer).contractId(NETWORK) === found.asset) {
        return { asset, issuer, issuerResponds: issuer === found.responder }
      }
    } catch { /* A name returned by a contract may be arbitrary text. */ }
  }
  return null
}

export async function lookupIdentity(found: RegisteredCase) {
  try {
    // Simulation only. Never request signatures or invoke an arbitrary write.
    const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'),
      { fee: '100', networkPassphrase: NETWORK })
      .addOperation(new Contract(found.asset).call('name')).setTimeout(30).build()
    const result = await new rpc.Server(RPC_URL).simulateTransaction(tx)
    if (!rpc.Api.isSimulationSuccess(result) || !result.result) return null
    const name = scValToNative(result.result.retval)
    return typeof name === 'string' ? identifyAsset(found, [name]) : null
  } catch { return null }
}

/** Only attach ledger times to the signed reporter, account and issued
 * asset in this exact file. The caller checks the signature first. */
export function matchRecord(file: CaseFile, found: RegisteredCase) {
  if (file.case.network !== 'testnet' || file.hash !== toHex(found.case_hash) ||
      found.reporter !== file.signature?.account || !file.case.input.victims.includes(found.reporter)) return null
  return identifyAsset(found, file.case.holdings.filter(h => h.account === found.account && h.held > 0n).map(h => h.asset))
}

export interface LinkedRecord {
  id: string
  found: LocatedCase
  identity: NonNullable<ReturnType<typeof identifyAsset>>
}
interface Registry {
  open: Method<{ reporter: string; case_hash: Uint8Array; asset: string; account: string; responder: string }, Uint8Array>
  acknowledge: Method<CaseId, void>
  confirm_freeze: Method<CaseId, bigint>
  close: Method<CaseId, void>
  get: Method<CaseId, RegisteredCase>
}

/** Reads the methods from the deployed contract itself. */
export const openRegistry = (contractId: typeof REGISTRY | typeof ORIGINAL_REGISTRY | typeof SEP58_REGISTRY = REGISTRY) =>
  contract.Client.from<Registry>({ contractId, networkPassphrase: NETWORK, rpcUrl: RPC_URL })

type LabAddress = typeof REGISTRY | typeof ORIGINAL_REGISTRY
type LocatedCase = RegisteredCase & { registryAddress: LabAddress }

async function readCaseAt(address: LabAddress, id: string): Promise<RegisteredCase | null> {
  const found = (await (await openRegistry(address)).get({ case_id: fromHex(id) }, {})).result
  return found.isErr() ? null : found.unwrap()
}

/** Older bundles only carry a case ID. Only a missing record warrants a second lookup.
 * A failed RPC call is not evidence that a case is absent. */
export async function findCase(id: string, read = readCaseAt): Promise<LocatedCase | null> {
  for (const registryAddress of [REGISTRY, ORIGINAL_REGISTRY] as const) {
    const record = await read(registryAddress, id)
    if (record) return { ...record, registryAddress }
  }
  return null
}

/** Simulates a call, which fails here if the contract refuses it, and then sends it. */
export async function send<T>(signer: Signer, call: (options: contract.MethodOptions) => Prepared<T>): Promise<Sent & { value: T }> {
  await rpcReady()
  const tx = await call({ publicKey: signer.address, timeoutInSeconds: SECONDS_TO_SIGN })
  const value = tx.result.unwrap()
  return { ...(await signer.send(tx.built!)), value }
}
