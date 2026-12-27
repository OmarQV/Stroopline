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
  radius: number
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
      name: names.get(account) ?? null, column, share: 0, actions: own, traded: false, x: 0, y: 0, radius: 0,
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

/** Room for the names, in pixels: they go to the right of the last accounts, and under the others. */
const EDGE = { left: 62, right: 168, top: 24, bottom: 16 }
const NARROW_EDGE = { left: 14, right: 14, top: 26, bottom: 56 }
/** Height of the two lines of text under an account. */
const TEXT = 30

/** Gives every account its place: from left to right, or from top to bottom when the screen is narrow. Returns the space between two columns. */
export function place({ nodes, edges, columns }: Graph, width: number, height: number): number {
  const down = isNarrow(width), edge = down ? NARROW_EDGE : width < 760 ? { ...EDGE, right: 150 } : EDGE
  const [long, wide] = down
    ? [height - edge.top - edge.bottom, width - edge.left - edge.right]
    : [width - edge.left - edge.right, height - edge.top - edge.bottom]
  const crowd = Math.max(...Array.from({ length: columns }, (_, column) => nodes.filter((node) => node.column === column).length))
  // Half of a row for the account, the other half for its name.
  const largest = Math.min(down ? 22 : 34, wide / Math.max(crowd, 3) / 2, long / Math.max(columns - 1, 1) / 3)
  // Never so small that its icon cannot be read.
  const least = Math.min(down ? 9 : 11, largest)
  for (const node of nodes) node.radius = least + (largest - least) * Math.sqrt(node.share)

  const across = new Map<GraphNode, number>()
  for (let column = 0; column < columns; column++) {
    const here = nodes.filter((node) => node.column === column).map((node, index) => {
      const sources = edges.filter(({ from, to }) => to === node && from.column < column).map(({ from }) => across.get(from)!)
      return { node, index, want: sources.length ? sources.reduce((sum, at) => sum + at, 0) / sources.length : 0 }
    }).sort((a, b) => a.want - b.want || a.index - b.index).map(({ node }) => node)
    // The same space between all of them, whatever their size.
    const under = (node: GraphNode) => (down || isEnd(node, edges) ? 0 : TEXT)
    const free = Math.max(0, wide - here.reduce((sum, node) => sum + 2 * node.radius + under(node), 0)) / here.length
    let at = 0
    for (const node of here) {
      at += free / 2 + node.radius
      across.set(node, at)
      const along = columns === 1 ? long / 2 : column / (columns - 1) * long
      node.x = edge.left + (down ? at : along)
      node.y = edge.top + (down ? along : at)
      at += node.radius + under(node) + free / 2
    }
  }
  return long / Math.max(columns - 1, 1)
}
export const isNarrow = (width: number): boolean => width < 620
/** The money went no further from here. */
export const isEnd = (node: GraphNode, edges: GraphEdge[]): boolean => !edges.some(({ from }) => from === node)

/** The curve from one account to another, as four points. Several assets between the same two go side by side, and what comes back takes the long way. It ends at the edge of the account, where the arrow goes. */
export function curve(edge: GraphEdge, edges: GraphEdge[], width: number): [x: number, y: number][] {
  const { from, to } = edge, down = isNarrow(width), back = to.column <= from.column
  const same = edges.filter((other) => other.from === from && other.to === to)
  const gap = Math.min(90, Math.abs(down ? to.y - from.y : to.x - from.x) / 6)
  const bend = (same.indexOf(edge) - (same.length - 1) / 2) * gap + (back ? 30 + Math.abs(from.column - to.column) * 14 : 0)
  const [x, y] = [(from.x + to.x) / 2, (from.y + to.y) / 2]
  const near: [x: number, y: number] = down ? [to.x + bend, back ? to.y + 12 : y] : [back ? to.x + 12 : x, to.y + bend]
  const [right, below] = [to.x - near[0], to.y - near[1]], stop = (to.radius + 6) / (Math.hypot(right, below) || 1)
  return [
    [from.x, from.y], down ? [from.x + bend, back ? from.y - 12 : y] : [back ? from.x - 12 : x, from.y + bend],
    near, [to.x - right * stop, to.y - below * stop],
  ]
}

export type Box = [left: number, top: number, right: number, bottom: number]
/** The box of a line of text centred on a point, in the letter of the map, where every character is as wide as the others. */
export const boxOf = (text: string, x: number, y: number): Box => [x - text.length * 3.5 - 2, y - 7, x + text.length * 3.5 + 2, y + 7]

/** Where a sum can be written on its line without covering anything, and then nothing else can go there. Null if there is no room. */
export function writeOn(points: [x: number, y: number][], text: string, busy: Box[]): [x: number, y: number] | null {
  for (const part of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) {
    const [x, y] = [0, 1].map((axis) => [1, 3, 3, 1].reduce((sum, times, index) => sum + times * (1 - part) ** (3 - index) * part ** index * points[index]![axis]!, 0)) as [number, number]
    const box = boxOf(text, x, y)
    if (busy.some((other) => box[0] < other[2] && other[0] < box[2] && box[1] < other[3] && other[1] < box[3])) continue
    busy.push(box)
    return [x, y]
  }
  return null
}
