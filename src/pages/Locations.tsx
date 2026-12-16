import { lazy, Suspense, useState } from "react"
import {
  MapPin,
  Building2,
  Search,
  XCircle,
  ArrowRight,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
import {
  CAMPUS_CITIES,
  DEFAULT_BUILDING_ID,
  DEFAULT_CITY_ID,
  DEFAULT_WING_ID,
  getCampusBuilding,
  getCampusCity,
  getCampusWing,
  type CampusCityId,
} from "../data/campusLocations"
import { FLOOR_DATA, ROOM_TYPES } from "../data/floorPlan"

const FloorMap3D = lazy(() => import("@/components/FloorMap3D"))
const HanCampus3DMap = lazy(() => import("@/components/HanCampus3DMap"))

function pickerButtonClass(active: boolean, square = false) {
  return `${square ? "h-9 w-9 text-sm" : "h-9 px-2.5 text-xs"} rounded-lg font-poppins font-bold transition-all ${
    active
      ? "bg-[#B70035] text-white shadow-sm"
      : "text-slate-600 hover:bg-slate-100 hover:text-[#B70035]"
  }`
}

function wingShortLabel(label: string) {
  const part = label.split(" ").pop()
  return part && part.length > 0 ? part : label
}

function MapPlacePicker({
  cityId,
  buildingId,
  wingId,
  onCityChange,
  onBuildingSelect,
  onWingSelect,
}: {
  cityId: CampusCityId
  buildingId: string | null
  wingId: string | null
  onCityChange: (id: CampusCityId) => void
  onBuildingSelect: (id: string) => void
  onWingSelect: (id: string) => void
}) {
  const campus = getCampusCity(cityId)
  const selectedBuilding = buildingId
    ? getCampusBuilding(cityId, buildingId)
    : undefined
  const wings =
    selectedBuilding?.wings ??
    (cityId === "arnhem" && !buildingId
      ? getCampusBuilding("arnhem", DEFAULT_BUILDING_ID)?.wings
      : undefined)

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {CAMPUS_CITIES.map((item) => (
            <Tooltip key={item.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onCityChange(item.id)}
                  className={pickerButtonClass(cityId === item.id)}
                >
                  {item.label}
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="center">
                {item.label}
                <span className="mt-0.5 block font-normal text-slate-400">
                  {item.buildings.length} gebouwen
                </span>
              </TooltipContent>
            </Tooltip>
          ))}
        </div>

        {campus.buildings.length > 0 && (
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {campus.buildings.map((campusBuilding) => (
            <Tooltip key={campusBuilding.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onBuildingSelect(campusBuilding.id)}
                  className={pickerButtonClass(buildingId === campusBuilding.id)}
                >
                  {campusBuilding.label}
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="center">
                {campusBuilding.label}
                <span className="mt-0.5 block font-normal text-slate-400">
                  {campusBuilding.address}
                  {!campusBuilding.available ? " · nog niet beschikbaar" : ""}
                </span>
              </TooltipContent>
            </Tooltip>
            ))}
          </div>
        )}

        {wings && wings.length > 0 && (
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {wings.map((campusWing) => {
              const detail = campusWing.closed
                ? (campusWing.description ?? "Gesloten")
                : !campusWing.available
                  ? "Nog niet beschikbaar"
                  : campusWing.description
              return (
                <Tooltip key={campusWing.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => onWingSelect(campusWing.id)}
                      className={pickerButtonClass(wingId === campusWing.id, true)}
                    >
                      {wingShortLabel(campusWing.label)}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="center">
                    {campusWing.label}
                    {detail && (
                      <span className="mt-0.5 block font-normal text-slate-400">
                        {detail}
                      </span>
                    )}
                  </TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        )}
      </div>
    </TooltipProvider>
  )
}

function R26MapTip({ onGo }: { onGo: () => void }) {
  return (
    <div className="pointer-events-auto absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[#B70035]/15 bg-white/90 px-3 py-1 shadow-sm backdrop-blur">
      <p className="font-poppins text-[11px] text-slate-700">
        <span className="font-semibold text-[#B70035]">Tip:</span> alleen{" "}
        <span className="font-semibold text-slate-900">R26 · Vleugel B</span>{" "}
        heeft een 3D-plattegrond.
      </p>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-6 shrink-0 rounded-full border-[#B70035]/15 bg-white text-[#B70035] shadow-none hover:bg-[#B70035]/5 hover:text-[#B70035]"
        onClick={onGo}
        aria-label="Ga direct naar R26 · Vleugel B"
      >
        <ArrowRight />
      </Button>
    </div>
  )
}

type PlanView = "plan" | "list"

export function Locations() {
  const [view, setView] = useState<PlanView>("plan")
  const [cityId, setCityId] = useState<CampusCityId>(DEFAULT_CITY_ID)
  /** null = still on the campus overview map */
  const [buildingId, setBuildingId] = useState<string | null>(null)
  /** null = still on the wing map (R26 only) */
  const [wingId, setWingId] = useState<string | null>(null)
  const [floor, setFloor] = useState(0)
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null)
  const [filter, setFilter] = useState("")
  const [typeFilter, setTypeFilter] = useState("Alle")

  const wing =
    buildingId && wingId
      ? getCampusWing(cityId, buildingId, wingId)
      : undefined

  /** FLOOR_DATA is the Vleugel B plattegrond — only open it there. */
  const hasFloorPlan =
    cityId === "arnhem" &&
    buildingId === "r26" &&
    wingId === DEFAULT_WING_ID &&
    wing?.available === true

  const showCampusOverview = buildingId === null
  const showWingMap =
    cityId === "arnhem" && buildingId === "r26" && wingId === null
  const showUnavailable =
    !showCampusOverview &&
    !showWingMap &&
    !hasFloorPlan &&
    buildingId !== null

  const handleCityChange = (nextCityId: CampusCityId) => {
    setCityId(nextCityId)
    setBuildingId(null)
    setWingId(null)
    setSelectedRoom(null)
    setFloor(0)
    setView("plan")
  }

  const handleBuildingSelect = (nextBuildingId: string) => {
    setBuildingId(nextBuildingId)
    setWingId(null)
    setSelectedRoom(null)
    setFloor(0)
    setView("plan")
  }

  const handleWingSelect = (nextWingId: string) => {
    setBuildingId((current) => current ?? DEFAULT_BUILDING_ID)
    setWingId(nextWingId)
    setSelectedRoom(null)
    setFloor(0)
    setView("plan")
  }

  const goToWings = () => {
    setWingId(null)
    setSelectedRoom(null)
    setFloor(0)
  }

  const goToR26WingB = () => {
    setCityId("arnhem")
    setBuildingId(DEFAULT_BUILDING_ID)
    setWingId(DEFAULT_WING_ID)
    setSelectedRoom(null)
    setFloor(0)
    setView("plan")
  }

  const currentFloor = FLOOR_DATA[floor]
  const sel = currentFloor.kamers.find((k) => k.id === selectedRoom) ?? null
  const selCfg = sel ? (sel.colorOverride ?? ROOM_TYPES[sel.type]) : null
  const floorLegend = Array.from(
    new Set(
      currentFloor.kamers
        .filter((k) => k.type !== "overig" && k.type !== "trap")
        .map((k) => k.type)
    )
  ).map((t) => ROOM_TYPES[t])

  const allListRooms = Object.entries(FLOOR_DATA).flatMap(([fn, fd]) =>
    fd.kamers
      .filter((k) => !k.id.startsWith("_") && k.type !== "overig")
      .map((k) => ({
        ...k,
        verdiepingNaam: fd.naam,
        verdiepingNr: Number(fn),
      }))
  )
  const listTypes = [
    "Alle",
    ...Array.from(new Set(allListRooms.map((r) => ROOM_TYPES[r.type].label))),
  ]
  const filteredList = allListRooms.filter(
    (r) =>
      (typeFilter === "Alle" || ROOM_TYPES[r.type].label === typeFilter) &&
      (r.naam.toLowerCase().includes(filter.toLowerCase()) ||
        r.id.toLowerCase().includes(filter.toLowerCase()))
  )

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-poppins text-xl font-bold text-slate-900">
          Locaties
        </h1>

        <MapPlacePicker
          cityId={cityId}
          buildingId={buildingId}
          wingId={wingId}
          onCityChange={handleCityChange}
          onBuildingSelect={handleBuildingSelect}
          onWingSelect={handleWingSelect}
        />

        {hasFloorPlan && (
          <div className="ml-auto flex w-full gap-1 rounded-xl bg-slate-100 p-1 sm:w-auto">
            {(["plan", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`flex-1 rounded-lg px-4 py-1.5 font-poppins text-xs font-semibold transition-all sm:flex-none ${
                  view === v
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {v === "plan" ? "🗺 3D Plattegrond" : "☰ Lijst"}
              </button>
            ))}
          </div>
        )}
      </div>

      {showCampusOverview && (
        <Card className="flex min-h-[320px] flex-1 flex-col overflow-hidden p-3 md:min-h-[480px] md:p-4">
            <div className="min-h-0 flex-1">
              <Suspense fallback={null}>
                <HanCampus3DMap
                  campus={cityId}
                  renderBuildingAction={(id) =>
                    cityId === "arnhem" && id === DEFAULT_BUILDING_ID ? (
                      <Button
                        type="button"
                        size="sm"
                        className="mt-2 h-7 w-full bg-[#B70035] font-poppins text-xs hover:bg-[#9a002d]"
                        onClick={() => handleBuildingSelect(id)}
                      >
                        Bekijk vleugels <ArrowRight />
                      </Button>
                    ) : null
                  }
                />
              </Suspense>
            </div>
        </Card>
      )}

      {showWingMap && (
        <Card className="flex min-h-[320px] flex-1 flex-col overflow-hidden p-3 md:min-h-[480px] md:p-4">
          <div className="min-h-0 flex-1">
            <Suspense fallback={null}>
              <HanCampus3DMap
                campus="arnhem"
                onSelectWing={handleWingSelect}
                overlay={<R26MapTip onGo={goToR26WingB} />}
              />
            </Suspense>
          </div>
        </Card>
      )}

      {showUnavailable && (
        <Card className="flex flex-1 flex-col items-center justify-center p-10 text-center">
          <Building2 size={32} className="mb-3 text-slate-200" />
          <h3 className="font-poppins text-base font-semibold text-slate-700">
            {wing?.closed
              ? "Deze vleugel is gesloten"
              : "Deze locatie is nog niet beschikbaar"}
          </h3>
          <p className="mt-2 max-w-md text-sm text-slate-500">
            {wing?.closed ? (
              wing.description
            ) : (
              <>
                Plattegronden zijn momenteel alleen beschikbaar voor{" "}
                <span className="font-semibold text-slate-700">
                  Arnhem · R26 · Vleugel B
                </span>
                .
              </>
            )}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {cityId === "arnhem" && buildingId === "r26" && (
              <Button
                type="button"
                variant="outline"
                className="font-poppins"
                onClick={goToWings}
              >
                Terug naar vleugels
              </Button>
            )}
            <Button
              type="button"
              className="font-poppins"
              onClick={goToR26WingB}
            >
              Ga naar R26 · Vleugel B
            </Button>
          </div>
        </Card>
      )}

      {hasFloorPlan && view === "plan" && (
        <div className="flex min-h-0 flex-1">
          <Card className="relative min-h-[280px] flex-1 overflow-hidden p-0 md:min-h-[420px]">
            <TooltipProvider delayDuration={150}>
              <div className="absolute left-3 top-3 z-10 md:left-4 md:top-4">
                <div className="flex flex-col gap-1 rounded-xl bg-white/90 p-1 shadow-sm backdrop-blur">
                  {([3, 2, 1, 0] as const).map((f) => {
                    const info = FLOOR_DATA[f]
                    return (
                      <Tooltip key={f}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => {
                              setFloor(f)
                              setSelectedRoom(null)
                            }}
                            className={pickerButtonClass(floor === f, true)}
                          >
                            {f === 0 ? "BG" : f}
                          </button>
                        </TooltipTrigger>
                        {info && (
                          <TooltipContent side="right" align="center">
                            {info.naam}
                            <span className="mt-0.5 block font-normal text-slate-400">
                              {info.omschrijving}
                            </span>
                          </TooltipContent>
                        )}
                      </Tooltip>
                    )
                  })}
                </div>
              </div>
            </TooltipProvider>

            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center bg-slate-100 font-poppins text-sm text-slate-400">
                  3D plattegrond laden…
                </div>
              }
            >
              <FloorMap3D
                floor={floor}
                selectedRoom={selectedRoom}
                onSelectRoom={setSelectedRoom}
              />
            </Suspense>

            {sel && (
              <div className="absolute inset-x-3 bottom-3 z-10 space-y-3 rounded-xl bg-white/95 p-4 shadow-lg ring-1 ring-slate-900/5 backdrop-blur md:inset-x-auto md:bottom-auto md:right-4 md:top-4 md:w-56">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-poppins text-sm font-bold leading-tight text-slate-900">
                      {sel.naam}
                    </p>
                    <p className="mt-0.5 font-poppins text-[11px] text-slate-400">
                      {ROOM_TYPES[sel.type].label}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRoom(null)}
                    className="shrink-0 text-slate-300 transition-colors hover:text-slate-500"
                  >
                    <XCircle size={16} />
                  </button>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Verdieping</span>
                    <span className="font-poppins font-semibold text-slate-700">
                      {currentFloor.naam}
                    </span>
                  </div>
                  {sel.capaciteit && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Capaciteit</span>
                      <span className="font-poppins font-semibold text-slate-700">
                        {sel.capaciteit} pers.
                      </span>
                    </div>
                  )}
                  {sel.beschikbaar !== undefined && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Status</span>
                      <span
                        className={`font-poppins font-semibold ${
                          sel.beschikbaar ? "text-emerald-600" : "text-red-500"
                        }`}
                      >
                        {sel.beschikbaar ? "Beschikbaar" : "Bezet"}
                      </span>
                    </div>
                  )}
                </div>
                <div
                  className="h-2 w-full rounded-full"
                  style={{
                    background: selCfg!.fill,
                    border: `1px solid ${selCfg!.stroke}`,
                  }}
                />
              </div>
            )}

            <div className="pointer-events-none absolute bottom-4 right-4 z-10 hidden w-48 space-y-1.5 rounded-xl bg-white/90 p-3 shadow-sm ring-1 ring-slate-900/5 backdrop-blur md:block">
              <p className="mb-2 font-poppins text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Legenda
              </p>
              {floorLegend.map((cfg) => (
                <div key={cfg.label} className="flex items-center gap-2">
                  <div
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{
                      background: cfg.fill,
                      border: `1.5px solid ${cfg.stroke}`,
                    }}
                  />
                  <span className="text-[11px] text-slate-600">{cfg.label}</span>
                </div>
              ))}
              {!sel && (
                <div className="mt-1 flex items-center gap-1.5 border-t border-slate-100 pt-1.5">
                  <MapPin size={11} className="shrink-0 text-slate-300" />
                  <span className="font-poppins text-[10px] text-slate-400">
                    Klik op een lokaal voor details
                  </span>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {hasFloorPlan && view === "list" && (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <div className="relative max-w-xs flex-1">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <Input
                type="text"
                placeholder="Zoek lokaalnummer..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {listTypes.map((t) => (
                <Button
                  key={t}
                  size="sm"
                  variant={typeFilter === t ? "default" : "outline"}
                  onClick={() => setTypeFilter(t)}
                  className="font-poppins"
                >
                  {t}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto pr-1 md:grid-cols-2">
            {filteredList.map((loc) => {
              const cfg = loc.colorOverride ?? ROOM_TYPES[loc.type]
              const typeLabel = ROOM_TYPES[loc.type].label
              return (
                <Card
                  key={`${loc.verdiepingNr}-${loc.id}`}
                  className="flex items-center gap-3 p-4"
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-poppins text-sm font-bold"
                    style={{
                      background: cfg.fill,
                      color: cfg.textColor,
                      border: `1.5px solid ${cfg.stroke}`,
                    }}
                  >
                    {loc.id.slice(-2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="truncate font-poppins text-sm font-bold text-slate-900">
                        {loc.naam}
                      </h4>
                      {loc.beschikbaar !== undefined && (
                        <Badge
                          variant="outline"
                          className={`shrink-0 rounded-full px-2 py-0.5 font-poppins text-[10px] font-semibold shadow-none ${
                            loc.beschikbaar
                              ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                              : "border-red-200 bg-red-50 text-red-500"
                          }`}
                        >
                          {loc.beschikbaar ? "Beschikbaar" : "Bezet"}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {typeLabel} · {loc.verdiepingNaam}
                    </p>
                    {loc.capaciteit && (
                      <p className="text-[11px] text-slate-400">
                        Capaciteit: {loc.capaciteit} pers.
                      </p>
                    )}
                  </div>
                </Card>
              )
            })}
            {filteredList.length === 0 && (
              <Card className="col-span-1 flex flex-col items-center justify-center p-10 text-center md:col-span-2">
                <XCircle size={28} className="mb-2 text-slate-200" />
                <p className="font-poppins text-sm font-semibold text-slate-500">
                  Geen locaties gevonden
                </p>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
