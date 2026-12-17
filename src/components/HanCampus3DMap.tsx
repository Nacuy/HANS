import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Html, MapControls } from "@react-three/drei"
import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { getCampusWing } from "@/data/campusLocations"
import { R26_WING_LABELS, wingAt } from "@/lib/r26Wings"

/* -------------------------------------------------------------------------- */
/* Data (public/campus/han-<campus>.json, made by scripts/fetch-han-campus.mjs) */
/* -------------------------------------------------------------------------- */

type Vec3 = [number, number, number]
type Vec2 = [number, number]
/** [0 ground | 1 wall | 2 roof, rings of vertex indices (outer first)] */
type Surface = [number, number[][]]

type BagBuilding = {
  bag: string
  h: number
  yr: number | null
  v: Vec3[]
  s: Surface[]
}

type HanBuilding = BagBuilding & {
  id: string
  label: string
  address: string
  name: string
}

type CampusData = {
  attribution: string
  han: HanBuilding[]
  context: BagBuilding[]
  roads: { k: RoadKind; n?: string; p: Vec2[] }[]
  areas: { k: AreaKind; p: Vec2[] }[]
  busStops: { name: string; p: Vec2 }[]
}

type RoadKind = "main" | "street" | "cycle" | "foot"
type AreaKind = "green" | "wood" | "water" | "parking"

/** Data is in decimetres, x east / y north / z up → world metres, Y up, north = −Z. */
const toWorld = (x: number, y: number, z = 0) =>
  new THREE.Vector3(x / 10, z / 10, -y / 10)

/* -------------------------------------------------------------------------- */
/* Style                                                                       */
/* -------------------------------------------------------------------------- */

const COLORS = {
  background: "#F3F0EE",
  ground: "#EEEAE5",
  hanWall: "#B70035",
  hanRoof: "#D9415F",
  hanHover: "#F3D0D6",
  hanSelected: "#FF7A93",
  hanDimmed: "#E6C3CB",
  wingClosed: "#B9B1AA",
  wingUnavailable: "#E39AAC",
  contextWall: "#DCD6CF",
  contextRoof: "#C9C1B8",
}

const ROAD_STYLE: Record<RoadKind, { width: number; color: string; y: number }> = {
  foot: { width: 1.8, color: "#C9CDD2", y: 0.16 },
  cycle: { width: 2.6, color: "#D9877C", y: 0.2 },
  street: { width: 6, color: "#8D949C", y: 0.24 },
  main: { width: 9, color: "#5E656E", y: 0.28 },
}

const AREA_STYLE: Record<AreaKind, { color: string; y: number }> = {
  green: { color: "#CFE2C1", y: 0.06 },
  wood: { color: "#B4D2A2", y: 0.08 },
  parking: { color: "#C9DCF0", y: 0.1 },
  water: { color: "#A8CDE8", y: 0.12 },
}

/** Everything melts into the background between these radii (metres), so the
 * map ends in a soft circle instead of the square edge of the downloaded data. */
const FADE_START = 260
const FADE_END = 470
const BG = new THREE.Color(COLORS.background)
/** World XZ the fade circle is centred on: the middle of the HAN buildings. */
type Center = { x: number; z: number }

/** 1 inside FADE_START → 0 at FADE_END, smoothstepped. */
function fadeAt(x: number, z: number, c: Center) {
  const d = Math.hypot(x - c.x, z - c.z)
  return 1 - THREE.MathUtils.smoothstep(d, FADE_START, FADE_END)
}

/** Vertex colour that blends `base` into the background by fade factor f. */
function applyFade(geom: THREE.BufferGeometry, base: string, f: number) {
  const pos = geom.getAttribute("position")
  const col = new Float32Array(pos.count * 3)
  const c = new THREE.Color(BG).lerp(new THREE.Color(base), f)
  for (let i = 0; i < pos.count; i++) col.set([c.r, c.g, c.b], i * 3)
  geom.setAttribute("color", new THREE.BufferAttribute(col, 3))
  return geom
}

/* -------------------------------------------------------------------------- */
/* Geometry builders                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Triangulates 3D BAG LoD2.2 surfaces (planar polygons with holes) into a
 * non-indexed BufferGeometry. Each polygon is projected on the plane that
 * drops its dominant normal axis, triangulated in 2D, then lifted back.
 */
function surfacesGeometry(
  b: BagBuilding,
  types: number[],
  /** Multiplies heights; < 1 sinks buildings near the edge into the ground. */
  heightScale = 1
): THREE.BufferGeometry | null {
  const positions: number[] = []
  for (const [type, rings] of b.s) {
    if (!types.includes(type)) continue
    const ring3 = rings.map((r) => r.map((i) => toWorld(b.v[i][0], b.v[i][1], b.v[i][2] * heightScale)))
    const outer = ring3[0]
    if (!outer || outer.length < 3) continue

    // Newell normal → pick the two axes to project on.
    const n = new THREE.Vector3()
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i]
      const c = outer[(i + 1) % outer.length]
      n.x += (a.y - c.y) * (a.z + c.z)
      n.y += (a.z - c.z) * (a.x + c.x)
      n.z += (a.x - c.x) * (a.y + c.y)
    }
    const ax = Math.abs(n.x)
    const ay = Math.abs(n.y)
    const az = Math.abs(n.z)
    const project = (p: THREE.Vector3) =>
      ax >= ay && ax >= az
        ? new THREE.Vector2(p.y, p.z)
        : ay >= az
          ? new THREE.Vector2(p.x, p.z)
          : new THREE.Vector2(p.x, p.y)

    const contour = outer.map(project)
    const holes = ring3.slice(1).map((r) => r.map(project))
    const flat = ring3.flat()
    let tris: number[][]
    try {
      tris = THREE.ShapeUtils.triangulateShape(contour, holes)
    } catch {
      continue
    }
    for (const tri of tris) {
      // Keep winding consistent with the polygon normal so faces light correctly.
      const [p0, p1, p2] = tri.map((i) => flat[i])
      const faceN = new THREE.Vector3()
        .subVectors(p1, p0)
        .cross(new THREE.Vector3().subVectors(p2, p0))
      const ordered = faceN.dot(n) >= 0 ? [p0, p1, p2] : [p0, p2, p1]
      for (const p of ordered) positions.push(p.x, p.y, p.z)
    }
  }
  if (!positions.length) return null
  const geom = new THREE.BufferGeometry()
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geom.computeVertexNormals()
  return geom
}

function mergeOrNull(list: (THREE.BufferGeometry | null)[]) {
  const geoms = list.filter((g): g is THREE.BufferGeometry => g !== null)
  return geoms.length ? mergeGeometries(geoms, false) : null
}

/** Flat ribbon along a polyline, with a square cap at every vertex as a cheap join. */
function ribbonGeometry(lines: Vec2[][], width: number, y: number) {
  const pos: number[] = []
  const half = width / 2
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    pos.push(a.x, y, a.z, b.x, y, b.z, c.x, y, c.z, a.x, y, a.z, c.x, y, c.z, d.x, y, d.z)
  }
  for (const line of lines) {
    const pts = line.map(([x, z]) => toWorld(x, z))
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const dir = new THREE.Vector3().subVectors(b, a)
      if (dir.lengthSq() < 1e-6) continue
      dir.normalize()
      const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(half)
      quad(
        a.clone().add(side),
        b.clone().add(side),
        b.clone().sub(side),
        a.clone().sub(side)
      )
    }
    for (const p of pts) {
      quad(
        new THREE.Vector3(p.x - half, 0, p.z - half),
        new THREE.Vector3(p.x - half, 0, p.z + half),
        new THREE.Vector3(p.x + half, 0, p.z + half),
        new THREE.Vector3(p.x + half, 0, p.z - half)
      )
    }
  }
  const geom = new THREE.BufferGeometry()
  geom.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  const normals = new Float32Array(pos.length)
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1
  geom.setAttribute("normal", new THREE.BufferAttribute(normals, 3))
  return geom
}

function areaGeometry(polys: Vec2[][], y: number) {
  const geoms = polys.map((p) => {
    // Shape in (x, north); rotating −90° about X maps north onto −Z.
    const shape = new THREE.Shape(p.map(([x, n]) => new THREE.Vector2(x / 10, n / 10)))
    const g = new THREE.ShapeGeometry(shape)
    g.rotateX(-Math.PI / 2)
    g.translate(0, y, 0)
    return g
  })
  return mergeOrNull(geoms)
}

/** Middle of the HAN buildings: where the map is centred and fades around. */
function campusCenter(data: CampusData): Center {
  if (!data.han.length) return { x: 0, z: 0 }
  // Centre of the bounding box of all HAN buildings (big R26 would skew a mean).
  const box = new THREE.Box3()
  for (const b of data.han) for (const v of b.v) box.expandByPoint(toWorld(v[0], v[1], 0))
  const c = box.getCenter(new THREE.Vector3())
  return { x: c.x, z: c.z }
}

function buildingTop(b: BagBuilding) {
  const box = new THREE.Box3()
  for (const v of b.v) box.expandByPoint(toWorld(...v))
  const c = box.getCenter(new THREE.Vector3())
  return new THREE.Vector3(c.x, box.max.y, c.z)
}

/* -------------------------------------------------------------------------- */
/* Scene parts                                                                 */
/* -------------------------------------------------------------------------- */

/** Car parks that belong to the campus: centre within 60 m of a HAN building. */
function campusParking(data: CampusData) {
  const han: { x: number; z: number }[] = []
  for (const b of data.han)
    for (let i = 0; i < b.v.length; i += 2) han.push({ x: b.v[i][0] / 10, z: -b.v[i][1] / 10 })
  const out: { p: Vec2[]; x: number; z: number; area: number }[] = []
  for (const a of data.areas) {
    if (a.k !== "parking") continue
    const pts = a.p.map(([x, n]) => toWorld(x, n))
    let area = 0
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      const q = pts[(i + 1) % pts.length]
      area += p.x * q.z - q.x * p.z
    }
    const x = pts.reduce((s, p) => s + p.x, 0) / pts.length
    const z = pts.reduce((s, p) => s + p.z, 0) / pts.length
    const near = han.some((h) => Math.hypot(h.x - x, h.z - z) < 60)
    if (near) out.push({ p: a.p, x, z, area: Math.abs(area) / 2 })
  }
  return out
}

function Ground({ data, c }: { data: CampusData; c: Center }) {
  const parking = useMemo(() => campusParking(data), [data])
  const areas = useMemo(
    () =>
      (Object.keys(AREA_STYLE) as AreaKind[]).map((k) => ({
        k,
        geom: areaGeometry(
          k === "parking"
            ? parking.map((a) => a.p)
            : data.areas.filter((a) => a.k === k).map((a) => a.p),
          AREA_STYLE[k].y
        ),
      })),
    [data, parking]
  )
  const roads = useMemo(
    () =>
      (Object.keys(ROAD_STYLE) as RoadKind[]).map((k) => ({
        k,
        geom: ribbonGeometry(
          data.roads.filter((r) => r.k === k).map((r) => r.p),
          ROAD_STYLE[k].width,
          ROAD_STYLE[k].y
        ),
      })),
    [data]
  )

  /** One "P" per campus car park (> 300 m²); markers closer than 45 m merge. */
  const parkingMarkers = useMemo(() => {
    const markers: { x: number; z: number }[] = []
    for (const a of [...parking].sort((p, q) => q.area - p.area)) {
      if (a.area < 300) continue
      if (markers.some((m) => Math.hypot(m.x - a.x, m.z - a.z) < 45)) continue
      markers.push({ x: a.x, z: a.z })
    }
    return markers
  }, [parking])

  const parkingIcon = useMemo(() => {
    const cv = document.createElement("canvas")
    cv.width = cv.height = 128
    const ctx = cv.getContext("2d")!
    ctx.fillStyle = "#FFFFFF"
    ctx.beginPath()
    ctx.arc(64, 64, 62, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#1E3A5F"
    ctx.beginPath()
    ctx.arc(64, 64, 52, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#FFFFFF"
    ctx.font = "bold 72px Poppins, Arial, sans-serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("P", 64, 70)
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [])

  const vignette = useMemo(() => {
    const g = new THREE.RingGeometry(FADE_START, FADE_END, 128, 24)
    g.rotateX(-Math.PI / 2)
    const pos = g.getAttribute("position")
    const col = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const a = 1 - fadeAt(pos.getX(i) + c.x, pos.getZ(i) + c.z, c)
      col.set([BG.r, BG.g, BG.b, a], i * 4)
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 4))
    return g
  }, [c])

  return (
    <group>
      {/* Same colour as the sky, unlit: no visible edge anywhere. */}
      {/* The flat layers below sit only centimetres apart while the camera is
          hundreds of metres away, so the depth buffer cannot tell them apart and
          they z-fight (flicker) while the preview rotates. They therefore skip
          depth writes and are drawn strictly bottom-up via renderOrder; the
          buildings (renderOrder 0) still depth-test and draw on top. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} renderOrder={-11}>
        <planeGeometry args={[20000, 20000]} />
        <meshBasicMaterial toneMapped={false} color={COLORS.background} depthWrite={false} />
      </mesh>
      {/* Slightly warmer ground under the campus. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x, 0, c.z]} renderOrder={-10}>
        <circleGeometry args={[FADE_END, 96]} />
        <meshBasicMaterial toneMapped={false} color={COLORS.ground} depthWrite={false} />
      </mesh>
      {/* Radial vignette over all flat layers: transparent in the middle,
          background-coloured from FADE_END outwards. */}
      <mesh geometry={vignette} position={[c.x, 0.6, c.z]} renderOrder={2}>
        <meshBasicMaterial toneMapped={false} vertexColors transparent depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x, 0.6, c.z]} renderOrder={-1}>
        <ringGeometry args={[FADE_END - 0.5, 20000, 96, 1]} />
        <meshBasicMaterial toneMapped={false} color={COLORS.background} depthWrite={false} />
      </mesh>
      {/* Catches building shadows only. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x, 0.4, c.z]} receiveShadow>
        <circleGeometry args={[FADE_END, 96]} />
        <shadowMaterial opacity={0.16} depthWrite={false} />
      </mesh>
      {areas.map(
        ({ k, geom }, i) =>
          geom && (
            <mesh key={k} geometry={geom} renderOrder={-9 + i}>
              <meshBasicMaterial
                toneMapped={false}
                color={AREA_STYLE[k].color}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )
      )}
      {roads.map(({ k, geom }, i) => (
        <mesh key={k} geometry={geom} renderOrder={-5 + i}>
          <meshBasicMaterial
            toneMapped={false}
            color={ROAD_STYLE[k].color}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
      {parkingMarkers.map((p, i) => (
        <sprite key={`p${i}`} position={[p.x, 7, p.z]} scale={[11, 11, 1]} renderOrder={5}>
          <spriteMaterial map={parkingIcon} toneMapped={false} depthWrite={false} />
        </sprite>
      ))}
      {data.busStops.map((s, i) => {
        const p = toWorld(s.p[0], s.p[1])
        if (fadeAt(p.x, p.z, c) < 0.5) return null
        return (
          <Html key={i} position={[p.x, 3, p.z]} center style={{ pointerEvents: "none" }}>
            <span className="rounded bg-white px-1 font-poppins text-[9px] font-bold text-slate-700 shadow ring-1 ring-slate-300">
              BUS
            </span>
          </Html>
        )
      })}
    </group>
  )
}

function Neighbourhood({ buildings, c: center }: { buildings: BagBuilding[]; c: Center }) {
  const { walls, roofs } = useMemo(() => {
    const w: THREE.BufferGeometry[] = []
    const r: THREE.BufferGeometry[] = []
    for (const b of buildings) {
      const c = buildingTop(b)
      const f = fadeAt(c.x, c.z, center)
      if (f <= 0.02) continue
      // Sink and pale buildings towards the edge so the city melts away.
      const scale = 0.25 + 0.75 * f
      const wg = surfacesGeometry(b, [1], scale)
      const rg = surfacesGeometry(b, [2], scale)
      if (wg) w.push(applyFade(wg, COLORS.contextWall, f))
      if (rg) r.push(applyFade(rg, COLORS.contextRoof, f))
    }
    return { walls: mergeOrNull(w), roofs: mergeOrNull(r) }
  }, [buildings, center])
  return (
    <group>
      {walls && (
        <mesh geometry={walls} castShadow receiveShadow>
          <meshLambertMaterial vertexColors />
        </mesh>
      )}
      {roofs && (
        <mesh geometry={roofs} castShadow receiveShadow>
          <meshLambertMaterial vertexColors />
        </mesh>
      )}
    </group>
  )
}

/** Splits a triangle soup into one geometry per R26 wing. */
function splitByWing(geom: THREE.BufferGeometry | null) {
  const out = new Map<string, number[]>()
  if (!geom) return out
  const pos = geom.getAttribute("position")
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    const id = wingAt(cx, cz)
    const arr = out.get(id) ?? []
    for (let k = 0; k < 3; k++) arr.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k))
    out.set(id, arr)
  }
  return out
}

function toGeometry(arr: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3))
  g.computeVertexNormals()
  return g
}

type PointerHandlers = {
  onClick?: (e: { stopPropagation: () => void; delta: number }) => void
  onPointerOver?: (e: { stopPropagation: () => void }) => void
  onPointerOut?: () => void
}

function pointerHandlers(
  enabled: boolean,
  onPick: () => void,
  setHovered: (h: boolean) => void
): PointerHandlers {
  if (!enabled) return {}
  return {
    onClick: (e) => {
      e.stopPropagation()
      // A drag that ends on a building is a pan, not a click.
      if (e.delta > 6) return
      onPick()
    },
    onPointerOver: (e) => {
      e.stopPropagation()
      setHovered(true)
      document.body.style.cursor = "pointer"
    },
    onPointerOut: () => {
      setHovered(false)
      document.body.style.cursor = "auto"
    },
  }
}

function Label({
  position,
  text,
  dark,
  muted,
}: {
  position: [number, number, number]
  text: string
  dark?: boolean
  muted?: boolean
}) {
  return (
    <Html position={position} center style={{ pointerEvents: "none", userSelect: "none" }}>
      <div
        className="whitespace-nowrap rounded-md px-1.5 py-0.5 font-poppins text-xs font-bold tracking-wide shadow-sm"
        style={{
          background: dark ? "#1E2937" : "rgba(255,255,255,0.92)",
          color: dark ? "#FFFFFF" : muted ? "#94A3B8" : "#1E2937",
        }}
      >
        {text}
      </div>
    </Html>
  )
}

/** R26 split into its wings A–F, each clickable, coloured by availability. */
function R26Wings({
  building,
  selectedWingId,
  onSelectWing,
}: {
  building: HanBuilding
  selectedWingId: string | null
  onSelectWing: (wingId: string) => void
}) {
  const [hovered, setHovered] = useState<string | null>(null)
  const parts = useMemo(() => {
    const walls = splitByWing(surfacesGeometry(building, [1]))
    const roofs = splitByWing(surfacesGeometry(building, [2]))
    const ids = new Set([...walls.keys(), ...roofs.keys()])
    return [...ids].map((id) => {
      const geoms = [walls.get(id), roofs.get(id)].filter(Boolean) as number[][]
      const all = geoms.flat()
      let top = 0
      for (let i = 1; i < all.length; i += 3) top = Math.max(top, all[i])
      return {
        id,
        walls: walls.get(id) ? toGeometry(walls.get(id)!) : null,
        roofs: roofs.get(id) ? toGeometry(roofs.get(id)!) : null,
        top,
      }
    })
  }, [building])

  return (
    <group>
      {parts.map((part) => {
        const wing = getCampusWing("arnhem", "r26", part.id)
        const base = wing?.closed
          ? COLORS.wingClosed
          : wing?.available
            ? COLORS.hanWall
            : COLORS.wingUnavailable
        const color =
          selectedWingId === part.id
            ? COLORS.hanSelected
            : hovered === part.id
              ? COLORS.hanHover
              : base
        const handlers = pointerHandlers(
          true,
          () => onSelectWing(part.id),
          (h) => setHovered(h ? part.id : null)
        )
        const label = R26_WING_LABELS.find((l) => l.id === part.id)
        return (
          <group key={part.id}>
            {part.walls && (
              <mesh geometry={part.walls} castShadow receiveShadow {...handlers}>
                <meshLambertMaterial color={color} />
              </mesh>
            )}
            {part.roofs && (
              <mesh geometry={part.roofs} castShadow receiveShadow {...handlers}>
                <meshLambertMaterial color={color} emissive="#FFFFFF" emissiveIntensity={0.08} />
              </mesh>
            )}
            {label && (
              <Label
                position={[label.x, part.top + 5, label.z]}
                text={`${label.letter}${wing?.closed ? " · dicht" : ""}`}
                dark={wing?.available || selectedWingId === part.id}
                muted={wing?.closed}
              />
            )}
          </group>
        )
      })}
    </group>
  )
}

function HanBuildingMesh({
  building,
  selected,
  interactive,
  dimmed,
  onSelect,
}: {
  building: HanBuilding
  selected: boolean
  interactive: boolean
  dimmed: boolean
  onSelect: (id: string) => void
}) {
  const [hovered, setHovered] = useState(false)
  const walls = useMemo(() => surfacesGeometry(building, [1]), [building])
  const roofs = useMemo(() => surfacesGeometry(building, [2]), [building])
  const top = useMemo(() => buildingTop(building), [building])

  const wallColor = selected
    ? COLORS.hanSelected
    : hovered
      ? COLORS.hanHover
      : dimmed
        ? COLORS.hanDimmed
        : COLORS.hanWall
  const roofColor = selected
    ? COLORS.hanSelected
    : hovered
      ? COLORS.hanHover
      : dimmed
        ? COLORS.hanDimmed
        : COLORS.hanRoof
  const handlers = pointerHandlers(interactive, () => onSelect(building.id), setHovered)

  return (
    <group>
      {walls && (
        <mesh geometry={walls} castShadow receiveShadow {...handlers}>
          <meshLambertMaterial color={wallColor} />
        </mesh>
      )}
      {roofs && (
        <mesh geometry={roofs} castShadow receiveShadow {...handlers}>
          <meshLambertMaterial color={roofColor} />
        </mesh>
      )}
      <Label position={[top.x, top.y + 6, top.z]} text={building.label} dark={selected} muted={dimmed} />
    </group>
  )
}

/** Eases the orbit target (and camera with it) towards `focus` once per selection. */
function FocusOnSelection({ focus }: { focus: THREE.Vector3 | null }) {
  const { camera, controls } = useThree()
  const goal = useRef<THREE.Vector3 | null>(null)

  useEffect(() => {
    goal.current = focus ? focus.clone().setY(0) : null
  }, [focus])

  useFrame(() => {
    const orbit = controls as unknown as { target: THREE.Vector3; update: () => void } | null
    if (!goal.current || !orbit?.target) return
    const delta = goal.current.clone().sub(orbit.target)
    if (delta.length() < 0.2) {
      goal.current = null
      return
    }
    delta.multiplyScalar(0.12)
    orbit.target.add(delta)
    camera.position.add(delta)
    orbit.update()
  })
  return null
}

/** Keeps panning inside the downloaded area. */
function ClampTarget({ c }: { c: Center }) {
  const { camera, controls } = useThree()
  useFrame(() => {
    const orbit = controls as unknown as { target: THREE.Vector3 } | null
    if (!orbit?.target) return
    const t = orbit.target
    const cx = THREE.MathUtils.clamp(t.x, c.x - FADE_START, c.x + FADE_START)
    const cz = THREE.MathUtils.clamp(t.z, c.z - FADE_START, c.z + FADE_START)
    if (cx !== t.x || cz !== t.z) {
      camera.position.x += cx - t.x
      camera.position.z += cz - t.z
      t.set(cx, t.y, cz)
    }
  })
  return null
}

/** Reports once the first few frames are on screen (shaders compiled, shadows drawn). */
function ReadySignal({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  const done = useRef(false)
  useFrame(() => {
    if (done.current) return
    frames.current += 1
    if (frames.current >= 3) {
      done.current = true
      onReady()
    }
  })
  return null
}

function Scene({
  data,
  center,
  selectedId,
  onSelect,
  preview,
  wingMode,
}: {
  data: CampusData
  center: Center
  selectedId: string | null
  onSelect: (id: string) => void
  preview: boolean
  /** When set, R26 is shown split into its wings and the camera starts on it. */
  wingMode?: { selectedWingId: string | null; onSelectWing: (wingId: string) => void }
}) {
  const focus = useMemo(() => {
    const b = data.han.find((h) => h.id === selectedId)
    return b ? buildingTop(b) : null
  }, [data, selectedId])

  return (
    <>
      <color attach="background" args={[COLORS.background]} />
      <fog attach="fog" args={[COLORS.background, 900, 2400]} />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={["#F8FAFC", "#8A827A", 0.35]} />
      <directionalLight
        position={[-180, 320, 140]}
        intensity={2}
        castShadow
        shadow-mapSize-width={4096}
        shadow-mapSize-height={4096}
        shadow-bias={-0.0004}
        shadow-normalBias={0.4}
        shadow-camera-far={1200}
        shadow-camera-left={-FADE_END - 120}
        shadow-camera-right={FADE_END + 120}
        shadow-camera-top={FADE_END + 120}
        shadow-camera-bottom={-FADE_END - 120}
      />

      <Ground data={data} c={center} />
      <Neighbourhood buildings={data.context} c={center} />
      {data.han.map((b) =>
        wingMode && b.id === "r26" ? (
          <R26Wings
            key={b.id}
            building={b}
            selectedWingId={wingMode.selectedWingId}
            onSelectWing={wingMode.onSelectWing}
          />
        ) : (
          <HanBuildingMesh
            key={b.id}
            building={b}
            selected={selectedId === b.id}
            interactive={!preview}
            dimmed={!!wingMode}
            onSelect={onSelect}
          />
        )
      )}

      <MapControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enableRotate={!preview}
        enablePan={!preview}
        enableZoom={!preview}
        autoRotate={preview}
        autoRotateSpeed={0.4}
        minPolarAngle={THREE.MathUtils.degToRad(10)}
        maxPolarAngle={THREE.MathUtils.degToRad(68)}
        minDistance={60}
        maxDistance={1000}
        target={[center.x, 0, center.z - 20]}
        screenSpacePanning={false}
        mouseButtons={{
          LEFT: THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.ROTATE,
        }}
        touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      />
      <FocusOnSelection focus={preview ? null : focus} />
      <ClampTarget c={center} />
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Component                                                                   */
/* -------------------------------------------------------------------------- */

type HanCampus3DMapProps = {
  selectedBuildingId?: string | null
  onSelectBuilding?: (buildingId: string) => void
  /** Rendered inside the info card of the selected building (e.g. "open plattegrond"). */
  renderBuildingAction?: (buildingId: string) => ReactNode
  /** Homepage teaser: auto-orbit, no interaction, no chrome. */
  preview?: boolean
  /** Which campus file to load: public/campus/han-<campus>.json */
  campus?: "arnhem" | "nijmegen"
  /** Arnhem only: show R26 split into wings A–F and start zoomed in on it. */
  onSelectWing?: (wingId: string) => void
  selectedWingId?: string | null
  /** Extra overlay drawn on top of the map (e.g. a tip). */
  overlay?: ReactNode
}

/**
 * HAN Campus (Arnhem or Nijmegen) in 3D, generated from real geodata: building shapes and
 * roof heights from 3D BAG, streets and greenery from OpenStreetMap.
 * Drag = pan · right-drag / two fingers = rotate & tilt · scroll / pinch = zoom.
 */
export default function HanCampus3DMap({
  selectedBuildingId = null,
  onSelectBuilding,
  renderBuildingAction,
  preview = false,
  campus = "arnhem",
  onSelectWing,
  selectedWingId = null,
  overlay,
}: HanCampus3DMapProps) {
  const wingMode = campus === "arnhem" && onSelectWing ? { selectedWingId, onSelectWing } : undefined
  const [data, setData] = useState<CampusData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(selectedBuildingId)
  /** Canvas stays invisible until it has drawn a few frames, then fades in,
   * so the first-frame clear / shader compile never flashes on screen. */
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    setData(null)
    setReady(false)
    setError(null)
    setPicked(null)
    fetch(`${import.meta.env.BASE_URL}campus/han-${campus}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<CampusData>
      })
      .then((d) => alive && setData(d))
      .catch((e: Error) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [campus])

  const handleSelect = (id: string) => {
    setPicked(id)
    onSelectBuilding?.(id)
  }

  const selected = data?.han.find((b) => b.id === picked) ?? null
  const center = useMemo(() => {
    if (!data) return { x: 0, z: 0 }
    if (wingMode) {
      const r26 = data.han.find((b) => b.id === "r26")
      if (r26) {
        const t = buildingTop(r26)
        return { x: t.x, z: t.z }
      }
    }
    return campusCenter(data)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, !!wingMode])
  /** Wing view starts closer in. */
  const camDist = wingMode ? 0.55 : 1

  if (error) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl bg-[#F3F0EE] p-6 text-center font-poppins text-sm text-slate-600">
        Kaartdata ontbreekt ({error}). Draai eerst{" "}
        <code className="mx-1 rounded bg-white px-1">node scripts/fetch-han-campus.mjs</code>
      </div>
    )
  }

  return (
    <div
      className={`relative h-full min-h-0 w-full overflow-hidden rounded-xl bg-[#F3F0EE] ${
        preview ? "pointer-events-none" : "ring-1 ring-slate-200"
      }`}
    >
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center font-poppins text-sm text-slate-500">
          Campus laden…
        </div>
      )}
      {data && (
        <div
          key={`${campus}-${wingMode ? "wings" : "campus"}`}
          className="absolute inset-0 transition-opacity duration-500 ease-out"
          style={{ opacity: ready ? 1 : 0 }}
        >
        <Canvas
          shadows="soft"
          camera={{
            position: [center.x, 420 * camDist, center.z + 360 * camDist],
            fov: 40,
            near: 8,
            far: 5000,
          }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
          onCreated={({ gl }) => {
            gl.domElement.style.touchAction = "none"
          }}
          onPointerMissed={() => !preview && setPicked(null)}
        >
          <Scene data={data} center={center} wingMode={wingMode} selectedId={picked} onSelect={handleSelect} preview={preview} />
          <ReadySignal onReady={() => setReady(true)} />
        </Canvas>
        </div>
      )}

      {!preview && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-white/90 px-3 py-1.5 font-poppins text-[11px] text-slate-500 shadow-sm ring-1 ring-slate-900/5">
            Slepen = verschuiven · rechts slepen = draaien · scrollen = zoomen
          </div>
          {overlay}
          {selected && !wingMode && (
            <div className="absolute right-3 top-3 w-64 rounded-xl bg-white/95 p-3 font-poppins shadow-lg ring-1 ring-slate-900/5">
              <p className="text-base font-bold text-slate-900">{selected.label}</p>
              <p className="text-xs text-slate-600">{selected.name}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {selected.address}
                {selected.yr ? ` · gebouwd ${selected.yr}` : ""} · ±{Math.round(selected.h)} m hoog
              </p>
              {renderBuildingAction?.(selected.id)}
            </div>
          )}
          {data && (
            <div className="pointer-events-none absolute bottom-1.5 right-2 font-poppins text-[10px] text-slate-400">
              {data.attribution}
            </div>
          )}
        </>
      )}
    </div>
  )
}
