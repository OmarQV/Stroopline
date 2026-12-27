/** Builds, signs and sends transactions on testnet. Nothing here can reach mainnet. */
import { Horizon, Memo, Networks, rpc, TransactionBuilder, TransactionFailedError, type Keypair, type Transaction, type xdr } from '@stellar/stellar-sdk'
import { HorizonSource, signHash, toHex, type CaseSignature } from '../engine/src/index.ts'

export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const NETWORK = Networks.TESTNET
export const horizon = new Horizon.Server('https://horizon-testnet.stellar.org')
const soroban = new rpc.Server(RPC_URL)

/** Long enough for a person to read a transaction and approve it in their wallet. */
export const SECONDS_TO_SIGN = 900
const FEE = '10000' // stroops per operation

export const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds))

export interface Sent {
  hash: string
  /** Time of the ledger that includes it. */
  at: string
}

/** The network refused it, so it changed no balance except the fee. */
export class Rejected extends Error {
  readonly hash: string
  readonly codes: string[]
  constructor(hash: string, codes: string[]) {
    super(`Transaction ${hash} was rejected: ${codes.join(', ')}`)
    this.hash = hash
    this.codes = codes
  }
}

export interface Signer {
  readonly address: string
  /** Signs a transaction and resolves once it is in a ledger. */
  send(tx: Transaction): Promise<Sent>
  signCase(hash: string): Promise<CaseSignature>
}

let lastLedger = 0

export function included(record: Horizon.ServerApi.TransactionRecord): Sent {
  lastLedger = Math.max(lastLedger, record.ledger_attr)
  return { hash: record.hash, at: record.created_at }
}

/** Waits until the RPC server has seen everything we sent through Horizon. */
export async function rpcReady(): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt++) {
    if ((await soroban.getLatestLedger()).sequence >= lastLedger) return
    await sleep(1000)
  }
  throw new Error('The testnet RPC server is more than 30 seconds behind')
}

/** The ledger to read a case from. Horizon can say that it is one ledger behind what it has just answered. */
export async function ledgerReady(): Promise<HorizonSource> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const source = await HorizonSource.open('testnet')
    if (source.asOfLedger >= lastLedger) return source
    await sleep(1000)
  }
  throw new Error('The testnet Horizon server is more than 30 seconds behind')
}

export async function build(source: string, operations: xdr.Operation[], memo?: string): Promise<Transaction> {
  const builder = new TransactionBuilder(await horizon.loadAccount(source), { fee: FEE, networkPassphrase: NETWORK })
  for (const operation of operations) builder.addOperation(operation)
  if (memo) builder.addMemo(Memo.text(memo))
  return builder.setTimeout(SECONDS_TO_SIGN).build()
}

/** Adds what a contract transaction needs: its footprint and resource fees. */
export async function prepare(tx: Transaction): Promise<Transaction> {
  await rpcReady()
  return soroban.prepareTransaction(tx)
}

export async function submit(tx: Transaction): Promise<Sent> {
  try {
    const { hash } = await horizon.submitTransaction(tx)
    return included(await horizon.transactions().transaction(hash).call())
  } catch (error) {
    if (!(error instanceof TransactionFailedError)) throw error
    const { transaction, operations = [] } = error.getResultCodes()
    throw new Rejected(toHex(tx.hash()), [transaction, ...operations])
  }
}

export const withKey = (key: Keypair): Signer => ({
  address: key.publicKey(),
  send(tx) {
    tx.sign(key)
    return submit(tx)
  },
  signCase: async (hash) => signHash(hash, key),
})
