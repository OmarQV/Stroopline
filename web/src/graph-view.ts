/** Draws the accounts of a case. The money can be replayed in the order it moved, every account can be chosen or dragged, and the map can be zoomed. */
import type { Case } from '../../engine/src/index.ts'
import { el, svg } from './dom.ts'
import { boxOf, curve, graphOf, isEnd, isNarrow, place, writeOn, type Box, type GraphEdge, type GraphNode } from './graph.ts'
import { say } from './lang.ts'
import { brief, code, elapsed, roleName, tidy, who } from './words.ts'

/** An address when there is little room for it. */
const ends = (text: string) => (text.length === 56 ? `${text.slice(0, 4)}…${text.slice(-4)}` : who(text))
const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text)

/** Who an account is, in full. */
export function titleOf({ accounts, name, role }: GraphNode): string {
  if (accounts.length > 1) return say(`${accounts.length} small accounts`, `${accounts.length} cuentas pequeñas`)
  return name ?? (role === 'victim' ? `${say('Victim', 'Víctima')} ${who(accounts[0]!)}` : who(accounts[0]!))
}
export const sumOf = ({ asset, stroops, payments }: GraphEdge): string =>
  `${tidy(stroops)} ${code(asset)}${payments > 1 ? say(` in ${payments} payments`, ` en ${payments} pagos`) : ''}`

export function graphView(subject: Case, choose: (node: GraphNode | null, edges: GraphEdge[]) => void): { element: HTMLElement; mark: (account: string | null) => void } {
  const graph = graphOf(subject), { nodes, edges } = graph
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let width = 0, height = 0, room = 0, selected: GraphNode | undefined

  const lines = edges.map((edge) => {
    const line = svg('path', { class: `line ${edge.to.role}`, 'stroke-width': 1.25 + 9 * Math.sqrt(edge.share) })
    const reach = svg('path', { class: 'reach' }, svg('title', {}, `${titleOf(edge.from)} → ${titleOf(edge.to)}\n${sumOf(edge)}`))
    const arrow = svg('path', { class: `arrow ${edge.to.role}`, d: 'M0 0L-10 -5V5Z' })
    // What was taken is always written on its line. The other sums appear when one of their accounts is chosen.
    const sum = svg('text', { class: 'amount', 'text-anchor': 'middle' }, `${brief(edge.stroops)} ${code(edge.asset)}`)
    const count = 1 + Math.round(3 * edge.share)
    const beads = Array.from({ length: count }, (_, index) => svg('animateMotion', { dur: '4s', begin: `${-4 * index / count}s`, repeatCount: 'indefinite' }))
    return { edge, line, reach, beads, arrow, sum, view: svg('g', { class: 'edge' }, line, arrow, ...beads.map((bead) => svg('circle', { class: `bead ${edge.to.role}`, r: 2.2 }, bead)), reach, sum) }
  })
  const circles = nodes.map((node) => {
    const name = svg('text', { class: 'who' }), sum = svg('text', { class: 'sum' })
    // Frozen money is square, here and everywhere, so nobody needs to tell the colours apart.
    const shape = svg(node.role === 'frozen' ? 'rect' : 'circle', { class: 'shape' })
    const trade = node.traded && svg('text', { class: 'trade' }, '⇄', svg('title', {}, say('Changed some of it for another asset', 'Cambió una parte por otro activo')))
    const view = svg('g', {
      class: `node ${node.role}`, tabindex: 0, role: 'button',
      'aria-label': [titleOf(node), roleName(node.role), ...node.actions.map(({ stroops, asset }) => `${tidy(stroops)} ${code(asset)}`)].join(', '),
    }, shape, trade, name, sum)
    return { node, view, shape, trade, name, sum }
  })
  const scene = svg('g', {}, ...lines.map(({ view }) => view), ...circles.map(({ view }) => view))
  const picture = svg('svg', { class: 'graph', role: 'group', 'aria-label': say('Accounts the money went through', 'Cuentas por las que pasó el dinero') }, scene)
  if (calm) picture.pauseAnimations()

  function draw(): void {
    const narrow = isNarrow(width), tight = room < 170
    for (const { edge, line, reach, beads, arrow } of lines) {
      const [a, b, c, end] = curve(edge, edges, width) as [[number, number], [number, number], [number, number], [number, number]]
      const d = `M${a}C${b} ${c} ${end}`
      arrow.setAttribute('transform', `translate(${end}) rotate(${Math.atan2(end[1] - c[1], end[0] - c[0]) * 180 / Math.PI})`)
      for (const part of [line, reach]) part.setAttribute('d', d)
      for (const bead of beads) bead.setAttribute('path', d)
    }
    for (const { node, view, shape, trade, name, sum } of circles) {
      const { x, y, radius: r } = node, [first, ...more] = node.role === 'victim' ? [] : node.actions
      view.setAttribute('transform', `translate(${Math.round(x)} ${Math.round(y)})`)
      const box = node.role === 'frozen' ? { x: -r, y: -r, width: 2 * r, height: 2 * r, rx: 3 } : { r }
      for (const [key, value] of Object.entries(box)) shape.setAttribute(key, String(value))
      if (trade) trade.setAttribute('y', String(-r - 5))
      const beside = !narrow && isEnd(node, edges)
      // Where names would touch, the sum is left to the list, names are shorter, and in a row every second one goes lower.
      const row = nodes.filter(({ column }) => column === node.column).sort((a, b) => a.x - b.x)
      const crowded = narrow ? row.length > 4 : beside && room < 130 && node.column < graph.columns - 1
      const lower = narrow && crowded && row.indexOf(node) % 2 ? 13 : 0
      for (const [text, line] of [[name, 0], [sum, 1]] as const) {
        text.setAttribute('x', String(beside ? r + 8 : 0))
        text.setAttribute('y', String(beside ? line * 14 - (first && !crowded ? 2 : -4) : r + 14 + line * 13 + lower))
        text.setAttribute('text-anchor', beside ? 'start' : 'middle')
      }
      const account = node.accounts.length > 1 ? `+${node.accounts.length}` : node.name ?? (node.role === 'victim' ? say('Victim', 'Víctima') : null)
      const little = narrow || crowded
      name.textContent = account ? cut(account, little ? 9 : tight ? 13 : 19) : little ? `${who(node.accounts[0]!).slice(0, 4)}…` : tight ? ends(node.accounts[0]!) : who(node.accounts[0]!)
      sum.textContent = first && !crowded ? `${brief(first.stroops)} ${code(first.asset)}${more.length && width >= 760 ? ` +${more.length}` : ''}` : ''
    }
    write()
  }

  /** The sums on the lines: what was taken, and what went through the account that was chosen. The list has the ones that do not fit. */
  function write(): void {
    const busy: Box[] = circles.flatMap(({ node: { x, y, radius: r }, name, sum }) => [
      [x - r, y - r, x + r, y + r] as Box,
      ...[name, sum].filter(({ textContent }) => textContent).map((text) => {
        const long = text.textContent.length * 3.5
        return boxOf(text.textContent, x + Number(text.getAttribute('x')) + (text.getAttribute('text-anchor') === 'start' ? long : 0), y + Number(text.getAttribute('y')) - 4)
      }),
    ])
    for (const { edge, sum } of lines) {
      const wanted = edge.from.role === 'victim' || edge.from === selected || edge.to === selected
      const spot = wanted && writeOn(curve(edge, edges, width), sum.textContent, busy)
      sum.classList.toggle('on', Boolean(spot))
      if (!spot) continue
      sum.setAttribute('x', String(spot[0]))
      sum.setAttribute('y', String(spot[1] + 4))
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
    lines.forEach(({ view }, index) => view.classList.toggle('off', index >= step))
    for (const { node, view } of circles) view.classList.toggle('off', node.role !== 'victim' && !edges.slice(0, step).some(({ from, to }) => from === node || to === node))
  }
  function stop(): void {
    clearInterval(timer)
    timer = undefined
  }
  function replay(): void {
    stop()
    let step = 0
    show(0)
    timer = window.setInterval(() => {
      show(++step)
      if (step >= steps || !picture.isConnected) stop()
    }, Math.max(110, Math.min(700, 4200 / steps)))
  }
  const pause = el('button', { type: 'button', className: 'plain', onclick: () => setPause(!picture.animationsPaused()) })
  function setPause(still: boolean): void {
    if (still) picture.pauseAnimations()
    else picture.unpauseAnimations()
    pause.textContent = still ? say('Play movement', 'Activar movimiento') : say('Pause movement', 'Pausar movimiento')
  }
  setPause(calm)

  // Closer, up to four times. At its smallest the whole map is in sight, so there is nothing further out to look for.
  let scale = 1, left = 0, top = 0
  function pan(right: number, below: number): void {
    left = Math.min(0, Math.max(width * (1 - scale), left + right))
    top = Math.min(0, Math.max(height * (1 - scale), top + below))
    scene.setAttribute('transform', `translate(${left} ${top}) scale(${scale})`)
    picture.classList.toggle('zoomed', scale > 1)
    farther.disabled = whole.disabled = scale === 1
    closer.disabled = scale === 4
  }
  function zoom(times: number, x = width / 2, y = height / 2): void {
    const before = scale
    scale = Math.min(4, Math.max(1, scale * times))
    pan((x - left) * (1 - scale / before), (y - top) * (1 - scale / before))
  }
  const zoomer = (sign: string, name: string, times: number) => el('button', { type: 'button', className: 'quiet', title: name, ariaLabel: name, onclick: () => zoom(times) }, sign)
  const closer = zoomer('+', say('Closer', 'Acercar'), 1.5), farther = zoomer('−', say('Farther', 'Alejar'), 1 / 1.5), whole = zoomer('⤢', say('The whole map', 'Todo el mapa'), 0)
  picture.addEventListener('wheel', (event) => {
    // Where the page itself scrolls, the wheel is for the page.
    if (document.documentElement.scrollHeight > innerHeight && !event.ctrlKey) return
    event.preventDefault()
    const box = picture.getBoundingClientRect()
    zoom(2 ** (-event.deltaY * (event.deltaMode ? 0.05 : 0.002)), event.clientX - box.left, event.clientY - box.top)
  }, { passive: false })

  /** Follows the pointer until it is released, and says if it moved or only pressed. */
  function drag(view: SVGElement, down: PointerEvent, move: (right: number, below: number) => void, press: () => void): void {
    let dragged = false
    view.setPointerCapture(down.pointerId)
    view.onpointermove = (event) => {
      const [right, below] = [event.clientX - down.clientX, event.clientY - down.clientY]
      dragged ||= Math.hypot(right, below) > 4
      if (dragged) move(right, below)
    }
    view.onpointerup = view.onpointercancel = (event) => {
      view.onpointermove = view.onpointerup = view.onpointercancel = null
      if (!dragged && event.type === 'pointerup') press()
    }
  }
  picture.addEventListener('pointerdown', (down) => {
    if ((down.target as Element).closest('.node')) return
    const start = [left, top] as const
    drag(picture, down, (right, below) => pan(start[0] + right - left, start[1] + below - top), () => {
      mark(null)
      choose(null, edges)
    })
  })

  function mark(account: string | null): void {
    const chosen = selected = nodes.find(({ accounts }) => account !== null && accounts.includes(account))
    write()
    picture.classList.toggle('choosing', chosen !== undefined)
    for (const { node, view } of circles) {
      view.classList.toggle('chosen', node === chosen)
      view.classList.toggle('near', edges.some(({ from, to }) => (from === chosen && to === node) || (to === chosen && from === node)))
    }
    for (const { edge, view } of lines) view.classList.toggle('near', edge.from === chosen || edge.to === chosen)
  }
  for (const { node, view } of circles) {
    const pick = () => {
      mark(node.accounts[0]!)
      choose(node, edges)
    }
    view.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      pick()
    })
    view.addEventListener('pointerdown', (down) => {
      const { x, y } = node
      drag(view, down, (right, below) => {
        // It never leaves the picture.
        node.x = Math.max(node.radius, Math.min(width - node.radius, x + right / scale))
        node.y = Math.max(node.radius, Math.min(height - node.radius, y + below / scale))
        draw()
      }, pick)
    })
  }

  const field = el('div', { className: 'graph-field' }, picture)
  new ResizeObserver(() => {
    if (field.clientWidth === 0 || (field.clientWidth === width && field.clientHeight === height)) return
    const isFirst = width === 0
    ;({ clientWidth: width, clientHeight: height } = field)
    room = place(graph, width, height)
    draw()
    pan(0, 0)
    // Not while nobody is looking: a page in the background would stay halfway.
    if (isFirst && !calm && !document.hidden) replay()
  }).observe(field)
  show(steps)

  const roles = [...new Set(nodes.map(({ role }) => role))]
  return {
    mark,
    element: el('div', { className: 'map' },
      el('ul', { className: 'key' }, ...roles.map((role) => el('li', { className: role }, `${roleName(role)} `,
        el('b', {}, String(nodes.filter((node) => node.role === role).reduce((sum, { accounts }) => sum + accounts.length, 0)))))),
      field,
      el('div', { className: 'time' }, el('button', { type: 'button', className: 'quiet', onclick: replay }, say('Replay', 'Repetir')), slider, clock, pause,
        el('div', { className: 'zoom', role: 'group', ariaLabel: say('Size of the map', 'Tamaño del mapa') }, closer, farther, whole)),
    ),
  }
}
