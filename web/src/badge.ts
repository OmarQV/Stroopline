/** What marks an account: an icon and a colour for each role, so nobody needs to tell the colours apart. The icons are ours; the logos are the ones each asset uses. */
import eurc from './logos/eurc.svg?url'
import usdc from './logos/usdc.svg?url'
import xlm from './logos/xlm.svg?url'
import usdt0 from './logos/usdt0.png'
import near from './logos/near.png'
import changelly from './logos/changelly.png'
import changeNow from './logos/changenow.png'
import binance from './logos/binance.jpg'
import mercado from './logos/mercado-bitcoin.jpg'
import aquarius from './logos/aquarius.png'
import yieldblox from './logos/yieldblox.png'
import cases from '../../fixtures/cases.json'
import { XLM, type Case } from '../../engine/src/index.ts'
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
export const caseMarks = { aquarius, yieldblox, 'mercado-bitcoin': mercado } satisfies Record<keyof typeof cases, string>
const services = new Map([
  ['GABFQIK63R2NETJM7T673EAMZN4RJLLGP3OFUEJU5SZVTGWUKULZJNL6', { name: 'Binance Deposits', logo: binance }],
  ['GBQYTZQHIHEP4GAACBCDM4X7OGMHULRUMX5B7L5WANGVXISDWJTUPM25', { name: 'Changelly', logo: changelly }],
  ['GDJ4JZXZELZD737NVFORH4PSSQDWFDZTKW3AIDKHYQG23ZXBPDGGQBJK', { name: 'NearIntents', logo: near }],
  ['GDBIXGZ3EKI3M4DBM65ADLHVNYIOG7JXGOHW5DHUZQAXPORY3QNO2PNY', { name: 'ChangeNow', logo: changeNow }],
])
type Identity = { role: Role; accounts: string[]; name?: string | null }

function markFor({ network, input }: Case, { role, accounts, name }: Identity) {
  if (network !== 'mainnet' || accounts.length !== 1) return
  const account = accounts[0]!
  if (role === 'service') {
    const service = services.get(account)
    return service && service.name === name ? service.logo : undefined
  }
  if (role !== 'victim' || name) return
  // An incident logo describes a specific saved event, not every transfer by that account.
  for (const key of Object.keys(caseMarks) as (keyof typeof cases)[]) {
    const known = cases[key].input
    if (known.receiver === input.receiver && Date.parse(known.since) === Date.parse(input.since) &&
        known.victims.includes(account) && known.victims.length === input.victims.length &&
        known.victims.every(id => input.victims.includes(id))) return caseMarks[key]
  }
}

export function accountBadge(subject: Case, node: Identity, size: number) {
  const logo = markFor(subject, node)
  if (!logo) return badge(node.role, size, node.accounts.length > 1)
  const half = size * (node.role === 'victim' ? 0.44 : 0.39)
  return svg('g', { class: 'badge branded' },
    svg('rect', { class: 'shape', x: -size / 2, y: -size / 2, width: size, height: size, rx: size * 0.3 }),
    svg('image', { href: logo, x: -half, y: -half, width: half * 2, height: half * 2 }))
}
export function actionBadge(subject: Case, role: Role, account: string, name?: string | null) {
  return svg('svg', { class: role, viewBox: '-17 -17 34 34', 'aria-hidden': 'true' },
    accountBadge(subject, { role, accounts: [account], name }, 32))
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
