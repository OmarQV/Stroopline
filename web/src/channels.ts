import { phone } from './telegram-preview.ts'
import { spoken } from './lang.ts'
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
    el('div',{className:'flow-key'},phrase('Victim','Víctima'),phrase('90% recovered','90% recuperado')),
    line(phrase('Returned','Devuelto'),'900 TESTUSD'), line(phrase('At the exchange','En el exchange'),'100 TESTUSD'))
}
function consoleView(api: boolean) {
  const prompt = (command:string) => el('code',{className:'cue shell-command'},el('b',{},'$ '),command)
  const result = (key:string,value:string) => el('code',{className:'cue result-row'},
    el('span',{},'  "' + key + '": '), el('b',{},value))
  const view = windowFrame(api ? 'API · HTTP' : 'Terminal · zsh',
    el('div',{className:'workspace-path'},el('span',{},'~/stroopline'),el('span',{},'⑂ main')),
    ...api ? [
      prompt('curl -X POST "$API/verify" \\\n  -H "Authorization: Bearer $STROOPLINE_KEY" \\\n  -H "Content-Type: application/json" \\\n  --data-binary @request.json'),
      el('div',{className:'cue cli-status'},el('b',{},'HTTP 200 OK'), 'application/json'),
      el('div',{className:'payload'},el('code',{},'{'),result('hashMatches','true,'),
        result('signature','"valid",'),result('signedByVictim','true'),el('code',{},'}'))
    ] : [
      prompt('claude mcp add stroopline -- node mcp/src/server.ts'),
      el('div',{className:'cue ready'},'● stroopline  ·  stdio  ·  ',phrase('6 tools','6 herramientas')),
      el('div',{className:'cue agent-query'},el('b',{},'❯ '),phrase('Check the signature on this case.','Comprueba la firma de este caso.')),
      el('code',{className:'cue'},el('b',{},'↳ '),'stroopline / check_case'),
      el('div',{className:'cue cli-verdict'},el('b',{},'✓ '),phrase('The victim signed the original file.','La víctima firmó el archivo original.'))
    ],
    el('code',{className:'cue'},el('b',{},api ? '$ ' : '❯ '),el('i',{className:'caret'})))
  view.classList.add('scene-console')
  return view
}

function telegramView() {
  const wrapper = el('div',{className:'device-slot'},phone(spoken()))
  addEventListener('language',() => wrapper.replaceChildren(phone(spoken())))
  return wrapper
}
function ticket() {
  return windowFrame('Stroopline / Linear', el('div',{className:'ticket-meta'},chip('TESTUSD'),phrase('Private draft','Borrador privado')),
    el('h4',{className:'cue'},phrase('Locate the outstanding deposit', 'Localizar el depósito pendiente')),
    line(phrase('Reported','Reportado'), '1,000 TESTUSD'),
    line(phrase('Returned','Devuelto'), '900 TESTUSD'),
    line(phrase('To review','Por revisar'), '100 TESTUSD'),
    el('div',{className:'ticket-progress'},el('i')),
    line(phrase('Team','Equipo'),phrase('Support','Soporte')))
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
      copy:phrase('Try the bot buttons. The private chat supports five Testnet accounts.',
        'Prueba los botones. El chat privado admite cinco cuentas de Testnet.'),
      link:'./docs.html#telegram', action:phrase('How alerts work','Cómo llegan los avisos'), demo:telegramView() },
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
