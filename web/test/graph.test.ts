import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildCase, FixtureSource, type Case, type Stop } from '../../engine/src/index.ts'
import { curve, graphOf, inOrder, isEnd, minimumHeight, place, writeOn, type Box, type Graph } from '../src/graph.ts'

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../fixtures/${name}.json`, import.meta.url), 'utf8'))
const known = read('cases')
const cases: Record<string, Case> = Object.fromEntries(await Promise.all(
  Object.keys(known).map(async (name) => [name, await buildCase(new FixtureSource(read(name)), known[name].input)]),
))
const SCREENS = [[1600, 800], [930, 500], [700, 420], [375, 520]] as const

/** Everything is inside the picture, and no account covers another. */
function assertFits(graph: Graph, width: number, height: number): void {
  place(graph, width, height)
  for (const node of graph.nodes) {
    assert.ok(node.x >= node.wide && node.x <= width - node.wide && node.y >= node.high && node.y <= height - node.high, `${node.accounts[0]} is cut at ${width}×${height}`)
    for (const other of graph.nodes) {
      if (other !== node) assert.ok(Math.abs(node.x - other.x) >= node.wide + other.wide || Math.abs(node.y - other.y) >= node.high + other.high, `${node.accounts[0]} covers ${other.accounts[0]} at ${width}×${height}`)
    }
  }
  for (const edge of graph.edges) {
    const points = curve(edge, graph.edges, width), [x, y] = points.at(-1)!
    assert.ok(points.flat().every(Number.isFinite))
    assert.ok(Math.abs(Math.max(Math.abs(x - edge.to.x) - edge.to.wide, Math.abs(y - edge.to.y) - edge.to.high) - 7) < 0.01, 'the arrow ends next to its account')
  }
}

test('the map has every payment of the real cases, and fits in any screen', () => {
  for (const subject of Object.values(cases)) {
    const graph = graphOf(subject)
    const between = subject.movements.filter(({ from, to }) => to !== null && to !== from)
    assert.equal(graph.edges.reduce((sum, { payments }) => sum + payments, 0), between.length)
    assert.equal(graph.edges.reduce((sum, { stroops }) => sum + stroops, 0n), between.reduce((sum, { reported }) => sum + reported, 0n))
    for (const [width, height] of SCREENS) assertFits(graph, width, height)
  }
})

test('a short window leaves enough room for names and arrows in the busiest case', () => {
  const graph = graphOf(cases.yieldblox!)
  for (const width of [320, 390, 501, 564, 619, 620, 629]) {
    const down = width < 620
    assertFits(graph, width, minimumHeight(graph, down))
    for (const node of graph.nodes) {
      if (!down) assert.ok(node.high >= 17)
      else for (const next of graph.nodes) {
        if (next.column === node.column + 1) assert.ok(next.y - next.high - (node.y + node.high) >= 38 + 9 + 7)
      }
    }
  }
})

test('a theft paid out to forty accounts still fits, and keeps every one of them', () => {
  const subject = structuredClone(cases.aquarius!)
  const [payment, stop] = [subject.movements.at(-2)!, subject.stops[0]!]
  const before = graphOf(subject)
  for (let index = 0; index < 40; index++) {
    const account = `small ${index}`
    subject.movements.push({ ...payment, from: subject.input.receiver, to: account, reported: BigInt(index + 1) })
    subject.stops.push({ ...stop, account, stroops: BigInt(index + 1) } satisfies Stop)
  }
  const graph = graphOf(subject)
  assert.equal(graph.nodes.flatMap(({ accounts }) => accounts).length, before.nodes.length + 40)
  assert.equal(graph.nodes.flatMap(({ actions }) => actions).length, before.nodes.flatMap(({ actions }) => actions).length + 40)
  for (const [width, height] of SCREENS) assertFits(graph, width, height)
})

test('no sum covers another one or an account, and on a wide screen all of them are written', () => {
  for (const subject of Object.values(cases)) {
    const graph = graphOf(subject)
    for (const [width, height] of SCREENS) {
      place(graph, width, height)
      for (const chosen of graph.nodes) {
        const busy = graph.nodes.map(({ x, y, wide, high }): Box => [x - wide, y - high, x + wide, y + high]), cards = busy.length
        const near = inOrder(graph.edges.filter(({ from, to }) => from === chosen || to === chosen))
        const spots = near.map((edge) => writeOn(curve(edge, graph.edges, width), '787.2K USDC', busy))
        assert.equal(busy.length - cards, spots.filter(Boolean).length)
        if (width === SCREENS[0][0]) assert.ok(spots.every(Boolean), `${chosen.accounts[0]} has a sum without a place`)
        busy.forEach((one, index) => busy.slice(Math.max(index + 1, cards)).forEach((other) =>
          assert.ok(one[0] >= other[2] || other[0] >= one[2] || one[1] >= other[3] || other[1] >= one[3])))
      }
    }
  }
})

test('the money goes from left to right in the order it moved', () => {
  const { nodes, edges } = graphOf(cases.yieldblox!)
  assert.deepEqual(edges.map(({ since }) => since), edges.map(({ since }) => since).toSorted((a, b) => a - b))
  const [victim, thief] = [nodes.find(({ role }) => role === 'victim')!, nodes.find(({ accounts }) => accounts[0] === cases.yieldblox!.input.receiver)!]
  assert.deepEqual([victim.column, thief.column, thief.role, thief.traded], [0, 1, 'frozen', true])
  const binance = nodes.find(({ name }) => name === 'Binance Deposits')!
  assert.deepEqual([binance.column, binance.role, isEnd(binance, edges)], [3, 'service', true])
})
