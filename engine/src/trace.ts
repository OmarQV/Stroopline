import { toStroops } from './amounts.ts'
import { CLAIMABLE, XLM, compareOrder, issuerOf, readMovements, type Money, type Movement } from './movements.ts'
import type { AccountHistory, HorizonRecord, Label, Network, Source } from './source.ts'
import { isFrozenByVote } from './vote.ts'

export interface TraceInput {
  /** Accounts or contracts the money was taken from. */
  victims: string[]
  /** First account that received it. */
  receiver: string
  /** ISO time. Transfers from the victims to the receiver from this moment on are the reported funds. */
  since: string
  maxHops?: number
}

export type StopReason =
  | 'returned' // back to a victim
  | 'labelled-service' // a public directory names it as a custodian
  | 'memo-required' // the account itself asks for memos (SEP-29), as custodians do
  | 'issuer' // redeemed or burned
  | 'contract'
  | 'claimable-balance'
  | 'too-busy' // more history than we read: possibly an unlabelled service
  | 'below-minimum'
  | 'max-hops'
  | 'account-limit'

export interface Delivery {
  tx: string | null
  at: string
  from: string
  /** Reported funds in this payment. */
  stroops: bigint
  /** The whole payment, as whoever received it sees it. */
  paid: bigint
  memo: string | null
}

export interface Stop {
  account: string
  asset: string
  stroops: bigint
  reason: StopReason
  label: Label | null
  deliveries: Delivery[]
}

/** received + convertedIn = held + delivered + convertedOut + fees + unexplained */
export interface AssetBalance {
  asset: string
  received: bigint
  convertedIn: bigint
  held: bigint
  delivered: bigint
  convertedOut: bigint
  fees: bigint
  unexplained: bigint
}

export interface HeldBalance {
  account: string
  hop: number
  asset: string
  /** Reported funds still here. */
  held: bigint
  /** What the movements add up to, reported or not. */
  computed: bigint
  /** What the ledger says, or null when the account moved after `asOfLedger`. */
  actual: bigint | null
  /** False when the issuer has frozen it. Null for XLM or a closed account. */
  authorized: boolean | null
  /** True when Stellar's validators have frozen it. */
  frozenByVote: boolean
  label: Label | null
}

export interface TracedMovement extends Movement {
  /** Part of `sent` that is reported money. */
  reported: bigint
}

export interface Trace {
  network: Network
  /** Nothing after this ledger was considered. */
  asOfLedger: number
  /** What was asked, with defaults filled in. */
  input: Required<TraceInput>
  balances: AssetBalance[]
  holdings: HeldBalance[]
  stops: Stop[]
  movements: TracedMovement[]
  /** Balance-changing operations seen in followed accounts but not read. */
  unsupported: string[]
}

const DEFAULT_MAX_HOPS = 3
const MAX_ACCOUNTS = 40
/** Arrivals under 1/1000 of the reported funds are counted but not followed. */
export const MINIMUM_SHARE = 1000n
const SERVICE_TAGS = new Set(['exchange', 'anchor', 'custodian', 'wallet', 'memo-required'])

interface Lot {
  stroops: bigint
  reported: boolean
}

interface Followed {
  hop: number
  history: AccountHistory
  record: HorizonRecord | null
  movements: Movement[]
  unsupported: string[]
}

const sum = (values: Iterable<bigint>): bigint => {
  let total = 0n
  for (const value of values) total += value
  return total
}
const reportedIn = (lots: Lot[]): bigint => sum(lots.filter((lot) => lot.reported).map((lot) => lot.stroops))

/** Splits a converted amount across the lots that paid for it. The last lot takes the rounding. */
function convertLots(lots: Lot[], sent: bigint, received: bigint): Lot[] {
  let left = received
  return lots.map((lot, index) => {
    const stroops = index === lots.length - 1 ? left : (lot.stroops * received) / sent
    left -= stroops
    return { stroops, reported: lot.reported }
  })
}

class Totals extends Map<string, bigint> {
  add(key: string, stroops: bigint): void {
    if (stroops === 0n) return
    this.set(key, (this.get(key) ?? 0n) + stroops)
  }
}

/** Balances of every followed account, first in first out. */
class Books {
  readonly lots = new Map<string, Lot[]>()

  of(account: string, asset: string): Lot[] {
    const key = `${account}|${asset}`
    let lots = this.lots.get(key)
    if (!lots) this.lots.set(key, (lots = []))
    return lots
  }

  take(account: string, { asset, stroops }: Money): Lot[] {
    const lots = this.of(account, asset)
    const taken: Lot[] = []
    let left = stroops
    while (left > 0n) {
      const first = lots[0]
      if (!first) {
        // Spent more than we saw arrive. It cannot be reported money, or we would have seen it.
        taken.push({ stroops: left, reported: false })
        break
      }
      const part = first.stroops < left ? first.stroops : left
      taken.push({ stroops: part, reported: first.reported })
      first.stroops -= part
      left -= part
      if (first.stroops === 0n) lots.shift()
    }
    return taken
  }
}

/** The line an account holds for an asset, if it has one. */
export const balanceLine = (record: HorizonRecord | null, asset: string): HorizonRecord | undefined =>
  record?.balances.find((balance: HorizonRecord) =>
    asset === XLM ? balance.asset_type === 'native' : `${balance.asset_code}:${balance.asset_issuer}` === asset)

/** Zero when the account has no line for the asset. `authorized` is null for XLM, which has no issuer. */
export function balanceToday(record: HorizonRecord | null, asset: string): { stroops: bigint; authorized: boolean | null } {
  const line = balanceLine(record, asset)
  return { stroops: line ? toStroops(line.balance) : 0n, authorized: line?.is_authorized ?? null }
}

/** The ledger does not support the question that was asked. */
export class TraceError extends Error {}

/** `minimumShare` is only for measuring how much the result depends on it. Cases always use the default. */
export async function trace(source: Source, input: TraceInput, minimumShare = MINIMUM_SHARE): Promise<Trace> {
  const maxHops = input.maxHops ?? DEFAULT_MAX_HOPS
  const since = Date.parse(input.since)
  if (Number.isNaN(since)) throw new TraceError(`Invalid date: ${input.since}`)
  const victims = [...new Set(input.victims)]

  const isReported = (m: Movement) => victims.includes(m.from) && m.to === input.receiver && Date.parse(m.at) >= since
  const followed = new Map<string, Followed>()
  const stopped = new Map<string, StopReason>()
  const labels = new Map<string, Label | null>()

  /** Reads an account and follows it, unless there is a reason to stop there. */
  async function visit(account: string, hop: number): Promise<void> {
    if (victims.includes(account)) return void stopped.set(account, 'returned')
    if (account === CLAIMABLE) return void stopped.set(account, 'claimable-balance')
    if (account.startsWith('C')) return void stopped.set(account, 'contract')
    const label = await source.label(account)
    labels.set(account, label)
    if (hop > 0 && label?.tags.some((tag) => SERVICE_TAGS.has(tag))) return void stopped.set(account, 'labelled-service')
    if (hop > maxHops) return void stopped.set(account, 'max-hops')
    if (followed.size >= MAX_ACCOUNTS) return void stopped.set(account, 'account-limit')
    // Balance before history: if the account moves in between, the history shows it and the balance is not used.
    const record = await source.account(account)
    if (hop > 0 && record?.data?.['config.memo_required']) return void stopped.set(account, 'memo-required')
    const history = await source.history(account)
    if (history === 'too-busy') return void stopped.set(account, 'too-busy')
    followed.set(account, { hop, history, record, ...readMovements(account, history, victims) })
  }

  /** Runs every known movement in ledger order and says where reported money ended up. */
  function replay() {
    const unique = new Map<string, Movement>()
    for (const { movements } of followed.values()) {
      for (const movement of movements) unique.set(`${movement.order}|${movement.from}|${movement.to}`, movement)
    }
    const movements = [...unique.values()].sort(compareOrder)

    const books = new Books()
    const received = new Totals(), convertedIn = new Totals(), convertedOut = new Totals(), fees = new Totals()
    const traced: TracedMovement[] = []
    const arrivals: { movement: Movement; asset: string; stroops: bigint; hop: number }[] = []

    for (const movement of movements) {
      const { from, to, sent, received: arrived } = movement
      const sender = followed.get(from)
      let lots: Lot[]
      if (isReported(movement)) {
        lots = [{ stroops: sent.stroops, reported: true }]
        received.add(sent.asset, sent.stroops)
      } else {
        lots = sender ? books.take(from, sent) : [{ stroops: sent.stroops, reported: false }]
      }
      const reported = reportedIn(lots)
      if (reported > 0n) traced.push({ ...movement, reported })

      if (to === null) {
        fees.add(sent.asset, reported)
        continue
      }
      if (sent.asset !== arrived.asset) {
        lots = convertLots(lots, sent.stroops, arrived.stroops)
        convertedOut.add(sent.asset, reported)
        convertedIn.add(arrived.asset, reportedIn(lots))
      }
      // An issuer holds none of its own asset: what it receives stops existing.
      if (followed.has(to) && to !== issuerOf(arrived.asset)) books.of(to, arrived.asset).push(...lots.map((lot) => ({ ...lot })))
      else if (reported > 0n) arrivals.push({ movement, asset: arrived.asset, stroops: reportedIn(lots), hop: sender!.hop + 1 })
    }
    return { books, received, convertedIn, convertedOut, fees, traced, arrivals }
  }

  await visit(input.receiver, 0)
  if (!followed.has(input.receiver)) throw new TraceError(`Cannot follow ${input.receiver}: ${stopped.get(input.receiver)}`)

  // Each pass can reveal new accounts. Reading them may change earlier results, so replay from the start.
  let run = replay()
  for (;;) {
    const totals = new Totals()
    const hops = new Map<string, number>()
    for (const { movement, asset, stroops, hop } of run.arrivals) {
      if (movement.to === issuerOf(asset)) continue
      totals.add(`${movement.to}|${asset}`, stroops)
      hops.set(movement.to!, Math.min(hop, hops.get(movement.to!) ?? hop))
    }
    const isMaterial = (account: string) =>
      [...totals].some(([key, stroops]) => {
        const asset = key.slice(account.length + 1)
        return key.startsWith(`${account}|`)
          && stroops * minimumShare >= (run.received.get(asset) ?? 0n) + (run.convertedIn.get(asset) ?? 0n)
      })
    const next = [...hops].filter(([account]) => !stopped.has(account) && isMaterial(account))
    if (next.length === 0) break
    for (const [account, hop] of next) await visit(account, hop)
    run = replay()
  }

  for (const victim of victims) {
    if (!run.traced.some((m) => m.from === victim && isReported(m))) throw new TraceError(`No transfers from ${victim} to ${input.receiver} since that time`)
  }
  if (victims.length === 0) throw new TraceError('Nobody to follow the money from')
  const unvisited = new Set(run.arrivals.map(({ movement }) => movement.to!).filter((account) => !labels.has(account) && !stopped.has(account)))
  await Promise.all([...unvisited].map(async (account) => labels.set(account, await source.label(account))))

  const stops = new Map<string, Stop>()
  for (const { movement, asset, stroops } of run.arrivals) {
    const account = movement.to!
    const key = `${account}|${asset}`
    const reason = account === issuerOf(asset) ? 'issuer' : stopped.get(account) ?? 'below-minimum'
    const stop = stops.get(key)
      ?? { account, asset, stroops: 0n, reason, label: labels.get(account) ?? null, deliveries: [] }
    stop.stroops += stroops
    stop.deliveries.push({ tx: movement.tx, at: movement.at, from: movement.from, stroops, paid: movement.received.stroops, memo: movement.memo })
    stops.set(key, stop)
  }

  const held = new Totals(), unexplained = new Totals(), voted = await source.frozenByVote()
  const holdings: HeldBalance[] = []
  for (const [account, { hop, history, record }] of followed) {
    const touched = new Set(run.traced.flatMap((m) => [
      ...(m.from === account ? [m.sent.asset] : []),
      ...(m.to === account ? [m.received.asset] : []),
    ]))
    for (const asset of touched) {
      const lots = run.books.of(account, asset)
      const reported = reportedIn(lots)
      const { stroops, authorized } = balanceToday(record, asset)
      const actual = history.movedLater ? null : stroops
      // Never claim that more is held than the ledger shows.
      const confirmed = actual !== null && actual < reported ? actual : reported
      held.add(asset, confirmed)
      unexplained.add(asset, reported - confirmed)
      holdings.push({ account, hop, asset, held: confirmed, computed: sum(lots.map((lot) => lot.stroops)), actual, authorized, frozenByVote: isFrozenByVote(voted, account, asset), label: labels.get(account) ?? null })
    }
  }

  const delivered = new Totals()
  for (const stop of stops.values()) delivered.add(stop.asset, stop.stroops)

  const balances = [...new Set([...run.received.keys(), ...run.convertedIn.keys()])].map((asset): AssetBalance => {
    const of = (totals: Totals) => totals.get(asset) ?? 0n
    const balance = {
      asset, received: of(run.received), convertedIn: of(run.convertedIn), held: of(held), delivered: of(delivered),
      convertedOut: of(run.convertedOut), fees: of(run.fees), unexplained: of(unexplained),
    }
    const accounted = balance.held + balance.delivered + balance.convertedOut + balance.fees + balance.unexplained
    if (balance.received + balance.convertedIn !== accounted) throw new Error(`Books do not balance for ${asset}`)
    return balance
  })

  return {
    network: source.network,
    asOfLedger: source.asOfLedger,
    input: { victims, receiver: input.receiver, since: new Date(since).toISOString(), maxHops },
    balances,
    holdings,
    stops: [...stops.values()].sort((a, b) => Number(b.stroops > a.stroops) - Number(b.stroops < a.stroops)),
    movements: run.traced,
    unsupported: [...new Set([...followed.values()].flatMap((entry) => entry.unsupported))],
  }
}
