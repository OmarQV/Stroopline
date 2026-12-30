import { proofs, serviceStatus } from './proofs.ts'
import { architecture } from './architecture.ts'
import './evaluation.css'
import './practice-room.css'
import { phone } from './telegram-preview.ts'
import { base, endpoints, openapi } from '../../supabase/functions/enterprise/contract.ts'
import { active, aside, code, get, link, main, nav, node, t } from './portal.ts'

const pages = [
  ['intro', t('Introduction', 'Introducción')],
  ['quick', t('Quickstart', 'Primeros pasos')],
  ['proofs', t('Evidence center', 'Centro de evidencias')],
  ['architecture', t('Architecture', 'Arquitectura')],
  ['networks', t('Public mode', 'Modo público')],
  ['pilot', t('Enterprise mode', 'Modo empresarial')],
  ['workspace', t('Team demo', 'Demo empresarial')],
  ['playground', t('API playground', 'Probar la API')],
  ['delivery', t('Webhook simulator', 'Simular webhook')],
  ['api', 'HTTP API'],
  ['roles', t('Keys & roles', 'Claves y roles')],
  ['mcp', t('MCP for agents', 'MCP para agentes')],
  ['telegram', 'Telegram'],
  ['webhooks', 'Webhooks'],
  ['tickets', 'Tickets'],
  ['status', t('Service status', 'Estado de servicios')],
  ['limits', t('Errors & limits', 'Errores y límites')],
] as const
const groups: Record<string, string> = {
  quick: t('Get started', 'Comenzar'),
  pilot: t('Enterprise', 'Empresas'),
  mcp: t('Integrations', 'Integraciones'),
  status: t('Reference', 'Referencia'),
}
const search = get<HTMLInputElement>('#search')
search.placeholder = t('Search guides or endpoints', 'Buscar guías o rutas')
function menu() {
  nav.replaceChildren()
  const q = search.value.toLowerCase().trim()
  for (const [id, title] of pages) {
    if (!q && groups[id]) nav.append(node('b', groups[id]))
    if ((id + ' ' + title).toLowerCase().includes(q)) nav.append(link('#' + id, title))
  }
  if (q)
    for (const [method, path] of endpoints)
      if ((method + ' ' + path).toLowerCase().includes(q))
        nav.append(link('#api/' + method + '/' + path, method + ' /' + path))
  if (!nav.childElementCount) nav.append(node('p', t('No results', 'Sin resultados')))
}
search.oninput = menu
search.onkeydown = (e) => {
  if (e.key === 'Enter') nav.querySelector('a')?.click()
}
window.onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    search.focus()
  }
}
const para = (en: string, sp: string) => main.append(node('p', t(en, sp)))
function section(title: string) {
  const h = node('h2', title)
  main.append(h)
  const b = node('button', title)
  b.onclick = () => h.scrollIntoView()
  aside.append(b)
}
function api() {
  const select = document.createElement('select')
  select.setAttribute('aria-label', t('Endpoint', 'Ruta'))
  for (const [method, path] of endpoints) select.add(new Option(method + ' /' + path, method + '/' + path))
  const selected = location.hash.slice(5)
  select.value = endpoints.some(([m, p]) => m + '/' + p === selected) ? selected : 'POST/trace'
  select.onchange = () => (location.hash = 'api/' + select.value)
  main.append(select)
  const [method, path, summary] = endpoints[select.selectedIndex]!
  const labels = [
    'Plan, organización, rol y consumo mensual.',
    'Rastrea una transacción sin guardarla.',
    'Verifica la huella y firma del archivo sin consultar el ledger.',
    'Lista los expedientes de la organización.',
    'Guarda una copia inmutable por huella.',
    'Consulta la evidencia original y los recibos.',
    'Ordena los movimientos por operación.',
    'Concilia los importes por activo en stroops.',
    'Añade pagos directos posteriores al expediente.',
    'Descarga el archivo original.',
    'Prepara un borrador privado para revisión.',
    'Consulta la vigilancia de Testnet.',
    'Vigila una cuenta de Testnet desde ahora.',
    'Elimina una vigilancia.',
    'Consulta los eventos y sus entregas.',
    'Consulta el destino aprobado.',
    'Activa o desactiva las entregas.',
    'Consulta los metadatos de claves.',
    'Crea una clave válida por 90 días. Se muestra una vez.',
    'Revoca una clave.',
    'Consulta las últimas 100 decisiones de acceso.',
  ]
  section(t('Request', 'Solicitud'))
  main.append(node('p', t(summary, labels[select.selectedIndex]!)))
  const example: Record<string, object> = {
    trace: {
      network: 'testnet',
      transaction: 'e85b512eca8614b2c40bf38e8869e9f3f9a7246b10219e32d33f1a743285b060',
    },
    'recovery/{id}': { transaction: '4c4de75bf5f5e4e9cba853bf038c0360034cdef1b3173d456326549beeac80e0' },
    tickets: { id: '<case-uuid>' },
    webhooks: { enabled: true },
    keys: { role: 'viewer', label: 'Reporting' },
    watch: { address: '<public G address>' },
  }
  const payload =
    method !== 'POST'
      ? ''
      : example[path]
        ? " -d '" + JSON.stringify(example[path]) + "'"
        : ' --data-binary @request.json'
  code(
    main,
    'curl -X ' +
      method +
      ' "' +
      base +
      '/' +
      path +
      '" -H "Authorization: Bearer $STROOPLINE_KEY" -H "Content-Type: application/json"' +
      payload,
  )
  if (method === 'POST' && !example[path])
    para(
      'Use the entire trace response as request.json, with the original case file under file.',
      'Usa la respuesta completa de trace como request.json, con el expediente original en file.',
    )
  if (path.includes('{id}'))
    para(
      'Replace {id} with the resource UUID in your workspace.',
      'Sustituye {id} por el UUID del recurso de tu organización.',
    )
  section(t('Access', 'Acceso'))
  para(
    'Use a server key for integrations. Keys, webhooks and audit require an owner session. Never paste a secret here.',
    'Usa una clave de servidor para integrar tu sistema. Las claves, webhooks y auditoría requieren sesión de propietario. Nunca pegues un secreto aquí.',
  )
  main.append(link('./enterprise.html', t('Open console ↗', 'Abrir panel ↗'), 'cta'))
  section('OpenAPI 3.1')
  main.append(
    link(base + '/openapi.json', t('View hosted specification ↗', 'Ver especificación alojada ↗')),
  )
  const run = node('button', t('Check live routes', 'Comprobar rutas en vivo'))
  const status = node('p')
  run.onclick = async () => {
    try {
      const result = await fetch(base + '/openapi.json', { signal: AbortSignal.timeout(10000) })
      const spec = await result.json()
      if (!result.ok || !endpoints.every(([m, p]) => spec.paths['/' + p]?.[m.toLowerCase()])) throw Error()
      status.textContent = '✓ ' + endpoints.length + t(' operations available', ' operaciones disponibles')
    } catch {
      status.textContent = t('Could not confirm hosted routes', 'No se pudo confirmar el servicio')
    }
  }
  main.append(node('p'), run, status)
  const details = document.createElement('details')
  details.append(
    node('summary', t('Local schema', 'Esquema local')),
    node('pre', JSON.stringify(openapi().paths['/' + path]?.[method.toLowerCase()], null, 2)),
  )
  main.append(details)
}
function render() {
  search.value = ''
  menu()
  main.replaceChildren()
  aside.replaceChildren(node('b', t('In this guide', 'En esta guía')))
  const [id, title] = pages.find(([key]) => key === location.hash.slice(1).split('/')[0]) || pages[0]
  main.append(node('div', 'Stroopline    /    Docs    /    ' + title, 'crumb'))
  if (id !== 'intro') main.append(node('h1', title))
  switch (id) {
    case 'status': serviceStatus(main); break
    case 'proofs': proofs(main, section); break
    case 'architecture': architecture(main, section); break
    case 'workspace':
    case 'playground':
    case 'delivery': {
      const host = node('div', t('Loading example…', 'Cargando ejemplo…'))
      main.append(host)
      void import('./practice-room.ts').then(({ practiceRoom }) => {
        host.replaceChildren()
        return practiceRoom(host, id)
      }).catch(() => {
        host.replaceChildren(node('p', t('Example unavailable. Reload or open the saved run.', 'Ejemplo no disponible. Recarga o abre la prueba guardada.')),
          link('./example.html', t('Saved run →','Prueba guardada →')))
      })
      break
    }
    case 'intro': {
      const hero = node('div', '', 'hero'),
        copy = node('div')
      const headline = node('h1', t('Build with ', 'Integra '))
      headline.append(node('em', 'Stroopline'))
      copy.append(
        node('b', t('Developer guides', 'Guías de desarrollo')),
        headline,
        node(
          'p',
          t(
            'Follow a Stellar payment, check the evidence and hand the case to your team.',
            'Sigue un pago de Stellar, comprueba la evidencia y entrega el expediente a tu equipo.',
          ),
        ),
        link('#quick', t('Get started →', 'Empezar →'), 'cta'),
      )
      const art = document.createElement('img')
      art.src = './trace-stack.svg'
      art.alt = ''
      hero.append(copy, art)
      main.append(
        hero,
        link(
          './app.html#example',
          t('✓   Testnet     ·     Inspect signed case ↗', '✓   Testnet     ·     Revisar caso firmado ↗'),
          'verified',
        ),
      )
      const explore = node('div', '', 'desk-tools')
      explore.append(link('#proofs', t('Evaluate Stroopline →', 'Evaluar Stroopline →')),
        link('#architecture', t('Architecture →','Arquitectura →')), link('#workspace', t('Explore team demo →','Explorar demo empresarial →')))
      main.append(explore)
      section(t('Start building', 'Empieza a construir'))
      const tiles = node('div', '', 'tiles')
      for (const [key, symbol, label, description] of [
        ['api', '{ }', 'HTTP API', t('Trace and save cases', 'Rastrea y guarda casos')],
        ['mcp', '⌘', 'MCP', t('Connect a local agent', 'Conecta un agente local')],
        ['telegram', '↗', 'Telegram', t('Follow test payments', 'Sigue pagos de prueba')],
      ] as const) {
        const a = link('#' + key, '')
        a.append(node('em', symbol), node('strong', label + ' →'), node('p', description))
        tiles.append(a)
      }
      main.append(tiles)
      section(t('Choose your access', 'Elige tu acceso'))
      para(
        'Open a public investigation in your browser or sign in to a private team workspace. Both use the same tracing engine.',
        'Investiga en tu navegador o inicia sesión en el espacio privado de tu equipo. Ambos usan el mismo motor de rastreo.',
      )
      main.append(link('./#plans', t('Compare modes →', 'Comparar modos →')))
      break
    }
    case 'quick':
      section(t('1. Check a signature', '1. Comprueba una firma'))
      para(
        'Open the Testnet example. The original signature covers the case at a specific ledger. Later receipts are separate.',
        'Abre el ejemplo de Testnet. La firma original cubre el expediente en un ledger concreto. Los recibos posteriores se comprueban por separado.',
      )
      main.append(link('./app.html#example', t('Open sample ↗', 'Abrir ejemplo ↗'), 'cta'))
      section(t('2. Trace through the API', '2. Rastrea con la API'))
      para(
        'With an analyst key on your server, run the trace example. Save the JSON response as request.json. Verify it before storing it with POST /cases.',
        'Con una clave de analista en tu servidor, ejecuta el ejemplo de rastreo. Guarda el JSON como request.json. Verifícalo antes de almacenarlo con POST /cases.',
      )
      main.append(link('#api/POST/trace', 'POST /trace →'))
      section(t('3. Record a payment', '3. Registra un pago'))
      para(
        'Send the return hash to POST /recovery/{id}. A payment to the victim still needs human review to establish intent.',
        'Envía el hash de devolución a POST /recovery/{id}. Una persona debe confirmar la relación del pago con el incidente.',
      )
      break
    case 'networks':
      section('Mainnet')
      para(
        'Paste a public transaction in Map. The engine reads existing records and reconstructs the flow. Only the issuer or validators can impose restrictions.',
        'Pega la transacción pública en Mapa. El motor consulta los registros y reconstruye el recorrido. Solo el emisor o los validadores pueden imponer restricciones.',
      )
      main.append(link('./app.html', t('Open map →', 'Abrir mapa →')))
      section('Testnet')
      para(
        'Run the lab with disposable accounts or a Testnet wallet. Export the signed case and the separate recovery bundle. Testnet may reset.',
        'Prueba el laboratorio con cuentas temporales o una cartera de Testnet. Exporta el caso firmado y el paquete de recuperación. Testnet puede reiniciarse.',
      )
      main.append(link('./lab.html', t('Try lab →', 'Probar laboratorio →')))
      break
    case 'pilot':
      main.append(link('#workspace', t('Explore without signing in →', 'Explorar sin iniciar sesión →')))
      section(t('Private workspace', 'Espacio privado'))
      para(
        'Ask your operator for an invitation. Use your confirmed email and password. Import a .case.json file or trace a payment, then review and save it.',
        'Pide acceso al operador. Usa tu correo confirmado y tu contraseña. Importa un archivo .case.json o rastrea un pago, revisa el resultado y guárdalo.',
      )
      main.append(link('./enterprise.html', t('Sign in →', 'Iniciar sesión →'), 'cta'))
      section(t('Storage', 'Almacenamiento'))
      para(
        'All members of one team can read its saved cases including memos and addresses. Only upload evidence you are authorized to share. The pilot has no automatic charges.',
        'Todo el equipo puede leer los casos guardados, incluidos memos y direcciones. Sube solo evidencia que tengas permiso de compartir. El piloto no genera cobros automáticos.',
      )
      break
    case 'api':
      main.append(link('#playground', t('Try four operations locally →', 'Probar cuatro operaciones aquí →')), node('p'))
      api()
      break
    case 'roles':
      section(t('Permissions', 'Permisos'))
      para(
        'Viewer reads and verifies. Analyst can trace, store, add receipts, create drafts and manage watches. Owner also handles API keys, webhooks and audit. The operator assigns membership.',
        'El lector consulta y verifica. El analista también rastrea, guarda, añade recibos, prepara tickets y gestiona vigilancia. El propietario administra claves, webhooks y auditoría. El operador asigna los miembros.',
      )
      section(t('Rotation', 'Rotación'))
      para(
        'Create a 90-day viewer or analyst key. Save it once in a server secret manager. Switch the integration to its replacement and revoke the old key.',
        'Crea una clave de lector o analista para 90 días. Guárdala en el gestor de secretos del servidor. Cambia la integración a la nueva clave y revoca la anterior.',
      )
      code(main, 'Authorization: Bearer $STROOPLINE_KEY')
      break
    case 'mcp':
      section(t('Local agent', 'Agente local'))
      para(
        'Use Node 22.18 or newer in the repository. The agent uses stdio and reads the ledger without a wallet.',
        'Usa Node 22.18 o posterior desde el repositorio. El agente usa stdio y lee el ledger sin cartera.',
      )
      code(
        main,
        'npm ci\ncodex mcp add stroopline -- node "' + '<absolute-path>/mcp/src/server.ts"\ncodex mcp list',
      )
      section(t('Available tools', 'Herramientas disponibles'))
      code(
        main,
        'trace_theft   →   save_case   →   check_case\ncheck_news    ·   find_case   ·   propose_freeze',
      )
      para(
        'check_news runs on demand. Keep file paths local. A proposal is a draft for human review.',
        'check_news se ejecuta bajo demanda. Mantén las rutas en tu equipo. Las propuestas son borradores para revisión humana.',
      )
      break
    case 'telegram': {
      section(t('Private operator pilot', 'Piloto privado del operador'))
      para(
        'The private bot follows up to five Testnet accounts independently of enterprise workspaces. Try the simulated keyboard below. It does not change your real watches.',
        'El bot privado vigila hasta cinco cuentas de Testnet al margen de los espacios empresariales. Prueba el teclado simulado. Tus cuentas reales no cambian.',
      )
      const preview = node('div', '', 'phone')
      preview.append(phone(t('en','es') === 'es' ? 'es' : 'en'))
      main.append(preview)
      section(t('Commands', 'Comandos'))
      code(main, t('/start\n/language\n/test\n/watch\n/cancel\n/status\n/pause\n/resume\n/remove', '/start\n/idioma\n/prueba\n/vigilar\n/cancelar\n/estado\n/pausar\n/reanudar\n/quitar'))
      para(
        'Send /start and select English or Español. Use 🌐 Language to switch later. Tap 🔎 Watch and paste only the public Testnet address (56 characters starting with G). Wait for confirmation before sending a payment. Never send a secret key. Repeat to add another account. Choose an account to pause, resume or remove it.',
        'Envía /start y elige Español o English. Usa 🌐 Idioma para cambiar después. Pulsa 🔎 Vigilar y pega solo la dirección pública de Testnet (56 caracteres, empieza por G). Espera la confirmación antes de enviar un pago. Nunca envíes tu clave secreta. Repite para añadir otra cuenta. Al pausar, reanudar o quitar, elige la cuenta.',
      )
      break
    }
    case 'webhooks':
      main.append(link('#delivery', t('Simulate delivery →', 'Simular entrega →')))
      section(t('Approved HTTPS destination', 'Destino HTTPS aprobado'))
      para(
        'The operator configures one receiver per organization. The owner enables delivery in the console. Events contain references only.',
        'El operador configura un receptor por organización. El propietario activa el envío desde el panel. Los eventos solo contienen referencias.',
      )
      code(main, 'case.created\nreceipt.added\npayment.activity')
      section(t('Verify before processing', 'Verifica antes de procesar'))
      code(
        main,
        'HMAC-SHA256(secret, X-Stroopline-Time + "." + rawBody)\nX-Stroopline-Signature  →  hex\nIdempotency-Key  →  event UUID',
      )
      para(
        'Reject stale timestamps, compare signatures in constant time and deduplicate by event ID. Respond with 2xx. Five attempts maximum.',
        'Rechaza marcas de tiempo antiguas, compara firmas en tiempo constante y evita duplicados por ID. Responde con 2xx. Máximo cinco intentos.',
      )
      break
    case 'tickets':
      section('Linear')
      para(
        'Use POST /tickets with a case ID. Review the draft link before opening it. Only the network, a short hash and a generic prompt are shared.',
        'Usa POST /tickets con el ID. Revisa el enlace antes de abrirlo. Solo incluye red, huella corta e instrucción genérica.',
      )
      section('Zendesk')
      para(
        'Export ticket JSON in Map → Report. Preview locally and confirm the destination before sending with an authorized agent account.',
        'Exporta el ticket JSON en Mapa → Informe. Revisa la vista previa local y confirma el destino antes de enviar con un agente autorizado.',
      )
      code(main, 'npm run ticket:zendesk -- case.ticket.json')
      main.append(
        link(
          'https://github.com/OmarQV/Stroopline/blob/main/docs/tickets.md',
          t('Operator guide ↗', 'Guía del operador ↗'),
        ),
      )
      break
    case 'limits':
      section(t('Pilot quotas', 'Cuotas del piloto'))
      para(
        'Per organization, 60 requests per minute, 5 traces per minute, 10,000 requests per calendar month by default. Up to 100 cases, 5 Testnet watches and 10 active keys.',
        'Por organización, 60 solicitudes por minuto, 5 rastreos por minuto y 10.000 solicitudes al mes por defecto. Hasta 100 expedientes, 5 cuentas de Testnet y 10 claves activas.',
      )
      section('HTTP')
      code(
        main,
        '400  JSON · 401  Bearer · 403  Role · 404  Resource\n409  Limit / duplicate · 413  Size · 422  Evidence\n429  Quota · 503  Upstream service',
      )
      para(
        'Limit requests to 400 KB and case files to 320 KB. Check usage before retrying.',
        'Limita las solicitudes a 400 KB y los expedientes a 320 KB. Consulta el consumo antes de reintentar.',
      )
  }
  if (aside.childElementCount === 1) aside.replaceChildren()
  aside.append(
    node('b', t('Resources', 'Recursos')),
    link('#proofs', t('Evidence center', 'Centro de evidencias')),
    link('#status', t('Service status', 'Estado de servicios')),
    link('#api', 'OpenAPI 3.1'),
    link('./enterprise.html', t('Console ↗', 'Panel ↗')),
  )
  active('#' + id)
}
nav.onclick = (e) => {
  if ((e.target as HTMLElement).closest('a')?.hash === location.hash) render()
}
window.onhashchange = render
render()
