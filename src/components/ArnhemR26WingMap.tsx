import { useLayoutEffect, useMemo, useState, type ReactNode } from "react"
import { Canvas, useThree } from "@react-three/fiber"
import { Html, MapControls } from "@react-three/drei"
import * as THREE from "three"
import {
  ARNHEM_R26_WING_HOTSPOTS,
  getCampusWing,
  type CampusHotspot,
} from "@/data/campusLocations"
import { parseSvgRings, ringsToShape } from "@/lib/svgPath"

const VIEW_W = 1024
const VIEW_H = 1024
/** Match FloorMap3D / Vleugel B: pitch 64° from the floor. */
const CAMERA_POLAR = Math.PI / 2 - THREE.MathUtils.degToRad(64)

type ArnhemR26WingMapProps = {
  selectedWingId: string | null
  onSelectWing: (wingId: string) => void
  /** Overlay drawn on top of the 3D view. */
  floatingTip?: ReactNode
}

function toShapeSpace(ring: THREE.Vector2[]) {
  return ring.map((p) => new THREE.Vector2(p.x - VIEW_W / 2, VIEW_H / 2 - p.y))
}

function ringArea(ring: THREE.Vector2[]) {
  let area = 0
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length
    area += ring[i].x * ring[j].y - ring[j].x * ring[i].y
  }
  return area
}

function wind(ring: THREE.Vector2[], ccw: boolean) {
  if (ringArea(ring) > 0 !== ccw) ring.reverse()
}

function ringContains(ring: THREE.Vector2[], p: THREE.Vector2) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i].y
    const yj = ring[j].y
    if (
      yi > p.y !== yj > p.y &&
      p.x <
        ((ring[j].x - ring[i].x) * (p.y - yi)) / (yj - yi + 0.00001) + ring[i].x
    ) {
      inside = !inside
    }
  }
  return inside
}

function extrudeHotspot(spot: CampusHotspot, height: number) {
  const outers = parseSvgRings(spot.path).map(toShapeSpace)
  const holes = spot.hole ? parseSvgRings(spot.hole).map(toShapeSpace) : []

  return outers.map((outer) => {
    const inner = holes.filter((hole) => hole[0] && ringContains(outer, hole[0]))
    wind(outer, true)
    inner.forEach((hole) => wind(hole, false))
    const geom = new THREE.ExtrudeGeometry(ringsToShape([outer], inner), {
      depth: height,
      bevelEnabled: false,
    })
    geom.rotateX(-Math.PI / 2)
    geom.computeVertexNormals()
    return geom
  })
}

function svgToWorld(x: number, y: number) {
  return { x: x - VIEW_W / 2, z: y - VIEW_H / 2 }
}

const WING_HEIGHT: Record<string, number> = {
  "vleugel-a": 22,
  "vleugel-b": 34,
  "vleugel-c": 24,
  "vleugel-d": 26,
  "vleugel-e": 20,
  "vleugel-f": 20,
}

function WingMesh({
  spot,
  selected,
  onSelect,
}: {
  spot: CampusHotspot
  selected: boolean
  onSelect: (id: string) => void
}) {
  const [hovered, setHovered] = useState(false)
  const { controls } = useThree()
  const wing = getCampusWing("arnhem", "r26", spot.id)
  const height = WING_HEIGHT[spot.id] ?? 20
  const geometries = useMemo(
    () => extrudeHotspot(spot, height),
    [spot, height]
  )

  const setControlsEnabled = (enabled: boolean) => {
    const c = controls as { enabled?: boolean } | null
    if (c && typeof c.enabled === "boolean") c.enabled = enabled
  }

  if (!wing) return null

  const color = selected
    ? wing.available
      ? "#B70035"
      : wing.closed
        ? "#9F1239"
        : "#64748B"
    : hovered
      ? wing.available
        ? "#C45A6A"
        : wing.closed
          ? "#D4A0AA"
          : "#94A3B8"
      : wing.available
        ? "#C5CBD3"
        : wing.closed
          ? "#D9C0C4"
          : "#D8DCE2"

  const label = spot.labelAt
  const labelWorld = label ? svgToWorld(label.x, label.y) : null
  const labelOnDark = selected || hovered

  return (
    <group position={[0, hovered && !selected ? 5 : 0, 0]}>
      {geometries.map((geometry, index) => (
        <mesh
          key={index}
          geometry={geometry}
          castShadow
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(spot.id)
          }}
          onPointerOver={(e) => {
            e.stopPropagation()
            setHovered(true)
            setControlsEnabled(false)
            document.body.style.cursor = "pointer"
          }}
          onPointerOut={() => {
            setHovered(false)
            setControlsEnabled(true)
            document.body.style.cursor = "auto"
          }}
        >
          <meshLambertMaterial
            color={color}
            emissive={hovered || selected ? "#B70035" : "#000000"}
            emissiveIntensity={selected ? 0.2 : hovered ? 0.12 : 0}
          />
        </mesh>
      ))}
      {labelWorld && label?.text && (
        <Html
          position={[labelWorld.x, height + (hovered ? 16 : 8), labelWorld.z]}
          center
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          <div
            className="whitespace-nowrap font-poppins font-bold tracking-wide"
            style={{
              fontSize: 14,
              lineHeight: 1,
              color: labelOnDark ? "#FFFFFF" : "#1E2937",
              textShadow: labelOnDark
                ? "0 1px 3px rgba(0,0,0,0.45)"
                : "0 1px 0 rgba(255,255,255,0.7)",
            }}
          >
            {label.text}
          </div>
        </Html>
      )}
    </group>
  )
}

function CameraFit() {
  const { camera, controls, size } = useThree()

  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const pitch = Math.PI / 2 - CAMERA_POLAR
    const half = VIEW_W * 0.52
    const corners = [
      new THREE.Vector3(-half, 0, -half),
      new THREE.Vector3(half, 0, -half),
      new THREE.Vector3(-half, 0, half),
      new THREE.Vector3(half, 0, half),
    ]
    const vFov = THREE.MathUtils.degToRad(cam.fov)
    const margin = 1.1

    const place = (distance: number) => {
      cam.position.set(0, Math.sin(pitch) * distance, Math.cos(pitch) * distance)
      cam.lookAt(0, 0, 0)
      cam.updateMatrixWorld(true)
    }

    cam.aspect = size.width / size.height
    cam.updateProjectionMatrix()

    let distance = half / Math.tan(vFov / 2)
    for (let i = 0; i < 10; i++) {
      place(distance)
      let overshoot = 0
      for (const corner of corners) {
        const ndc = corner.clone().project(cam)
        overshoot = Math.max(overshoot, Math.abs(ndc.x), Math.abs(ndc.y))
      }
      const next = distance * overshoot * margin
      if (Math.abs(next - distance) < 1) {
        distance = next
        break
      }
      distance = next
    }
    place(distance)

    const orbit = controls as
      | { target: THREE.Vector3; update: () => void }
      | null
    if (orbit?.target) {
      orbit.target.set(0, 0, 0)
      orbit.update()
    }
  }, [camera, controls, size.width, size.height])

  return null
}

function Scene({
  selectedWingId,
  onSelectWing,
}: ArnhemR26WingMapProps) {
  return (
    <>
      <color attach="background" args={["#F3F0EE"]} />
      <ambientLight intensity={0.28} />
      <hemisphereLight args={["#F8FAFC", "#8A827A", 0.22]} />
      <directionalLight
        position={[300, 500, 70]}
        intensity={2.1}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.00015}
        shadow-normalBias={1.5}
      />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]} receiveShadow>
        <planeGeometry args={[VIEW_W * 1.3, VIEW_H * 1.3]} />
        <meshStandardMaterial color="#F7F4F1" roughness={1} />
      </mesh>

      {ARNHEM_R26_WING_HOTSPOTS.map((spot) => (
        <WingMesh
          key={spot.id}
          spot={spot}
          selected={selectedWingId === spot.id}
          onSelect={onSelectWing}
        />
      ))}

      <MapControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enableRotate={false}
        enablePan
        enableZoom
        minPolarAngle={CAMERA_POLAR}
        maxPolarAngle={CAMERA_POLAR}
        minDistance={260}
        maxDistance={2000}
        target={[0, 0, 0]}
        screenSpacePanning={false}
        mouseButtons={{
          LEFT: THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.PAN,
        }}
        touches={{
          ONE: THREE.TOUCH.PAN,
          TWO: THREE.TOUCH.DOLLY_PAN,
        }}
      />
      <CameraFit />
    </>
  )
}

/** 3D extruded R26 wing selector — meshes, not a photo. */
export default function ArnhemR26WingMap({
  selectedWingId,
  onSelectWing,
  floatingTip,
}: ArnhemR26WingMapProps) {
  const [picked, setPicked] = useState<string | null>(selectedWingId)

  const handleSelect = (id: string) => {
    setPicked(id)
    onSelectWing(id)
  }

  const status = picked ? getCampusWing("arnhem", "r26", picked) : null

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <p className="font-poppins text-sm font-semibold text-slate-800">
            R26 · Vleugels · 3D
          </p>
          <p className="font-poppins text-xs text-slate-500">
            Sleep om te verschuiven · klik een vleugel · lokalen alleen Vleugel B
          </p>
        </div>
        {status && (
          <div className="rounded-lg bg-white/90 px-3 py-1.5 text-right shadow-sm ring-1 ring-slate-900/5">
            <p className="font-poppins text-sm font-bold text-slate-900">
              {status.label}
            </p>
            <p className="font-poppins text-[11px] text-slate-500">
              {status.closed
                ? "Gesloten / closed"
                : status.available
                  ? (status.description ?? "Beschikbaar")
                  : "Nog niet beschikbaar"}
            </p>
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-[#F3F0EE] ring-1 ring-slate-200">
        <Canvas
          shadows
          camera={{
            position: [0, 620, 380],
            fov: 38,
            near: 1,
            far: 5000,
          }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
          }}
          onCreated={({ gl }) => {
            gl.domElement.style.touchAction = "none"
            gl.shadowMap.type = THREE.PCFSoftShadowMap
          }}
        >
          <Scene selectedWingId={picked} onSelectWing={handleSelect} />
        </Canvas>
        {floatingTip}
      </div>
    </div>
  )
}
