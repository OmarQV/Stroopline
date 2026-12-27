/** Helpers to write a small ledger by hand. */
import { FixtureSource, formatStroops, type AccountHistory, type HorizonRecord, type Label } from '../src/index.ts'

export const VICTIM = 'GVICTIM', THIEF = 'GTHIEF', FRIEND = 'GFRIEND', MIDDLE = 'GMIDDLE', EXCHANGE = 'GEXCHANGE'
export const input = { victims: [VICTIM], receiver: THIEF, since: '2026-01-01T00:00:00Z' }

const asset = (name: string, prefix = '') => {
  const [code, issuer] = name.split(':')
  return issuer
    ? { [`${prefix}asset_type`]: 'credit_alphanum4', [`${prefix}asset_code`]: code, [`${prefix}asset_issuer`]: issuer }
    : { [`${prefix}asset_type`]: 'native' }
}

type Step = [type: string, from: string, to: string, fields: HorizonRecord]
export const pay = (from: string, to: string, amount: string, name = 'XLM', memo?: string): Step =>
  ['payment', from, to, { amount, ...asset(name), to_muxed_id: memo }]
/** One contract call and the balances it changed, in order. */
export const call = (account: string, ...changes: [from: string, to: string, amount: string, name: string][]): Step =>
  ['invoke_host_function', account, account, { asset_balance_changes: changes.map(([from, to, amount, name]) => ({ from, to, amount, ...asset(name) })) }]
export const swap = (account: string, sold: string, soldName: string, bought: string, boughtName: string): Step =>
  ['path_payment_strict_send', account, account, { source_amount: sold, amount: bought, ...asset(soldName, 'source_'), ...asset(boughtName) }]

/** A tiny ledger: step N happens in ledger N. Balances are what Horizon would report today. */
export function ledger(steps: Step[], balances: Record<string, Record<string, string>>, extra: {
  labels?: Record<string, Label>
  data?: Record<string, Record<string, string>>
  /** Extra fields of an account, or of its balance when the key is 'account asset'. */
  fields?: Record<string, HorizonRecord>
  frozenByVote?: string[]
  /** Stop here instead of at the last step. */
  asOfLedger?: number
} = {}) {
  const histories: Record<string, AccountHistory> = {}
  const accounts: Record<string, HorizonRecord> = {}
  for (const account of new Set([...Object.keys(balances), ...steps.flatMap(([, from, to]) => [from, to])])) {
    const lines = Object.entries(balances[account] ?? {}).map(([name, balance]) => ({ balance, ...asset(name), ...(name !== 'XLM' && { is_authorized: true }), ...extra.fields?.[`${account} ${name}`] }))
    accounts[account] = { balances: lines, data: extra.data?.[account] ?? {}, ...extra.fields?.[account] }
    histories[account] = { operations: [], transactions: [], effects: [], movedLater: false }
  }
  steps.forEach(([type, from, to, fields], index) => {
    const id = String((BigInt(index + 1) << 32n) + 1n)
    const operation = { id, paging_token: id, type, from, to, transaction_hash: `tx${index + 1}`, created_at: '2026-01-02T00:00:00Z', ...fields }
    for (const account of new Set([from, to])) histories[account]!.operations.push(operation)
  })
  return new FixtureSource({ network: 'testnet', ledger: steps.length, accounts, histories, labels: extra.labels ?? {}, frozenByVote: extra.frozenByVote ?? [] }, extra.asOfLedger)
}

export const exchange = { [EXCHANGE]: { name: 'Exchange', tags: ['exchange'] } }
export const units = (stroops: bigint) => formatStroops(stroops).replace(/\.?0+$/, '')
