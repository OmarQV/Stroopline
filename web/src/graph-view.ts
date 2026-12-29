/** Draws the accounts of a case. The money can be replayed in the order it moved, every account can be chosen or dragged, and the map can be zoomed. */
import { select } from 'd3-selection'
import { zoom, zoomIdentity } from 'd3-zoom'
import type { Case } from '../../engine/src/index.ts'
import { accountBadge, badgeOf, glyph, logoOf } from './badge.ts'
import { el, svg } from './dom.ts'
import { curve, graphOf, inOrder, isNarrow, minimumHeight, place, writeOn, type Box, type GraphEdge, type GraphNode } from './graph.ts'
import { say } from './lang.ts'
import { brief, code, elapsed, roleName, tidy, who } from './words.ts'

/** How the names of people, addresses, sums and the sums on the lines are written. The same as in the styles, to measure them. */
const FONTS = ["500 12px 'Geist Variable'", "450 11px 'Geist Mono Variable'", "450 11.5px 'Geist Variable'", "500 11px 'Geist Variable'"] as const
const ruler = document.createElement('canvas').getContext('2d')!
/** As much of a text as fits. An address keeps its two ends. */
function fit(text: string, room: number, font: string): string {
  ruler.font = font
  const fits = (some: string) => ruler.measureText(some).width <= room
  if (fits(text)) return text
  const [first, last] = text.split('…')
  for (let size = text.length; size > 1; size--) {
    const some = last ? `${first!.slice(0, Math.ceil(size / 2))}…${last.slice(-Math.floor(size / 2))}` : `${text.slice(0, size).trimEnd()}…`
    if (fits(some)) return some
  }
  return `${text[0]}…`
}

/** Who an account is, in full. */
export function titleOf({ accounts, name, role }: GraphNode): string {
  if (accounts.length > 1) return say(`${accounts.length} small accounts`, `${accounts.length} cuentas pequeñas`)
  return name ?? (role === 'victim' ? `${say('Victim', 'Víctima')} ${who(accounts[0]!)}` : who(accounts[0]!))
}
export const sumOf = ({ asset, stroops, payments }: GraphEdge): string =>
  `${tidy(stroops)} ${code(asset)}${payments > 1 ? say(` in ${payments} payments`, ` en ${payments} pagos`) : ''}`

/** The name to show for an account, if it has one. */
const ownName = (node: GraphNode) => (node.accounts.length > 1 ? titleOf(node) : node.name ?? (node.role === 'victim' ? say('Victim', 'Víctima') : null))

let drawn = 0
export function graphView(subject: Case, choose: (node: GraphNode | null, edges: GraphEdge[]) => void): { element: HTMLElement; mark: (account: string | null) => void } {
  const graph = graphOf(subject), { nodes, edges } = graph
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let width = 0, height = 0, selected: GraphNode | undefined

  const id = `graph-${++drawn}`
  const lines = edges.map((edge, index) => {
    const shade = svg('linearGradient', { id: `${id}-${index}`, gradientUnits: 'userSpaceOnUse' }, svg('stop', { class: edge.from.role }), svg('stop', { class: edge.to.role, offset: 0.75 }))
    const thick = 1.5 + 6 * Math.sqrt(edge.share)
    const line = svg('path', { class: 'line', stroke: `url(#${id}-${index})`, 'stroke-width': thick })
    const reach = svg('path', { class: 'reach' }, svg('title', {}, `${titleOf(edge.from)} → ${titleOf(edge.to)}\n${sumOf(edge)}`))
    const beads = [0, 0.5].slice(0, edge.share > 0.2 ? 2 : 1).map((start) => svg('path', { class: `bead ${edge.to.role}`, pathLength: 1, 'stroke-width': Math.max(2, thick * 0.55) },
      svg('animate', { attributeName: 'stroke-dashoffset', from: 1.05 + start, to: 0.05 + start, dur: '3.2s', repeatCount: 'indefinite' })))
    const arrow = svg('path', { class: `arrow ${edge.to.role}`, d: 'M-5 -4.5L0 0L-5 4.5' })
    // What was taken is written on its line. The other sums appear when one of their accounts is chosen.
    const text = `${brief(edge.stroops)} ${code(edge.asset)}`, label = svg('text', { y: 4 }, text), plate = svg('rect', { y: -11, height: 22, rx: 11 })
    const logo = logoOf(subject.network, edge.asset, 14, 0, -7), sum = svg('g', { class: 'amount' }, plate, logo, label)
    return { edge, shade, line, reach, beads, arrow, text, label, plate, logo, sum, view: svg('g', { class: 'edge' }, shade, line, ...beads, arrow, reach) }
  })
  const cards = nodes.map((node) => {
    const [first, ...more] = node.role === 'victim' ? [] : node.actions, own = ownName(node)
    const isAddress = !own && who(node.accounts[0]!).includes('…')
    const name = svg('text', { class: isAddress ? 'address-text' : '' }), sum = svg('text', { class: 'sum' })
    const view = svg('g', {
      class: `node ${node.role}`, tabindex: 0, role: 'button',
      'aria-label': [titleOf(node), roleName(node.role), ...node.actions.map(({ stroops, asset }) => `${tidy(stroops)} ${code(asset)}`)].join(', '),
    })
    // What it is, below its name: the money that is there, or what the account did.
    const below = first ? `${brief(first.stroops)} ${code(first.asset)}${more.length ? ` +${more.length}` : ''}` : node.role === 'victim' ? who(node.accounts[0]!) : roleName(node.role)
    return { node, view, name, sum, own, isAddress, below, first }
  })
  const scene = svg('g', {}, ...lines.map(({ view }) => view), ...lines.map(({ sum }) => sum), ...cards.map(({ view }) => view))
  const picture = svg('svg', { class: 'graph', role: 'group', 'aria-label': say('Accounts the money went through', 'Cuentas por las que pasó el dinero') }, scene)

  function draw(): void {
    const narrow = isNarrow(width)
    for (const { edge, shade, line, reach, beads, arrow } of lines) {
      const [a, b, c, end] = curve(edge, edges, width) as [[number, number], [number, number], [number, number], [number, number]]
      const d = `M${a}C${b} ${c} ${end}`
      arrow.setAttribute('transform', `translate(${end}) rotate(${Math.atan2(end[1] - c[1], end[0] - c[0]) * 180 / Math.PI})`)
      for (const part of [line, reach, ...beads]) part.setAttribute('d', d)
      for (const [name, value] of [['x1', a[0]], ['y1', a[1]], ['x2', end[0]], ['y2', end[1]]] as const) shade.setAttribute(name, String(value))
    }
    for (const { node, view, name, sum, own, isAddress, below, first } of cards) {
      const { x, y, wide, high } = node, account = own ?? who(node.accounts[0]!), few = node.accounts.length > 1
      const nameFont = isAddress ? FONTS[1] : FONTS[0]
      view.setAttribute('transform', `translate(${Math.round(x)} ${Math.round(y)})`)
      const trade = (right: number, up: number) => node.traded && svg('g', { class: 'trade', transform: `translate(${right} ${up})` }, svg('circle', { r: 9 }), glyph('trade', 13), svg('title', {}, say('Changed some of it for another asset', 'Cambió una parte por otro activo')))
      view.classList.toggle('small-place', narrow)
      if (narrow) {
        // Where names would touch, every second one goes lower and the sum is left to the list.
        const row = nodes.filter(({ column }) => column === node.column).sort((one, other) => one.x - other.x), crowded = row.length > 4
        const lower = crowded && row.indexOf(node) % 2 ? 18 : 0, room = (width - 28) / row.length * (crowded ? 1.6 : 1) - 6
        name.textContent = few ? `+${node.accounts.length}` : fit(account, room, nameFont)
        sum.textContent = first && !crowded ? fit(below, room, FONTS[2]) : ''
        for (const [text, at] of [[name, high + 14 + lower], [sum, high + 28]] as const) for (const [key, value] of [['x', 0], ['y', at], ['text-anchor', 'middle']] as const) text.setAttribute(key, String(value))
        view.replaceChildren(accountBadge(subject.network, node, 2 * high), ...[trade(wide - 5, -high)].filter((part) => part !== false), name, sum)
        continue
      }
      const size = Math.min(wide < 64 ? 24 : 30, 2 * high - (high < 17 ? 6 : 10)), left = -wide + size + (wide < 64 ? 10 : 13), room = wide - left - 6
      const small = FONTS[2], logo = first !== undefined && logoOf(subject.network, first.asset, 11.5, left, 3)
      // The second line: the money with its logo. With little room the logo alone says which asset it is, and what the icon already says is left out.
      const choices = [...(logo ? [[below, 15], [brief(first!.stroops), 15]] as const : []), [below, 0] as const]
      const [text, shift] = choices.find(([some, taken]) => fit(some, room - taken, small) === some) ?? (first || node.role === 'victim' ? [fit(below, room, small), 0] as const : ['', 0] as const)
      const twoLines = high >= 17 && text !== ''
      for (const [part, at] of [[name, left], [sum, left + shift]] as const) for (const [key, value] of [['x', at], ['y', part === sum ? 13 : twoLines ? -3 : 4], ['text-anchor', 'start']] as const) part.setAttribute(key, String(value))
      name.textContent = fit(account, room, nameFont)
      sum.textContent = text
      const mark = accountBadge(subject.network, node, size), share = (2 * wide - 28) * node.share
      mark.setAttribute('transform', `translate(${-wide + 5 + size / 2} 0)`)
      const parts = [
        svg('rect', { class: 'plate', x: -wide, y: -high, width: 2 * wide, height: 2 * high, rx: 13 }), mark, name,
        twoLines && shift > 0 && logo, twoLines && sum,
        // How much of the money went through here.
        share > 6 && svg('rect', { class: 'share', x: -wide + 14, y: high - 1.5, width: share, height: 2, rx: 1 }), trade(wide < 64 ? wide : wide - 6, 3 - high),
      ]
      view.replaceChildren(...parts.filter((part) => part !== false))
    }
    write()
  }

  /** The sums on the lines: what was taken, or what went through the account that was chosen. The list has the ones that do not fit. */
  function write(): void {
    const busy: Box[] = nodes.map(({ x, y, wide, high, traded }) => [x - wide, y - high - (traded ? 9 : 0), x + wide + (traded ? 9 : 0), y + high + (isNarrow(width) ? 38 : 0)])
    for (const edge of inOrder(edges)) {
      const { text, label, plate, logo, sum } = lines.find((line) => line.edge === edge)!
      const wanted = selected ? edge.from === selected || edge.to === selected : edge.from.role === 'victim'
      const spot = wanted && writeOn(curve(edge, edges, width), text, busy)
      sum.classList.toggle('on', Boolean(spot))
      if (!spot) continue
      ruler.font = FONTS[3]
      const start = logo ? 18 : 0, long = ruler.measureText(text).width + start + 16
      label.setAttribute('x', String(start))
      plate.setAttribute('x', '-8')
      plate.setAttribute('width', String(long))
      sum.setAttribute('transform', `translate(${spot[0] - long / 2 + 8} ${spot[1]})`)
    }
  }

  // The replay: one more line at every step, in the order they happened.
  const steps = edges.length
  let timer: number | undefined
  const clock = el('output', { className: 'clock' })
  const slider = el('input', { type: 'range', min: '0', max: String(steps), value: String(steps), ariaLabel: say('Time since the theft', 'Tiempo desde el robo'), oninput: () => { stop(); show(Number(slider.value)) } })
  function show(step: number): void {
    slider.value = String(step)
    const at = step === 0 ? say('Before the theft', 'Antes del robo') : edges[step - 1]!.since < 1000 ? say('The theft', 'El robo') : `+ ${elapsed(edges[step - 1]!.since)}`
    clock.textContent = slider.ariaValueText = at
    picture.classList.toggle('early', step < steps)
    lines.forEach(({ view, sum }, index) => [view, sum].forEach((part) => part.classList.toggle('off', index >= step)))
    for (const { node, view } of cards) view.classList.toggle('off', node.role !== 'victim' && !edges.slice(0, step).some(({ from, to }) => from === node || to === node))
  }
  function stop(): void {
    clearInterval(timer)
    timer = undefined
  }
  function play(step: number): void {
    stop()
    show(step)
    if (step >= steps) return
    timer = window.setInterval(() => {
      show(++step)
      if (step >= steps || !picture.isConnected) stop()
    }, Math.max(110, Math.min(700, 4200 / steps)))
  }
  function replay(): void {
    setPause(false)
    play(0)
  }
  const pause = el('button', { type: 'button', className: 'plain', onclick: () => setPause(!picture.animationsPaused()) })
  let resume = false
  function setPause(still: boolean): void {
    picture.classList.toggle('playing', !still)
    if (still) {
      picture.pauseAnimations()
      resume = timer !== undefined
      stop()
    } else {
      picture.unpauseAnimations()
      if (resume) play(Number(slider.value))
      resume = false
    }
    pause.textContent = still ? say('Play movement', 'Activar movimiento') : say('Pause movement', 'Pausar movimiento')
  }
  setPause(calm)

  // Closer, up to four times: with the wheel, two fingers, a double click or the buttons. At its smallest the whole map is in sight.
  let scale = 1
  function canScroll(): boolean {
    const output = picture.closest('#output')
    return document.documentElement.scrollHeight > innerHeight || (output !== null && output.scrollHeight > output.clientHeight)
  }
  const sight = zoom<SVGSVGElement, unknown>().scaleExtent([1, 4]).extent(() => [[0, 0], [width, height]])
    // Where the page itself scrolls, the wheel and one finger are for the page. An account is dragged on its own.
    .filter((event: MouseEvent & TouchEvent) => (event.type === 'wheel' ? event.ctrlKey || !canScroll()
      : !event.button && !(event.target as Element).closest('.node') && (event.type !== 'touchstart' || event.touches.length > 1 || scale > 1)))
    .on('zoom', ({ transform }) => {
      scale = transform.k
      scene.setAttribute('transform', transform.toString())
      picture.classList.toggle('zoomed', scale > 1)
      farther.disabled = whole.disabled = scale === 1
      closer.disabled = scale === 4
    })
  const seen = select(picture).call(sight)
  const zoomer = (sign: string, name: string, change: () => void) => el('button', { type: 'button', className: 'quiet', title: name, ariaLabel: name, onclick: change }, sign)
  const closer = zoomer('+', say('Closer', 'Acercar'), () => sight.scaleBy(seen, 1.5)), farther = zoomer('−', say('Farther', 'Alejar'), () => sight.scaleBy(seen, 1 / 1.5))
  const whole = zoomer('⤢', say('The whole map', 'Todo el mapa'), () => sight.transform(seen, zoomIdentity))

  /** Follows the pointer until it is released, and says if it moved or only pressed. */
  function drag(view: SVGElement, down: PointerEvent, move: (right: number, below: number) => void, finish: (dragged: boolean) => void): void {
    let dragged = false
    view.setPointerCapture(down.pointerId)
    view.onpointermove = (event) => {
      const [right, below] = [event.clientX - down.clientX, event.clientY - down.clientY]
      dragged ||= Math.hypot(right, below) > 4
      if (dragged) move(right, below)
    }
    view.onpointerup = view.onpointercancel = (event) => {
      view.onpointermove = view.onpointerup = view.onpointercancel = null
      finish(dragged || event.type === 'pointercancel')
    }
  }
  picture.addEventListener('click', ({ target }) => {
    if ((target as Element).closest('.node')) return
    mark(null)
    choose(null, edges)
  })

  function mark(account: string | null): void {
    const chosen = selected = nodes.find(({ accounts }) => account !== null && accounts.includes(account))
    write()
    picture.classList.toggle('choosing', chosen !== undefined)
    for (const { node, view } of cards) {
      view.classList.toggle('chosen', node === chosen)
      view.classList.toggle('near', edges.some(({ from, to }) => (from === chosen && to === node) || (to === chosen && from === node)))
    }
    for (const { edge, view } of lines) view.classList.toggle('near', edge.from === chosen || edge.to === chosen)
  }
  for (const { node, view } of cards) {
    const pick = () => {
      mark(node.accounts[0]!)
      choose(node, edges)
    }
    view.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      pick()
    })
    // Wait for click. Opening a popover on pointerup lets the same click dismiss it.
    let dragged = false
    view.addEventListener('click', event => {
      if (!dragged || event.detail === 0) pick()
    })
    view.addEventListener('pointerdown', (down) => {
      dragged = false
      const { x, y } = node
      drag(view, down, (right, below) => {
        // It never leaves the picture.
        node.x = Math.max(node.wide, Math.min(width - node.wide, x + right / scale))
        node.y = Math.max(node.high, Math.min(height - node.high, y + below / scale))
        draw()
      }, moved => { dragged = moved })
    })
  }

  const field = el('div', { className: 'graph-field' }, picture)
  field.style.setProperty('--across', `${minimumHeight(graph, false)}px`)
  field.style.setProperty('--down', `${minimumHeight(graph, true)}px`)
  new ResizeObserver(() => {
    if (field.clientWidth === 0 || (field.clientWidth === width && field.clientHeight === height)) return
    const isFirst = width === 0
    ;({ clientWidth: width, clientHeight: height } = field)
    place(graph, width, height)
    draw()
    sight.translateExtent([[0, 0], [width, height]]).translateBy(seen, 0, 0)
    // Not while nobody is looking: a page in the background would stay halfway.
    if (isFirst && !calm && !document.hidden) replay()
  }).observe(field)
  // Names are measured again once their letter has arrived.
  void Promise.all(FONTS.map((font) => document.fonts.load(font, 'A'))).then(() => width && draw())
  show(steps)

  const roles = [...new Set(nodes.map(({ role }) => role))]
  return {
    mark,
    element: el('div', { className: 'map' },
      el('ul', { className: 'key' }, ...roles.map((role) => el('li', {}, badgeOf(role), `${roleName(role)} `,
        el('b', {}, String(nodes.filter((node) => node.role === role).reduce((sum, { accounts }) => sum + accounts.length, 0)))))),
      field,
      el('div', { className: 'time' }, el('button', { type: 'button', className: 'quiet', onclick: replay }, say('Replay', 'Repetir')), slider, clock, pause,
        el('div', { className: 'zoom', role: 'group', ariaLabel: say('Size of the map', 'Tamaño del mapa') }, closer, farther, whole)),
    ),
  }
}
