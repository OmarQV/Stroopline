/** What marks an account: an icon and a colour for each role, so nobody needs to tell the colours apart. The icons are ours; the logos are the ones each asset uses. */
import eurc from './logos/eurc.svg?url'
import usdc from './logos/usdc.svg?url'
import xlm from './logos/xlm.svg?url'
import usdt0 from './logos/usdt0.png'
import near from './logos/near.png'
import changelly from './logos/changelly.png'
import changeNow from './logos/changenow.png'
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
// Only mark a known directory entry, never an arbitrary name in an imported case.
const services = new Map([
  ['GBQYTZQHIHEP4GAACBCDM4X7OGMHULRUMX5B7L5WANGVXISDWJTUPM25', { name: 'Changelly', logo: changelly }],
  ['GDJ4JZXZELZD737NVFORH4PSSQDWFDZTKW3AIDKHYQG23ZXBPDGGQBJK', { name: 'NearIntents', logo: near }],
  ['GDBIXGZ3EKI3M4DBM65ADLHVNYIOG7JXGOHW5DHUZQAXPORY3QNO2PNY', { name: 'ChangeNow', logo: changeNow }],
])
export function accountBadge(network: string, node: { role: Role; accounts: string[]; name?: string | null }, size: number) {
  const group = node.accounts.length > 1
  const service = network === 'mainnet' && !group && node.role === 'service' && services.get(node.accounts[0]!)
  if (!service || service.name !== node.name) return badge(node.role, size, group)
  const half = size * 0.37
  return svg('g', { class: 'badge branded' },
    svg('rect', { class: 'shape', x: -size / 2, y: -size / 2, width: size, height: size, rx: size * 0.3 }),
    svg('image', { href: service.logo, x: -half, y: -half, width: half * 2, height: half * 2 }))
}
/** The same on its own, for a list. */
export const badgeOf = (role: Role): SVGSVGElement => svg('svg', { class: role, viewBox: '-16 -16 32 32', 'aria-hidden': 'true' }, badge(role, 32))

/** Only for the asset of the real issuer: anyone can issue another one with the same code, and in a theft that matters. */
const LOGOS: Record<string, string> = {
  [XLM]: xlm,
  'USDT0:GATISXX6BZ6NC7IKQBY37CJD4SOZL3CYZJWXEDG6JVIY4WBS6KXJHN6Q': usdt0,
  'USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN': usdc,
  'EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2': eurc,
}
/** Its logo from this point to the right, or nothing. */
export const logoOf = (network: string, asset: string, size: number, x: number, y: number): SVGImageElement | false =>
  (network === 'mainnet' || asset === XLM) && Object.hasOwn(LOGOS, asset) && svg('image', { class: asset === XLM ? 'xlm' : '', href: LOGOS[asset]!, width: size, height: size, x, y })
