/** Where account histories come from: the live network, or a saved fixture. */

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
}

const HORIZON: Record<Network, string> = {
  mainnet: 'https://horizon.stellar.org',
  testnet: 'https://horizon-testnet.stellar.org',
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

async function getJson(url: string): Promise<HorizonRecord | null> {
  for (let attempt = 1; ; attempt++) {
    let failure: string
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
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
}
