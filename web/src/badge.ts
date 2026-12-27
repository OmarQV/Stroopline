/** What marks an account: an icon and a colour for each role, so nobody needs to tell the colours apart. The icons are ours; the logos are the ones each asset uses. */
import eurc from './logos/eurc.svg?url'
import usdc from './logos/usdc.svg?url'
import xlm from './logos/xlm.svg?url'
import { XLM } from '../../engine/src/index.ts'
import { svg } from './dom.ts'
import type { Role } from './graph.ts'

const files = import.meta.glob<string>('./icons/*.svg', { query: '?raw', import: 'default', eager: true })
/** One of our icons, 32 by 32, drawn around a point. It takes the colour of what it is in. */
export function glyph(name: string, size: number, x = 0, y = 0): SVGSVGElement {
  const drawing = svg('svg', { class: 'glyph', viewBox: '0 0 32 32', width: size, height: size, x: x - size / 2, y: y - size / 2, 'aria-hidden': 'true' })
  drawing.innerHTML = files[`./icons/${name}.svg`]!.replace(/^.*?<svg[^>]*>|<\/svg>\s*$/gs, '')
  return drawing
}

/** The square with the icon of a role, this many pixels wide. */
export function badge(role: Role, size: number, together = false): SVGGElement {
  return svg('g', { class: 'badge' },
    svg('rect', { class: 'shape', x: -size / 2, y: -size / 2, width: size, height: size, rx: size * 0.3 }), glyph(together ? 'group' : role, size * 0.74))
}
/** The same on its own, for a list. */
export const badgeOf = (role: Role): SVGSVGElement => svg('svg', { class: role, viewBox: '-16 -16 32 32', 'aria-hidden': 'true' }, badge(role, 32))

/** Only for the asset of the real issuer: anyone can issue another one with the same code, and in a theft that matters. */
const LOGOS: Record<string, string> = {
  [XLM]: xlm,
  'USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN': usdc,
  'EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2': eurc,
}
/** Its logo from this point to the right, or nothing. */
export const logoOf = (asset: string, size: number, x: number, y: number): SVGImageElement | false =>
  asset in LOGOS && svg('image', { class: asset === XLM ? 'xlm' : '', href: LOGOS[asset]!, width: size, height: size, x, y })
