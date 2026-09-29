import * as THREE from "three"

export type SvgRing = THREE.Vector2[]

/**
 * Parse an SVG path `d` into closed rings of absolute points.
 * Supports M/L/H/V/Q/Z (absolute and relative). Q uses the end point only.
 */
export function parseSvgRings(d: string): SvgRing[] {
  const rings: SvgRing[] = []
  let current: SvgRing = []
  const tokens =
    d.match(/[MmLlHhVvQqZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []
  let i = 0
  let cmd = "M"
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0

  const flush = () => {
    if (current.length >= 3) rings.push(current)
    current = []
  }

  const add = (x: number, y: number) => {
    cx = x
    cy = y
    current.push(new THREE.Vector2(x, y))
  }

  while (i < tokens.length) {
    const t = tokens[i]
    if (/^[MmLlHhVvQqZz]$/.test(t)) {
      cmd = t
      i++
      if (cmd === "Z" || cmd === "z") {
        flush()
        cx = startX
        cy = startY
      }
      continue
    }

    const abs = cmd === cmd.toUpperCase()
    const C = cmd.toUpperCase()

    if (C === "H") {
      const v = Number(tokens[i++])
      if (Number.isNaN(v)) break
      add(abs ? v : cx + v, cy)
      continue
    }

    if (C === "V") {
      const v = Number(tokens[i++])
      if (Number.isNaN(v)) break
      add(cx, abs ? v : cy + v)
      continue
    }

    if (C === "M" || C === "L") {
      const x = Number(tokens[i++])
      const y = Number(tokens[i++])
      if (Number.isNaN(x) || Number.isNaN(y)) break
      const px = abs ? x : cx + x
      const py = abs ? y : cy + y
      if (C === "M") {
        if (current.length > 0) flush()
        startX = px
        startY = py
        add(px, py)
        cmd = abs ? "L" : "l"
      } else {
        add(px, py)
      }
      continue
    }

    if (C === "Q") {
      const c1x = Number(tokens[i++])
      const c1y = Number(tokens[i++])
      const x = Number(tokens[i++])
      const y = Number(tokens[i++])
      if ([c1x, c1y, x, y].some((n) => Number.isNaN(n))) break
      add(abs ? x : cx + x, abs ? y : cy + y)
      continue
    }

    i++
  }

  flush()
  return rings
}

export function ringsToShape(outers: SvgRing[], holes: SvgRing[] = []): THREE.Shape {
  const outer = outers[0]
  if (!outer || outer.length < 3) {
    return new THREE.Shape([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(1, 0),
      new THREE.Vector2(1, 1),
    ])
  }
  const shape = new THREE.Shape(outer)
  for (const hole of [...outers.slice(1), ...holes]) {
    if (hole.length >= 3) shape.holes.push(new THREE.Path(hole))
  }
  return shape
}
