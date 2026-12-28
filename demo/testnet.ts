/** Builds, signs and sends transactions on testnet. Nothing here can reach mainnet. */
import { Horizon, Memo, NetworkError, Networks, NotFoundError, rpc, TransactionBuilder, TransactionFailedError, type Keypair, type Transaction, xdr } from '@stellar/stellar-sdk'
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

export class Unconfirmed extends Error {
  readonly hash: string
  constructor(hash: string) {
    super(`Could not confirm transaction ${hash} on testnet`)
    this.hash = hash
  }
}

const isGatewayTimeout = (error: unknown) => error instanceof NetworkError && error.response.status === 504

/** A timeout leaves the outcome unknown. Only a missing record permits another submission. */
async function lookup(hash: string): Promise<Sent | undefined> {
  let missing = false
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) await sleep(2000)
    try {
      const record = await horizon.transactions().transaction(hash).call()
      if (record.hash !== hash) throw new Error('Horizon returned a different transaction')
      if (!record.successful) {
        const result = xdr.TransactionResult.fromXDR(record.result_xdr, 'base64').result
        const codes = ['tx_failed']
        // The lab deliberately attempts a payment from the frozen account.
        if (result.type === 'txFailed' && result.results.some(op =>
          op.type === 'opInner' && op.tr.type === 'payment' && op.tr.value.type === 'paymentSrcNotAuthorized')) {
          codes.push('op_src_not_authorized')
        }
        throw new Rejected(hash, codes)
      }
      return included(record)
    } catch (error) {
      missing = error instanceof NotFoundError
      if (!missing && !isGatewayTimeout(error)) throw error
    }
  }
  if (!missing) throw new Unconfirmed(hash)
  return undefined
}

export async function submit(tx: Transaction): Promise<Sent> {
  const hash = toHex(tx.hash())
  for (let attempt = 0; attempt < 3; attempt++) {
    let timedOut = false
    try {
      const response = await horizon.submitTransaction(tx)
      if (response.hash !== hash) throw new Error('Horizon returned a different transaction')
    } catch (error) {
      if (error instanceof TransactionFailedError) {
        const { transaction, operations } = error.getResultCodes()
        if (attempt && transaction === 'tx_bad_seq') {
          const sent = await lookup(hash)
          if (sent) return sent
        }
        throw new Rejected(hash, [transaction, ...operations])
      }
      if (!isGatewayTimeout(error)) throw error
      timedOut = true
    }
    const sent = await lookup(hash)
    if (sent) return sent
    if (!timedOut) throw new Unconfirmed(hash)
  }
  throw new Unconfirmed(hash)
}

export const withKey = (key: Keypair): Signer => ({
  address: key.publicKey(),
  send(tx) {
    tx.sign(key)
    return submit(tx)
  },
  signCase: async (hash) => signHash(hash, key),
})
