/** Where account histories come from: the live network, or a saved fixture. */

// Horizon records are external data with dozens of shapes. Only movements.ts reads their fields.
export type HorizonRecord = Record<string, any>

export interface AccountHistory {
  /** Current account record, or null if the account no longer exists. */
  account: HorizonRecord | null
  operations: HorizonRecord[]
  transactions: HorizonRecord[]
  effects: HorizonRecord[]
}

export interface Label {
  name: string
  tags: string[]
}

export interface Source {
  /** Full history of an account, or 'too-busy' when it has more records than we are willing to read. */
  history(account: string): Promise<AccountHistory | 'too-busy'>
  label(account: string): Promise<Label | null>
}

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

export class HorizonSource implements Source {
  readonly histories = new Map<string, AccountHistory | 'too-busy'>()
  readonly labels = new Map<string, Label | null>()
  private readonly horizon: string
  private readonly directory: string

  constructor(horizon = 'https://horizon.stellar.org', directory = 'https://api.stellar.expert/explorer/directory') {
    this.horizon = horizon
    this.directory = directory
  }

  async history(account: string): Promise<AccountHistory | 'too-busy'> {
    const cached = this.histories.get(account)
    if (cached) return cached
    const history = await this.load(account)
    this.histories.set(account, history)
    return history
  }

  async label(account: string): Promise<Label | null> {
    const cached = this.labels.get(account)
    if (cached !== undefined) return cached
    const entry = await getJson(`${this.directory}/${account}`)
    const label = entry?.name ? { name: String(entry.name), tags: (entry.tags ?? []).map(String) } : null
    this.labels.set(account, label)
    return label
  }

  private async load(account: string): Promise<AccountHistory | 'too-busy'> {
    const base = `${this.horizon}/accounts/${account}`
    const operations = await this.pages(`${base}/operations`, MAX_PAGES)
    if (!operations) return 'too-busy'
    // Failed transactions move nothing but still charge a fee.
    const [record, transactions, effects] = await Promise.all([
      getJson(base),
      this.pages(`${base}/transactions?include_failed=true`, MAX_PAGES),
      this.pages(`${base}/effects`, MAX_EFFECT_PAGES),
    ])
    if (!transactions || !effects) return 'too-busy'
    return {
      account: record && trim(record),
      operations,
      transactions,
      effects: effects.filter((effect) => USED_EFFECTS.has(effect.type)),
    }
  }

  /** Every record in ledger order, or null when there are more than maxPages. */
  private async pages(url: string, maxPages: number): Promise<HorizonRecord[] | null> {
    const records: HorizonRecord[] = []
    let cursor = ''
    for (let page = 0; page < maxPages; page++) {
      const query = `${url.includes('?') ? '&' : '?'}order=asc&limit=${PAGE_SIZE}${cursor && `&cursor=${cursor}`}`
      const batch: HorizonRecord[] = (await getJson(url + query))?._embedded.records ?? []
      records.push(...batch.map(trim))
      if (batch.length < PAGE_SIZE) return records
      cursor = batch.at(-1)!.paging_token
    }
    return null
  }
}

export interface Fixture {
  histories: Record<string, AccountHistory | 'too-busy'>
  labels: Record<string, Label | null>
}

export class FixtureSource implements Source {
  private readonly fixture: Fixture

  constructor(fixture: Fixture) {
    this.fixture = fixture
  }

  async history(account: string): Promise<AccountHistory | 'too-busy'> {
    const history = this.fixture.histories[account]
    if (!history) throw new Error(`Account ${account} is not in this fixture`)
    return history
  }

  async label(account: string): Promise<Label | null> {
    return this.fixture.labels[account] ?? null
  }
}
