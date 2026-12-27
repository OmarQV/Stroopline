import cases from '../../fixtures/cases.json'
import { hashCase, proposeFreeze, whoCanAct, writeCaseFile, type Action, type Case, type CaseFile } from '../../engine/src/index.ts'
import { amount, short } from '../../engine/src/report.ts'
import { action as button, download, el, external } from './dom.ts'
import { Dots } from './dots.ts'
import { say } from './lang.ts'
import { signCase } from './wallet.ts'
import { watchView } from './watch-view.ts'
import { advice, arrival, code, nameOf, otherMoneyIn, request, STATE_OF, STATES, tidy, when } from './words.ts'

const explorer = ({ network }: Case) => `https://stellar.expert/explorer/${network === 'mainnet' ? 'public' : 'testnet'}`
const total = (parts: Action[]) => parts.reduce((sum, { stroops }) => sum + stroops, 0n)
const counted = (count: number, en: string, es: string) => `${count} ${say(en, es)}${count === 1 ? '' : 's'}`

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

/** One picture per asset: a thousand dots, each one a thousandth of the reported money, by what can be done about it. */
function picture(asset: string, actions: Action[]): HTMLElement {
  const all = total(actions)
  const parts = STATES
    .map((state) => ({ state, stroops: total(actions.filter(({ step }) => STATE_OF[step] === state)) }))
    .filter(({ stroops }) => stroops > 0n)
  const canvas = el('canvas', { className: 'thousand', ariaHidden: 'true' })
  const view = el('div', { className: 'asset' },
    el('h3', { title: asset }, `${tidy(all)} ${code(asset)}`),
    canvas,
    el('ul', { className: 'key' }, ...parts.map(({ state, stroops }) =>
      el('li', { className: state }, `${nameOf(state)}: `, el('b', {}, tidy(stroops))))),
  )
  // The canvas takes its colours and size from the page, so it is drawn once it is there.
  requestAnimationFrame(() => {
    const dots = new Dots(canvas, 1000, (width) => {
      const cols = width < 640 ? 50 : 100
      return { width: cols * 10, height: 10_000 / cols, radius: 3.6, places: { all: { x: 0, y: 0, cols, gap: 10 } } }
    }, 'all')
    let first = 0, passed = 0n
    for (const { state, stroops } of parts) {
      passed += stroops
      // Even the smallest part gets a dot.
      const end = Math.max(first + 1, Number(passed * 1000n / all))
      dots.colour([first, end], state)
      first = end
    }
  })
  return view
}

function part(action: Action, subject: Case, hash: string): HTMLElement {
  const { account, asset, stroops, name, payments, otherMoney, step } = action
  const said = arrival(action, subject)
  const copy = button(say('Copy the request', 'Copiar la solicitud'), async () => {
    await navigator.clipboard.writeText(request(action, subject, hash))
    copy.querySelector('button')!.textContent = say('Copied', 'Copiada')
  }, 'quiet')
  return el('li', { className: STATE_OF[step] },
    el('h3', {}, `${tidy(stroops)} ${code(asset)}`),
    el('p', {}, nameOf(STATE_OF[step]), say(', in ', ', en '), accountLink(subject, account), name ? ` (${name})` : ''),
    el('p', {}, advice(action)),
    said !== null && el('p', {}, said),
    otherMoney !== null && otherMoney > 0n && el('p', {}, otherMoneyIn(otherMoney)),
    payments.length > 0 && el('details', {},
      el('summary', {}, `${counted(payments.length, 'payment', 'pago')} ${say('to look up', 'por buscar')}`),
      table(utc(), say('Time|Whole payment|Of it, reported|Memo|Transaction', 'Hora|Pago completo|De eso, reportado|Memo|Transacción').split('|'), payments.map(({ at, stroops: reported, paid, memo, tx }) =>
        [when(at), amount(paid), amount(reported), memo ?? say('none', 'ninguno'), tx ? external(`${explorer(subject)}/tx/${tx}`, short8(tx)) : ''])),
    ),
    step !== 'none' && step !== 'frozen-by-vote' && copy,
  )
}

const utc = () => say('Times are UTC', 'Las horas son UTC')
const short8 = (hash: string) => `${hash.slice(0, 8)}…`

/** For the money that no issuer can freeze: what the validators of the network would vote on. */
function proposal(subject: Case, hash: string): HTMLElement[] {
  const draft = proposeFreeze(subject, hash)
  if (!draft) return []
  const voted = Object.values(cases).map((known) => ('voted' in known ? known.voted : null)).find((vote) => vote?.entry === draft.entry)
  const copy = button(say('Copy the setting', 'Copiar el ajuste'), async () => {
    await navigator.clipboard.writeText(draft.entry)
    copy.querySelector('button')!.textContent = say('Copied', 'Copiado')
  }, 'quiet')
  return [
    el('h2', {}, say('For Stellar’s validators', 'Para los validadores de Stellar')),
    el('p', {}, say(
      `No issuer can freeze XLM, but the validators of the network can, by a vote. This case gives them ${draft.accounts.length === 1 ? 'one account' : `${draft.accounts.length} accounts`}:`,
      `Ningún emisor puede congelar XLM, pero los validadores de la red sí, con un voto. Este caso les da ${draft.accounts.length === 1 ? 'una cuenta' : `${draft.accounts.length} cuentas`}:`,
    )),
    el('ul', {}, ...draft.accounts.map((account) => el('li', {}, accountLink(subject, account)))),
    voted ? el('p', {}, say('It is the same setting, byte for byte, that they voted for in ', 'Es el mismo ajuste, byte por byte, que votaron en '), external(voted.url, voted.name), '.')
      : el('p', {}, say('A freeze by vote is exceptional. A person has to finish the proposal, sign it and defend it.', 'Un congelamiento por voto es algo excepcional. Una persona tiene que terminar la propuesta, firmarla y defenderla.')),
    el('p', { className: 'small hash' }, draft.entry),
    el('div', { className: 'actions' },
      button(say('Download the proposal', 'Descargar la propuesta'), async () => download(`stroopline-${hash.slice(0, 8)}.proposal.md`, draft.document, 'text/markdown')), copy),
  ]
}

export async function caseView(file: CaseFile): Promise<HTMLElement> {
  const { case: subject } = file
  // Never the hash the file claims.
  const hash = await hashCase(subject)
  const actions = whoCanAct(subject)
  const assets = [...new Set(actions.map(({ asset }) => asset))]
  const save = (signed: CaseFile) => download(`stroopline-${hash.slice(0, 8)}.case.json`, writeCaseFile(signed))

  return el('article', { className: 'case' },
    el('header', {},
      el('p', {}, say('Taken from ', 'Salió de '), ...subject.input.victims.flatMap((victim, index) => [index ? ', ' : '', accountLink(subject, victim)]), say(', first received by ', ', lo recibió primero '), accountLink(subject, subject.input.receiver),
        say(`, from ${when(subject.input.since)} UTC. Read on ${subject.network} up to ledger ${subject.asOfLedger}.`, `, desde ${when(subject.input.since)} UTC. Leído en ${subject.network} hasta el ledger ${subject.asOfLedger}.`)),
      el('div', { className: 'actions' },
        button(say('Download the case', 'Descargar el caso'), async () => save(file)),
        !file.signature && button(say('Sign it with your wallet', 'Firmarlo con tu cartera'), async () => save({ case: subject, hash, signature: await signCase(hash) }), 'quiet'),
      ),
    ),
    el('h2', {}, say('Where the money is', 'Dónde está el dinero')),
    ...assets.map((asset) => picture(asset, actions.filter((action) => action.asset === asset))),
    el('h2', {}, say('Who can act, most urgent first', 'Quién puede actuar, lo más urgente primero')),
    el('ol', { className: 'parts' }, ...actions.map((action) => part(action, subject, hash))),
    ...proposal(subject, hash),
    ...watchView(subject),
    el('h2', {}, say('Does it add up?', '¿Cuadra?')),
    table(say('Received + converted in = held + delivered + converted out + fees + unexplained', 'Recibido + cambiado a este activo = en cuentas + entregado + cambiado a otros + comisiones + sin explicar'),
      say('Asset|Received|Converted in|Held|Delivered|Converted out|Fees|Unexplained', 'Activo|Recibido|Cambiado a este|En cuentas|Entregado|Cambiado a otros|Comisiones|Sin explicar').split('|'),
      subject.balances.map((b) => [code(b.asset), ...[b.received, b.convertedIn, b.held, b.delivered, b.convertedOut, b.fees, b.unexplained].map(amount)])),
    subject.unsupported.length > 0 && el('p', {}, `${say('Operations it could not read', 'Operaciones que no pudo leer')}: ${subject.unsupported.join(', ')}.`),
    el('details', {},
      el('summary', {}, `${say('Every step', 'Cada paso')}: ${counted(subject.movements.length, 'movement', 'movimiento')}`),
      table(utc(), say('Time|From|To|Sent|Of it, reported|Memo|Transaction', 'Hora|De|A|Enviado|De eso, reportado|Memo|Transacción').split('|'), subject.movements.map((m) => [
        when(m.at), accountLink(subject, m.from), m.to === null ? say('network fee', 'comisión de la red') : accountLink(subject, m.to), `${amount(m.sent.stroops)} ${code(m.sent.asset)}`,
        amount(m.reported), m.memo ?? '', m.tx ? external(`${explorer(subject)}/tx/${m.tx}`, short8(m.tx)) : '',
      ])),
    ),
    el('p', { className: 'small hash' }, `SHA-256 ${hash}`),
  )
}
