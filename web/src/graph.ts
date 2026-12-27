/** The accounts of a case and the money between them, placed so that everything fits. No page here, so the tests run in Node. */
import { whoCanAct, type Action, type Case } from '../../engine/src/index.ts'
import { STATE_OF, type State } from './words.ts'

/** 'through' is an account that received the money and passed all of it on. */
export type Role = State | 'victim' | 'through'

export interface GraphNode {
  /** One account, or several small ones that share a place because they would not fit. */
  accounts: string[]
  role: Role
  name: string | null
  /** Steps from the victims. */
  column: number
  /** Part of the reported money that went through here, from 0 to 1, in the asset where it is largest. */
  share: number
  actions: Action[]
  /** It exchanged some of the money for another asset. */
  traded: boolean
  x: number
  y: number
  /** Half of its width, and half of its height. */
  wide: number
  high: number
}
/** Everything one account sent to another in one asset. */
export interface GraphEdge {
  from: GraphNode
  to: GraphNode
  asset: string
  stroops: bigint
  payments: number
  share: number
  /** Milliseconds from the theft to the first payment. */
  since: number
}
export interface Graph { nodes: GraphNode[]; edges: GraphEdge[]; columns: number }

/** More than this in one column, and the smallest ones share a place. */
const MOST = 9

export function graphOf(subject: Case): Graph {
  const actions = whoCanAct(subject)
  const totals = new Map(subject.balances.map(({ asset, received, convertedIn }) => [asset, received + convertedIn]))
  const part = (asset: string, stroops: bigint) => Math.min(1, Number(stroops) / Number(totals.get(asset) || 1n))
  const names = new Map([...subject.holdings, ...subject.stops].map(({ account, label }) => [account, label?.name ?? null]))
  const nodes = new Map<string, GraphNode>(), edges = new Map<string, GraphEdge>()
  const add = (account: string, column: number): GraphNode => {
    const own = actions.filter((action) => action.account === account)
    const isVictim = subject.input.victims.includes(account)
    const node: GraphNode = {
      accounts: [account], role: isVictim ? 'victim' : own.length ? STATE_OF[own[0]!.step] : 'through',
      name: names.get(account) ?? null, column, share: 0, actions: own, traded: false, x: 0, y: 0, wide: 0, high: 0,
    }
    nodes.set(account, node)
    return node
  }
  for (const victim of subject.input.victims) add(victim, 0)

  // In the order it happened, so whoever pays has already been paid.
  const taken = Date.parse(subject.movements[0]!.at)
  for (const { from, to, at, sent, reported } of subject.movements) {
    if (to === null) continue
    const source = nodes.get(from) ?? add(from, 1)
    if (to === from) {
      source.traded = true
      continue
    }
    const target = nodes.get(to) ?? add(to, source.column + 1), key = `${from} ${to} ${sent.asset}`
    const edge = edges.get(key) ?? { from: source, to: target, asset: sent.asset, stroops: 0n, payments: 0, share: 0, since: Date.parse(at) - taken }
    edge.stroops += reported
    edge.payments++
    edge.share = part(sent.asset, edge.stroops)
    edges.set(key, edge)
  }
  for (const node of nodes.values()) {
    const sums = new Map<string, number>()
    for (const { from, to, asset, share } of edges.values()) if ((node.role === 'victim' ? from : to) === node) sums.set(asset, (sums.get(asset) ?? 0) + share)
    node.share = Math.min(1, Math.max(0, ...sums.values()))
  }
  return group({ nodes: [...nodes.values()], edges: [...edges.values()], columns: Math.max(...[...nodes.values()].map(({ column }) => column)) + 1 })
}

/** Puts the smallest ends of a crowded column together. */
function group({ nodes, edges, columns }: Graph): Graph {
  for (let column = 0; column < columns; column++) {
    const here = nodes.filter((node) => node.column === column)
    if (here.length <= MOST) continue
    const ends = here.filter((node) => node.role !== 'victim' && !edges.some(({ from }) => from === node)).sort((a, b) => a.share - b.share)
    const small = ends.slice(0, here.length - MOST + 1)
    if (small.length < 2) continue
    const together: GraphNode = {
      ...small.at(-1)!, accounts: small.flatMap(({ accounts }) => accounts), name: null,
      share: Math.min(1, small.reduce((sum, { share }) => sum + share, 0)), actions: small.flatMap(({ actions }) => actions),
    }
    nodes = [...nodes.filter((node) => !small.includes(node)), together]
    const merged = new Map<string, GraphEdge>()
    for (const edge of edges.filter(({ to }) => small.includes(to))) {
      const key = `${nodes.indexOf(edge.from)} ${edge.asset}`, same = merged.get(key)
      merged.set(key, same ? {
        ...same, stroops: same.stroops + edge.stroops, payments: same.payments + edge.payments, share: Math.min(1, same.share + edge.share), since: Math.min(same.since, edge.since),
      } : { ...edge, to: together })
    }
    edges = [...edges.filter(({ to }) => !small.includes(to)), ...merged.values()]
  }
  return { nodes, edges: edges.sort((a, b) => a.since - b.since), columns }
}

/** Around the picture, and between a line and its account, in pixels. */
const MARGIN = 14, GAP = 7
/** On a narrow screen the names go under the accounts. */
const NAMES = 42

function busiestColumn({ columns, nodes }: Graph): number {
  return Math.max(3, ...Array.from({ length: columns }, (_, column) => nodes.filter((node) => node.column === column).length))
}

/** Space for the drawing alone. The legend and replay controls can wrap independently. */
export function minimumHeight(graph: Graph, down: boolean): number {
  // A narrow map needs room for a badge, two lines of text and an arrow between each pair of rows.
  if (down) return MARGIN + 42 + NAMES + (graph.columns - 1) * 112
  return 2 * MARGIN + busiestColumn(graph) * 44
}

/** Gives every account its place and its size: cards from left to right, or small squares from top to bottom when the screen is narrow. */
export function place(graph: Graph, width: number, height: number): void {
  const { nodes, edges, columns } = graph
  const down = isNarrow(width)
  const crowd = busiestColumn(graph)
  const half = Math.min(21, (width - 2 * MARGIN) / crowd / 2 - 3)
  // A card takes six tenths of its column. The rest is for the lines.
  const wide = down ? half : Math.max(42, Math.min(84, (width - 2 * MARGIN) / columns * 0.3))
  const high = down ? half : Math.max(8, Math.min(24, (height - 2 * MARGIN) / crowd / 2 - 4))
  // From the first column to the last, and across them.
  const long = down ? height - 2 * high - MARGIN - NAMES : width - 2 * (wide + MARGIN)
  const room = (down ? width : height) - 2 * MARGIN

  const across = new Map<GraphNode, number>()
  for (let column = 0; column < columns; column++) {
    const here = nodes.filter((node) => node.column === column).map((node, index) => {
      const sources = edges.filter(({ from, to }) => to === node && from.column < column).map(({ from }) => across.get(from)!)
      return { node, index, want: sources.length ? sources.reduce((sum, at) => sum + at, 0) / sources.length : 0 }
    }).sort((a, b) => a.want - b.want || a.index - b.index).map(({ node }) => node)
    here.forEach((node, index) => {
      const at = MARGIN + room * (index + 0.5) / here.length
      const along = columns === 1 ? long / 2 : column / (columns - 1) * long
      across.set(node, at)
      Object.assign(node, { wide, high, x: down ? at : MARGIN + wide + along, y: down ? MARGIN + high + along : at })
    })
  }
}
export const isNarrow = (width: number): boolean => width < 620
/** The money went no further from here. */
export const isEnd = (node: GraphNode, edges: GraphEdge[]): boolean => !edges.some(({ from }) => from === node)

/** The curve from one account to another, as four points, from the side of one to the side of the other. Several assets between the same two go side by side, and what comes back takes the long way. */
export function curve(edge: GraphEdge, edges: GraphEdge[], width: number): [x: number, y: number][] {
  const { from, to } = edge, down = isNarrow(width)
  const same = edges.filter((other) => other.from === from && other.to === to), lane = same.indexOf(edge) - (same.length - 1) / 2
  const apart = lane * Math.min(9, 2 * from.high / same.length)
  if (to.column <= from.column) {
    // Out and in by the side where there are no other lines: the right one, or below.
    const around = 26 + 12 * Math.abs(lane) + 10 * (from.column - to.column)
    if (down || to.column === from.column) {
      const side = Math.max(from.x + from.wide, to.x + to.wide) + around
      return [[from.x + from.wide, from.y], [side, from.y], [side, to.y], [to.x + to.wide + GAP, to.y]]
    }
    const side = Math.max(from.y + from.high, to.y + to.high) + around
    return [[from.x, from.y + from.high], [from.x, side], [to.x, side], [to.x, to.y + to.high + GAP]]
  }
  if (down) {
    const [start, end] = [from.y + from.high, to.y - to.high - GAP], bend = lane * Math.min(70, (end - start) / 2), half = (start + end) / 2
    return [[from.x + apart, start], [from.x + bend, half], [to.x + bend, half], [to.x + apart, end]]
  }
  const [start, end] = [from.x + from.wide, to.x - to.wide - GAP], bend = lane * Math.min(80, (end - start) / 3), half = (start + end) / 2
  return [[start, from.y + apart], [half, from.y + bend], [half, to.y + bend], [end, to.y + apart]]
}

export type Box = [left: number, top: number, right: number, bottom: number]
/** The box of a sum centred on a point, with its logo. */
export const boxOf = (text: string, x: number, y: number): Box => [x - text.length * 3.2 - 16, y - 11, x + text.length * 3.2 + 16, y + 11]

/** The order to write the sums in, so that they all find a place around a busy account. */
export const inOrder = (edges: GraphEdge[]): GraphEdge[] => edges.toSorted((a, b) => a.to.column - b.to.column || a.to.y - b.to.y)

/** Where a sum can be written on its line without covering anything, and then nothing else can go there. Null if there is no room. */
export function writeOn(points: [x: number, y: number][], text: string, busy: Box[]): [x: number, y: number] | null {
  for (const part of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.46, 0.54, 0.38, 0.62, 0.3, 0.7, 0.2, 0.8]) {
    const [x, y] = [0, 1].map((axis) => [1, 3, 3, 1].reduce((sum, times, index) => sum + times * (1 - part) ** (3 - index) * part ** index * points[index]![axis]!, 0)) as [number, number]
    const box = boxOf(text, x, y)
    if (busy.some((other) => box[0] < other[2] && other[0] < box[2] && box[1] < other[3] && other[1] < box[3])) continue
    busy.push(box)
    return [x, y]
  }
  return null
}
