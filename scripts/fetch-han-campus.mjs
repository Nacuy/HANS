#!/usr/bin/env node
/**
 * Downloads real geodata for the HAN Arnhem campus (Ruitenberglaan) and writes
 * one compact JSON file that HanCampus3DMap renders directly in Three.js.
 *
 *   node scripts/fetch-han-campus.mjs            # all campuses
 *   node scripts/fetch-han-campus.mjs nijmegen   # one campus
 *
 * Sources
 *  - 3D BAG (https://3dbag.nl, CC BY 4.0): every building's real LoD2.2 roof
 *    shape and height, measured from AHN laser scans.
 *  - OpenStreetMap via Overpass (ODbL): roads, paths, parking, green, water.
 *
 * Output: public/campus/han-<campus>.json
 * Coordinates are local metres ×10 (decimetres, integers) relative to the campus origin
 * in Dutch RD New (EPSG:28992): x = east, y = north, z = up from ground level.
 */
import { mkdir, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")

/** Half size of the downloaded square, metres. The map fades out before the corners. */
const RADIUS = 500

/**
 * HAN buildings are matched by BAG pand id when known, otherwise by an address
 * point (WGS84): the BAG building containing it, or the nearest one within 40 m.
 */
const CAMPUSES = {
  arnhem: {
    label: "Arnhem",
    /** Centre in RD New (between R26, R27, R29 and R31) and in WGS84. */
    origin: [193650, 444600],
    center: [51.9884, 5.9488],
    buildings: [
      { id: "r26", label: "R26", address: "Ruitenberglaan 26", name: "Hoofdgebouw · Built Environment, Techniek", bag: "0202100000236856" },
      { id: "r27", label: "R27", address: "Ruitenberglaan 27", name: "Academie Educatie · iXperium", bag: "0202100000217944" },
      { id: "r29", label: "R29", address: "Ruitenberglaan 29", name: "Academie Engineering en Automotive", bag: "0202100000243340" },
      { id: "r31", label: "R31", address: "Ruitenberglaan 31", name: "HAN International School of Business", bag: "0202100000218990" },
    ],
  },
  nijmegen: {
    label: "Nijmegen",
    origin: [187903, 426619],
    center: [51.8272, 5.8645],
    buildings: [
      { id: "k33", label: "K33", address: "Kapittelweg 33", name: "Hoofdgebouw Kapittelweg", point: [51.8260996, 5.864018] },
      { id: "k35", label: "K35", address: "Kapittelweg 35", name: "Kapittelweg 35", point: [51.8256338, 5.8674637] },
      { id: "lvs2", label: "LvS 2", address: "Laan van Scheut 2", name: "Laan van Scheut 2", point: [51.8267201, 5.862822] },
      { id: "lvs10", label: "LvS 10", address: "Laan van Scheut 10", name: "Laan van Scheut 10", point: [51.8280451, 5.8627476] },
      { id: "vg75", label: "VG75", address: "Verlengde Groenestraat 75", name: "Bisschop Hamerhuis", point: [51.8289711, 5.8625997] },
    ],
  },
}

const UA = "HANS-campus-map/1.0 (student project)"

async function getJson(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: { "User-Agent": UA, Accept: "application/json", ...init.headers },
    })
    if (res.ok) return res.json()
    if (attempt >= 3) throw new Error(`${res.status} ${res.statusText} for ${url}`)
    await new Promise((r) => setTimeout(r, 1500 * attempt))
  }
}

/* ------------------------------------------------------------------ 3D BAG */

const SURFACE = { GroundSurface: 0, WallSurface: 1, RoofSurface: 2 }

/** One CityJSON feature → { bag, h, yr, v: [[x,y,z]...], s: [[type, rings]...] } */
function compactFeature(feature, transform, ORIGIN) {
  const { scale, translate } = transform
  const world = feature.vertices.map((v) => [
    v[0] * scale[0] + translate[0],
    v[1] * scale[1] + translate[1],
    v[2] * scale[2] + translate[2],
  ])
  const out = { bag: feature.id.replace("NL.IMBAG.Pand.", ""), surfaces: [] }

  for (const obj of Object.values(feature.CityObjects)) {
    if (obj.type === "Building") {
      const a = obj.attributes
      out.ground = a.b3_h_maaiveld
      out.h = +(a.b3_h_dak_70p - a.b3_h_maaiveld).toFixed(1)
      out.yr = a.oorspronkelijkbouwjaar ?? null
    }
    for (const g of obj.geometry ?? []) {
      if (g.lod !== "2.2" || g.type !== "Solid") continue
      const values = g.semantics.values[0]
      g.boundaries[0].forEach((surface, i) => {
        const type = SURFACE[g.semantics.surfaces[values[i]].type] ?? 1
        out.surfaces.push([type, surface])
      })
    }
  }

  const remap = new Map()
  const v = []
  const s = out.surfaces.map(([type, rings]) => [
    type,
    rings.map((ring) =>
      ring.map((vi) => {
        if (!remap.has(vi)) {
          const p = world[vi]
          remap.set(vi, v.length)
          v.push([
            Math.round((p[0] - ORIGIN[0]) * 10),
            Math.round((p[1] - ORIGIN[1]) * 10),
            Math.max(0, Math.round((p[2] - out.ground) * 10)),
          ])
        }
        return remap.get(vi)
      })
    ),
  ])
  return { bag: out.bag, h: out.h, yr: out.yr, v, s }
}

async function fetchBuildings(campus) {
  const [ox, oy] = campus.origin
  const bbox = [ox - RADIUS, oy - RADIUS, ox + RADIUS, oy + RADIUS].join(",")
  let next = `https://api.3dbag.nl/collections/pand/items?bbox=${bbox}&limit=100`
  const byId = new Map()
  while (next) {
    const page = await getJson(next)
    for (const f of page.features) {
      const c = compactFeature(f, page.metadata.transform, campus.origin)
      if (c.s.length) byId.set(c.bag, c)
    }
    next = page.links?.find((l) => l.rel === "next")?.href
    process.stdout.write(`\r${campus.label} 3D BAG: ${byId.size} gebouwen`)
  }
  process.stdout.write("\n")

  // Match each HAN building to a BAG building.
  const hanByBag = new Map()
  for (const meta of campus.buildings) {
    let bag = meta.bag
    if (!bag && meta.point) {
      const p = toRd(meta.point[0], meta.point[1], campus.origin)
      bag = findBuildingAt(byId, p)
    }
    const b = bag && byId.get(bag)
    if (!b) {
      console.warn(`Let op: ${meta.label} (${meta.address}) niet gevonden in 3D BAG`)
      continue
    }
    const { bag: _bag, point: _point, ...info } = meta
    const existing = hanByBag.get(bag)
    if (existing) {
      // Two addresses in one building: show both.
      existing.label += " · " + info.label
      existing.address += " / " + info.address
    } else {
      hanByBag.set(bag, { ...info, ...b })
    }
  }

  const han = [...hanByBag.values()]
  const context = []
  for (const b of byId.values()) {
    if (hanByBag.has(b.bag)) continue
    // Neighbourhood: keep the full LoD2.2 roof too, but drop sheds < 12 m².
    const ground = b.s.filter(([t]) => t === 0)
    if (!ground.length || footprintArea(b, ground) < 12) continue
    context.push(b)
  }
  return { han, context }
}

function groundRings(b) {
  return b.s.filter(([t]) => t === 0).map(([, rings]) => rings[0].map((i) => b.v[i]))
}

function insideRing(p, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** BAG id of the building containing p (decimetres), else the nearest within 40 m. */
function findBuildingAt(byId, p) {
  let best = null
  let bestDist = 400
  for (const b of byId.values()) {
    for (const ring of groundRings(b)) {
      if (insideRing(p, ring)) return b.bag
      for (const v of ring) {
        const d = Math.hypot(v[0] - p[0], v[1] - p[1])
        if (d < bestDist) {
          bestDist = d
          best = b.bag
        }
      }
    }
  }
  return best
}

function footprintArea(b, ground) {
  let area = 0
  for (const [, rings] of ground) {
    const r = rings[0]
    for (let i = 0; i < r.length; i++) {
      const p = b.v[r[i]]
      const q = b.v[r[(i + 1) % r.length]]
      area += p[0] * q[1] - q[0] * p[1]
    }
  }
  return Math.abs(area) / 200
}

/* ------------------------------------------------------------ OpenStreetMap */

/** WGS84 → RD New (Schreutelkamp & Strang van Hees, < 0.5 m around Arnhem). */
function toRd(lat, lon, ORIGIN) {
  const dp = 0.36 * (lat - 52.1551744)
  const dl = 0.36 * (lon - 5.38720621)
  const x =
    155000 +
    190094.945 * dl -
    11832.228 * dp * dl -
    114.221 * dp ** 2 * dl -
    32.391 * dl ** 3 -
    0.705 * dp -
    2.34 * dp ** 3 * dl -
    0.608 * dp * dl ** 3 -
    0.008 * dl ** 2 +
    0.148 * dp ** 2 * dl ** 3
  const y =
    463000 +
    309056.544 * dp +
    3638.893 * dl ** 2 +
    73.077 * dp ** 2 -
    157.984 * dp * dl ** 2 +
    59.788 * dp ** 3 +
    0.433 * dl -
    6.439 * dp ** 2 * dl ** 2 -
    0.032 * dp * dl +
    0.092 * dl ** 4 -
    0.054 * dp * dl ** 4
  return [Math.round((x - ORIGIN[0]) * 10), Math.round((y - ORIGIN[1]) * 10)]
}

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

function roadKind(tags) {
  const h = tags.highway
  if (!h) return null
  if (["motorway", "trunk", "primary", "secondary", "tertiary"].includes(h)) return "main"
  if (["residential", "unclassified", "living_street", "service", "road"].includes(h)) return "street"
  if (h === "cycleway") return "cycle"
  if (["footway", "path", "pedestrian", "steps", "track", "bridleway"].includes(h)) return "foot"
  return null
}

function areaKind(tags) {
  if (tags.amenity === "parking" || tags.parking) return "parking"
  if (tags.natural === "water" || tags.waterway === "riverbank" || tags.water) return "water"
  if (tags.natural === "wood" || tags.landuse === "forest") return "wood"
  if (
    ["grass", "meadow", "village_green", "recreation_ground", "flowerbed"].includes(tags.landuse) ||
    ["park", "garden", "pitch", "playground"].includes(tags.leisure) ||
    ["grassland", "scrub"].includes(tags.natural)
  )
    return "green"
  return null
}

async function fetchOsm(campus) {
  const [lat, lon] = campus.center
  const r = Math.round(RADIUS * 1.5)
  const q = `[out:json][timeout:60];
(
  way["highway"](around:${r},${lat},${lon});
  way["amenity"="parking"](around:${r},${lat},${lon});
  way["landuse"](around:${r},${lat},${lon});
  way["leisure"](around:${r},${lat},${lon});
  way["natural"](around:${r},${lat},${lon});
  way["water"](around:${r},${lat},${lon});
  node["highway"="bus_stop"](around:${r},${lat},${lon});
);
out tags geom;`
  let data
  for (const url of OVERPASS) {
    try {
      data = await getJson(url, {
        method: "POST",
        body: "data=" + encodeURIComponent(q),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      })
      break
    } catch (e) {
      console.warn(`Overpass ${url} faalde: ${e.message}`)
    }
  }
  if (!data) {
    console.warn("Geen OSM-data: kaart krijgt alleen gebouwen.")
    return { roads: [], areas: [], busStops: [] }
  }

  const roads = []
  const areas = []
  const busStops = []
  for (const el of data.elements) {
    const tags = el.tags ?? {}
    if (el.type === "node") {
      busStops.push({ name: tags.name ?? "Bushalte", p: toRd(el.lat, el.lon, campus.origin) })
      continue
    }
    if (!el.geometry) continue
    const pts = el.geometry.map((g) => toRd(g.lat, g.lon, campus.origin))
    const road = roadKind(tags)
    if (road && tags.area !== "yes") {
      roads.push({ k: road, n: tags.name, p: pts })
      continue
    }
    const area = areaKind(tags)
    if (area && pts.length > 3) areas.push({ k: area, p: pts })
  }
  console.log(`${campus.label} OSM: ${roads.length} wegen/paden, ${areas.length} vlakken, ${busStops.length} bushaltes`)
  return { roads, areas, busStops }
}

/* -------------------------------------------------------------------- main */

const wanted = process.argv[2] ? [process.argv[2]] : Object.keys(CAMPUSES)
for (const key of wanted) {
  const campus = CAMPUSES[key]
  if (!campus) throw new Error(`Onbekende campus "${key}". Kies uit: ${Object.keys(CAMPUSES).join(", ")}`)
  const [{ han, context }, osm] = await Promise.all([fetchBuildings(campus), fetchOsm(campus)])
  const data = {
    campus: key,
    label: campus.label,
    generated: new Date().toISOString(),
    origin: { crs: "EPSG:28992", rd: campus.origin },
    unit: "decimetre",
    radius: RADIUS,
    attribution: "Gebouwen © 3D BAG (CC BY 4.0) · Kaart © OpenStreetMap-bijdragers (ODbL)",
    han,
    context,
    ...osm,
  }
  const out = resolve(ROOT, `public/campus/han-${key}.json`)
  await mkdir(dirname(out), { recursive: true })
  const json = JSON.stringify(data)
  await writeFile(out, json)
  console.log(
    `Klaar: ${han.length} HAN-gebouwen, ${context.length} omliggende gebouwen → ${out} (${(json.length / 1024).toFixed(0)} KB)`
  )
}
