import { ARNHEM_R26_WING_HOTSPOTS } from "@/data/campusLocations"
import { parseSvgRings } from "@/lib/svgPath"

/**
 * Places the hand-traced R26 wing outlines (ARNHEM_R26_WING_HOTSPOTS, SVG
 * viewBox 1024×1024, y down) onto the real 3D BAG building.
 *
 * The similarity transform below was fitted once by maximising the overlap
 * (IoU 0.82) between the union of the wing outlines and R26's 3D BAG
 * footprint, in local metres of han-arnhem.json (x east, y north).
 * SVG → metres: flip y, rotate THETA, scale SCALE, translate (TX, TY).
 */
const THETA = (0.516 * Math.PI) / 180
const SCALE = 0.20204
const TX = -19.474
const TY = -38.992

type Pt = { x: number; y: number }

const WINGS = ARNHEM_R26_WING_HOTSPOTS.map((spot) => ({
  id: spot.id,
  letter: spot.labelAt?.text ?? spot.id,
  rings: parseSvgRings(spot.path).map((ring) => ring.map((p) => ({ x: p.x, y: p.y }))),
  label: spot.labelAt ? { x: spot.labelAt.x, y: spot.labelAt.y } : null,
}))

/** World XZ (metres, north = −Z) → wing SVG coordinates. */
function worldToSvg(x: number, z: number): Pt {
  const mx = (x - TX) / SCALE
  const my = (-z - TY) / SCALE
  const c = Math.cos(-THETA)
  const s = Math.sin(-THETA)
  return { x: mx * c - my * s, y: -(mx * s + my * c) }
}

/** Wing SVG coordinates → world XZ. */
export function svgToWorld(p: Pt): { x: number; z: number } {
  const fx = p.x
  const fy = -p.y
  const c = Math.cos(THETA)
  const s = Math.sin(THETA)
  return { x: (fx * c - fy * s) * SCALE + TX, z: -((fx * s + fy * c) * SCALE + TY) }
}

function inside(ring: Pt[], p: Pt) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

function distToSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Which wing a point of the real building belongs to (nearest wing if outside all). */
export function wingAt(x: number, z: number): string {
  const p = worldToSvg(x, z)
  let best = WINGS[0].id
  let bestD = Infinity
  for (const w of WINGS) {
    for (const ring of w.rings) {
      if (inside(ring, p)) return w.id
      for (let i = 0; i < ring.length; i++) {
        const d = distToSegment(p, ring[i], ring[(i + 1) % ring.length])
        if (d < bestD) {
          bestD = d
          best = w.id
        }
      }
    }
  }
  return best
}

/** Label anchor of each wing in world XZ. */
export const R26_WING_LABELS = WINGS.flatMap((w) =>
  w.label ? [{ id: w.id, letter: w.letter, ...svgToWorld(w.label) }] : []
)
