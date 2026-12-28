import {
  ageAtIncident, checkFile, hashesIn, HorizonSource, paymentsBack, recovery, REVIEW_DAYS, whoCanAct,
  type Case, type CaseFile, type Receipt,
} from '../../engine/src/index.ts'
import { short } from '../../engine/src/report.ts'
import { action, download, el, external, messageOf, Said } from './dom.ts'
import { say, spoken } from './lang.ts'
import { advice, code, tidy, when } from './words.ts'

function money(value: bigint, asset: string): string {
  return tidy(value) + ' ' + code(asset)
}

export function impact(subject: Case, account: string): HTMLElement {
  const record = subject.review?.accounts.find(a => a.account === account)
  const age = record && ageAtIncident(record, subject)
  const review = age == null || age >= REVIEW_DAYS
  const data = subject.holdings.filter(h => h.account === account && (h.held > 0n || (h.actual ?? h.computed) > 0n))
  return el('div', { className: 'impact' },
    el('b', {}, review ? say('Manual review · excluded from draft', 'Revisión manual · fuera del borrador') :
      say('Check before a vote', 'Revisar antes de votar')),
    el('p', { className: 'hash' }, account),
    el('p', {}, age == null ? say('Creation not in available history.', 'No se ve la creación en el historial disponible.') :
      say(`Age at incident: ${age} d. Created ${when(record!.created!)} UTC.`, `Antigüedad al incidente: ${age} días. Creada el ${when(record!.created!)} UTC.`),
      record !== undefined && say(` Prior operations: ${record.priorOperations}.`, ` Operaciones anteriores: ${record.priorOperations}.`)),
    ...data.map(h => {
      const total = h.actual ?? h.computed
      const percent = total ? Number(h.held * 10000n / total) / 100 : 0
      return el('p', {}, money(h.held, h.asset), say(' reported', ' reportados'),
        ' · ', el('strong', {}, money(total - h.held, h.asset), say(' outside the report', ' fuera del reporte')),
        say(` · ${percent > 0 || !h.held ? percent : '<0.01'}% reported`, ` · ${percent > 0 || !h.held ? percent : '<0.01'}% reportado`), h.actual === null && say(' (estimated)', ' (estimado)'))
    }),
    el('small', {}, say('A vote affects the entire account, including other assets. Only traced balances are shown.',
      'El voto afecta a toda la cuenta, incluidos otros activos. Aquí solo se ven los saldos rastreados.')))
}

// The downloaded document contains only escaped DOM text and public explorer links. No scripts or dependencies.
const printStyle = `body{font:15px/1.5 system-ui;color:#191627;margin:3em auto;padding:0 1em;max-width:800px;overflow-wrap:anywhere}
h1,h2,h3{line-height:1.15}h2{border-bottom:2px solid #7351c9;padding-bottom:.5em}h3{margin:1.5em 0 .3em}
section{break-inside:avoid;border-top:1px solid #dedbe9;padding:.65em 0}p{margin:.35em 0}small,code{font-size:.82em}
a,strong{color:#5335a4}meter{display:block;width:100%}@media print{body{margin:0;font-size:10pt}a{color:inherit}}`

export function incident(file: CaseFile, hash: string, labPayment?: string): HTMLElement {
  const subject = file.case
  const key = 'receipts:' + hash
  const actions = whoCanAct(subject)
  const view = el('div', { className: 'page incident' })
  const body = el('div', { className: 'briefing' })
  const status = el('p', { role: 'status', className: 'small' })
  const input = el('input', { required: true, autocomplete: 'off', placeholder: say('Return transaction or link', 'Transacción de devolución o enlace') })
  input.ariaLabel = input.placeholder
  const add = el('button', { type: 'submit' }, say('Check payment', 'Comprobar pago'))
  const form = el('form', { className: 'search' }, input, add)
  const links = new Map<string, Receipt[]>()
  const txLink = (id: string) => external(`https://stellar.expert/explorer/${subject.network === 'mainnet' ? 'public' : 'testnet'}/tx/${id}`, id)
  const receipts = () => [...links.values()].flat()
  const summary = () => recovery(subject, receipts())
  const pending = new Set<string>()
  const persist = () => {
    try { sessionStorage.setItem(key, JSON.stringify([...links.keys(), ...pending])) }
    catch { status.textContent = say('Tab storage unavailable. Export before leaving.', 'Sin almacenamiento. Descarga antes de salir.') }
  }
  const tracked = el('div', { className: 'receipts' })
  const contractRows = subject.review?.contracts ?? []
  const refresh = () => {
    tracked.replaceChildren(...[...links.keys()].map(tx => el('div', { className: 'actions' }, short(tx),
      el('button', { type: 'button', className: 'plain', onclick: () => {
        links.delete(tx)
        refresh()
        status.textContent = say('Removed from this tab.', 'Quitado de esta pestaña.')
        persist()
      } }, say('Remove', 'Quitar')))))
    body.replaceChildren(
      el('h2', {}, say('Executive summary', 'Informe ejecutivo')),
      el('p', { className: 'small' }, `Stroopline · ${subject.network} · ledger ${subject.asOfLedger} · ${when(subject.input.since)} UTC`),
      pending.size ? el('p', { className: 'problem' }, say('Unverified payments excluded: ', 'Pagos sin verificar excluidos: '), [...pending].join(', ')) : '',
      ...summary().map(row => el('section', { className: 'recovery' },
        el('small', { className: 'hash' }, row.asset),
        el('h3', {}, money(row.returned, row.asset), say(' returned of ', ' devueltos de '), tidy(row.received)),
        el('meter', { min: 0, max: 100, value: Number(row.returned * 10000n / row.received) / 100, ariaLabel: say('Returned', 'Devuelto') }),
        el('small', {}, String(Number(row.returned * 10000n / row.received) / 100), say('% returned', '% devuelto')),
        el('p', {}, el('strong', {}, money(row.outstanding, row.asset)), say(' without a matching return', ' sin devolución asociada')))),
      el('p', { className: 'small' }, say('Original assets only. A conversion, freeze or closed case does not count as a return.',
        'Solo activos originales. Convertir, congelar o cerrar el caso no equivale a devolver.')),
      el('h3', {}, say('At the case ledger', 'Al corte del caso')),
      ...subject.balances.map(b => {
        const frozen = subject.holdings.filter(h => h.asset === b.asset && (h.frozenByVote || h.authorized === false))
          .reduce((sum, h) => sum + h.held, 0n)
        return el('section', {}, el('small', { className: 'hash' }, b.asset),
          el('p', {}, money(b.held, b.asset), say(' held, including ', ' en cuentas, incluidos '), money(frozen, b.asset),
            say(' frozen', ' congelados')),
          el('p', {}, money(b.delivered, b.asset), say(' delivered', ' entregados'), ' · ',
            money(b.unexplained, b.asset), say(' unexplained', ' sin explicar')))
      }),
      el('p', { className: 'hash' }, say('Origin · ', 'Origen · '), subject.input.victims.join(', '), ' → ', subject.input.receiver),
      receipts().length > 0 ? el('h3', {}, say('Later payments', 'Pagos posteriores')) : '',
      ...receipts().map(r => el('p', { className: 'hash' }, money(r.amount, r.asset), ' → ', r.to, ' · op ', r.operation, ' · ', txLink(r.tx))),
      el('h3', {}, say('Who can act at the case ledger', 'Quién puede actuar al corte del caso')),
      ...actions.map(a => el('section', {},
        el('b', {}, `${money(a.stroops, a.asset)} · ${a.name ?? short(a.account)}`),
        el('p', {}, advice(a)), el('small', { className: 'hash' }, a.account, ' · ', a.asset),
        a.otherMoney !== null && a.otherMoney > 0n && el('p', {}, money(a.otherMoney, a.asset), say(' outside the report', ' fuera del reporte')),
        ...a.payments.map(p => el('p', { className: 'small hash' }, `${when(p.at)} UTC · ${money(p.paid, a.asset)} · ${say('reported', 'reportado')} ${tidy(p.stroops)} · memo ${p.memo ?? '—'} · op ${p.operation ?? '—'} · `, p.tx && txLink(p.tx))))),
      subject.unsupported.length ? el('p', {}, say('Unread operations: ', 'Operaciones sin leer: '), subject.unsupported.join(', ')) : '',
      el('h3', {}, say('Contract data · CAP-77', 'Datos de contratos · CAP-77')),
      !subject.review ? say('Not recorded in this older file.', 'Sin registro en esta versión anterior.') :
        !contractRows.length ? say('No contract identified in this trace.', 'Sin contratos identificados en el rastro.') :
          say('Only the listed data entries are frozen. A match does not imply a frozen contract or balance.',
            'Solo están congeladas las entradas indicadas. Una coincidencia no implica que todo el contrato o el saldo estén congelados.'),
      ...contractRows.map(c => el('section', {}, el('code', {}, c.address),
        el('p', {}, say('Frozen keys: ', 'Claves congeladas: '), String(c.frozenKeys.length)),
        ...c.frozenKeys.map(k => el('code', {}, k)))),
      el('h3', {}, say('Evidence', 'Evidencia')),
      el('p', { className: 'hash' }, 'SHA-256 · ', hash),
      el('p', { className: 'small' }, say('Verify the original case independently. Later payments are associated locally. Their purpose is not proven.',
        'Comprueba el expediente original por separado. Los pagos posteriores se asocian localmente y no acreditan por sí solos su motivo.')),
    )
  }
  const include = async (tx: string) => {
    if (!/^[a-f0-9]{64}$/.test(tx) || links.has(tx)) throw new Said(say('Provide one new transaction.', 'Indica una transacción nueva.'))
    const source = await HorizonSource.open(subject.network)
    const matches = paymentsBack(subject, tx, await source.transaction(tx))
    if (!matches.length) throw new Said(say('No later direct payment in the original asset to a victim.', 'Sin pago directo posterior a una víctima en el activo original.'))
    if (recovery(subject, [...receipts(), ...matches]).some(r => r.outstanding < 0n)) throw new Said(say('Would exceed the reported amount.', 'Superaría el importe reportado.'))
    pending.delete(tx)
    links.set(tx, matches)
    refresh()
  }
  const load = async (ids: string[]) => {
    add.disabled = save.querySelector('button')!.disabled = true
    status.textContent = say('Checking payments…', 'Comprobando pagos…')
    const errors: string[] = []
    for (const tx of ids) {
      try { await include(tx) } catch (error) { errors.push(messageOf(error)) }
    }
    add.disabled = save.querySelector('button')!.disabled = false
    refresh()
    status.textContent = errors.join(' ') || say('Payment linked in this tab.', 'Pago vinculado en esta pestaña.')
    if (!errors.length) input.value = ''
    if (links.size) persist()
  }
  form.onsubmit = event => {
    event.preventDefault()
    const ids = hashesIn(input.value)
    if (ids.length === 1 && !add.disabled) void load(ids)
    else status.textContent = say('Enter one transaction hash.', 'Pega una sola transacción.')
  }
  const save = action(say('Download report', 'Descargar informe'), async () => {
    const check = await checkFile(file)
    const note = el('p', {}, say('Integrity / signature', 'Integridad / firma'), ' · ',
      check.hashMatches ? 'OK' : say('CHANGED', 'ALTERADO'), ' · ', check.signature === 'missing' ? say('unsigned', 'sin firma') :
        check.signedByVictim ? say('victim key', 'clave de la víctima') : say('another key', 'otra clave'))
    const html = `<!doctype html><html lang="${spoken()}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"><meta name="viewport" content="width=device-width"><title>Stroopline · ${hash.slice(0, 8)}</title><style>${printStyle}</style><body>${body.outerHTML}${note.outerHTML}</body></html>`
    download(`stroopline-${hash.slice(0, 8)}.html`, html, 'text/html;charset=utf-8')
  })
  refresh()
  view.append(save, el('h3', {}, say('Track a return', 'Seguir una devolución')),
    el('p', { className: 'small' }, say('Add only related payments. Saved in this tab, separately from the signed file.', 'Añade solo pagos relacionados. Se guardan en esta pestaña, separados del archivo firmado.')),
    form, status, tracked, body)
  let saved: unknown
  try { saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') } catch { /* Optional tab storage. */ }
  const ids = Array.isArray(saved) ? saved : labPayment ? [labPayment] : []
  for (const tx of ids) if (typeof tx === 'string' && /^[a-f0-9]{64}$/.test(tx)) pending.add(tx)
  if (pending.size) void load([...pending])
  return view
}
