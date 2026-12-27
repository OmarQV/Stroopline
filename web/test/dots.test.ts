import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Dots } from '../src/dots.ts'

/** Just enough of a page to draw on. Remembers where every dot was drawn last. */
let drawn: [x: number, y: number][] = []
class Path2D {
  arc(x: number, y: number) { drawn.push([x, y]) }
  rect(x: number, y: number) { drawn.push([x, y]) }
  moveTo() {}
}
class Observer { observe() {} }
Object.assign(globalThis, {
  Path2D, ResizeObserver: Observer, IntersectionObserver: Observer, devicePixelRatio: 1,
  matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ getPropertyValue: () => '#000' }),
  cancelAnimationFrame() {}, addEventListener() {},
})
const pen = { setTransform() {}, scale() {}, fill() {}, clearRect() { drawn = [] } }
const canvas = { clientWidth: 100, width: 100, height: 100, style: {}, getContext: () => pen } as unknown as HTMLCanvasElement
const layout = { width: 100, height: 100, radius: 1, places: { left: { x: 0, y: 0, cols: 5, gap: 2 }, right: { x: 50, y: 0, cols: 5, gap: 2 } } }

test('no dot is lost, also after some tried to leave and with the movement off', () => {
  const dots = new Dots(canvas, 10, () => layout, 'left')
  const at = () => [drawn.filter(([x]) => x < 50).length, drawn.filter(([x]) => x >= 50).length]
  dots.reset('left')
  assert.deepEqual(at(), [10, 0])
  dots.send([0, 7], 'right', { paint: 'moving' })
  assert.deepEqual(at(), [3, 7])
  dots.shake([0, 7], -16)
  dots.colour([0, 7], 'frozen')
  assert.deepEqual(at(), [3, 7])
  dots.send([0, 7], 'left', { paint: 'returned' })
  assert.deepEqual(at(), [10, 0])
  dots.reset('left')
  assert.deepEqual(at(), [10, 0])
})
