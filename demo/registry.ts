/** The case registry on testnet. Anyone can open a case in it. */
import { contract } from '@stellar/stellar-sdk'
import { fromHex } from '../engine/src/hash.ts'
import { NETWORK, RPC_URL, rpcReady, SECONDS_TO_SIGN, type Sent, type Signer } from './testnet.ts'

export const REGISTRY = 'CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC'

type Prepared<T> = Promise<contract.AssembledTransaction<contract.Result<T>>>
type Method<Args, T> = (args: Args, options: contract.MethodOptions) => Prepared<T>
interface CaseId {
  case_id: Uint8Array
}
export interface RegisteredCase {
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
interface Registry {
  open: Method<{ reporter: string; case_hash: Uint8Array; asset: string; account: string; responder: string }, Uint8Array>
  acknowledge: Method<CaseId, void>
  confirm_freeze: Method<CaseId, bigint>
  close: Method<CaseId, void>
  get: Method<CaseId, RegisteredCase>
}

/** Reads the methods from the deployed contract itself. */
export const openRegistry = () => contract.Client.from<Registry>({ contractId: REGISTRY, networkPassphrase: NETWORK, rpcUrl: RPC_URL })

/** The case with this id, or null if there is none. Nobody has to sign. */
export async function findCase(id: string): Promise<RegisteredCase | null> {
  const found = (await (await openRegistry()).get({ case_id: fromHex(id) }, {})).result
  return found.isErr() ? null : found.unwrap()
}

/** Simulates a call, which fails here if the contract refuses it, and then sends it. */
export async function send<T>(signer: Signer, call: (options: contract.MethodOptions) => Prepared<T>): Promise<Sent & { value: T }> {
  await rpcReady()
  const tx = await call({ publicKey: signer.address, timeoutInSeconds: SECONDS_TO_SIGN })
  const value = tx.result.unwrap()
  return { ...(await signer.send(tx.built!)), value }
}
