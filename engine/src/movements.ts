import { toStroops } from './amounts.ts'
import type { AccountHistory, HorizonRecord } from './source.ts'

export const XLM = 'XLM'
/** Stands for any claimable balance. Money sent there waits for its claimant. */
export const CLAIMABLE = 'claimable-balance'

export interface Money {
  /** 'XLM' or 'CODE:ISSUER'. The code alone never identifies an asset. */
  asset: string
  stroops: bigint
}

/** One balance change. When `from` and `to` are the same account, it swapped one asset for another. */
export interface Movement {
  /** Position in the ledger: operation id, then index within the operation. */
  order: [bigint, number]
  tx: string | null
  at: string
  from: string
  /** Null for network fees. */
  to: string | null
  sent: Money
  received: Money
  memo: string | null
}

/** Operations that change balances in ways this engine does not read yet. */
const UNSUPPORTED = new Set([
  'liquidity_pool_deposit',
  'liquidity_pool_withdraw',
  'clawback_claimable_balance',
  'inflation',
])

function assetOf(record: HorizonRecord, prefix = ''): string {
  if (record[`${prefix}asset_type`] === 'native') return XLM
  return `${record[`${prefix}asset_code`]}:${record[`${prefix}asset_issuer`]}`
}

/** 'XLM' for the native asset, which nobody issues. */
export const issuerOf = (asset: string): string => asset.split(':')[1] ?? XLM

function memoOf(transaction: HorizonRecord | undefined, record: HorizonRecord): string | null {
  // Muxed destinations carry the customer id in the address instead of the memo.
  return record.to_muxed_id ?? record.destination_muxed_id ?? transaction?.memo ?? null
}

export interface ParsedHistory {
  movements: Movement[]
  /** Balance-changing operation types that were seen but not read. */
  unsupported: string[]
}

interface Leg {
  index: number
  from: string
  to: string
  money: Money
  detail: HorizonRecord
}

/**
 * What an account gave to contracts and got back from them in one operation, when it is one asset for another: a trade.
 * What comes from a victim is the theft, never the result of a trade.
 */
function tradeOf(account: string, legs: Leg[], victims: string[]): { legs: Leg[]; sent: Money; received: Money } | null {
  const mine = legs.filter(({ from, to }) => (from === account && to.startsWith('C')) || (to === account && from.startsWith('C')))
  if (mine.some(({ from, to }) => victims.includes(from) || victims.includes(to))) return null
  const net = new Map<string, bigint>()
  for (const { from, money } of mine) net.set(money.asset, (net.get(money.asset) ?? 0n) + (from === account ? -money.stroops : money.stroops))
  const [sent, ...moreSent] = [...net].filter(([, stroops]) => stroops < 0n), [received, ...moreReceived] = [...net].filter(([, stroops]) => stroops > 0n)
  if (!sent || !received || moreSent.length > 0 || moreReceived.length > 0) return null
  return { legs: mine, sent: { asset: sent[0], stroops: -sent[1] }, received: { asset: received[0], stroops: received[1] } }
}

export function readMovements(account: string, history: AccountHistory, victims: string[] = []): ParsedHistory {
  const transactions = new Map(history.transactions.map((tx) => [tx.hash, tx]))
  const operations = new Map(history.operations.map((op) => [op.id as string, op]))
  const credited = new Map<string, HorizonRecord>()
  const movements: Movement[] = []
  const unsupported = new Set<string>()

  const add = (op: HorizonRecord, index: number, from: string, to: string | null, sent: Money, received = sent, detail = op) => {
    if (sent.stroops === 0n) return
    const memo = memoOf(transactions.get(op.transaction_hash), detail)
    movements.push({ order: [BigInt(op.id), index], tx: op.transaction_hash ?? null, at: op.created_at, from, to, sent, received, memo })
  }

  for (const effect of history.effects) {
    const [operationId = '', index = '0'] = String(effect.id).split('-')
    const id = BigInt(operationId).toString()
    const op = operations.get(id)
    if (effect.type !== 'trade') {
      // Transaction histories also include sponsorship removals after the credit.
      if (effect.type === 'account_credited') credited.set(id, effect)
    } else if (!op?.type.startsWith('path_payment')) {
      // Path payments also emit trades, but their operation already states both sides.
      const sold = { asset: assetOf(effect, 'sold_'), stroops: toStroops(effect.sold_amount) }
      const bought = { asset: assetOf(effect, 'bought_'), stroops: toStroops(effect.bought_amount) }
      // A resting offer can be taken by someone else's operation, which is not in this account's list.
      add(op ?? { id, created_at: effect.created_at }, Number(index), account, account, sold, bought)
    }
  }

  for (const op of history.operations) {
    switch (op.type) {
      case 'create_account':
        add(op, 0, op.funder, op.account, { asset: XLM, stroops: toStroops(op.starting_balance) })
        break
      case 'payment':
        add(op, 0, op.from, op.to, { asset: assetOf(op), stroops: toStroops(op.amount) })
        break
      case 'path_payment_strict_send':
      case 'path_payment_strict_receive':
        add(op, 0, op.from, op.to,
          { asset: assetOf(op, 'source_'), stroops: toStroops(op.source_amount) },
          { asset: assetOf(op), stroops: toStroops(op.amount) })
        break
      case 'account_merge': {
        // The operation does not state the amount; its effect does.
        const effect = credited.get(op.id)
        if (effect) add(op, 0, op.account, op.into, { asset: XLM, stroops: toStroops(effect.amount) })
        break
      }
      case 'clawback':
        add(op, 0, op.from, issuerOf(assetOf(op)), { asset: assetOf(op), stroops: toStroops(op.amount) })
        break
      case 'create_claimable_balance':
        if (op.source_account === account) {
          add(op, 0, account, CLAIMABLE, { asset: op.asset === 'native' ? XLM : op.asset, stroops: toStroops(op.amount) })
        }
        break
      case 'claim_claimable_balance': {
        const effect = credited.get(op.id)
        if (effect) add(op, 0, CLAIMABLE, account, { asset: assetOf(effect), stroops: toStroops(effect.amount) })
        break
      }
      case 'invoke_host_function': {
        // Mints have no sender and burns have no receiver: the issuer stands in for both.
        const legs = ((op.asset_balance_changes ?? []) as HorizonRecord[]).map((detail, index): Leg => {
          const money = { asset: assetOf(detail), stroops: toStroops(detail.amount) }
          return { index, from: detail.from || issuerOf(money.asset), to: detail.to || issuerOf(money.asset), money, detail }
        })
        // For everyone in the operation, so that it reads the same from any of their histories.
        const traded = new Set<Leg>()
        for (const holder of new Set(legs.flatMap(({ from, to }) => [from, to]).filter((address) => !address.startsWith('C')))) {
          const trade = tradeOf(holder, legs, victims)
          if (!trade) continue
          for (const leg of trade.legs) traded.add(leg)
          add(op, trade.legs[0]!.index, holder, holder, trade.sent, trade.received)
        }
        for (const leg of legs) if (!traded.has(leg)) add(op, leg.index, leg.from, leg.to, leg.money, leg.money, leg.detail)
        break
      }
      default:
        if (UNSUPPORTED.has(op.type)) unsupported.add(op.type)
    }
  }

  for (const tx of history.transactions) {
    if (tx.fee_account !== account) continue
    const fee = { asset: XLM, stroops: BigInt(tx.fee_charged) }
    movements.push({ order: [BigInt(tx.paging_token), 0], tx: tx.hash, at: tx.created_at, from: account, to: null, sent: fee, received: fee, memo: null })
  }

  return { movements, unsupported: [...unsupported] }
}

export const compareOrder = (a: Movement, b: Movement): number =>
  a.order[0] < b.order[0] ? -1 : a.order[0] > b.order[0] ? 1 : a.order[1] - b.order[1]
