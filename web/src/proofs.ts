import { base, endpoints } from '../../supabase/functions/enterprise/contract.ts'
import { link, node, t } from './portal.ts'

const repo = 'https://github.com/OmarQV/Stroopline'
const registry = 'https://testnet.rgstry.xyz/'
const contract = 'CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM'
const tx = 'https://stellar.expert/explorer/testnet/tx/'
const telegram = 'a73ccc4494684f35a85c195e1a827da318613ebbb52b194b27ec3abf1bcfccd9'

export function proofs(root: HTMLElement) {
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
    [['./app.html#example',t('Signed case','Caso firmado')], [tx + '4c4de75bf5f5e4e9cba853bf038c0360034cdef1b3173d456326549beeac80e0', t('Payment','Pago')],
      ['./example.html',t('Saved run','Prueba guardada')], ['./lab.html',t('Repeat on Testnet','Repetir en Testnet')]])
  group('02', t('Check the active contract', 'Comprobar el contrato activo'),
    t('Testnet · CAZA…A7MM. Compare the Stellar Expert verification with commit 510dcbb and the registered build. Source verification is separate from a security audit.',
      'Testnet · CAZA…A7MM. Compara la verificación de Stellar Expert con el commit 510dcbb y la compilación registrada. La verificación del código no es una auditoría.'),
    [['https://api.stellar.expert/explorer/testnet/contract/' + contract, 'Stellar Expert'], [repo + '/tree/510dcbbbdedbc08a578b3eac704974d0efdbb6be/contracts/case-registry','GitHub'],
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
