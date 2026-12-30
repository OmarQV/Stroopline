import { code, link, node, t } from './portal.ts'
import { eventExample, operations, requestFor, sampleFile, simulate } from './sandbox.ts'
import type { CaseFile } from '../../engine/src/index.ts'
import { tidy } from './words.ts'

const json = (obj: unknown) => JSON.stringify(obj, (_, v) => typeof v === 'bigint' ? String(v) : v, 2)
function button(label: string, click: () => void, cls = '') {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.className = cls
  b.onclick = click
  return b
}
function options(label: string, names: readonly string[]) {
  const select = document.createElement('select')
  select.ariaLabel = label
  for (const name of names) select.add(new Option(name))
  return select
}
function workspace(root: HTMLElement, file: CaseFile) {
  const balance = file.case.balances[0]!
  const totals = node('div', '', 'overview')
  const bar = node('div', '', 'allocation')
  const report = node('div', '', 'desk')
  const activity = node('ol', '', 'logbook')
  const draft = node('div')
  const insert = (value: string) => {
    const item = node('li')
    item.append(node('time', new Date().toISOString().slice(11, 19)), node('span', value))
    activity.prepend(item)
    if (activity.children.length > 10) activity.lastChild?.remove()
  }
  let linked = false, watching = false
  function paint() {
    // Saved scenario only. A held balance is never proof of a later payment.
    const returned = linked ? 9000000000n : 0n
    totals.replaceChildren()
    for (const [label, value] of [
      [t('Reported', 'Reportado'), balance.received],
      [t('Outstanding', 'Pendiente'), balance.received - returned],
      [t('Returned', 'Devuelto'), returned],
    ] as const) {
      const cell = node('div')
      cell.append(node('span', label), node('strong', tidy(value)))
      totals.append(cell)
    }
    bar.style.setProperty('--portion', Number(100n * returned / balance.received) + '%')
    note.textContent = linked ? t('100 TESTUSD still at the simulated exchange. Request a deposit lookup.',
      'Quedan 100 TESTUSD en la casa de cambio simulada. Solicita localizar el depósito.') :
      t('At the snapshot, 900 were held and 100 reached the simulated exchange. Add the later return.',
        'Al corte, 900 seguían en una cuenta y 100 llegaron a la casa de cambio simulada. Añade la devolución posterior.')
    receipt.textContent = linked ? t('Remove return', 'Quitar devolución') : t('Link 900 TESTUSD', 'Asociar 900 TESTUSD')
    watch.textContent = watching ? t('Pause watch', 'Pausar vigilancia') : t('Watch account', 'Vigilar cuenta')
    watch.setAttribute('aria-pressed', String(watching))
  }
  const note = node('p')
  note.role = 'status'
  const receipt = button('', () => {
    linked = !linked
    insert(linked ? 'receipt.added · 900 TESTUSD' : t('Return removed', 'Devolución quitada'))
    paint()
  }, 'cta')
  const watch = button('', () => {
    watching = !watching
    insert(watching ? t('Watch enabled · receiver', 'Vigilancia activa · receptor') : t('Watch paused', 'Vigilancia pausada'))
    paint()
  })
  const ticket = button(t('Draft ticket', 'Preparar ticket'), async () => {
    const data = await simulate('POST /tickets', file, false)
    draft.replaceChildren()
    code(draft, json(data))
    insert(t('Ticket prepared · unsent', 'Ticket preparado · sin enviar'))
  })
  const controls = node('div', '', 'desk-tools')
  controls.append(receipt, watch, ticket)
  report.append(node('b', 'Testnet   /   TESTUSD'), node('h3', t('Recovery desk', 'Mesa de recuperación')),
    totals, bar, note, controls, draft)
  const log = node('div')
  log.append(node('b', t('Local activity · UTC', 'Actividad local · UTC')), activity)
  const calls = node('div', '', 'desk-tools')
  calls.append(link('#delivery', t('Test a delivery →', 'Probar una entrega →')), link('#playground', t('Try the API →', 'Probar la API →')))
  root.append(report, log, calls, node('p', t('The original signature was checked locally. The 900 return is a scenario based on the saved lab run. Verify it separately.',
    'Firma original comprobada en el navegador. La devolución de 900 se simula a partir de la prueba guardada. Compruébala por separado.')),
    link('./app.html#example', t('Inspect the original and check the payment ↗', 'Abrir el original y verificar el pago ↗')))
  paint()
  insert(t('Signed case checked', 'Expediente firmado verificado'))
}

function playground(root: HTMLElement, file: CaseFile) {
  const select = options(t('Operation', 'Operación'), operations)
  let changed = false
  const preview = node('details')
  const path = node('summary')
  const payload = node('pre')
  preview.append(path, payload)
  const result = node('div')
  result.role = 'status'
  const run = button(t('Run locally', 'Ejecutar aquí'), async () => {
    const op = operations[select.selectedIndex]!
    const seq = ++revision
    try {
      const response = await simulate(op, file, changed)
      if (revision !== seq) return
      result.replaceChildren(node('b', t('Local response', 'Respuesta local')))
      code(result, json(response))
      if (op === 'POST /verify') result.append(node('p', changed ?
        t('Changed copy. Both checks failed.', 'Copia alterada. Fallaron ambas comprobaciones.') :
        t('The original matches the signature.', 'El original coincide con la firma.'), changed ? 'rejected' : 'verified'))
    } catch {
      if (revision === seq) result.textContent = t('Cannot run this example.', 'No se pudo ejecutar el ejemplo.')
    }
  }, 'cta')
  let revision = 0
  const change = button('', () => { changed = !changed; render(); run.click() })
  const hint = node('p')
  function render() {
    revision++
    const op = operations[select.selectedIndex]!
    const req = requestFor(op, file, changed)
    change.hidden = op !== 'POST /verify'
    change.textContent = changed ? t('Restore original', 'Restaurar original') : t('Change one stroop', 'Cambiar un stroop')
    path.textContent = t('Request · ', 'Solicitud · ') + req.path
    payload.textContent = json(req.body) ?? t('No request body', 'Sin cuerpo de solicitud')
    result.replaceChildren()
    hint.textContent = op.startsWith('GET /recovery') ? t('Snapshot in stroops before any later receipts.', 'Corte en stroops antes de asociar devoluciones.') :
      op === 'POST /tickets' ? t('Draft only. No ticket will be posted.', 'Solo borrador. No se publica ningún ticket.') :
        t('The signed Testnet example stays on this device.', 'El ejemplo firmado de Testnet queda en este dispositivo.')
  }
  select.onchange = () => { changed = false; render() }
  const tools = node('div', '', 'desk-tools')
  tools.append(select, run, change)
  root.append(tools, hint, preview, result, link('#api', t('See all API routes →', 'Ver todas las rutas →')))
  render()
  run.click()
}

function delivery(root: HTMLElement) {
  const select = options(t('Event', 'Evento'), ['case.created', 'receipt.added', 'payment.activity'])
  const log = node('ol', '', 'logbook')
  log.role = 'log'
  const sample = node('div')
  const tools = node('div', '', 'desk-tools')
  const results = {
    accepted: t('200 · Accepted', '200 · Aceptado'),
    invalid: t('401 · Invalid signature', '401 · Firma inválida'),
    duplicate: t('200 · Duplicate ignored', '200 · Duplicado ignorado'),
    expired: t('401 · Expired', '401 · Vencido'),
  }
  let current: Awaited<ReturnType<typeof eventExample>> | undefined
  async function start() {
    current = undefined
    log.replaceChildren()
    tools.replaceChildren()
    sample.replaceChildren()
    select.disabled = true
    try {
      const event = await eventExample(select.value)
      current = event
      code(sample, 'X-Stroopline-Time: ' + event.time + '\nX-Stroopline-Signature: ' + event.signature +
        '\nIdempotency-Key: ' + event.id + '\n\n' + event.body)
      for (const [name, mode] of [[t('Deliver', 'Entregar'), 'send'], [t('Edit body', 'Alterar cuerpo'), 'edit'],
        [t('Delay 6 min', 'Retrasar 6 min'), 'delay']] as const) {
        const b = button(name, async () => {
          const status = await event.accept(event.body + (mode === 'edit' ? ' ' : ''), Date.now() + (mode === 'delay' ? 360000 : 0))
          if (event !== current) return
          if (status === 'accepted') b.textContent = t('Retry', 'Reintentar')
          const entry = node('li')
          entry.append(node('time', new Date().toISOString().slice(11, 19)),
            node('span', results[status], status === 'invalid' || status === 'expired' ? 'rejected' : 'accepted'))
          log.prepend(entry)
          if (log.children.length > 8) log.lastChild?.remove()
        }, mode === 'send' ? 'cta' : '')
        tools.append(b)
      }
    } finally { select.disabled = false }
  }
  const reset = () => {
    if (!select.disabled) void start().catch(() => { sample.textContent = t('Web Crypto unavailable.', 'Web Crypto no está disponible.') })
  }
  select.onchange = reset
  const top = node('div', '', 'desk-tools')
  top.append(select, button(t('New event', 'Nuevo evento'), reset))
  root.append(top, node('p', t('An ephemeral key signs the exact bytes. Edit adds one space. Retry repeats the event ID. This receiver uses a five-minute window.',
    'Una clave temporal firma los bytes exactos. Alterar añade un espacio. Reintentar repite el ID. Este receptor acepta cinco minutos de margen.')),
    tools, log, sample, link('#webhooks', t('Delivery guide →', 'Guía de entregas →')))
  reset()
}

export async function practiceRoom(root: HTMLElement, page: string) {
  root.className = 'practice-room'
  root.append(node('p', t('Local simulation · No login, external deliveries or changes to your team. Leaving this view clears the demo.',
    'Simulación local · Sin cuenta, envíos externos ni cambios en tu equipo. Al salir se reinicia.'), 'sim-note'))
  if (page === 'delivery') return delivery(root)
  const response = await fetch('./lab.recovery.json', { signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw Error()
  const file = await sampleFile(await response.text())
  if (page === 'workspace') workspace(root, file)
  else playground(root, file)
}
