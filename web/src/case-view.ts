import { impact, incident, type EvidenceLinks } from './incident.ts'
import cases from '../../fixtures/cases.json'
import { hashCase, proposeFreeze, whoCanAct, writeCaseFile, type Action, type Case, type CaseFile } from '../../engine/src/index.ts'
import { amount } from '../../engine/src/report.ts'
import { actionBadge } from './badge.ts'
import { action as button, download, el, external } from './dom.ts'
import { graphView, sumOf, titleOf } from './graph-view.ts'
import { addresses, bridge, similarAddresses } from '../../engine/src/safety.ts'
import type { GraphEdge, GraphNode } from './graph.ts'
import { say } from './lang.ts'
import { signCase } from './wallet.ts'
import { watchView } from './watch-view.ts'
import { advice, arrival, code, nameOf, otherMoneyIn, request, roleName, STATE_OF, tidy, when, who } from './words.ts'

const explorer = ({ network }: Case) => `https://stellar.expert/explorer/${network === 'mainnet' ? 'public' : 'testnet'}`
const counted = (count: number, en: string, es: string) => `${count} ${say(en, es)}${count === 1 ? '' : 's'}`

/** A button that copies a text and says so. */
function copier(label: string, text: () => string, className = 'quiet'): HTMLElement {
  const view = button(label, async () => {
    await navigator.clipboard.writeText(text())
    view.querySelector('button')!.textContent = say('Copied', 'Copiado')
  }, className)
  return view
}

function accountLink(subject: Case, account: string): Node | string {
  if (!/^[GC][A-Z2-7]{55}$/.test(account)) return who(account)
  const link = external(`${explorer(subject)}/${account.startsWith('C') ? 'contract' : 'account'}/${account}`, who(account))
  link.title = account
  return link
}

/** The account on its own line, to open or to copy whole. */
const similar = new WeakMap<Case, Set<string>[]>()
function address(subject: Case, account: string) {
  if (!similar.has(subject)) similar.set(subject, similarAddresses(addresses(subject)))
  const group = similar.get(subject)!.find(g => g.has(account))
  const hit = bridge(subject.network, account)
  const full = el('details', { open: !!group, className: 'full-id' },
    el('summary', {}, say('Full address', 'Dirección completa')), el('code', {}, account),
    !!group && el('p', { className: 'problem' }, say('Similar addresses. Compare before copying.', 'Direcciones parecidas. Compara antes de copiar.'),
      ...[...group].filter(a => a !== account).map(a => el('code', {}, a))))
  return el('div', { className: 'address' }, accountLink(subject, account),
    !!hit && external(hit.source, hit.name),
    account.length === 56 && full,
    account.length === 56 && copier(say('Copy address', 'Copiar dirección'), () => {
      if (group && !window.confirm(say('Similar address in this case. Copy ', 'Hay otra dirección parecida. ¿Copiar ') + account + '?')) {
        throw new Error(say('Copy cancelled', 'Copia cancelada'))
      }
      return account
    }, 'plain'))
}

function table(caption: string, headings: string[], rows: (Node | string)[][]): HTMLElement {
  return el('div', { className: 'scroll', tabIndex: 0 }, el('table', {},
    el('caption', {}, caption),
    el('thead', {}, el('tr', {}, ...headings.map((heading) => el('th', { scope: 'col' }, heading)))),
    el('tbody', {}, ...rows.map((cells) => el('tr', {}, ...cells.map((cell) => el('td', {}, cell))))),
  ))
}

/** The sum of one asset: a bar to scale, and every number under it. */
function balance(subject: Case, asset: string): HTMLElement {
  const b = subject.balances.find((one) => one.asset === asset)!
  const parts = ([
    ['held', b.held, say('Still in accounts', 'Sigue en cuentas')], ['delivered', b.delivered, say('Delivered to others', 'Entregado a otros')],
    ['converted', b.convertedOut, say('Changed for other assets', 'Cambiado por otros activos')], ['fees', b.fees, say('Network fees', 'Comisiones')],
  ] as const).filter(([, stroops]) => stroops > 0n)
  const cell = (name: string, text: string, stroops: bigint) => el('div', { className: name }, el('dt', {}, text), el('dd', {}, tidy(stroops)))
  const bar = el('div', { className: 'bar', ariaHidden: 'true' }, ...parts.map(([name, stroops]) => {
    const piece = el('i', { className: name })
    piece.style.flexGrow = String(Number(stroops))
    return piece
  }))
  return el('div', { className: 'sum-of' }, bar, el('dl', {},
    b.received > 0n && cell('', say('Taken', 'Robado'), b.received),
    b.convertedIn > 0n && cell('', say('Came from other assets', 'Vino de otros activos'), b.convertedIn),
    ...parts.map(([name, stroops, text]) => cell(name, text, stroops)),
    cell(b.unexplained === 0n ? 'even' : 'uneven', say('Unexplained', 'Sin explicar'), b.unexplained)))
}

function part(action: Action, subject: Case, hash: string): HTMLElement {
  const { account, asset, stroops, name, payments, otherMoney, step } = action
  const said = arrival(action, subject)
  const view = el('details', { className: `part ${STATE_OF[step]}`, name: 'part' },
    el('summary', {},
      actionBadge(subject, STATE_OF[step], account, name),
      el('span', {}, el('b', {}, `${tidy(stroops)} ${code(asset)}`), `${nameOf(STATE_OF[step])}, ${name ?? who(account)}`)),
    address(subject, account),
    el('p', {}, advice(action)),
    said !== null && el('p', {}, said),
    otherMoney !== null && otherMoney > 0n && el('p', {}, otherMoneyIn(otherMoney)),
    payments.length > 0 && el('details', {},
      el('summary', {}, `${counted(payments.length, 'payment', 'pago')} ${say('to look up', 'por buscar')}`),
      table(utc(), say('Time|Whole payment|Of it, reported|Memo|Operation|Transaction', 'Hora|Pago completo|De eso, reportado|Memo|Operación|Transacción').split('|'), payments.map(({ at, stroops: reported, paid, memo, tx, operation }) =>
        [when(at), amount(paid), amount(reported), memo ?? say('none', 'ninguno'), operation ?? '—', tx ? external(`${explorer(subject)}/tx/${tx}`, short8(tx)) : ''])),
    ),
    step !== 'none' && step !== 'frozen-by-vote' && copier(say('Copy the request', 'Copiar la solicitud'), () => request(action, subject, hash)),
  )
  view.dataset.account = account
  return view
}

const utc = () => say('Times are UTC', 'Las horas son UTC')
const short8 = (hash: string) => `${hash.slice(0, 8)}…`

/** For the money that no issuer can freeze: what the validators of the network would vote on. */
function proposal(subject: Case, hash: string): HTMLElement[] {
  const draft = proposeFreeze(subject, hash)
  const candidates = whoCanAct(subject).filter(a => a.who === 'validators')
  const review = [...new Set(candidates.map(a => a.account))].map(account => impact(subject, account))
  if (!draft) return subject.network === 'mainnet' && review.length ? [
    el('h2', {}, say('No automatic draft', 'Sin borrador automático')),
    el('p', {}, say('Review the amount and history before considering a vote.', 'Revisa el importe y el historial antes de considerar un voto.')), ...review,
  ] : []
  const voted = Object.values(cases).map((known) => ('voted' in known ? known.voted : null)).find((vote) => vote?.entry === draft.entry)
  return [
    el('h2', {}, say('For Stellar’s validators', 'Para los validadores de Stellar')),
    el('p', {}, say(
      `No issuer can freeze XLM, but the validators of the network can, by a vote. This case gives them ${draft.accounts.length === 1 ? 'one account' : `${draft.accounts.length} accounts`}:`,
      `Ningún emisor puede congelar XLM, pero los validadores de la red sí, con un voto. Este caso les da ${draft.accounts.length === 1 ? 'una cuenta' : `${draft.accounts.length} cuentas`}:`,
    )),
    el('p', { className: 'small' }, say(
      'A draft skips accounts with unknown creation or at least 30 days of history. This is a review policy. Verify all balances before acting.',
      'El borrador excluye cuentas sin creación verificable o con 30 días o más de antigüedad. Es un criterio de revisión. Comprueba todos los saldos antes de actuar.')),
    ...review,
    el('ul', {}, ...draft.accounts.map((account) => el('li', {}, accountLink(subject, account)))),
    voted ? el('p', {}, say('It is the same setting, byte for byte, that they voted for in ', 'Es el mismo ajuste, byte por byte, que votaron en '), external(voted.url, voted.name), '.')
      : el('p', {}, say('A freeze by vote is exceptional. A person has to finish the proposal, sign it and defend it.', 'Un congelamiento por voto es algo excepcional. Una persona tiene que terminar la propuesta, firmarla y defenderla.')),
    el('p', { className: 'small hash' }, draft.entry),
    el('div', { className: 'actions' },
      button(say('Download the proposal', 'Descargar la propuesta'), async () => download(`stroopline-${hash.slice(0, 8)}.proposal.md`, draft.document, 'text/markdown')), copier(say('Copy the setting', 'Copiar el ajuste'), () => draft.entry)),
  ]
}

/** An account that nobody has to act on: what came in and what went out. */
function passing(subject: Case, node: GraphNode, edges: GraphEdge[]): HTMLElement {
  const lines = (title: string, some: GraphEdge[], other: (edge: GraphEdge) => GraphNode) => some.length > 0 && [
    el('h3', {}, title), el('ul', {}, ...some.map((edge) => el('li', {}, sumOf(edge), el('br'), titleOf(other(edge))))),
  ]
  return el('div', { className: `part ${node.role}` },
    el('b', {}, titleOf(node)), el('p', {}, roleName(node.role)),
    ...node.accounts.map((account) => address(subject, account)),
    ...[lines(say('It received', 'Recibió'), edges.filter(({ to }) => to === node), ({ from }) => from),
      lines(say('It sent', 'Envió'), edges.filter(({ from }) => from === node), ({ to }) => to)].flatMap((some) => some || []))
}

/** The whole case on one screen. `around` goes before the sections, and `about` says where it comes from. */
export async function caseView(file: CaseFile, about: (Node | string)[] = [], around: Node[] = [], evidence?: EvidenceLinks): Promise<HTMLElement> {
  const { case: subject } = file
  // Never the hash the file claims.
  const hash = await hashCase(subject)
  const actions = whoCanAct(subject)
  const save = (signed: CaseFile) => download(`stroopline-${hash.slice(0, 8)}.case.json`, writeCaseFile(signed))

  const parts = actions.map((action) => part(action, subject, hash)), chosen = el('div', { className: 'chosen' })
  const list = el('div', { className: 'list' }, chosen, ...parts)
  const title = say('Who can act', 'Quién puede actuar')
  const panel = el('aside', { className: 'panel', id: 'inspector', popover: 'auto', ariaLabel: title })
  const toggle = el('button', { type: 'button', className: 'inspect quiet', popoverTargetElement: panel },
    el('i', { className: 'icon service-icon', ariaHidden: 'true' }), title, el('b', {}, String(actions.length)))
  const close = el('button', { type: 'button', className: 'dismiss', ariaLabel: say('Close details', 'Cerrar detalles'),
    onclick: () => panel.hidePopover() }, '×')
  const map = graphView(subject, (node, edges) => {
    const own = parts.filter(({ dataset }) => node?.accounts.includes(dataset.account!)) as HTMLDetailsElement[]
    for (const other of parts as HTMLDetailsElement[]) other.open = other === own[0]
    chosen.replaceChildren(...(node && !own.length ? [passing(subject, node, edges)] : []))
    if (!node) return panel.hidePopover()
    // Leave the selected account visible even when it sits against the right edge.
    const card = map.element.querySelector('.node.chosen')?.getBoundingClientRect()
    panel.classList.toggle('opposite', !!card && card.right > innerWidth - 390)
    panel.showPopover()
    list.scrollTop = (own[0] ?? chosen).offsetTop
    close.focus({ preventScroll: true })
  })
  panel.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed') {
      panel.classList.remove('opposite')
      map.mark(null)
      chosen.replaceChildren()
      for (const part of parts as HTMLDetailsElement[]) part.open = false
    }
  })
  for (const view of parts as HTMLDetailsElement[]) {
    view.querySelector('summary')!.addEventListener('click', () => {
      chosen.replaceChildren()
      map.mark(view.open ? null : view.dataset.account!)
    })
  }

  const draft = proposal(subject, hash), watch = watchView(subject)
  const sections: [text: string, view: HTMLElement][] = [
    [say('Map', 'Mapa'), map.element],
    [say('Report', 'Informe'), incident(file, hash, evidence)],
    [say('Every step', 'Cada paso'), el('div', { className: 'page' },
      el('p', {}, say('Taken from ', 'Salió de '), ...subject.input.victims.flatMap((victim, index) => [index ? ', ' : '', accountLink(subject, victim)]), say(', first received by ', ', lo recibió primero '), accountLink(subject, subject.input.receiver), say(`, from ${when(subject.input.since)} UTC.`, `, desde ${when(subject.input.since)} UTC.`)),
      el('p', { className: 'hash' }, `${say('SHA-256 of the case', 'SHA-256 del caso')} ${hash}`),
      table(utc(), say('Time|From|To|Sent|Of it, reported|Memo|Transaction', 'Hora|De|A|Enviado|De eso, reportado|Memo|Transacción').split('|'), subject.movements.map((m) => [
        when(m.at), accountLink(subject, m.from), m.to === null ? say('network fee', 'comisión de la red') : accountLink(subject, m.to), `${amount(m.sent.stroops)} ${code(m.sent.asset)}`,
        amount(m.reported), m.memo ?? '', m.tx ? external(`${explorer(subject)}/tx/${m.tx}`, short8(m.tx)) : '',
      ])))],
    [say('Balance', 'Cuadre'), el('div', { className: 'page' },
      table(say('Received + converted in = held + delivered + converted out + fees + unexplained', 'Recibido + cambiado a este activo = en cuentas + entregado + cambiado a otros + comisiones + sin explicar'),
        say('Asset|Received|Converted in|Held|Delivered|Converted out|Fees|Unexplained', 'Activo|Recibido|Cambiado a este|En cuentas|Entregado|Cambiado a otros|Comisiones|Sin explicar').split('|'),
        subject.balances.map((b) => [code(b.asset), ...[b.received, b.convertedIn, b.held, b.delivered, b.convertedOut, b.fees, b.unexplained].map(amount)])),
      subject.unsupported.length > 0 && el('p', {}, `${say('Operations it could not read', 'Operaciones que no pudo leer')}: ${subject.unsupported.join(', ')}.`))],
    ...(draft.length ? [[say('Vote', 'Voto'), el('div', { className: 'page' }, ...draft)] as [string, HTMLElement]] : []),
    ...(watch.length ? [[say('Watch', 'Vigilar'), el('div', { className: 'page' }, ...watch)] as [string, HTMLElement]] : []),
  ]
  const show = (chosen: number) => sections.forEach(([, view], index) => {
    view.hidden = index !== chosen
    tabs[index]!.ariaPressed = String(index === chosen)
  })
  const tabs = sections.map(([text], index) => el('button', { type: 'button', onclick: () => show(index) }, text))
  show(evidence ? 1 : 0)

  const assets = [...new Set([...actions.map(({ asset }) => asset), ...subject.balances.map(({ asset }) => asset)])]
  const total = el('div', { className: 'total' }, balance(subject, assets[0]!))
  const choice = el('select', { ariaLabel: say('Asset', 'Activo'), onchange: () => total.replaceChildren(balance(subject, choice.value)) },
    ...assets.map((asset) => el('option', { value: asset }, code(asset))))

  panel.append(
      el('h2', {}, title), close,
      evidence ? el('small', { className: 'snapshot' },
        say('At the original ledger. See Report for later payments.', 'Al corte original. Consulta los pagos posteriores en Informe.')) :
        el('small', { className: 'snapshot' }, say('Snapshot', 'Datos al corte'), ' · ', subject.network, ' · ', String(subject.asOfLedger)),
      list,
      el('div', { className: 'papers' },
        el('p', { className: 'small' }, ...about, say(`Read on ${subject.network} up to ledger ${subject.asOfLedger}.`, `Leído en ${subject.network} hasta el ledger ${subject.asOfLedger}.`)),
        el('div', { className: 'actions' },
          button(say('Download the case', 'Descargar el caso'), async () => save(file)),
          !file.signature && button(say('Sign it', 'Firmarlo'), async () => save({ case: subject, hash, signature: await signCase(hash) }), 'quiet'))))
  const article = el('article', { className: 'case' },
    el('header', { className: 'bar-top' }, ...around, el('div', { className: 'tabs', role: 'group', ariaLabel: say('Parts of the case', 'Partes del caso') }, ...tabs), toggle),
    el('div', { className: 'views' }, ...sections.map(([, view]) => view)),
    panel,
    el('footer', { className: 'balance' }, choice, total),
  )
  article.dataset.network = subject.network
  return article
}
