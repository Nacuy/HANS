import type { ReactNode } from "react"
import type { CampusHotspot } from "@/data/campusLocations"

type HotspotStatus = {
  available: boolean
  closed?: boolean
  label: string
  subtitle?: string
}

type CampusMapProps = {
  /** Optional photo underlay. Prefer omitting it and drawing shapes yourself. */
  imageSrc?: string
  viewBox: string
  imageWidth?: number
  imageHeight?: number
  ariaLabel: string
  title: string
  subtitle: string
  hotspots: CampusHotspot[]
  selectedId: string | null
  getStatus: (id: string) => HotspotStatus | null
  onSelect: (id: string) => void
  /** Extra SVG drawn under the clickable hotspots (roads, labels, etc.). */
  underlay?: ReactNode
  /** Extra SVG drawn above hotspots (wing letters, annotations). */
  overlay?: ReactNode
  /** Hide hotspot text when labels are drawn elsewhere. */
  hideLabels?: boolean
}

export default function CampusMap({
  imageSrc,
  viewBox,
  imageWidth,
  imageHeight,
  ariaLabel,
  title,
  subtitle,
  hotspots,
  selectedId,
  getStatus,
  onSelect,
  underlay,
  overlay,
  hideLabels = false,
}: CampusMapProps) {
  const selected = selectedId ? getStatus(selectedId) : null
  const photoMode = Boolean(imageSrc)

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <p className="font-poppins text-sm font-semibold text-slate-800">
            {title}
          </p>
          <p className="font-poppins text-xs text-slate-500">{subtitle}</p>
        </div>
        {selected && (
          <div className="rounded-lg bg-white/90 px-3 py-1.5 text-right shadow-sm ring-1 ring-slate-900/5">
            <p className="font-poppins text-sm font-bold text-slate-900">
              {selected.label}
            </p>
            <p className="font-poppins text-[11px] text-slate-500">
              {selected.closed
                ? "Gesloten / closed"
                : selected.available
                  ? (selected.subtitle ?? "Beschikbaar")
                  : "Nog niet beschikbaar"}
            </p>
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-[#E5E1E0] ring-1 ring-slate-200">
        <svg
          viewBox={viewBox}
          className="h-full w-full"
          role="img"
          aria-label={ariaLabel}
        >
          {imageSrc && imageWidth && imageHeight && (
            <image
              href={imageSrc}
              width={imageWidth}
              height={imageHeight}
              preserveAspectRatio="xMidYMid meet"
            />
          )}

          {underlay}

          {hotspots.map((spot) => {
            const status = getStatus(spot.id)
            if (!status) return null

            const isSelected = selectedId === spot.id
            const { available, closed } = status

            let fill: string
            let stroke: string
            let strokeWidth: number
            let labelFill: string

            if (photoMode) {
              fill = isSelected
                ? available
                  ? "rgba(183, 0, 53, 0.32)"
                  : closed
                    ? "rgba(183, 0, 53, 0.2)"
                    : "rgba(100, 116, 139, 0.3)"
                : "rgba(15, 23, 42, 0)"
              stroke = isSelected
                ? available
                  ? "#B70035"
                  : "#64748B"
                : "transparent"
              strokeWidth = isSelected ? 3 : 0
              labelFill = isSelected ? "#7F0026" : "#334155"
            } else {
              /* Official site-plan look: charcoal footprints, white labels. */
              fill = available ? "#6E6E6E" : closed ? "#A88890" : "#8E8E8E"
              stroke = "#5A5A5A"
              strokeWidth = 1.25
              labelFill = "#F8FAFC"

              if (isSelected) {
                fill = available ? "#B70035" : closed ? "#9F1239" : "#64748B"
                stroke = available ? "#7F0026" : "#475569"
                strokeWidth = 2.5
              }
            }

            const d = spot.hole ? `${spot.path} ${spot.hole}` : spot.path

            return (
              <g key={spot.id}>
                <path
                  d={d}
                  fillRule={spot.hole ? "evenodd" : "nonzero"}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  className="cursor-pointer"
                  onClick={() => onSelect(spot.id)}
                  tabIndex={0}
                  role="button"
                  aria-label={`${status.label}${
                    available
                      ? ""
                      : closed
                        ? ", gesloten"
                        : ", nog niet beschikbaar"
                  }`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      onSelect(spot.id)
                    }
                  }}
                />
                {!hideLabels && spot.labelAt && (
                  <text
                    x={spot.labelAt.x}
                    y={spot.labelAt.y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="pointer-events-none select-none"
                    style={{
                      fontFamily: "Poppins, system-ui, sans-serif",
                      fontSize: photoMode ? 18 : 16,
                      fontWeight: 700,
                      fill: labelFill,
                    }}
                  >
                    {spot.labelAt.text}
                  </text>
                )}
              </g>
            )
          })}

          {overlay}
        </svg>
      </div>
    </div>
  )
}
