/** The YieldBlox theft, told by the same dots while the person scrolls. */
import { find, phrase } from './dom.ts'
import { Dots, type Layout } from './dots.ts'
import { SHARES, type State } from './words.ts'

const ACTORS: Record<keyof typeof SHARES, State> = {
  first: 'frozen', second: 'frozen', third: 'frozen', changenow: 'service', binance: 'service', others: 'unknown', converted: 'unknown',
}
const LAYOUT: Layout = {
  width: 560, height: 440, radius: 3,
  places: {
    pool: { x: 40, y: 70, cols: 40, gap: 12 },
    first: { x: 20, y: 52, cols: 32, gap: 9 }, second: { x: 20, y: 312, cols: 32, gap: 9 }, third: { x: 20, y: 384, cols: 32, gap: 9 },
    changenow: { x: 355, y: 52, cols: 20, gap: 9 }, binance: { x: 355, y: 142, cols: 20, gap: 9 },
    others: { x: 355, y: 232, cols: 20, gap: 9 }, converted: { x: 355, y: 312, cols: 20, gap: 9 },
  },
}

const picture = find('.picture')
const dots = new Dots(find<HTMLCanvasElement>('#pool'), 1000, () => LAYOUT, 'pool', find('#shares'))
const names = Object.keys(SHARES) as (keyof typeof SHARES)[]
const ranges = names.map((name, index) => {
  const first = names.slice(0, index).reduce((sum, before) => sum + SHARES[before], 0)
  return { name, range: [first, first + SHARES[name]] as [number, number] }
})

const together = () => dots.send([0, 1000], 'pool', { spread: 500 })
const apart = () => ranges.forEach(({ name, range }) => dots.send(range, name, { spread: 700 }))
const CHAPTERS: Record<string, () => void> = {
  taken: () => { together(); dots.colour([0, 1000], 'moving') },
  followed: () => { apart(); dots.colour([0, 1000], 'moving') },
  actors: () => { if (picture.dataset.chapter !== 'followed') apart(); ranges.forEach(({ name, range }) => dots.colour(range, ACTORS[name])) },
  balanced: () => { together(); ranges.forEach(({ name, range }) => dots.colour(range, ACTORS[name])) },
}

const chapters = [...document.querySelectorAll<HTMLElement>('article[data-chapter]')]
const titles: Record<string, [string, string]> = {
  taken: ['01 / Outflow', '01 / Salida'], followed: ['02 / Destinations', '02 / Destinos'],
  actors: ['03 / Who can act', '03 / Responsables'], balanced: ['04 / Balance', '04 / Cuadre'],
}
function followScroll() {
  const stacked = chapters[0]!.getBoundingClientRect().left < picture.getBoundingClientRect().right
  const line = stacked ? Math.min(innerHeight * 0.85, (picture.offsetHeight + innerHeight) / 2) : innerHeight / 2
  const current = chapters.find(article => article.getBoundingClientRect().bottom > line) ?? chapters.at(-1)!
  const chapter = current.dataset.chapter!
  if (picture.dataset.chapter === chapter) return
  find('#phase').replaceChildren(phrase(...titles[chapter]!))
  CHAPTERS[chapter]!()
  picture.dataset.chapter = chapter
}
window.addEventListener('scroll', followScroll, { passive: true })
window.addEventListener('resize', followScroll)
followScroll()

// The line of the day is drawn once, when it comes into view.
const day = find('#day')
new IntersectionObserver(([entry], self) => {
  if (!entry!.isIntersecting) return
  day.classList.add('seen')
  self.disconnect()
}, { threshold: 0.6 }).observe(day)
