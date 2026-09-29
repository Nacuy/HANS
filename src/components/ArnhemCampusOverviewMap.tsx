import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, MapControls } from "@react-three/drei";
import * as THREE from "three";
import {
  ARNHEM_CAMPUS_BUILDING_HOTSPOTS,
  ARNHEM_CAMPUS_BUS_STOPS,
  ARNHEM_CAMPUS_PARKING_LOTS,
  ARNHEM_CAMPUS_ROADS,
  getCampusBuilding,
  type CampusBusStop,
  type CampusHotspot,
  type CampusParkingLot,
  type CampusRoad,
  CampusRoadKind,
} from "@/data/campusLocations";
import { parseSvgRings, ringsToShape } from "@/lib/svgPath";

const VIEW_W = 1024;
const VIEW_H = 948;
/** Match FloorMap3D / Vleugel B: pitch 64° from the floor. */
const CAMERA_POLAR = Math.PI / 2 - THREE.MathUtils.degToRad(64);

type ArnhemCampusOverviewMapProps = {
  selectedBuildingId: string | null;
  onSelectBuilding: (buildingId: string) => void;
  /** Homepage teaser: auto-orbit, no interaction, no chrome. */
  preview?: boolean;
  /** Overlay drawn on top of the 3D view. */
  floatingTip?: ReactNode;
};

function hotspotToShape(spot: CampusHotspot): THREE.Shape {
  /* Solid massing — no courtyard holes (no interior walls from outside).
   * Pre-centre & flip SVG-Y so we never need scale(1,1,-1) (that inverts normals). */
  const outers = parseSvgRings(spot.path).map((ring) =>
    ring.map((p) => new THREE.Vector2(p.x - VIEW_W / 2, VIEW_H / 2 - p.y)),
  );
  return ringsToShape(outers, []);
}

/** SVG (x right, y down) → world XZ centred on the campus plate. */
function svgToWorld(x: number, y: number) {
  return {
    x: x - VIEW_W / 2,
    z: y - VIEW_H / 2,
  };
}

const BUILDING_HEIGHT: Record<string, number> = {
  r26: 36,
  r31: 28,
  r29: 22,
  r27: 18,
};

function BuildingMesh({
  spot,
  selected,
  interactive = true,
  onSelect,
}: {
  spot: CampusHotspot;
  selected: boolean;
  interactive?: boolean;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const { controls } = useThree();
  const building = getCampusBuilding("arnhem", spot.id);
  const height = BUILDING_HEIGHT[spot.id] ?? 20;

  const geometry = useMemo(() => {
    const shape = hotspotToShape(spot);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
    });
    /* Shape XY → footprint XZ, extrude along +Y. */
    geom.rotateX(-Math.PI / 2);
    geom.computeVertexNormals();
    return geom;
  }, [spot, height]);

  const setControlsEnabled = (enabled: boolean) => {
    const c = controls as { enabled?: boolean } | null;
    if (c && typeof c.enabled === "boolean") c.enabled = enabled;
  };

  if (!building) return null;

  const color = hovered ? "#F3D0D6" : "#B70035";
  const label = spot.labelAt;
  const labelWorld = label ? svgToWorld(label.x, label.y) : null;
  const labelOnDark = !hovered;

  return (
    <group position={[0, hovered && !selected ? 4 : 0, 0]}>
      <mesh
        geometry={geometry}
        castShadow
        onPointerDown={interactive ? (e) => e.stopPropagation() : undefined}
        onClick={
          interactive
            ? (e) => {
                e.stopPropagation();
                onSelect(spot.id);
              }
            : undefined
        }
        onPointerOver={
          interactive
            ? (e) => {
                e.stopPropagation();
                setHovered(true);
                setControlsEnabled(false);
                document.body.style.cursor = "pointer";
              }
            : undefined
        }
        onPointerOut={
          interactive
            ? () => {
                setHovered(false);
                setControlsEnabled(true);
                document.body.style.cursor = "auto";
              }
            : undefined
        }
      >
        {/* Lambert: lit faces keep building colour; unlit faces go dark —
            ground cast-shadows stay independent (buildings don't receive). */}
        <meshLambertMaterial
          color={color}
          emissive={hovered ? "#FFFFFF" : "#000000"}
          emissiveIntensity={hovered ? 0.12 : 0}
        />
      </mesh>
      {label?.text && labelWorld && (
        <Html
          position={[
            labelWorld.x,
            height + 6 - (hovered && !selected ? 4 : 0),
            labelWorld.z,
          ]}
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
  );
}

const ROAD_STYLE: Record<
  CampusRoadKind,
  { color: string; height: number; order: number; dashes: boolean }
> = {
  [CampusRoadKind.fietspad]: {
    color: "#C45648",
    height: 0.05,
    order: 1,
    dashes: false,
  },
  [CampusRoadKind.path]: {
    color: "#8B919A",
    height: 0.8,
    order: 2,
    dashes: false,
  },
  [CampusRoadKind.road]: {
    color: "#2A2E33",
    height: 1.6,
    order: 3,
    dashes: true,
  },
};

function RoadStrip({ road }: { road: CampusRoad }) {
  const { x, z } = svgToWorld(road.cx, road.cy);
  const rotY = THREE.MathUtils.degToRad(road.rotDeg);
  const { length, width } = road;
  const style = ROAD_STYLE[road.kind];
  const dashCount = Math.max(6, Math.floor(length / 42));
  const dashGap = length / (dashCount + 1);
  const dashLen = Math.min(18, dashGap * 0.45);
  const dashW = Math.max(2.2, width * 0.08);

  return (
    <group position={[x, style.height, z]} rotation={[0, rotY, 0]}>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        renderOrder={style.order}
      >
        <planeGeometry args={[length, width]} />
        <meshStandardMaterial
          color={road.color ?? style.color}
          roughness={0.95}
          polygonOffset
          polygonOffsetFactor={-style.order}
          polygonOffsetUnits={-style.order}
        />
      </mesh>
      {style.dashes &&
        Array.from({ length: dashCount }, (_, i) => {
          const dashX = -length / 2 + dashGap * (i + 1);
          return (
            <mesh
              key={i}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[dashX, 0.03, 0]}
            >
              <planeGeometry args={[dashLen, dashW]} />
              <meshStandardMaterial color="#E8EAED" roughness={1} />
            </mesh>
          );
        })}
    </group>
  );
}

function GroundAndRoads() {
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.4, 0]}
        receiveShadow
      >
        <planeGeometry args={[VIEW_W * 2.0, VIEW_H * 2.0]} />
        <meshStandardMaterial color="#F7F4F1" roughness={1} />
      </mesh>

      {ARNHEM_CAMPUS_ROADS.map((road) => (
        <RoadStrip key={road.id} road={road} />
      ))}
    </group>
  );
}

function ParkingLotMesh({ lot }: { lot: CampusParkingLot }) {
  const { x, z } = svgToWorld(lot.cx, lot.cy);
  /* SVG y-down → world Z; lot rot in SVG maps to -Y rotation in world. */
  const rotY = THREE.MathUtils.degToRad(-lot.rotDeg);
  const along = Math.max(lot.w, lot.h);
  const across = Math.min(lot.w, lot.h);
  /* Stall lines run across the short side, spaced along the long side. */
  const longIsW = lot.w >= lot.h;
  const stallGap = along / (lot.stalls + 1);

  return (
    <group position={[x, 0.12, z]} rotation={[0, rotY, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[lot.w, lot.h]} />
        <meshStandardMaterial color="#7EB6E8" roughness={1} />
      </mesh>
      {/* Four border strips */}
      {(
        [
          [0, lot.h / 2 - 0.7, lot.w, 1.4],
          [0, -lot.h / 2 + 0.7, lot.w, 1.4],
          [lot.w / 2 - 0.7, 0, 1.4, lot.h],
          [-lot.w / 2 + 0.7, 0, 1.4, lot.h],
        ] as const
      ).map(([px, pz, bw, bh], i) => (
        <mesh
          key={`border-${i}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[px, 0.02, pz]}
        >
          <planeGeometry args={[bw, bh]} />
          <meshStandardMaterial color="#3B82C4" />
        </mesh>
      ))}
      {Array.from({ length: lot.stalls }, (_, i) => {
        const t = -along / 2 + stallGap * (i + 1);
        const px = longIsW ? t : 0;
        const pz = longIsW ? 0 : t;
        const lw = longIsW ? 1.15 : across * 0.9;
        const lh = longIsW ? across * 0.9 : 1.15;
        return (
          <mesh
            key={i}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[px, 0.03, pz]}
          >
            <planeGeometry args={[lw, lh]} />
            <meshStandardMaterial color="#4A90C8" />
          </mesh>
        );
      })}
      <group position={[0, 0.4, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[7.5, 16]} />
          <meshStandardMaterial color="#1F2937" />
        </mesh>
        <Html center distanceFactor={420} style={{ pointerEvents: "none" }}>
          <span className="font-poppins text-[9px] font-bold text-white">
            P
          </span>
        </Html>
      </group>
    </group>
  );
}

function BusStopMesh({ stop }: { stop: CampusBusStop }) {
  const { x, z } = svgToWorld(stop.cx, stop.cy);
  const rotY = THREE.MathUtils.degToRad(stop.rotDeg);
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 84);
    ctx.fillStyle = "#334155";
    ctx.font = "bold 64px Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("BUS", 128, 50);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);

  if (!texture) return null;

  return (
    <group position={[x, 3.2, z]} rotation={[0, rotY, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={6}>
        <planeGeometry args={[stop.length, stop.width]} />
        <meshBasicMaterial
          map={texture}
          toneMapped={false}
          polygonOffset
          polygonOffsetFactor={-8}
          polygonOffsetUnits={-8}
        />
      </mesh>
    </group>
  );
}

function ParkingAndBus() {
  return (
    <group>
      {ARNHEM_CAMPUS_PARKING_LOTS.map((lot) => (
        <ParkingLotMesh key={lot.id} lot={lot} />
      ))}
      {ARNHEM_CAMPUS_BUS_STOPS.map((stop) => (
        <BusStopMesh key={stop.id} stop={stop} />
      ))}
    </group>
  );
}

function CameraFit({
  zoom = 1,
  offsetZ = 0,
}: {
  zoom?: number;
  /** World-Z offset (SVG south = +Z). Positive shifts framing south. */
  offsetZ?: number;
}) {
  const { camera, controls, size } = useThree();

  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const pitch = Math.PI / 2 - CAMERA_POLAR;
    const halfW = (VIEW_W * 0.55) / zoom;
    const halfD = (VIEW_H * 0.55) / zoom;
    const corners = [
      new THREE.Vector3(-halfW, 0, -halfD + offsetZ),
      new THREE.Vector3(halfW, 0, -halfD + offsetZ),
      new THREE.Vector3(-halfW, 0, halfD + offsetZ),
      new THREE.Vector3(halfW, 0, halfD + offsetZ),
    ];
    const vFov = THREE.MathUtils.degToRad(cam.fov);
    const margin = 1.12;

    const place = (distance: number) => {
      cam.position.set(
        0,
        Math.sin(pitch) * distance,
        Math.cos(pitch) * distance + offsetZ,
      );
      cam.lookAt(0, 0, offsetZ);
      cam.updateMatrixWorld(true);
    };

    cam.aspect = size.width / size.height;
    cam.updateProjectionMatrix();

    let distance = Math.max(halfD, halfW) / Math.tan(vFov / 2);
    for (let i = 0; i < 10; i++) {
      place(distance);
      let overshoot = 0;
      for (const corner of corners) {
        const ndc = corner.clone().project(cam);
        overshoot = Math.max(overshoot, Math.abs(ndc.x), Math.abs(ndc.y));
      }
      const next = distance * overshoot * margin;
      if (Math.abs(next - distance) < 1) {
        distance = next;
        break;
      }
      distance = next;
    }
    place(distance);

    const orbit = controls as {
      target: THREE.Vector3;
      update: () => void;
    } | null;
    if (orbit?.target) {
      orbit.target.set(0, 0, offsetZ);
      orbit.update();
    }
  }, [camera, controls, size.width, size.height, zoom, offsetZ]);

  return null;
}

function Scene({
  selectedBuildingId,
  onSelectBuilding,
  preview = false,
}: ArnhemCampusOverviewMapProps) {
  return (
    <>
      <color attach="background" args={["#F3F0EE"]} />
      {/* Low fill light → ground cast-shadows stay dark; building lit faces
          keep their own colour via directional only. */}
      <ambientLight intensity={0.28} />
      <hemisphereLight args={["#F8FAFC", "#8A827A", 0.22]} />
      <directionalLight
        position={[320, 520, 80]}
        intensity={2.1}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.00015}
        shadow-normalBias={1.5}
        shadow-camera-far={1800}
        shadow-camera-left={-750}
        shadow-camera-right={750}
        shadow-camera-top={750}
        shadow-camera-bottom={-750}
      />

      <GroundAndRoads />
      <ParkingAndBus />

      {ARNHEM_CAMPUS_BUILDING_HOTSPOTS.map((spot) => (
        <BuildingMesh
          key={spot.id}
          spot={spot}
          selected={preview ? false : selectedBuildingId === spot.id}
          interactive={!preview}
          onSelect={preview ? () => {} : onSelectBuilding}
        />
      ))}

      <MapControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enableRotate={false}
        enablePan={!preview}
        enableZoom={!preview}
        autoRotate={preview}
        autoRotateSpeed={0.35}
        minPolarAngle={CAMERA_POLAR}
        maxPolarAngle={CAMERA_POLAR}
        minDistance={280}
        maxDistance={2200}
        target={[0, 0, preview ? 120 : 0]}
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
      <CameraFit zoom={preview ? 1.1 : 1} offsetZ={preview ? 120 : 0} />
    </>
  );
}

/**
 * 3D extruded campus overview from the official Arnhem site-plan footprints.
 * Not a photo underlay — buildings are real meshes.
 */
export default function ArnhemCampusOverviewMap({
  selectedBuildingId,
  onSelectBuilding,
  preview = false,
  floatingTip,
}: ArnhemCampusOverviewMapProps) {
  const [picked, setPicked] = useState<string | null>(selectedBuildingId);

  const handleSelect = (id: string) => {
    if (preview) return;
    setPicked(id);
    onSelectBuilding(id);
  };

  const status = picked ? getCampusBuilding("arnhem", picked) : null;

  if (preview) {
    return (
      <div className="pointer-events-none h-full w-full overflow-hidden rounded-xl bg-[#F3F0EE]">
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
            gl.domElement.style.touchAction = "none";
            gl.shadowMap.type = THREE.PCFSoftShadowMap;
          }}
        >
          <Scene
            selectedBuildingId={null}
            onSelectBuilding={() => {}}
            preview
          />
        </Canvas>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <p className="font-poppins text-sm font-semibold text-slate-800">
            Arnhem Campus · 3D
          </p>
          <p className="font-poppins text-xs text-slate-500">
            Sleep om te verschuiven · klik een gebouw · 3D lokalen alleen R26 ·
            B
          </p>
        </div>
        {status && (
          <div className="rounded-lg bg-white/90 px-3 py-1.5 text-right shadow-sm ring-1 ring-slate-900/5">
            <p className="font-poppins text-sm font-bold text-slate-900">
              {status.label}
            </p>
            <p className="font-poppins text-[11px] text-slate-500">
              {status.available ? status.address : "Nog niet beschikbaar"}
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
            gl.domElement.style.touchAction = "none";
            gl.shadowMap.type = THREE.PCFSoftShadowMap;
          }}
        >
          <Scene selectedBuildingId={picked} onSelectBuilding={handleSelect} />
        </Canvas>
        {floatingTip}
      </div>
    </div>
  );
}
