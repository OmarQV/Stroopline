import { code, link, node, t } from './portal.ts'

const paths = {
  ledger: 'M3 7 12 3l9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',
  flow: 'M6 8v8m0-4h7a4 4 0 0 0 4-4 M3 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M3 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M14 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M12 12h1a4 4 0 0 1 4 4 M14 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  report: 'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6 M9 16h4',
  asset: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0 M12 6v12 M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9',
  seal: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6z M8 12l3 3 5-6',
  refund: 'M8 4 2 10l6 6 M3 10h11a5 5 0 0 1 0 10h-3',
}

function glyph(name: keyof typeof paths) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const path = document.createElementNS(ns, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

export function architecture(root: HTMLElement, section: (title: string) => void) {
  root.append(node('p', t('Follow one case from the ledger to a support decision. Switch networks to see which operations can write to Stellar.',
    'Sigue el caso desde el registro de Stellar hasta la decisión de soporte. Cambia de red para ver qué operaciones pueden escribir en Stellar.')))
  const figure = node('figure', '', 'case-path')
  const controls = node('div', '', 'path-controls')
  controls.role = 'group'
  controls.setAttribute('aria-label', t('Network diagram', 'Diagrama de red'))
  const diagram = node('div', '', 'path-body')
  diagram.setAttribute('aria-live', 'polite')
  diagram.setAttribute('aria-atomic', 'true')
  const buttons = ['Mainnet', 'Testnet'].map((network, index) => {
    const button = node('button', network)
    button.onclick = () => show(index === 1)
    controls.append(button)
    return button
  })
  function show(test: boolean) {
    figure.dataset.network = test ? 'test' : 'main'
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(test === (i === 1))))
    const items: [keyof typeof paths, string, string][] = test ? [
      ['asset', t('Test issuer', 'Emisor de prueba'), t('Issues 1,000 TESTUSD', 'Emite 1.000 TESTUSD')],
      ['seal', 'Soroban', t('Checks the freeze with the asset contract', 'Consulta el bloqueo al contrato del activo')],
      ['refund', t('Separate payment', 'Pago separado'), t('900 returned · 100 outstanding', '900 devueltos · 100 pendientes')],
    ] : [
      ['ledger', 'Horizon + RPC', t('Payments and restrictions', 'Pagos y restricciones')],
      ['flow', t('FIFO tracing', 'Rastreo FIFO'), t('Attribute funds in arrival order', 'Asigna fondos por orden de llegada')],
      ['report', t('Case report', 'Informe del caso'), t('Deposits and parties who can act', 'Depósitos y quién puede actuar')],
    ]
    const list = node('ol')
    for (const [icon, title, detail] of items) {
      const item = node('li')
      const symbol = node('div')
      symbol.append(glyph(icon))
      item.append(symbol, node('strong', title), node('span', detail))
      list.append(item)
    }
    const note = node('div', '', 'path-note')
    note.append(node('b', test ? t('Test transactions', 'Transacciones de prueba') : t('Read only', 'Solo lectura')),
      node('p', test ? t('The issuer freezes the balance. The registry checks it. Closing the case cannot prove a return.',
        'El emisor congela el saldo y el registro lo comprueba. Cerrar el caso no demuestra la devolución.') :
        t('Stroopline can draft a CAP-77 proposal. Only validators can enact it. A trace cannot move or freeze funds.',
          'Stroopline prepara una propuesta CAP-77. Solo los validadores pueden aprobarla. El rastreo no mueve ni congela fondos.')),
      test ? link('./lab.html', t('Open lab →', 'Abrir laboratorio →')) :
        link('./app.html#yieldblox', t('Replay YieldBlox →', 'Ver YieldBlox →')))
    diagram.replaceChildren(list, note)
  }
  show(false)
  figure.append(controls, diagram)
  root.append(figure)
  section(t('What runs where', 'Qué se ejecuta y dónde'))
  const rows: [string, string, string][] = [
    [t('Public', 'Público'), t('Look up a transaction live or inspect a saved Mainnet incident. The browser can verify a signed file locally.', 'Consulta una transacción en vivo o un incidente guardado de Mainnet. El navegador verifica la firma del archivo localmente.'), '#networks'],
    [t('Testnet lab', 'Laboratorio'), t('Scripted participants use real Testnet transactions. The exchange is simulated.', 'Las cuentas del ensayo envían transacciones reales en Testnet. La casa de cambio es simulada.'), './lab.html'],
    [t('Local demos', 'Demos locales'), t('Try the team workspace, API and webhooks in this browser. No private calls or tickets are sent.', 'Prueba el panel, la API y los webhooks en tu navegador. No se envían solicitudes privadas ni tickets.'), '#workspace'],
    [t('Private pilot', 'Piloto privado'), t('Invited teams can save cases in Supabase. Telegram watches up to five Testnet accounts for one operator separately.', 'Los equipos invitados guardan casos en Supabase. Telegram vigila hasta cinco cuentas de Testnet para un operador por separado.'), '#pilot'],
    [t('Pending', 'Pendiente'), t('External audit, issuer validation and a live support ticket test with an authorized team.', 'Auditoría externa, validación con un emisor y prueba de envío a un soporte autorizado.'), '#limits'],
  ]
  for (const [title, detail, url] of rows) {
    const row = node('div', '', 'scope-line')
    row.append(link(url, title + ' →'), node('span', detail))
    root.append(row)
  }
  section(t('How to run', 'Cómo ejecutar'))
  root.append(node('p', t('Use Node.js 22.18 or newer. No keys or environment variables are needed for this saved incident.',
    'Usa Node.js 22.18 o posterior. El caso guardado funciona sin claves ni variables de entorno.')))
  code(root, 'git clone https://github.com/OmarQV/Stroopline.git\ncd Stroopline\nnpm ci\nnpm run trace yieldblox')
  root.append(node('p', t('To send new Testnet transactions with disposable accounts, run the lab from the same folder.',
    'Para enviar transacciones nuevas en Testnet con cuentas temporales, ejecuta el laboratorio en la misma carpeta.')))
  code(root, 'npm run demo')
  const links = node('div', '', 'desk-tools')
  links.append(link('https://github.com/OmarQV/Stroopline#environment-variables', t('Environment variables ↗', 'Variables de entorno ↗')),
    link('#proofs', t('Evaluate Stroopline →', 'Evaluar Stroopline →')))
  root.append(links)
}
