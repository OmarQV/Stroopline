import { base, endpoints } from '../../supabase/functions/enterprise/contract.ts'
import { link, node, t } from './portal.ts'

const repo = 'https://github.com/OmarQV/Stroopline'
const registry = 'https://testnet.rgstry.xyz/'
const contract = 'CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM'
const tx = 'https://stellar.expert/explorer/testnet/tx/'
const telegram = 'a73ccc4494684f35a85c195e1a827da318613ebbb52b194b27ec3abf1bcfccd9'

const payment = tx + '4c4de75bf5f5e4e9cba853bf038c0360034cdef1b3173d456326549beeac80e0'
const expert = 'https://api.stellar.expert/explorer/testnet/contract/' + contract

function walkthrough(root: HTMLElement) {
  const steps: [string, string, string, string][] = [
    ['return', t('Check the return', 'Revisar la devolución'),
      t('Compare the report with the payment. Of 1,000 TESTUSD, 900 came back and 100 remain outstanding.',
        'Compara el informe con el pago. De 1.000 TESTUSD se devolvieron 900 y quedan 100 pendientes.'), './app.html#example'],
    ['signature', t('Test the signature', 'Probar la firma'),
      t('In POST /verify, change one stroop. Both checks should fail. Restore the original and both should pass.',
        'En POST /verify, cambia un stroop. Deben fallar la huella y la firma. Restaura el original y comprueba ambas.'), '#playground'],
    ['source', t('Inspect the source', 'Inspeccionar el código'),
      t('Match the Testnet contract CAZA…A7MM to commit 510dcbb in Stellar Expert. This verifies the build only.',
        'Busca el contrato CAZA…A7MM de Testnet y el commit 510dcbb en Stellar Expert. Esto solo verifica la compilación.'), expert],
  ]
  const key = 'stroopline.review.v1'
  let saved: string[] = []
  try { saved = sessionStorage.getItem(key)?.split(',') ?? [] } catch { /* Storage is optional. */ }
  const review = node('div', '', 'review')
  const header = node('div', '', 'review-bar')
  const count = node('span')
  count.role = 'status'
  const reset = node('button', t('Reset', 'Reiniciar'))
  const progress = document.createElement('progress')
  progress.max = steps.length
  progress.setAttribute('aria-label', t('Manual review', 'Revisión manual'))
  header.append(count, progress, reset)
  review.append(header)
  const checks = steps.map(([id, title, hint, href]) => {
    const row = node('div', '', 'review-step')
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.value = id
    box.checked = saved.includes(id)
    box.setAttribute('aria-label', t('Reviewed', 'Revisado') + ' · ' + title)
    box.onchange = update
    const body = node('div')
    function open(url: string, text: string) {
      const a = link(url, text + ' ↗')
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      return a
    }
    body.append(open(href, title))
    if (id === 'return') body.append(open(payment, t('Payment', 'Pago')))
    if (id === 'source') body.append(open(repo + '/commit/510dcbbbdedbc08a578b3eac704974d0efdbb6be', 'GitHub'))
    body.append(node('p', hint))
    row.append(box, body)
    review.append(row)
    return box
  })
  function update() {
    const done = checks.filter(box => box.checked).map(box => box.value)
    progress.value = done.length
    count.textContent = t('Reviewed', 'Revisado') + ' · ' + done.length + '/' + steps.length
    try {
      if (done.length) sessionStorage.setItem(key, done.join(','))
      else sessionStorage.removeItem(key)
    } catch { /* The checklist still works in memory. */ }
  }
  reset.onclick = () => {
    for (const box of checks) box.checked = false
    update()
  }
  update()
  root.append(node('p', t('Allow about three minutes. Open each check in a new tab and tick what you confirm here. No login or wallet needed.',
    'Reserva unos tres minutos. Cada prueba se abre en otra pestaña. Marca aquí lo que confirmes. Puedes empezar sin cuenta ni cartera.')), review)
  const routes = node('div', '', 'desk-tools')
  routes.append(link('#architecture', t('How it works →', 'Cómo funciona →')),
    link('./example.html', t('Saved result if Testnet is unavailable →', 'Resultado guardado si falla Testnet →')))
  root.append(routes)
}

export function proofs(root: HTMLElement, section: (title: string) => void) {
  walkthrough(root)
  section(t('Evidence by claim', 'Evidencias por afirmación'))
  function group(n: string, title: string, text: string, links: [string,string][]) {
    const block = node('section', '', 'proof')
    const content = node('div')
    const actions = node('div', '', 'desk-tools')
    for (const [url, label] of links) actions.append(link(url, label + ' ↗'))
    content.append(node('h3', title), node('p', text), actions)
    block.append(node('b', n), content)
    root.append(block)
  }
  group('01', t('Reconcile a return', 'Conciliar una devolución'),
    t('The signed file covers the original 1,000 TESTUSD. Check the separate 900 payment. The remaining 100 reached a simulated exchange.',
      'La firma cubre el expediente de 1.000 TESTUSD. Comprueba el pago posterior de 900. Los otros 100 llegaron a una casa de cambio simulada.'),
    [['./app.html#example',t('Signed case','Caso firmado')], [payment, t('Payment','Pago')],
      ['./example.html',t('Saved run','Prueba guardada')], ['./lab.html',t('Repeat on Testnet','Repetir en Testnet')]])
  group('02', t('Check the active contract', 'Comprobar el contrato activo'),
    t('Testnet · CAZA…A7MM. Compare the Stellar Expert verification with commit 510dcbb and the registered build. Source verification is separate from a security audit.',
      'Testnet · CAZA…A7MM. Compara la verificación de Stellar Expert con el commit 510dcbb y la compilación registrada. La verificación del código no es una auditoría.'),
    [[expert, 'Stellar Expert'], [repo + '/tree/510dcbbbdedbc08a578b3eac704974d0efdbb6be/contracts/case-registry','GitHub'],
      [registry + 'contracts/unverified/stroopline-case-registry-expert','Stellar Registry'], [registry + 'wasms/unverified/stroopline-case-registry-expert/v/0.1.0','Verified Build']])
  group('03',t('Replay a real incident', 'Reconstruir un incidente real'),
    t('Read-only Mainnet snapshots. Inspect mixed deposits, validator restrictions and issuer powers in Report.',
      'Capturas de Mainnet de solo lectura. Revisa depósitos mezclados, votos y permisos del emisor en Informe.'),
    [['./app.html#aquarius','Aquarius'], ['./app.html#yieldblox','YieldBlox'], ['./app.html#mercado-bitcoin','Mercado Bitcoin']])
  group('04',t('Inspect the integrations','Revisar las integraciones'),
    t('Pilot tests recorded a Telegram alert for 0.01 XLM and three signed events at a temporary receiver. The ledger proves the payment only. Replay delivery logic locally.',
      'En el piloto se registraron una alerta de Telegram por 0,01 XLM y tres eventos firmados en un receptor temporal. El ledger solo acredita el pago. Repite la entrega localmente.'),
    [[tx + telegram,'0.01 XLM'], ['#telegram','Telegram'], ['#delivery','Webhooks'], ['#workspace',t('Team demo','Demo empresarial')], [base + '/openapi.json','OpenAPI']])
  group('05',t('Reproduce the checks','Repetir las comprobaciones'),
    t('Review the tests, build history and known limits. Testnet links may expire after a reset.', 'Revisa las pruebas, compilaciones y límites. Los enlaces de Testnet pueden caducar tras un reinicio.'),
    [[repo + '/blob/main/docs/judges.md', t('Walkthrough','Guía')], [repo + '/actions','CI'], [repo + '/blob/main/docs/limits.md',t('Limits','Límites')], ['#status',t('Service status','Estado de servicios')]])
  section(t('Planned review with TilcAI', 'Evaluación acordada con TilcAI'))
  root.append(node('p', t(
    'Can support identify a refund and route the remaining claim from the report alone? TilcAI agreed to review this scenario. Stroopline’s developer also leads TilcAI. Results are pending.',
    '¿Puede soporte identificar la devolución y dirigir el reclamo pendiente solo con el informe? TilcAI acordó revisar este escenario. El autor de Stroopline también dirige TilcAI. Aún no hay resultados.')))
  root.append(link(repo + '/blob/main/docs/judges.md#tilcai-review', t('Review protocol ↗', 'Protocolo de evaluación ↗')))
}

export function serviceStatus(root: HTMLElement) {
  root.append(node('p',t('Check public endpoints from this browser. No account data is sent. Results reflect reachability now, not uptime or private workers.',
    'Consulta servicios públicos desde el navegador sin enviar datos de cuentas. El resultado indica acceso en ese instante. No comprueba tareas privadas ni disponibilidad histórica.')))
  const run = document.createElement('button')
  run.className = 'cta'
  run.textContent = t('Check now', 'Comprobar ahora')
  root.append(run)
  const entries = [
    ['Horizon · Mainnet', 'https://horizon.stellar.org/', 'horizon'],
    ['Horizon · Testnet', 'https://horizon-testnet.stellar.org/', 'horizon'],
    ['RPC · Mainnet', 'https://mainnet.sorobanrpc.com', 'rpc'],
    ['RPC · Testnet', 'https://soroban-testnet.stellar.org', 'rpc'],
    ['API · OpenAPI', base + '/openapi.json', 'api'],
  ] as const
  const checks = entries.map(([label, url, kind]) => {
    const row = node('div', '', 'row')
    const status = node('span', t('Not checked','Sin consultar'))
    status.role = 'status'
    row.append(node('span',label), status)
    root.append(row)
    return async () => {
      status.className = ''
      status.textContent = t('Checking…','Consultando…')
      try {
        const response = await fetch(url, {
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: AbortSignal.timeout(9000),
          ...(kind === 'rpc' ? { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getHealth' }) } : {}),
        })
        if (!response.ok) throw Error()
        const data = await response.json()
        if (kind === 'rpc' ? data.result?.status !== 'healthy' : kind === 'horizon' ?
          !(Number(data.history_latest_ledger) > 0) : !endpoints.every(([m,p]) => data.paths?.['/' + p]?.[m.toLowerCase()])) throw Error()
        status.textContent = t('Responded', 'Respondió')
        status.className = 'accepted'
      } catch {
        status.textContent = t('Unconfirmed', 'Sin confirmar')
        status.className = 'rejected'
      }
      status.append(' · ' + new Date().toISOString().slice(11, 19) + ' UTC')
    }
  })
  run.onclick = async () => {
    run.disabled = true
    try { await Promise.all(checks.map(check => check())) }
    finally { run.disabled = false }
  }
  root.append(node('p',t('A timeout, a browser restriction or an unexpected response can prevent confirmation. Try again or use the saved case.',
    'Una demora, un bloqueo del navegador o una respuesta inesperada pueden impedir la comprobación. Reintenta o abre el ejemplo guardado.')),
    link('./example.html', t('Saved run →', 'Prueba guardada →')))
}
