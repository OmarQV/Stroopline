/** Dots that travel between places on a canvas. Each one stands for a fixed amount of money, so the picture is also the count. */
import type { State } from './words.ts'

export type Paint = State | 'waiting'

/** Top left corner, dots per row and distance between dots, in the units of the layout. */
export interface Place { x: number; y: number; cols: number; gap: number }
export interface Layout {
  width: number
  height: number
  radius: number
  places: Record<string, Place>
  /** Where the stream from one place to another gets narrow, as "from>to". Halfway if it is not here. */
  necks?: Record<string, { x: number; y: number }>
  /** Places that stay visible when they are empty, and how many dots they are for. */
  room?: Record<string, number>
}

type Range = [first: number, end: number]
interface Dot {
  before: string; place: string; slot: number
  fromX: number; fromY: number; toX: number; toY: number; neckX: number; neckY: number
  leaves: number; takes: number
  paint: Paint; next: Paint; turns: number
  phase: number
}

const PAINTS: Paint[] = ['waiting', 'moving', 'frozen', 'service', 'unknown', 'returned']
const ease = (part: number) => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2)
const mix = (from: number, neck: number, to: number, part: number) =>
  (1 - part) ** 2 * from + 2 * (1 - part) * part * neck + part ** 2 * to

export class Dots {
  /** True when nothing moves: every change is shown at once. */
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly canvas: HTMLCanvasElement
  private readonly choose: (width: number) => Layout
  private readonly pen: CanvasRenderingContext2D
  private colours!: Record<Paint | 'room', string>
  private readonly dots: Dot[] = []
  private readonly labels = new Map<string, HTMLElement>()
  private readonly waiting: { until: number; done: () => void }[] = []
  private layout: Layout
  private room = new Path2D()
  /** Milliseconds of movement shown so far. It stops while nobody can see the canvas. */
  private clock = 0
  private last = 0
  private frame = 0
  private visible = false
  private shaken = { range: [0, 0] as Range, at: -Infinity, by: 0 }

  /** The labels are the children of `overlay` with data-place. A <b> inside shows how many dots are there. */
  constructor(canvas: HTMLCanvasElement, count: number, choose: (width: number) => Layout, start: string, overlay?: HTMLElement) {
    this.canvas = canvas
    this.choose = choose
    this.pen = canvas.getContext('2d')!
    this.readColours()
    addEventListener('theme', () => {
      this.readColours()
      this.redraw()
    })
    this.layout = choose(canvas.clientWidth)
    for (const label of overlay?.querySelectorAll<HTMLElement>('[data-place]') ?? []) this.labels.set(label.dataset.place!, label)
    for (let slot = 0; slot < count; slot++) {
      this.dots.push({
        before: start, place: start, slot, fromX: 0, fromY: 0, toX: 0, toY: 0, neckX: 0, neckY: 0,
        leaves: -1, takes: 0, paint: 'waiting', next: 'waiting', turns: 0, phase: Math.random() * 2 * Math.PI,
      })
    }
    new ResizeObserver(() => this.resize()).observe(canvas)
    new IntersectionObserver(([entry]) => {
      this.visible = entry!.isIntersecting
      this.run()
    }).observe(canvas)
  }

  private readColours(): void {
    const style = getComputedStyle(this.canvas)
    this.colours = Object.fromEntries([...PAINTS, 'room'].map((name) => [name, style.getPropertyValue(`--dot-${name}`).trim()])) as Record<Paint | 'room', string>
  }

  /** Puts every dot back in one place. */
  reset(place: string): void {
    this.dots.forEach((dot, slot) => {
      Object.assign(dot, { before: place, place, slot, leaves: this.clock - 1, takes: 0, paint: 'waiting', next: 'waiting' })
      this.settle(dot)
    })
    this.shaken.at = -Infinity
    this.redraw()
  }

  /** Moves some dots to a place, those nearest to it first. */
  send([first, end]: Range, place: string, { paint, spread = 1100, takes = 1300 }: { paint?: Paint; spread?: number; takes?: number } = {}): void {
    const group = this.dots.slice(first, end)
    const origin = group[0]!.place
    const [a, b] = [this.centre(origin, group.length), this.centre(place, group.length)]
    const away = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const neck = this.layout.necks?.[`${origin}>${place}`] ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const starts = group.map((dot) => this.where(dot))
    const ahead = starts.map(({ x, y }) => (x * (b.x - a.x) + y * (b.y - a.y)) / away)
    const [least, most] = [Math.min(...ahead), Math.max(...ahead)]
    group.forEach((dot, slot) => {
      const wait = this.still ? 0 : spread * ((most - ahead[slot]!) / (most - least || 1) + Math.random() * 0.2)
      Object.assign(dot, {
        before: dot.place, place, slot, fromX: starts[slot]!.x, fromY: starts[slot]!.y,
        neckX: neck.x + (Math.random() - 0.5) * 24, neckY: neck.y + (Math.random() - 0.5) * 24,
        leaves: this.clock + wait, takes: this.still ? 0 : takes,
      })
      Object.assign(dot, this.home(dot))
      if (paint) Object.assign(dot, { paint: this.paintOf(dot), next: paint, turns: this.clock + wait })
    })
    this.redraw()
  }

  /** Changes the colour of some dots, from left to right. */
  colour([first, end]: Range, paint: Paint, spread = 700): void {
    for (const dot of this.dots.slice(first, end)) {
      const { cols } = this.layout.places[dot.place]!
      Object.assign(dot, { paint: this.paintOf(dot), next: paint, turns: this.clock + (this.still ? 0 : spread * (dot.slot % cols) / cols) })
    }
    this.redraw()
  }

  /** Some dots try to leave and cannot. */
  shake(range: Range, by: number): void {
    this.shaken = { range, at: this.still ? -Infinity : this.clock, by }
  }

  /** Resolves after this much movement has been shown, so never while the canvas is out of sight. */
  wait(milliseconds: number): Promise<void> {
    return new Promise((done) => this.waiting.push({ until: this.clock + milliseconds, done }))
  }

  setStill(still: boolean): void {
    this.still = still
    if (still) {
      for (const dot of this.dots) Object.assign(dot, { leaves: this.clock - 1, takes: 0, paint: dot.next })
      this.redraw()
    }
    this.run()
  }

  private paintOf = (dot: Dot): Paint => (this.clock >= dot.turns ? dot.next : dot.paint)

  private home({ place, slot }: { place: string; slot: number }): { toX: number; toY: number } {
    const { x, y, cols, gap } = this.layout.places[place]!
    return { toX: x + (slot % cols + 0.5) * gap, toY: y + (Math.floor(slot / cols) + 0.5) * gap }
  }

  private settle(dot: Dot): void {
    const { toX, toY } = this.home(dot)
    Object.assign(dot, { toX, toY, fromX: toX, fromY: toY, neckX: toX, neckY: toY })
  }

  private centre(place: string, count: number): { x: number; y: number } {
    const { x, y, cols, gap } = this.layout.places[place]!
    return { x: x + Math.min(cols, count) * gap / 2, y: y + Math.ceil(count / cols) * gap / 2 }
  }

  private progress = ({ leaves, takes }: Dot) => (this.clock >= leaves + takes ? 1 : Math.max(0, (this.clock - leaves) / takes))

  private where(dot: Dot): { x: number; y: number } {
    const part = ease(this.progress(dot))
    return { x: mix(dot.fromX, dot.neckX, dot.toX, part), y: mix(dot.fromY, dot.neckY, dot.toY, part) }
  }

  private resize(): void {
    const { clientWidth } = this.canvas
    if (clientWidth === 0) return
    const layout = this.choose(clientWidth)
    if (layout !== this.layout || this.canvas.style.aspectRatio === '') {
      this.layout = layout
      this.canvas.style.aspectRatio = `${layout.width} / ${layout.height}`
      for (const dot of this.dots) this.settle(dot)
      this.room = new Path2D()
      for (const [place, count] of Object.entries(layout.room ?? {})) {
        for (let slot = 0; slot < count; slot++) {
          const { toX, toY } = this.home({ place, slot })
          this.room.rect(toX - 0.8, toY - 0.8, 1.6, 1.6)
        }
      }
      for (const [name, label] of this.labels) {
        const place = layout.places[name]!
        label.style.left = `${place.x / layout.width * 100}%`
        label.style.top = `${place.y / layout.height * 100}%`
      }
    }
    const density = Math.min(devicePixelRatio, 2)
    this.canvas.width = clientWidth * density
    this.canvas.height = clientWidth * density * layout.height / layout.width
    this.draw()
  }

  private run(): void {
    cancelAnimationFrame(this.frame)
    if (!this.visible || this.still) return
    this.last = performance.now()
    const next = (now: number) => {
      this.clock += Math.min(now - this.last, 250)
      this.last = now
      this.draw()
      for (const wait of this.waiting.filter(({ until }) => until <= this.clock)) {
        this.waiting.splice(this.waiting.indexOf(wait), 1)
        wait.done()
      }
      this.frame = requestAnimationFrame(next)
    }
    this.frame = requestAnimationFrame(next)
  }

  /** While it runs, the next frame shows the change. */
  private redraw(): void {
    if (this.still || !this.visible) this.draw()
  }

  private draw(): void {
    const { pen, clock, layout: { radius, width } } = this
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, this.canvas.width, this.canvas.height)
    pen.scale(this.canvas.width / width, this.canvas.width / width)
    pen.fillStyle = this.colours.room
    pen.fill(this.room)
    const paths = new Map(PAINTS.map((paint) => [paint, new Path2D()]))
    const here = new Map<string, number>()
    const since = clock - this.shaken.at
    // It fades in two seconds. Without a shake `since` is Infinity, whose sine is not a number.
    const push = since < 2000 ? this.shaken.by * Math.exp(-since / 260) * Math.sin(since / 60) : 0
    this.dots.forEach((dot, index) => {
      const part = this.progress(dot), paint = this.paintOf(dot), path = paths.get(paint)!
      const at = part === 0 ? dot.before : part === 1 ? dot.place : ''
      here.set(at, (here.get(at) ?? 0) + 1)
      let { x, y } = this.where(dot)
      if (index >= this.shaken.range[0] && index < this.shaken.range[1]) x += push
      // Frozen money is square and does not float, so nobody needs to tell the colours apart.
      if (paint === 'frozen') path.rect(x - radius, y - radius, 2 * radius, 2 * radius)
      else {
        if (!this.still) {
          x += Math.sin(clock / 1100 + dot.phase) * radius * 0.35
          y += Math.cos(clock / 1300 + dot.phase) * radius * 0.35
        }
        path.moveTo(x + radius, y)
        path.arc(x, y, radius, 0, 2 * Math.PI)
      }
    })
    for (const [paint, path] of paths) {
      pen.fillStyle = this.colours[paint]
      pen.fill(path)
    }
    for (const [name, label] of this.labels) {
      const count = String(here.get(name) ?? 0), number = label.querySelector('b')
      if (number && number.textContent !== count) number.textContent = count
      label.classList.toggle('empty', count === '0')
    }
  }
}
