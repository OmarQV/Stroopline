import { reconciliation, scenario } from './scenario.ts'
import { maskedSummary } from './review.ts'
import {
  ageAtIncident, checkFile, hashesIn, HorizonSource, paymentsBack, recovery, REVIEW_DAYS, whoCanAct,
  compareFreezeSources, MAX_RECEIPTS, writeRecovery, type Case, type CaseFile, type Receipt,
} from '../../engine/src/index.ts'
import { short } from '../../engine/src/report.ts'
import { logoOf } from './badge.ts'
import { action, download, el, external, messageOf, Said, svg } from './dom.ts'
import { say, spoken } from './lang.ts'
import { advice, code, elapsed, tidy, when } from './words.ts'
import { addresses, bridge, similarAddresses } from '../../engine/src/safety.ts'
import { supportTicket, movementCsv, linearDraft } from './ticket.ts'
import { practice } from './practice.ts'
import { compareToday } from './current.ts'
import { responseTimes } from './metrics.ts'
import { REGISTRY, type LinkedRecord } from '../../demo/registry.ts'

export interface EvidenceLinks { payments: string[]; registryId: string | null; record?: LinkedRecord }

function chronology(subject: Case, receipts: Receipt[], record?: LinkedRecord) {
  const events: { time: number; label: string }[] = []
  const start = Date.parse(subject.movements[0]?.at ?? subject.input.since)
  const add = (time: number, label: string) => {
    if (Number.isFinite(time)) events.push({ time, label })
  }
  add(start, say('First reported transfer', 'Primera transferencia reportada'))
  for (const stop of subject.stops) {
    const first = stop.deliveries[0]
    if (first) add(Date.parse(first.at), say('First arrival', 'Primera llegada') + ' · ' + (stop.label?.name ?? short(stop.account)))
  }
  if (record) {
    const { found, identity } = record
    add(Number(found.opened_at) * 1000, say('Case opened', 'Caso abierto'))
    add(Number(found.acknowledged_at) * 1000, identity.issuerResponds ?
      say('Issuer acknowledged', 'Recibido por el emisor') : say('Responder acknowledged', 'Recibido por el responsable'))
    add(Number(found.freeze_confirmed_at) * 1000, say('SAC freeze confirmation', 'Confirmación de congelamiento por el SAC') +
      (found.frozen_amount === undefined ? '' : ' · ' + money(found.frozen_amount, identity.asset)))
    add(Number(found.closed_at) * 1000, say('Case closed', 'Caso cerrado'))
  }
  for (const r of receipts) if (r.at) add(Date.parse(r.at), say('Linked payment', 'Pago asociado') + ' · ' + money(r.amount, r.asset))
  const times = responseTimes(subject.movements[0]?.at ?? subject.input.since, record?.found, receipts)
  const durations = [
    [say('Transfer → opening', 'Transferencia → apertura'), times.opening],
    [say('Opening → acknowledgement', 'Apertura → recepción'), times.acknowledgement],
    [say('Opening → confirmation', 'Apertura → confirmación'), times.afterOpening],
    [say('Transfer → confirmation', 'Transferencia → confirmación'), times.confirmation],
    [say('Transfer → first linked payment', 'Transferencia → primer pago asociado'), times.firstPayment],
    [say('Transfer → closure', 'Transferencia → cierre'), times.closing],
  ] as const
  const ordered = events.sort((a, b) => a.time - b.time)
  const track = el('div', { className: 'timeline-track' }, ...ordered.map(({ time, label }) =>
    el('p', {}, el('b', {}, time < start ? '!' : '+' + elapsed(time - start)), el('span', {}, ' ', label, ' '),
      el('time', { dateTime: new Date(time).toISOString() }, when(new Date(time).toISOString()), ' UTC'))))
  const slider = el('input', { type: 'range', min: '1', max: String(ordered.length), value: String(ordered.length),
    ariaLabel: say('Show events through', 'Mostrar eventos hasta') })
  const count = el('output', {}, ordered.length + ' / ' + ordered.length)
  slider.oninput = () => {
    const n = slider.valueAsNumber
    Array.from(track.children).forEach((p, i) => (p as HTMLElement).hidden = i >= n)
    count.textContent = n + ' / ' + ordered.length
    slider.ariaValueText = count.textContent + ' · ' + ordered[n - 1]!.label
  }
  return el('div', { className: 'chronology' },
    el('h3', {}, say('Incident timeline · UTC', 'Cronología del incidente · UTC')),
    el('div', { className: 'milestones' }, ...durations.flatMap(([title, value]) =>
      value === null ? [] : [el('p', {}, el('b', {}, elapsed(value)), ' ', title)])),
    ordered.length > 1 && el('label', { className: 'timeline-control' }, say('Replay events', 'Recorrer eventos'), slider, count),
    track,
    !!record && el('small', {}, say('Testnet confirmation time, not the freeze time or a service guarantee.',
      'Hora de confirmación en testnet. El congelamiento ocurrió antes. No representa un tiempo de respuesta garantizado.')))
}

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

export function incident(file: CaseFile, hash: string, evidence?: EvidenceLinks): HTMLElement {
  const subject = file.case
  const record = evidence?.record
  const idsInCase = addresses(subject)
  const bridges = [...idsInCase].flatMap(id => {
    const info = bridge(subject.network, id)
    return info ? [el('section', {}, external(info.source, info.name), el('code', {}, id),
      el('p', {}, say('Known bridge contract. Verify the message and destination before inferring a cross-chain transfer.',
        'Contrato de puente conocido. Verifica el mensaje y el destino antes de inferir una transferencia entre redes.')))] : []
  })
  const key = (evidence ? 'bundle:' : 'receipts:') + hash + (evidence ? JSON.stringify(evidence.payments) : '')
  const actions = whoCanAct(subject)
  const view = el('div', { className: 'page incident' })
  const overview = el('div', { className: 'briefing summary-first' })
  const body = el('div', { className: 'briefing' })
  const status = el('p', { role: 'status', className: 'small' })
  const input = el('input', { required: true, autocomplete: 'off', placeholder: say('Return transaction or link', 'Transacción de devolución o enlace') })
  input.ariaLabel = input.placeholder
  const add = el('button', { type: 'submit' }, say('Check payment', 'Comprobar pago'))
  const form = el('form', { className: 'search' }, input, add)
  const links = new Map<string, Receipt[]>()
  const txLink = (id: string) => external(`https://stellar.expert/explorer/${subject.network === 'mainnet' ? 'public' : 'testnet'}/tx/${id}`, id)
  const receipts = () => [...links.values()].flat()
  const assetHeading = (asset: string) => {
    const logo = logoOf(subject.network, asset, 20, 0, 0)
    return el('small', { className: 'hash' }, logo && svg('svg', { width: 20, height: 20, 'aria-hidden': 'true' }, logo), asset)
  }
  const summary = () => recovery(subject, receipts())
  const pending = new Set<string>()
  const persist = () => {
    try { sessionStorage.setItem(key, JSON.stringify([...links.keys(), ...pending])) }
    catch { status.textContent = say('Tab storage unavailable. Export before leaving.', 'Sin almacenamiento. Descarga antes de salir.') }
  }
  const tracked = el('div', { className: 'receipts' })
  const contractRows = subject.review?.contracts ?? []
  const sources = el('div', { className: 'sources' })
  const compare = action(say('Check current CAP-77 sources', 'Consultar fuentes actuales de CAP-77'), async () => {
    const result = await compareFreezeSources(subject.network)
    const message = {
      different: say('Sources differ. Review ledgers before acting.', 'Las fuentes difieren. Revisa los ledgers antes de actuar.'),
      single: say('Only one source. No independent comparison.', 'Solo una fuente. Sin comparación independiente.'),
      match: say('Responding sources agree.', 'Las fuentes que respondieron coinciden.'),
      unavailable: say('No verified responses.', 'Sin respuestas verificables.'),
    }[result.status]
    sources.replaceChildren(el('h3', {}, 'CAP-77 · ', when(result.at), ' UTC'),
      el('p', { className: result.status === 'match' ? '' : 'problem' }, message, ' ',
        say('Live setting, separate from the case.', 'Configuración actual, separada del expediente.')),
      ...result.observed.map(r => el('code', {}, r.host, ' · ', r.ledger ? 'ledger ' + r.ledger : say('unavailable', 'sin respuesta'))))
  }, 'quiet')
  const refresh = () => {
    if (formats.open) preview.textContent = ticket().text
    ticketStatus.textContent = ''
    tracked.replaceChildren(...[...links.keys(), ...pending].map(tx => el('div', { className: 'actions' }, tx.slice(0, 8) + '…' + tx.slice(-6),
      pending.has(tx) && el('button', { type: 'button', className: 'plain', onclick: () => void load([tx]) }, say('Retry', 'Reintentar')),
      el('button', { type: 'button', className: 'plain', onclick: () => {
        pending.delete(tx)
        links.delete(tx)
        refresh()
        status.textContent = say('Removed from this tab.', 'Quitado de esta pestaña.')
        persist()
      } }, say('Remove', 'Quitar')))))
    overview.replaceChildren(
      el('h2', {}, say('Executive summary', 'Informe ejecutivo')),
      el('p', { className: 'small' }, subject.network, ' · ', say('Snapshot at ledger ', 'Corte en ledger '), String(subject.asOfLedger),
        ' · ', say('Start ', 'Inicio '), when(subject.input.since), ' UTC'),
      add.disabled && pending.size ? el('p', { role: 'status' }, say('Checking payments…', 'Comprobando pagos…')) :
      pending.size ? el('p', { className: 'problem' }, say('Unverified payments excluded: ', 'Pagos sin verificar excluidos: '), [...pending].join(', ')) : '',
      ...((add.disabled && pending.size) ? [] : summary()).map(row => el('section', { className: 'recovery' },
        assetHeading(row.asset),
        el('h3', {}, money(row.returned, row.asset), say(' returned of ', ' devueltos de '), tidy(row.received)),
        el('meter', { min: 0, max: 100, value: Number(row.returned * 10000n / row.received) / 100, ariaLabel: say('Returned', 'Devuelto') }),
        el('small', {}, String(Number(row.returned * 10000n / row.received) / 100), say('% returned', '% devuelto')),
        el('p', {}, el('strong', {}, money(row.outstanding, row.asset)), say(' without a matching return', ' sin devolución asociada')))),
      el('p', { className: 'small' }, say('Original assets only. A conversion, freeze or closed case does not count as a return.',
        'Solo activos originales. Convertir, congelar o cerrar el caso no equivale a devolver.')),
    )
    body.replaceChildren(
      chronology(subject, receipts(), record),
      el('h3', {}, say('Coverage and sources', 'Cobertura y fuentes')),
      el('p', {}, say('Ledger · ', 'Ledger · '), String(subject.movements.length), say(' movements across ', ' movimientos en '),
        String(subject.balances.length), say(' assets. Reconciliation covers traced amounts only.', ' activos. El cuadre solo cubre los importes rastreados.')),
      el('p', {}, say('Amounts accounted for include conversions in the input and stop at recorded destinations. This is not a recovery rate.',
        'El cálculo incluye conversiones de entrada y termina en los destinos registrados. No mide el porcentaje recuperado.')),
      ...reconciliation(subject),
      el('p', {}, say('Model · FIFO attributes mixed payments. Directory names and memo patterns are leads to check.',
        'Modelo · FIFO atribuye pagos mezclados. Verifica los nombres del directorio y las inferencias por memo.')),
      el('p', {}, say('Outside scope · Contract-only tokens, unsupported operations and transfers beyond Stellar.',
        'Fuera del alcance · Tokens exclusivos de contratos, operaciones incompatibles y transferencias fuera de Stellar.')),
      ...subject.stops.filter(s => ['too-busy', 'below-minimum', 'max-hops', 'account-limit', 'contract', 'claimable-balance'].includes(s.reason))
        .map(s => el('p', { className: 'small hash' }, short(s.account), ' · ', money(s.stroops, s.asset), ' · ', s.reason)),
      evidence?.registryId ? el('section', {},
        el('h3', {}, say('Testnet registry', 'Registro de testnet')),
        el('code', {}, evidence.registryId),
        record ? el('div', {},
          external('https://stellar.expert/explorer/testnet/contract/' + record.found.registryAddress,
            say('View registry', 'Ver registro') + ' · ' + short(record.found.registryAddress)),
          el('p', {}, record.found.registryAddress === REGISTRY ? say('Active lab contract · Verified Build', 'Contrato activo · Verified Build') :
            say('Original registry · historical case', 'Registro original · expediente histórico')),
          el('code', {}, record.found.registryAddress),
          el('p', {}, say('File, reporter, account and SAC match.', 'Coinciden expediente, denunciante, cuenta y SAC.')),
          el('code', {}, record.identity.asset), el('code', {}, 'SAC · ', record.found.asset),
          el('code', {}, say('Reporter', 'Denunciante'), ' · ', record.found.reporter),
          el('code', {}, say('Account', 'Cuenta'), ' · ', record.found.account),
          el('code', {}, say('Responder', 'Responsable'), ' · ', record.found.responder),
          el('p', { className: record.identity.issuerResponds ? '' : 'problem' }, record.identity.issuerResponds ?
            say('Responder matches issuer.', 'El responsable coincide con el emisor.') :
            say('Responder differs from issuer.', 'El responsable difiere del emisor.'))) :
          el('p', { className: 'problem' }, say('Unverified record. Events excluded.', 'Registro sin verificar. Eventos excluidos.'))) : '',
      ...similarAddresses(idsInCase).map(group => el('section', { className: 'problem' },
        el('b', {}, say('Similar addresses · compare in full', 'Direcciones parecidas · compara todos los caracteres')),
        ...[...group].map(id => el('code', {}, id)))),
      ...bridges,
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
        el('p', {}, record?.found.account === a.account && record.identity.asset === a.asset && record.found.freeze_confirmed_at !== undefined
          ? say('A freeze was later confirmed. Check current authorization and receipts before acting.',
            'Después se confirmó el congelamiento. Revisa la autorización actual y los pagos antes de actuar.')
          : advice(a)), el('small', { className: 'hash' }, a.account, ' · ', a.asset),
        a.otherMoney !== null && a.otherMoney > 0n && el('p', {}, money(a.otherMoney, a.asset), say(' outside the report', ' fuera del reporte')),
        ...a.payments.map(p => el('p', { className: 'small hash' }, `${when(p.at)} UTC · ${money(p.paid, a.asset)} · ${say('reported', 'reportado')} ${tidy(p.stroops)} · memo ${p.memo ?? '—'} · op ${p.operation ?? '—'} · `, p.tx && txLink(p.tx))))),
      subject.unsupported.length ? el('p', {}, say('Unread operations: ', 'Operaciones sin leer: '), subject.unsupported.join(', ')) : '',
      el('h3', {}, say('Contract data · CAP-77', 'Datos de contratos · CAP-77')),
      el('p', {}, !subject.review ? say('Not recorded in this older file.', 'Sin registro en esta versión anterior.') :
        !contractRows.length ? say('No contract identified in this trace.', 'Sin contratos identificados en el rastro.') :
          say('Only the listed data entries are frozen. A match does not imply a frozen contract or balance.',
            'Solo están congeladas las entradas indicadas. Una coincidencia no implica que todo el contrato o el saldo estén congelados.')),
      ...contractRows.map(c => el('section', {}, el('code', {}, c.address),
        el('p', {}, say('Frozen keys: ', 'Claves congeladas: '), String(c.frozenKeys.length)),
        ...c.frozenKeys.map(k => el('code', {}, k)))),
      sources,
      el('h3', {}, say('Evidence', 'Evidencia')),
      el('p', { className: 'hash' }, 'SHA-256 · ', hash),
      el('p', { className: 'small' }, say('Verify the original case independently. Later payments are associated locally. Their purpose is not proven.',
        'Comprueba el expediente original por separado. Los pagos posteriores se asocian localmente y no acreditan por sí solos su motivo.')),
    )
  }
  const include = async (tx: string) => {
    if (!/^[a-f0-9]{64}$/.test(tx) || links.has(tx) || (!pending.has(tx) && links.size + pending.size >= MAX_RECEIPTS))
      throw new Said(say('Provide a new transaction (limit 25).', 'Indica una transacción nueva (máximo 25).'))
    const source = await HorizonSource.open(subject.network)
    const matches = paymentsBack(subject, tx, await source.transaction(tx))
    if (!matches.length) throw new Said(say('No later direct payment in the original asset to a victim.', 'Sin pago directo posterior a una víctima en el activo original.'))
    if (recovery(subject, [...receipts(), ...matches]).some(r => r.outstanding < 0n)) throw new Said(say('Would exceed the reported amount.', 'Superaría el importe reportado.'))
    pending.delete(tx)
    links.set(tx, matches)
    refresh()
  }
  const load = async (ids: string[]) => {
    if (add.disabled) return
    add.disabled = exports.inert = formats.inert = tracked.inert = true
    refresh()
    status.textContent = say('Checking payments…', 'Comprobando pagos…')
    const errors: string[] = []
    for (const tx of ids) {
      try { await include(tx) } catch (error) { errors.push(messageOf(error)) }
    }
    add.disabled = exports.inert = formats.inert = tracked.inert = false
    refresh()
    status.textContent = errors.join(' ') || say('Payment linked in this tab.', 'Pago vinculado en esta pestaña.')
    if (!errors.length) input.value = ''
    persist()
  }
  form.onsubmit = event => {
    event.preventDefault()
    const ids = hashesIn(input.value)
    if (ids.length === 1 && !add.disabled) void load(ids)
    else status.textContent = say('Enter one transaction hash.', 'Pega una sola transacción.')
  }
  const report = async () => {
    const check = await checkFile(file)
    const note = el('p', {}, say('Integrity / signature', 'Integridad / firma'), ' · ',
      check.hashMatches ? 'OK' : say('CHANGED', 'ALTERADO'), ' · ', check.signature === 'invalid' ? say('invalid signature', 'firma inválida') : check.signature === 'missing' ? say('unsigned', 'sin firma') :
        check.signedByVictim ? say('victim key', 'clave de la víctima') : say('another key', 'otra clave'))
    const copy = body.cloneNode(true) as HTMLElement
    copy.querySelector('.timeline-control')?.remove()
    copy.querySelectorAll('[hidden]').forEach(node => node.removeAttribute('hidden'))
    const header = overview.cloneNode(true) as HTMLElement
    header.querySelectorAll('svg').forEach(logo => logo.remove())
    return el('main', {}, header, copy, note)
  }
  const save = action('HTML', async () => {
    const html = `<!doctype html><html lang="${spoken()}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"><meta name="viewport" content="width=device-width"><title>Stroopline · ${hash.slice(0, 8)}</title><style>${printStyle}</style><body>${(await report()).outerHTML}</body></html>`
    download(`stroopline-${hash.slice(0, 8)}.html`, html, 'text/html;charset=utf-8')
  }, 'quiet')
  const ticket = () => supportTicket(subject, hash, receipts(), pending.size, record?.id)
  const prefix = 'stroopline-' + hash.slice(0, 8)
  const ticketStatus = el('p', { className: 'small', role: 'status' })
  const copyTicket = action(say('Copy ticket', 'Copiar ticket'), async () => {
    await navigator.clipboard.writeText(ticket().text)
    ticketStatus.textContent = say('Internal ticket copied. Review before sharing.', 'Ticket interno copiado. Revísalo antes de compartir.')
  }, 'quiet')
  const preview = el('pre', { className: 'ticket-preview' })
  const formats = el('details', { className: 'ticket' },
    el('summary', {}, say('Preview ticket and export data', 'Ver ticket y exportar datos')),
    el('p', { className: 'small' }, say('Internal use. Includes all identified deposits and memos. Downloads stay on this device.',
      'Uso interno. Incluye todos los depósitos identificados y sus memos. Las descargas quedan en este dispositivo.')),
    el('div', { className: 'actions' },
      action('TXT', async () => download(prefix + '.txt', ticket().text, 'text/plain;charset=utf-8'), 'quiet'),
      action('Markdown', async () => download(prefix + '.md', ticket().markdown, 'text/markdown;charset=utf-8'), 'quiet'),
      action('JSON', async () => download(prefix + '.ticket.json', JSON.stringify(ticket().data, null, 2)), 'quiet'),
      action(say('Movements CSV', 'Movimientos CSV'), async () =>
        download(prefix + '.csv', movementCsv(subject), 'text/csv;charset=utf-8'), 'quiet')), preview,
    el('div', { className: 'ticket-draft' },
      external(linearDraft(subject.network, hash), say('Draft in Linear ↗', 'Preparar en Linear ↗')),
      el('small', {}, say('Opening Linear shares only the network and the first 12 characters of the case hash. Review before creating.',
        'Al abrir Linear compartes solo la red y los primeros 12 caracteres de la huella. Revisa el borrador antes de crearlo.'))))
  formats.ontoggle = () => { if (formats.open) preview.textContent = ticket().text }
  const redacted = () => maskedSummary(subject, receipts(), pending.size)
  const masked = el('details', { className: 'masked' },
    el('summary', {}, say('Share without identifiers', 'Compartir sin identificadores')),
    el('p', { className: 'small' }, say('Only amounts and network. Amounts can identify a case. The original stays unchanged.',
      'Solo importes y red. Los importes pueden identificar el caso. El original se conserva intacto.')),
    el('div', { className: 'actions' },
      action(say('Redacted TXT', 'TXT sin identificadores'), async () =>
        download('stroopline-summary.txt', redacted(), 'text/plain;charset=utf-8'), 'quiet'),
      action(say('Redacted PDF', 'PDF sin identificadores'), async () => {
        const [title, ...lines] = redacted().split('\n')
        const snapshot = el('main', {}, el('h2', {}, title!), ...lines.map(line => el('p', {}, line)))
        const { savePdf } = await import('./pdf.ts')
        await savePdf(snapshot, 'summary', subject.network)
      }, 'quiet')))
  const exports = el('div', { className: 'exports' },
    action(say('Download PDF', 'Descargar PDF'), async () => {
      const snapshot = await report()
      const { savePdf } = await import('./pdf.ts')
      await savePdf(snapshot, hash, subject.network)
    }), copyTicket, save,
    action(say('Recovery bundle', 'Expediente portátil'), async () =>
      download(`stroopline-${hash.slice(0, 8)}.recovery.json`,
        writeRecovery(file, [...links.keys(), ...pending], evidence?.registryId ?? null)), 'quiet'))
  refresh()
  view.append(overview, exports, ticketStatus, el('p', { className: 'small' }, say('Open the bundle in Check a case to recheck linked payments on another device.',
    'Abre el expediente portátil en Comprobar para verificar los pagos en otro dispositivo.')), masked, scenario(subject), formats, practice(),
    el('h3', {}, say('Track a return', 'Seguir una devolución')),
    el('p', { className: 'small' }, say('Add only related payments. Saved in this tab, separately from the signed file.', 'Añade solo pagos relacionados. Se guardan en esta pestaña, separados del archivo firmado.')),
    form, status, tracked, compareToday(subject), body, compare)
  let saved: unknown
  try { saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') } catch { /* Optional tab storage. */ }
  const ids = Array.isArray(saved) ? saved.slice(0, MAX_RECEIPTS) : evidence?.payments ?? []
  for (const tx of ids) if (typeof tx === 'string' && /^[a-f0-9]{64}$/.test(tx)) pending.add(tx)
  if (pending.size) { refresh(); void load([...pending]) }
  return view
}
