/** The mark of an account: a shape and an icon for each role, so nobody needs to tell the colours apart. */
import { ChevronsRight, Landmark, Layers, Search, Snowflake, Undo2, UserRound, Wallet, type IconNode } from 'lucide'
import { svg } from './dom.ts'
import type { Role } from './graph.ts'

/** Corners of the shape, or 0 for a circle, and how far they are from the centre so that every shape looks as large as the others. */
const LOOK: Record<Role, { corners: number; reach: number; turn?: number; icon: IconNode }> = {
  victim: { corners: 0, reach: 1, icon: UserRound },
  moving: { corners: 8, reach: 1.05, turn: 1 / 16, icon: Wallet },
  frozen: { corners: 6, reach: 1.1, turn: 1 / 12, icon: Snowflake },
  service: { corners: 4, reach: 1.25, turn: 1 / 8, icon: Landmark },
  unknown: { corners: 4, reach: 1.2, icon: Search },
  through: { corners: 0, reach: 0.9, icon: ChevronsRight },
  returned: { corners: 0, reach: 1, icon: Undo2 },
}
/** Radius of a badge before it is scaled. */
export const BADGE = 20

export const icon = (nodes: IconNode): SVGGElement => svg('g', { class: 'icon' }, ...nodes.map(([tag, attributes]) => svg(tag as 'path', attributes as Record<string, string>)))

export function badge(role: Role, together = false): SVGGElement {
  const { corners, reach, turn = 0, icon: nodes } = LOOK[role], radius = BADGE * reach
  const points = Array.from({ length: corners }, (_, index) => {
    const angle = (index / corners + turn) * 2 * Math.PI
    return [Math.cos(angle), Math.sin(angle)].map((side) => (side * radius).toFixed(2)).join(' ')
  })
  const mark = icon(together ? Layers : nodes)
  mark.setAttribute('transform', 'translate(-10.8 -10.8) scale(0.9)')
  return svg('g', { class: 'badge' }, corners ? svg('path', { class: 'shape', d: `M${points.join('L')}Z` }) : svg('circle', { class: 'shape', r: radius }), mark)
}
