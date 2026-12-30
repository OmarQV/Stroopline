import { el, find, phrase, svg } from './dom.ts'
import './channels.css'

// Replays only. No personal data, credentials or requests to the bot or API.
const chip = (text: string) => el('span', { className: 'channel-chip' }, text)
const line = (label: string | Node, value: string | Node) =>
  el('div', { className: 'cue row' }, label, el('b', {}, value))
function windowFrame(title: string, ...children: Node[]) {
  return el('div', { className: 'scene-window' },
    el('div', { className: 'window-title' }, el('i'), title, el('span', {}, 'Stellar Testnet')),
    el('div', { className: 'window-body' }, ...children))
}

function flow() {
  const paths = ['M65 88 H151 C215 88 198 37 257 37 H347','M65 88 H151 C215 88 198 140 257 140 H347']
  const art = svg('svg', { viewBox: '0 0 412 176', 'aria-hidden': 'true' })
  for (const [i, d] of paths.entries()) {
    const stroke = i ? 'var(--dot-service)' : 'var(--dot-returned)'
    art.append(svg('path', { d, stroke, opacity: .35 }), svg('path', { d, stroke, class: 'pulse-path' }))
  }
  for (const [x,y,value,color] of [[60,88,'1,000','var(--link)'], [352,37,'900','var(--dot-returned)'], [352,140,'100','var(--dot-service)']] as const) {
    art.append(svg('rect', { x:x-43, y:y-24, width:86, height:48, rx:15, fill:'var(--card)', stroke:color }),
      svg('text', { x, y:y+6, fill: color, 'text-anchor':'middle' }, value))
  }
  return windowFrame('Stroopline / TESTUSD', art,
    line(phrase('Returned','Devuelto'),'900 TESTUSD'), line(phrase('At the exchange','En el exchange'),'100 TESTUSD'))
}
function consoleView(api: boolean) {
  return api ? windowFrame('HTTP API', chip('POST  /v1/verify'),
    el('code', { className:'cue' }, '{ "file": … }'), line(phrase('Response','Respuesta'), '200 OK'),
    el('code', { className:'cue' }, '{\n  "hashMatches": true,\n  "signature": "valid",\n  "signedByVictim": true\n}')) :
    windowFrame('MCP / stdio', chip('~/stroopline'),
      el('code', { className:'cue' }, '$ node mcp/src/server.ts'),
      line(phrase('Local agent','Agente local'), 'check_case'),
      el('p', {className:'cue'}, phrase('Does the signature match the original case?', '¿La firma coincide con el expediente original?')),
      line(phrase('Victim signature','Firma de la víctima'),phrase('✓ Valid','✓ Válida')))
}
function phone() {
  return el('div', {className:'scene-phone'},
    el('div', {className:'phone-contact'}, el('i'), el('strong', {}, 'Stroopline'), 'bot'),
    el('div', {className:'bubble mine cue'},'🔎 Vigilar'),
    el('div', {className:'bubble cue'},phrase('Paste your public Testnet address.', 'Pega tu dirección pública de Testnet.')),
    el('div', {className:'bubble mine cue'}, 'GDY7PW…7QUWL'),
    el('div', {className:'bubble cue'}, phrase('✓ Monitoring active', '✓ Vigilancia activa')),
    el('div', {className:'bubble cue paid'},phrase('↙ Payment received · 0.01 XLM', '↙ Pago recibido · 0.01 XLM'),el('small', {}, 'Stellar Testnet · 17:38')),
    el('div', {className:'phone-input'}, phrase('Message','Mensaje'), el('b',{},'↑')))
}
function ticket() {
  return windowFrame('Stroopline / Linear', chip('TESTUSD'),
    el('h4',{className:'cue'},phrase('Locate the outstanding deposit', 'Localizar el depósito pendiente')),
    line(phrase('Reported','Reportado'), '1,000 TESTUSD'),
    line(phrase('Returned','Devuelto'), '900 TESTUSD'),
    line(phrase('To review','Por revisar'), '100 TESTUSD'),
    line(phrase('Status','Estado'),phrase('Draft only','Borrador')))
}

export function mountChannels() {
  const root = find('#channels'), pages = find('.channel-pages'), picker = find('.channel-picker')
  const scenes = [
    { key:'map', label:phrase('Map','Mapa'), tag:phrase('Public mode','Modo público'),
      title:phrase('Follow the split','Sigue el reparto'),
      copy:phrase('Open the signed example. See why 900 test dollars came back and where the last 100 went.',
        'Abre el ejemplo firmado. Descubre por qué volvieron 900 dólares de prueba y dónde quedaron los otros 100.'),
      link:'./app.html#example', action:phrase('Open example','Abrir ejemplo'), demo:flow() },
    { key:'mcp', label:'MCP', tag:phrase('Local tools','Herramientas locales'),
      title:phrase('Ask your agent','Consulta a tu agente'),
      copy:phrase('Verify the original case with one of six local tools. Your wallet stays out of the conversation.',
        'Verifica el expediente original con una de las seis herramientas locales. Tu agente no necesita acceso a la cartera.'),
      link:'./docs.html#mcp', action:phrase('Connect MCP','Conectar MCP'), demo:consoleView(false) },
    { key:'telegram', label:'Telegram', tag:phrase('Private bot','Bot privado'),
      title:phrase('Catch the next payment','Detecta el próximo pago'),
      copy:phrase('The private operator can watch up to five Testnet accounts. New payments appear in the chat even with the browser closed.',
        'El operador puede vigilar hasta cinco cuentas de Testnet. Los avisos llegan al chat aunque el navegador esté cerrado.'),
      link:'./docs.html#telegram', action:phrase('How alerts work','Cómo llegan los avisos'), demo:phone() },
    { key:'api', label:'API', tag:phrase('Enterprise pilot','Piloto empresarial'),
      title:phrase('Check the evidence','Comprueba la evidencia'),
      copy:phrase('Check the signature through the API before saving a case. Only members of your workspace can access the saved file.',
        'Comprueba la firma con la API antes de guardar el caso. Solo los miembros de tu equipo pueden acceder al archivo guardado.'),
      link:'./docs.html#api/POST/verify', action:phrase('Read API guide','Ver guía de la API'), demo:consoleView(true) },
    { key:'tickets', label:'Tickets', tag:phrase('Support tools','Equipo de soporte'),
      title:phrase('Request a review','Solicita una revisión'),
      copy:phrase('Check the remaining amount. Prepare a Linear draft or preview a private Zendesk request before sharing.',
        'Revisa el importe pendiente. Prepara un borrador de Linear o revisa una solicitud privada de Zendesk antes de compartirla.'),
      link:'./docs.html#tickets', action:phrase('Prepare a ticket','Preparar un ticket'), demo:ticket() },
  ]
  let current = -1, pinned = false, frame = 0, near = false
  const stage = find('.channel-stage')
  const items = scenes.map(({ key, label, tag, title, copy, link, action, demo }, i) => {
    const slide = el('article', { className:'channel-slide', id:'demo-' + key, hidden:true },
      el('div', {className:'channel-intro'}, el('small',{}, '0' + (i + 1) + ' / ',tag),
        el('h3',{},title), el('p',{},copy), el('a',{href:link,className:'button go'},action)),
      el('div',{className:'scene'},demo, phrase('Illustrative replay','Recreación ilustrativa','scene-label')))
    const button = el('button', {type:'button'}, label)
    button.setAttribute('aria-controls', slide.id)
    button.onclick = () => {
      if (!pinned) return show(i)
      const {top,height} = root.getBoundingClientRect()
      window.scrollTo({ top:scrollY + top - inset() + i * (height - stage.offsetHeight) / (scenes.length - 1), behavior:'instant' })
      show(i)
    }
    pages.append(slide)
    picker.append(button)
    return { slide, button, key }
  })
  function show(index: number) {
    if (index === current) return
    current = index
    root.dataset.scene = items[index]!.key
    items.forEach(({slide,button},i) => {
      slide.hidden = i !== current
      button.ariaPressed = String(i === current)
    })
  }
  const media = matchMedia('(min-width: 56.01rem) and (min-height: 44rem), (min-width: 23rem) and (min-height: 52rem)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const inset = () => parseFloat(getComputedStyle(stage).top)
  function measure() {
    frame = 0
    const {height,top} = root.getBoundingClientRect()
    if (!pinned || !near || height <= stage.offsetHeight) return
    const progress = (inset() - top) / (height - stage.offsetHeight)
    show(Math.round(Math.min(1, Math.max(0,progress)) * (scenes.length - 1)))
  }
  function queue() {
    if (!frame && near && pinned) frame = requestAnimationFrame(measure)
  }
  function mode() {
    pinned = media.matches && !reduced.matches && !document.body.classList.contains('quiet-motion')
    root.classList.toggle('pinned', pinned)
    queue()
  }
  new IntersectionObserver(([entry]) => {
    near = !!entry?.isIntersecting
    root.classList.toggle('in-view', near)
    queue()
  }).observe(root)
  addEventListener('scroll',queue,{passive:true})
  addEventListener('resize',queue)
  addEventListener('channel-motion',mode)
  media.addEventListener('change',mode)
  reduced.addEventListener('change',mode)
  show(0)
  mode()
}
