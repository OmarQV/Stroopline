/** Where account histories come from: the live network, or a saved fixture. */
import { FROZEN_LIST, readFrozenList } from './vote.ts'

// Horizon records are external data with dozens of shapes. Only movements.ts reads their fields.
export type HorizonRecord = Record<string, any>

export type Network = 'mainnet' | 'testnet'

export interface AccountHistory {
  operations: HorizonRecord[]
  transactions: HorizonRecord[]
  effects: HorizonRecord[]
  /** True if the account was used after the source's ledger, so its balance today is not its balance then. */
  movedLater: boolean
}

export interface Label {
  name: string
  tags: string[]
}

export interface Source {
  readonly network: Network
  /** Histories end at this ledger, so the same question gets the same answer on another day. */
  readonly asOfLedger: number
  /** Full history of an account, or 'too-busy' when it has more records than we are willing to read. */
  history(account: string): Promise<AccountHistory | 'too-busy'>
  /** The account as it is today, or null if it does not exist. Horizon does not serve past balances. */
  account(account: string): Promise<HorizonRecord | null>
  label(account: string): Promise<Label | null>
  /** What the validators have frozen today. See vote.ts for its form. */
  frozenByVote(): Promise<ReadonlySet<string>>
}

const HORIZON: Record<Network, string> = {
  mainnet: 'https://horizon.stellar.org',
  testnet: 'https://horizon-testnet.stellar.org',
}
/** Horizon does not serve network settings. Any one of these answers for the network. */
const RPC: Record<Network, string[]> = {
  mainnet: ['https://mainnet.sorobanrpc.com', 'https://rpc.lightsail.network', 'https://soroban-rpc.mainnet.stellar.gateway.fm'],
  testnet: ['https://soroban-testnet.stellar.org'],
}
const DIRECTORY = 'https://api.stellar.expert/explorer/directory'
const PAGE_SIZE = 200
const MAX_PAGES = 5
// One operation can produce several effects.
const MAX_EFFECT_PAGES = MAX_PAGES * 4
const MAX_ATTEMPTS = 4
/** The only effects movements.ts needs. The rest repeat what operations already say. */
const USED_EFFECTS = new Set(['trade', 'account_credited', 'account_debited'])
const UNUSED_FIELDS = new Set(['_links', 'signatures', 'parameters', 'envelope_xdr', 'result_xdr', 'result_meta_xdr', 'fee_meta_xdr'])

async function getJson(url: string, request?: RequestInit): Promise<HorizonRecord | null> {
  for (let attempt = 1; ; attempt++) {
    let failure: string
    try {
      const response = await fetch(url, { ...request, signal: AbortSignal.timeout(20_000) })
      if (response.status === 404) return null
      if (response.ok) return (await response.json()) as HorizonRecord
      failure = `HTTP ${response.status}`
      if (response.status !== 429 && response.status < 500) throw new Error(`${failure} from ${url}`)
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('HTTP ')) throw error
      failure = String(error)
    }
    if (attempt === MAX_ATTEMPTS) throw new Error(`Gave up on ${url}: ${failure}`)
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
  }
}

/** Independent, optional comparison for the report. A live check cannot
 * replace a snapshot or prove the state at a historical ledger. */
export async function compareFreezeSources(network: Network) {
  const observed = await Promise.all(RPC[network].map(async url => {
    const host = new URL(url).hostname
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLedgerEntries', params: { keys: [FROZEN_LIST] } }),
      })
      if (!response.ok) throw new Error('RPC unavailable')
      const { result } = await response.json()
      if (!Array.isArray(result?.entries) || result.entries.length !== 1 ||
          result.entries[0].key !== FROZEN_LIST || !Number.isSafeInteger(result.latestLedger)) throw new Error('Missing setting')
      const xdr: string = result.entries[0].xdr
      readFrozenList(xdr)
      return { host, ledger: Number(result.latestLedger), xdr }
    } catch { return { host, ledger: null, xdr: null } }
  }))
  const replies = observed.filter(item => item.xdr !== null)
  const status = new Set(replies.map(item => item.xdr)).size > 1 ? 'different'
    : replies.length > 1 ? 'match' : replies.length === 1 ? 'single' : 'unavailable'
  return { status, at: new Date().toISOString(), observed } as const
}

async function readFrozenByVote(network: Network): Promise<string[]> {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLedgerEntries', params: { keys: [FROZEN_LIST] } })
  const ask = async (url: string) => {
    const entries = (await getJson(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body }))?.result?.entries
    if (!Array.isArray(entries)) throw new Error(`No answer from ${url}`)
    if (entries.length !== 1 || entries[0]?.key !== FROZEN_LIST) throw new Error(`Missing CAP-77 setting from ${url}`)
    return readFrozenList(entries[0].xdr)
  }
  return Promise.any(RPC[network].map(ask)).catch(() => {
    throw new Error('Could not read which accounts the validators have frozen')
  })
}

const trim = (record: HorizonRecord): HorizonRecord =>
  Object.fromEntries(Object.entries(record).filter(([field]) => !UNUSED_FIELDS.has(field)))

const ledgerOf = (record: HorizonRecord): number => Number(BigInt(String(record.paging_token).split('-')[0]!) >> 32n)

function cutAt(ledger: number, history: AccountHistory): AccountHistory {
  let { movedLater } = history
  const upTo = (records: HorizonRecord[]) => {
    const kept = records.filter((record) => ledgerOf(record) <= ledger)
    movedLater ||= kept.length < records.length
    return kept
  }
  const [operations, transactions, effects] = [upTo(history.operations), upTo(history.transactions), upTo(history.effects)]
  return { operations, transactions, effects, movedLater }
}

export class HorizonSource implements Source {
  readonly network: Network
  readonly asOfLedger: number
  readonly histories = new Map<string, AccountHistory | 'too-busy'>()
  readonly accounts = new Map<string, HorizonRecord | null>()
  readonly labels = new Map<string, Label | null>()
  private frozen?: Promise<ReadonlySet<string>>

  private constructor(network: Network, asOfLedger: number) {
    this.network = network
    this.asOfLedger = asOfLedger
  }

  /** Reads up to the given ledger, or up to the latest one. */
  static async open(network: Network, asOfLedger?: number): Promise<HorizonSource> {
    const latest = Number((await getJson(HORIZON[network]))?.history_latest_ledger)
    if (!Number.isSafeInteger(latest)) throw new Error(`Horizon did not say which ${network} ledger is the latest`)
    if (asOfLedger !== undefined && asOfLedger > latest) throw new Error(`Ledger ${asOfLedger} is not on ${network} yet`)
    return new HorizonSource(network, asOfLedger ?? latest)
  }

  async history(account: string): Promise<AccountHistory | 'too-busy'> {
    const cached = this.histories.get(account)
    if (cached) return cached
    const history = await this.load(account)
    this.histories.set(account, history)
    return history
  }

  async account(account: string): Promise<HorizonRecord | null> {
    const cached = this.accounts.get(account)
    if (cached !== undefined) return cached
    const record = await getJson(`${HORIZON[this.network]}/accounts/${account}`)
    this.accounts.set(account, record && trim(record))
    return record && trim(record)
  }

  async label(account: string): Promise<Label | null> {
    const cached = this.labels.get(account)
    if (cached !== undefined) return cached
    // The directory describes mainnet accounts only.
    const entry = this.network === 'mainnet' ? await getJson(`${DIRECTORY}/${account}`) : null
    const label = entry?.name ? { name: String(entry.name), tags: (entry.tags ?? []).map(String) } : null
    this.labels.set(account, label)
    return label
  }

  frozenByVote(): Promise<ReadonlySet<string>> {
    return (this.frozen ??= readFrozenByVote(this.network).then((list) => new Set(list)))
  }

  /** One transaction with its operations and effects, or null if the network does not have it. */
  async transaction(hash: string): Promise<AccountHistory | null> {
    const base = `${HORIZON[this.network]}/transactions/${hash}`
    const transaction = await getJson(base)
    if (!transaction) return null
    const [operations, effects] = await Promise.all([this.pages(`${base}/operations`, 1), this.pages(`${base}/effects`, MAX_EFFECT_PAGES)])
    return { operations: operations ?? [], transactions: [trim(transaction)], effects: effects ?? [], movedLater: false }
  }

  private async load(account: string): Promise<AccountHistory | 'too-busy'> {
    const base = `${HORIZON[this.network]}/accounts/${account}`
    const operations = await this.pages(`${base}/operations`, MAX_PAGES)
    if (!operations) return 'too-busy'
    // Failed transactions move nothing but still charge a fee.
    const [transactions, effects] = await Promise.all([
      this.pages(`${base}/transactions?include_failed=true`, MAX_PAGES),
      this.pages(`${base}/effects`, MAX_EFFECT_PAGES),
    ])
    if (!transactions || !effects) return 'too-busy'
    const history = cutAt(this.asOfLedger, { operations, transactions, effects, movedLater: false })
    return { ...history, effects: history.effects.filter((effect) => USED_EFFECTS.has(effect.type)) }
  }

  /** Records in ledger order until the end or past asOfLedger, or null when that takes more than maxPages. */
  private async pages(url: string, maxPages: number): Promise<HorizonRecord[] | null> {
    const records: HorizonRecord[] = []
    let cursor = ''
    for (let page = 0; page < maxPages; page++) {
      const query = `${url.includes('?') ? '&' : '?'}order=asc&limit=${PAGE_SIZE}${cursor && `&cursor=${cursor}`}`
      const batch: HorizonRecord[] = (await getJson(url + query))?._embedded.records ?? []
      records.push(...batch.map(trim))
      if (batch.length < PAGE_SIZE || ledgerOf(batch.at(-1)!) > this.asOfLedger) return records
      cursor = batch.at(-1)!.paging_token
    }
    return null
  }
}

export interface Fixture {
  network: Network
  /** Last ledger the saved histories cover. */
  ledger: number
  accounts: Record<string, HorizonRecord | null>
  histories: Record<string, AccountHistory | 'too-busy'>
  labels: Record<string, Label | null>
  /** What the validators had frozen when it was saved. */
  frozenByVote: string[]
}

export class FixtureSource implements Source {
  readonly network: Network
  readonly asOfLedger: number
  private readonly fixture: Fixture

  constructor(fixture: Fixture, asOfLedger = fixture.ledger) {
    if (asOfLedger > fixture.ledger) throw new Error(`This fixture ends at ledger ${fixture.ledger}`)
    this.network = fixture.network
    this.asOfLedger = asOfLedger
    this.fixture = fixture
  }

  async history(account: string): Promise<AccountHistory | 'too-busy'> {
    const history = this.fixture.histories[account]
    if (!history) throw new Error(`Account ${account} is not in this fixture`)
    return history === 'too-busy' ? history : cutAt(this.asOfLedger, history)
  }

  async account(account: string): Promise<HorizonRecord | null> {
    const record = this.fixture.accounts[account]
    if (record === undefined) throw new Error(`Account ${account} is not in this fixture`)
    return record
  }

  async label(account: string): Promise<Label | null> {
    return this.fixture.labels[account] ?? null
  }

  async frozenByVote(): Promise<ReadonlySet<string>> {
    return new Set(this.fixture.frozenByVote)
  }

  /** What the saved accounts know about a transaction, or null if they do not have it. */
  async transaction(hash: string): Promise<AccountHistory | null> {
    for (const history of Object.values(this.fixture.histories)) {
      if (history === 'too-busy') continue
      const transactions = history.transactions.filter((record) => record.hash === hash)
      const of = (records: HorizonRecord[]) => records.filter((record) => record.transaction_hash === hash)
      if (transactions.length) return { operations: of(history.operations), transactions, effects: history.effects, movedLater: false }
    }
    return null
  }
}
