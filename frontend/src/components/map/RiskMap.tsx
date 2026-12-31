import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { MapContainer, TileLayer, CircleMarker, Tooltip, Polyline, Rectangle, useMap } from 'react-leaflet'
import clsx from 'clsx'
import {
  Map as MapIcon,
  List,
  ExternalLink,
  Eye,
  Layers,
  X,
  ShieldAlert,
} from 'lucide-react'
import type { LocationRisk } from '@/lib/types'
import { HatchBadge } from '@/components/cc/HatchBadge'
import { ToggleChips, type ToggleChipOption } from '@/components/cc/ToggleChips'
import { MicroLabel } from '@/components/cc/MicroLabel'
import { getRiskMeta } from '@/lib/risk'
import { MOCK_LOCATIONS_SEED } from '@/mocks/seed'
import {
  DIGITAL_TWIN_CELLS,
  DIGITAL_TWIN_RUNOUT_PATHS,
  TWIN_STATS,
  type DigitalTwinCell,
  type TwinCellStatus,
} from '@/lib/digitalTwin'

export interface RiskMapProps {
  locations: LocationRisk[]
  selectedId?: number
  onSelectLocation?: (id: number) => void
  height?: string | number
  showOverlays?: boolean
  className?: string
}

const LAYER_OPTIONS: ToggleChipOption[] = [
  { id: 'imagery', label: 'IMAGERY' },
  { id: 'hillshade', label: 'HILLSHADE' },
  { id: 'twin', label: 'TWIN OVERLAY' },
  { id: '3d', label: '3D GRID' },
]

// Map Controller to smoothly fly to selected location
function MapController({ selectedId }: { selectedId?: number }) {
  const map = useMap()
  React.useEffect(() => {
    if (!selectedId) return
    const loc = MOCK_LOCATIONS_SEED.find((s) => s.id === selectedId)
    if (loc) {
      map.flyTo([loc.lat, loc.lon], 11, { duration: 1.2 })
    }
  }, [selectedId, map])
  return null
}

export const RiskMap: React.FC<RiskMapProps> = ({
  locations,
  selectedId,
  onSelectLocation,
  height = 480,
  showOverlays = true,
  className,
}) => {
  const navigate = useNavigate()
  const [activeLayer, setActiveLayer] = useState<string>('imagery')
  const [twinOverlayActive, setTwinOverlayActive] = useState<boolean>(true)
  const [twinInspectorOpen, setTwinInspectorOpen] = useState<boolean>(false)
  const [cellFilter, setCellFilter] = useState<'all' | TwinCellStatus>('all')
  const [inspectedCell, setInspectedCell] = useState<DigitalTwinCell | null>(null)
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map')

  // Center on Karnataka Western Ghats [13.2, 75.3]
  const mapCenter: [number, number] = [13.2, 75.3]
  const defaultZoom = 8

  // Simulated Road Corridors for Karnataka Ghats
  const roadCorridors = [
    {
      name: 'NH-75 Shiradi Ghat (Sakleshpur ↔ Gundya)',
      coords: [
        [12.9698, 75.7878],
        [12.9234, 75.6812],
        [12.8712, 75.5891],
        [12.8341, 75.4876],
      ] as [number, number][],
      status: 'at_risk',
    },
    {
      name: 'NH-73 Charmadi Ghat (Mudigere ↔ Belthangady)',
      coords: [
        [13.1345, 75.6412],
        [13.0891, 75.5213],
        [13.0412, 75.4312],
        [12.9823, 75.3124],
      ] as [number, number][],
      status: 'blocked',
    },
    {
      name: 'SH-37 Agumbe Ghat (Thirthahalli ↔ Someshwara)',
      coords: [
        [13.5187, 75.2412],
        [13.5042, 75.0934],
        [13.4891, 75.0123],
      ] as [number, number][],
      status: 'open',
    },
  ]

  // Filtered Twin Cells
  const displayedCells = React.useMemo(() => {
    if (cellFilter === 'all') return DIGITAL_TWIN_CELLS
    return DIGITAL_TWIN_CELLS.filter((c) => c.status === cellFilter)
  }, [cellFilter])

  // Basemap URLs: 100% Free, NO API KEY REQUIRED, NO CARTO WATERMARK
  const getTileUrl = () => {
    switch (activeLayer) {
      case 'imagery':
        return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      case 'hillshade':
        return 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}'
      case 'twin':
      case '3d':
      default:
        return 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
    }
  }

  const getAttribution = () => {
    switch (activeLayer) {
      case 'imagery':
        return 'Tiles &copy; Esri &mdash; DigitalGlobe, GeoEye, Earthstar Geographics'
      case 'hillshade':
        return 'Tiles &copy; Esri &mdash; USGS, METI/NASA World Hillshade'
      case 'twin':
      case '3d':
      default:
        return 'Tiles &copy; Esri &mdash; DeLorme, NAVTEQ Dark Canvas'
    }
  }

  const handleLayerChange = (id: string) => {
    setActiveLayer(id)
    if (id === 'twin') {
      setTwinOverlayActive(true)
      setTwinInspectorOpen(true)
    }
  }

  return (
    <div
      className={clsx(
        'relative bg-bg-1 border border-line rounded-[2px] flex flex-col overflow-hidden',
        className
      )}
    >
      {/* Map Control Header Bar */}
      <div className="flex flex-wrap items-center justify-between p-2 bg-bg-1/95 border-b border-line gap-2 z-10 select-none">
        <div className="flex flex-wrap items-center gap-2">
          {/* Main Layer Toggle Chips */}
          <ToggleChips
            options={LAYER_OPTIONS}
            selectedId={activeLayer}
            onChange={handleLayerChange}
            size="xs"
          />

          {/* Twin Cells ON/OFF Toggle */}
          <button
            type="button"
            onClick={() => {
              const nextState = !twinOverlayActive
              setTwinOverlayActive(nextState)
              if (nextState && !twinInspectorOpen) {
                setTwinInspectorOpen(true)
              }
            }}
            className={clsx(
              'font-mono text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-[2px] border transition-all flex items-center gap-1.5 shadow-sm',
              twinOverlayActive
                ? 'bg-lime text-lime-ink border-lime font-bold ring-1 ring-lime/50'
                : 'bg-bg-2 border-line text-ink-3 hover:text-ink hover:bg-bg-3'
            )}
            title="Toggle Landslide Digital Twin Cellular Stability Grid"
          >
            <Eye className="w-3 h-3" />
            <span>TWIN CELLS {twinOverlayActive ? 'ON' : 'OFF'}</span>
          </button>

          {/* Twin Telemetry Drawer Toggle Button */}
          <button
            type="button"
            onClick={() => setTwinInspectorOpen(!twinInspectorOpen)}
            className={clsx(
              'font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-[2px] border transition-colors flex items-center gap-1',
              twinInspectorOpen
                ? 'bg-bg-3 border-amber text-amber font-semibold'
                : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
            )}
            title="Inspect Digital Twin Cellular Telemetry & Statistics"
          >
            <Layers className="w-3 h-3 text-amber" />
            <span>TWIN INSPECTOR</span>
          </button>
        </div>

        {/* View Mode: Map vs List */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-bg-0 border border-line rounded-[2px]">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={clsx(
                'p-1 text-[10.5px] font-mono uppercase rounded-[2px] flex items-center gap-1',
                viewMode === 'map' ? 'bg-bg-3 text-lime font-semibold' : 'text-ink-3 hover:text-ink'
              )}
              title="Tactical Map View"
            >
              <MapIcon className="w-3 h-3" />
              <span>MAP</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={clsx(
                'p-1 text-[10.5px] font-mono uppercase rounded-[2px] flex items-center gap-1',
                viewMode === 'list' ? 'bg-bg-3 text-lime font-semibold' : 'text-ink-3 hover:text-ink'
              )}
              title="Table View"
            >
              <List className="w-3 h-3" />
              <span>LIST</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Map or Table View */}
      {viewMode === 'map' ? (
        <div className="relative w-full" style={{ height }}>
          <MapContainer
            center={mapCenter}
            zoom={defaultZoom}
            scrollWheelZoom={true}
            className="w-full h-full z-0 font-sans"
            style={{ background: '#06110b' }}
          >
            <MapController selectedId={selectedId} />

            <TileLayer
              key={activeLayer}
              attribution={getAttribution()}
              url={getTileUrl()}
              maxZoom={18}
            />

            {/* Simulated Road Corridors */}
            {showOverlays &&
              roadCorridors.map((road, idx) => (
                <Polyline
                  key={`road-${idx}`}
                  positions={road.coords}
                  pathOptions={{
                    color: road.status === 'blocked' ? '#e5484d' : road.status === 'at_risk' ? '#f07a1f' : '#3fb46c',
                    weight: 4,
                    dashArray: road.status === 'at_risk' ? '6, 6' : undefined,
                    opacity: 0.95,
                  }}
                >
                  <Tooltip sticky className="tactical-leaflet-tooltip">
                    <div className="font-mono text-[11px] p-1">
                      <div className="font-bold text-ink">{road.name}</div>
                      <div className={road.status === 'blocked' ? 'text-risk-red font-bold' : road.status === 'at_risk' ? 'text-amber font-semibold' : 'text-lime'}>
                        STATUS: {road.status.toUpperCase()}
                      </div>
                    </div>
                  </Tooltip>
                </Polyline>
              ))}

            {/* DIGITAL TWIN: Debris Runout Corridors */}
            {showOverlays &&
              twinOverlayActive &&
              DIGITAL_TWIN_RUNOUT_PATHS.map((flow) => (
                <Polyline
                  key={flow.id}
                  positions={flow.path}
                  pathOptions={{
                    color: '#f07a1f',
                    weight: 5,
                    dashArray: '8, 8',
                    opacity: 0.85,
                  }}
                >
                  <Tooltip sticky className="tactical-leaflet-tooltip">
                    <div className="p-1 font-mono text-[10.5px]">
                      <div className="text-amber font-bold flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" />
                        <span>D8 MASS RUNOUT FLOW CHUTE</span>
                      </div>
                      <div className="text-ink font-semibold mt-0.5">{flow.name}</div>
                      <div className="text-ink-2 mt-0.5">Corridor: {flow.corridor}</div>
                      <div className="text-risk-red mt-0.5">Threat: {flow.threatenedRoad}</div>
                      <div className="text-lime mt-0.5">
                        Velocity: {flow.velocityMs} m/s · Volume: {flow.volumeM3.toLocaleString()} m³
                      </div>
                    </div>
                  </Tooltip>
                </Polyline>
              ))}

            {/* DIGITAL TWIN: Tactical Cellular Grid Overlays */}
            {showOverlays &&
              twinOverlayActive &&
              displayedCells.map((cell) => {
                const isFailed = cell.status === 'failed'
                const isMarginal = cell.status === 'marginal'
                const isSaturated = cell.status === 'saturated'

                const strokeColor = isFailed ? '#ff4d4f' : isMarginal ? '#ffc53d' : isSaturated ? '#4096ff' : '#fa8c16'
                const fillColor = isFailed ? '#e5484d' : isMarginal ? '#c99a2e' : isSaturated ? '#3a78d8' : '#d9692a'
                const fillOpacity = isFailed ? 0.75 : isMarginal ? 0.65 : 0.55

                return (
                  <Rectangle
                    key={cell.id}
                    bounds={cell.bounds}
                    pathOptions={{
                      color: strokeColor,
                      weight: isFailed ? 1.5 : 1,
                      fillColor,
                      fillOpacity,
                    }}
                    eventHandlers={{
                      click: () => {
                        setInspectedCell(cell)
                        setTwinInspectorOpen(true)
                      },
                    }}
                  >
                    <Tooltip sticky className="tactical-leaflet-tooltip">
                      <div className="p-1.5 font-mono text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-3 border-b border-line pb-1">
                          <span className="font-bold text-ink">CELL {cell.id}</span>
                          <span
                            className={clsx(
                              'px-1.5 py-0.2 rounded-[2px] text-[9.5px] font-bold uppercase',
                              isFailed
                                ? 'bg-risk-red text-white'
                                : isMarginal
                                ? 'bg-amber text-amber-ink'
                                : 'bg-map-saturation text-white'
                            )}
                          >
                            {cell.status.toUpperCase()}
                          </span>
                        </div>
                        <div className="text-[10px] text-ink-3">
                          CORRIDOR: <span className="text-ink">{cell.corridor}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                          <div>
                            SLOPE: <span className="text-lime font-bold">{cell.slopeDeg}°</span>
                          </div>
                          <div>
                            FS: <span className={cell.fs < 1.0 ? 'text-risk-red font-bold' : 'text-amber'}>{cell.fs.toFixed(2)}</span>
                          </div>
                          <div>
                            SAT: <span className="text-ink font-semibold">{(cell.saturationM * 100).toFixed(0)}%</span>
                          </div>
                          <div>
                            PORE U: <span className="text-ink font-semibold">{cell.porePressureKpa} kPa</span>
                          </div>
                        </div>
                        <div className="text-[9.5px] text-amber pt-0.5 border-t border-line/50">
                          {cell.threat}
                        </div>
                        <div className="text-[9px] text-lime font-sans">Click cell to lock into Twin Inspector</div>
                      </div>
                    </Tooltip>
                  </Rectangle>
                )
              })}

            {/* Station Markers */}
            {locations.map((loc) => {
              const seed = MOCK_LOCATIONS_SEED.find((s) => s.id === loc.location_id)
              if (!seed) return null

              const meta = getRiskMeta(loc.level)
              const isSelected = selectedId === loc.location_id
              const isSevere = loc.level === 'Red'
              const radius = Math.max(7, Math.min(15, Math.sqrt((seed.population_5km || 3000) / 40)))

              return (
                <CircleMarker
                  key={loc.location_id}
                  center={[seed.lat, seed.lon]}
                  radius={radius}
                  pathOptions={{
                    color: isSelected ? '#c4f236' : isSevere ? '#e5484d' : meta.colorToken,
                    fillColor: meta.colorToken,
                    fillOpacity: isSevere ? 0.95 : 0.8,
                    weight: isSelected ? 3.5 : 2,
                  }}
                  eventHandlers={{
                    click: () => {
                      if (onSelectLocation) {
                        onSelectLocation(loc.location_id)
                      } else {
                        navigate(`/locations/${loc.location_id}`)
                      }
                    },
                  }}
                >
                  <Tooltip direction="top" offset={[0, -radius]} opacity={0.98} className="tactical-leaflet-tooltip">
                    <div className="p-1 font-mono text-left space-y-1">
                      <div className="flex items-center justify-between gap-3 border-b border-line pb-1">
                        <span className="font-bold text-[12px] text-ink">{loc.name}</span>
                        <HatchBadge level={loc.level} size="sm" />
                      </div>
                      <div className="text-[10px] text-ink-3">
                        DISTRICT: <span className="text-ink">{loc.district}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                        <div>
                          SCORE: <span className="text-lime font-bold">{loc.risk_score}</span>
                        </div>
                        <div>
                          FS: <span className={loc.fs < 1 ? 'text-risk-red font-bold' : 'text-ink'}>{loc.fs.toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="text-[9.5px] text-ink-3 pt-0.5">
                        {loc.rule_fired}
                      </div>
                      <div className="text-[9.5px] text-lime flex items-center gap-1 pt-1">
                        <span>Click to open station dossier</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </div>
                    </div>
                  </Tooltip>
                </CircleMarker>
              )
            })}
          </MapContainer>

          {/* DIGITAL TWIN INSPECTOR DRAWER / OVERLAY PANEL */}
          {twinInspectorOpen && (
            <div className="absolute top-2 right-2 z-[400] w-80 sm:w-96 bg-bg-1/95 border border-line-strong rounded-[3px] shadow-2xl p-3.5 backdrop-blur font-mono text-[11px] space-y-3 pointer-events-auto max-h-[92%] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-lime" />
                  <span className="font-display text-[15px] font-bold uppercase text-ink tracking-wide">
                    DIGITAL TWIN INSPECTOR
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTwinInspectorOpen(false)}
                  className="p-1 text-ink-3 hover:text-ink hover:bg-bg-2 rounded-[2px]"
                  title="Close Inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Cellular Statistics Summary */}
              <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9.5px]">TOTAL SIMULATED CELLS</div>
                  <div className="text-ink font-bold text-[13px] mt-0.5">
                    {TWIN_STATS.totalSimulatedCells.toLocaleString()}
                  </div>
                  <div className="text-[9px] text-ink-3">30m DEM Resolution</div>
                </div>

                <div className="p-2 bg-risk-red-bg/50 border border-risk-red/40 rounded-[2px]">
                  <div className="text-risk-red text-[9.5px] font-bold">FAILED CELLS (FS &lt; 1)</div>
                  <div className="text-risk-red font-bold text-[13px] mt-0.5">
                    {TWIN_STATS.failedCells} Active
                  </div>
                  <div className="text-[9px] text-ink-3">Active slope rupture</div>
                </div>

                <div className="p-2 bg-amber/10 border border-amber/40 rounded-[2px]">
                  <div className="text-amber text-[9.5px] font-bold">MARGINAL CELLS (1.0–1.1)</div>
                  <div className="text-amber font-bold text-[13px] mt-0.5">
                    {TWIN_STATS.marginalCells} Warning
                  </div>
                  <div className="text-[9px] text-ink-3">Tension cracks forming</div>
                </div>

                <div className="p-2 bg-map-saturation/15 border border-map-saturation/40 rounded-[2px]">
                  <div className="text-map-saturation text-[9.5px] font-bold">SATURATION CELLS</div>
                  <div className="text-map-saturation font-bold text-[13px] mt-0.5">
                    {TWIN_STATS.saturatedCells} Cells
                  </div>
                  <div className="text-[9px] text-ink-3">m &gt; 88% pore pressure</div>
                </div>
              </div>

              {/* Cell Filtering Chips */}
              <div className="space-y-1.5 pt-1">
                <MicroLabel variant="muted">FILTER CELLULAR OVERLAYS</MicroLabel>
                <div className="flex flex-wrap gap-1 text-[10px]">
                  {(['all', 'failed', 'marginal', 'saturated', 'runout'] as const).map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setCellFilter(filter)}
                      className={clsx(
                        'px-2 py-0.5 rounded-[2px] border uppercase transition-colors',
                        cellFilter === filter
                          ? 'bg-lime text-lime-ink border-lime font-bold'
                          : 'bg-bg-2 border-line text-ink-3 hover:text-ink hover:bg-bg-3'
                      )}
                    >
                      {filter}
                    </button>
                  ))}
                </div>
              </div>

              {/* Inspected Cell Details */}
              {inspectedCell ? (
                <div className="p-2.5 bg-bg-2 border border-lime/40 rounded-[2px] space-y-1.5">
                  <div className="flex items-center justify-between text-lime font-bold">
                    <span>CELL {inspectedCell.id}</span>
                    <span className="uppercase text-[9.5px] px-1 bg-lime/20 rounded-[2px]">
                      {inspectedCell.status}
                    </span>
                  </div>
                  <div className="text-[10px] text-ink-2">Corridor: {inspectedCell.corridor}</div>
                  <div className="grid grid-cols-2 gap-1 text-[10.5px] pt-1">
                    <div>
                      Slope: <span className="text-ink font-bold">{inspectedCell.slopeDeg}°</span>
                    </div>
                    <div>
                      FS: <span className={inspectedCell.fs < 1 ? 'text-risk-red font-bold' : 'text-amber'}>{inspectedCell.fs.toFixed(2)}</span>
                    </div>
                    <div>
                      Saturation: <span className="text-ink font-semibold">{(inspectedCell.saturationM * 100).toFixed(0)}%</span>
                    </div>
                    <div>
                      Pore Pressure: <span className="text-ink font-semibold">{inspectedCell.porePressureKpa} kPa</span>
                    </div>
                  </div>
                  <p className="text-[9.5px] text-ink-3 italic pt-0.5 border-t border-line/40">
                    {inspectedCell.threat}
                  </p>
                </div>
              ) : (
                <div className="p-2 bg-bg-2/50 border border-line rounded-[2px] text-ink-3 text-[10px] text-center">
                  Click any colored grid cell on the map to inspect localized pore pressure, slope angle, and runout threat.
                </div>
              )}

              {/* Model Assumptions & Footnote */}
              <div className="pt-1 border-t border-line text-[9.5px] text-ink-3 space-y-1">
                <div>ENGINE: Infinite-slope equilibrium with D8 runoff accumulation.</div>
                <div className="text-amber">CLIENT-SIDE ESTIMATE — NOT A VALIDATED HAZARD ASSESSMENT</div>
              </div>
            </div>
          )}

          {/* Tactical Map Legend Overlay (Bottom Left) - Sleek & Compact */}
          <div className="absolute bottom-2 left-2 z-[400] bg-bg-1/90 border border-line/70 rounded-[3px] px-3 py-2 backdrop-blur-md font-mono text-[10px] space-y-1.5 select-none pointer-events-auto shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <MicroLabel variant="muted">DIGITAL TWIN LEGEND</MicroLabel>
              <span className="text-[9px] font-bold text-lime uppercase tracking-wider">
                {twinOverlayActive ? '● TWIN ACTIVE' : '○ BASEMAP'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-ink-2">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[1px] bg-map-saturation inline-block" />
                <span>Saturation</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[1px] bg-map-marginal inline-block" />
                <span>Marginal</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[1px] bg-map-failed inline-block" />
                <span>Failed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[1px] bg-map-runout inline-block" />
                <span>Runout</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 border-t-2 border-dashed border-amber inline-block" />
                <span>At risk</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-risk-red inline-block" />
                <span>Blocked</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Alternative Table List View */
        <div className="overflow-x-auto p-2" style={{ maxHeight: height }}>
          <table className="w-full text-left font-mono text-[11.5px] border-collapse">
            <thead>
              <tr className="bg-bg-2 border-b border-line text-ink-3">
                <th className="p-2">#</th>
                <th className="p-2">LOCATION</th>
                <th className="p-2">DISTRICT</th>
                <th className="p-2">LEVEL</th>
                <th className="p-2 text-right">SCORE</th>
                <th className="p-2 text-right">FS</th>
                <th className="p-2 text-right">3D RAIN</th>
                <th className="p-2 text-right">DEEP SM</th>
                <th className="p-2 text-center">ACTION</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((loc, idx) => (
                <tr
                  key={loc.location_id}
                  className={clsx(
                    'border-b border-line/60 hover:bg-bg-2/50 transition-colors',
                    loc.level === 'Red' && 'bg-risk-red-bg/40'
                  )}
                >
                  <td className="p-2 text-ink-3">{idx + 1}</td>
                  <td className="p-2 font-bold text-ink">{loc.name}</td>
                  <td className="p-2 text-ink-2">{loc.district}</td>
                  <td className="p-2">
                    <HatchBadge level={loc.level} size="sm" />
                  </td>
                  <td className="p-2 text-right font-bold text-lime">{loc.risk_score}</td>
                  <td className={clsx('p-2 text-right font-semibold', loc.fs < 1 ? 'text-risk-red' : 'text-ink')}>
                    {loc.fs.toFixed(2)}
                  </td>
                  <td className="p-2 text-right text-ink-2">{loc.features?.rain_3d_mm ?? '—'} mm</td>
                  <td className="p-2 text-right text-ink-2">{loc.features?.sm_deep_pct ?? '—'} %</td>
                  <td className="p-2 text-center">
                    <Link
                      to={`/locations/${loc.location_id}`}
                      className="px-2 py-0.5 bg-bg-2 border border-line text-lime hover:bg-bg-3 rounded-[2px] inline-flex items-center gap-1"
                    >
                      <span>VIEW</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Mandatory Map Screening-Level Strap */}
      <div className="py-1 px-3 bg-bg-0 border-t border-line font-mono text-[10px] text-amber flex items-center justify-between uppercase tracking-wider">
        <span>SCREENING-LEVEL SIMULATION — NOT A VALIDATED HAZARD ASSESSMENT</span>
        <span className="text-ink-3 hidden sm:inline">COORDINATES WGS84 · KARNATAKA WESTERN GHATS</span>
      </div>
    </div>
  )
}
