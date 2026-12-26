import { hashCase, whoCanAct, writeCaseFile, type Action, type Case, type CaseFile } from '../../engine/src/index.ts'
import { amount, short } from '../../engine/src/report.ts'
import { action as button, download, el, external } from './dom.ts'
import { signCase } from './wallet.ts'
import { advice, code, request, STATE_OF, STATES, tidy, when, type State } from './words.ts'

const explorer = ({ network }: Case) => `https://stellar.expert/explorer/${network === 'mainnet' ? 'public' : 'testnet'}`
const total = (parts: Action[]) => parts.reduce((sum, { stroops }) => sum + stroops, 0n)
const plural = (count: number, one: string) => `${count.toLocaleString('en')} ${one}${count === 1 ? '' : 's'}`

function accountLink(subject: Case, account: string): Node | string {
  if (!/^[GC][A-Z2-7]{55}$/.test(account)) return account
  const link = external(`${explorer(subject)}/${account.startsWith('C') ? 'contract' : 'account'}/${account}`, short(account))
  link.title = account
  return link
}

function table(caption: string, headings: string[], rows: (Node | string)[][]): HTMLElement {
  return el('div', { className: 'scroll', tabIndex: 0 }, el('table', {},
    el('caption', {}, caption),
    el('thead', {}, el('tr', {}, ...headings.map((heading) => el('th', { scope: 'col' }, heading)))),
    el('tbody', {}, ...rows.map((cells) => el('tr', {}, ...cells.map((cell) => el('td', {}, cell))))),
  ))
}

/** One bar per asset: every part of the reported money, by what can be done about it. */
function bar(asset: string, actions: Action[]): HTMLElement {
  const all = total(actions)
  const parts = (Object.keys(STATES) as State[])
    .map((state) => ({ state, stroops: total(actions.filter(({ step }) => STATE_OF[step] === state)) }))
    .filter(({ stroops }) => stroops > 0n)
  const strip = el('div', { className: 'strip', ariaHidden: 'true' }, ...parts.map(({ state, stroops }) => {
    const part = el('span', { className: state, title: `${STATES[state]}: ${tidy(stroops)}` })
    part.style.flexGrow = String(Number(stroops * 10_000n / all))
    return part
  }))
  return el('div', { className: 'asset' },
    el('h3', { title: asset }, `${tidy(all)} ${code(asset)}`),
    strip,
    el('ul', { className: 'key' }, ...parts.map(({ state, stroops }) =>
      el('li', { className: state }, `${STATES[state]}: `, el('b', {}, tidy(stroops))))),
  )
}

function part(action: Action, subject: Case, hash: string): HTMLElement {
  const { account, asset, stroops, name, payments, otherMoney, step } = action
  const copy = button('Copy the request', async () => {
    await navigator.clipboard.writeText(request(action, subject, hash))
    copy.querySelector('button')!.textContent = 'Copied'
  }, 'quiet')
  return el('li', { className: STATE_OF[step] },
    el('h3', {}, `${tidy(stroops)} ${code(asset)}`),
    el('p', {}, STATES[STATE_OF[step]], ', in ', accountLink(subject, account), name ? ` (${name})` : ''),
    el('p', {}, advice(action)),
    otherMoney !== null && otherMoney > 0n && el('p', { className: 'small' }, `The same balance holds ${tidy(otherMoney)} that is not part of the report.`),
    payments.length > 0 && el('details', {},
      el('summary', {}, `${plural(payments.length, 'payment')} to look up`),
      table('Times are UTC', ['Time', 'Amount', 'Memo', 'Transaction'], payments.map(({ at, stroops: sent, memo, tx }) =>
        [when(at), amount(sent), memo ?? 'none', tx ? external(`${explorer(subject)}/tx/${tx}`, short8(tx)) : ''])),
    ),
    step !== 'none' && copy,
  )
}

const short8 = (hash: string) => `${hash.slice(0, 8)}…`

export async function caseView(file: CaseFile): Promise<HTMLElement> {
  const { case: subject } = file
  // Never the hash the file claims.
  const hash = await hashCase(subject)
  const actions = whoCanAct(subject)
  const assets = [...new Set(actions.map(({ asset }) => asset))]
  const save = (signed: CaseFile) => download(`stroopline-${hash.slice(0, 8)}.case.json`, writeCaseFile(signed))

  return el('article', { className: 'case' },
    el('header', {},
      el('p', {}, 'Taken from ', accountLink(subject, subject.input.victim), ', first received by ', accountLink(subject, subject.input.receiver),
        `, from ${when(subject.input.since)} UTC. Read on ${subject.network} up to ledger ${subject.asOfLedger.toLocaleString('en')}.`),
      el('div', { className: 'actions' },
        button('Download the case', async () => save(file)),
        !file.signature && button('Sign it with your wallet', async () => save({ case: subject, hash, signature: await signCase(hash) }), 'quiet'),
      ),
    ),
    el('h2', {}, 'Where the money is'),
    ...assets.map((asset) => bar(asset, actions.filter((action) => action.asset === asset))),
    el('h2', {}, 'Who can act, most urgent first'),
    el('ol', { className: 'parts' }, ...actions.map((action) => part(action, subject, hash))),
    el('h2', {}, 'Does it add up?'),
    table('Received + converted in = held + delivered + converted out + fees + unexplained',
      ['Asset', 'Received', 'Converted in', 'Held', 'Delivered', 'Converted out', 'Fees', 'Unexplained'],
      subject.balances.map((b) => [code(b.asset), ...[b.received, b.convertedIn, b.held, b.delivered, b.convertedOut, b.fees, b.unexplained].map(amount)])),
    subject.unsupported.length > 0 && el('p', {}, `Operations it could not read: ${subject.unsupported.join(', ')}.`),
    el('details', {},
      el('summary', {}, `Every step: ${plural(subject.movements.length, 'movement')}`),
      table('Times are UTC', ['Time', 'From', 'To', 'Sent', 'Of it, reported', 'Memo', 'Transaction'], subject.movements.map((m) => [
        when(m.at), accountLink(subject, m.from), m.to === null ? 'network fee' : accountLink(subject, m.to), `${amount(m.sent.stroops)} ${code(m.sent.asset)}`,
        amount(m.reported), m.memo ?? '', m.tx ? external(`${explorer(subject)}/tx/${m.tx}`, short8(m.tx)) : '',
      ])),
    ),
    el('p', { className: 'small hash' }, `SHA-256 ${hash}`),
  )
}
