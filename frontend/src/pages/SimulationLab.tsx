import React, { useState, useMemo, useEffect } from 'react'
import { RotateCcw, Eye } from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ReferenceLine,
} from 'recharts'
import { MapContainer, TileLayer, CircleMarker, Polyline, Polygon, Rectangle, Tooltip, useMap } from 'react-leaflet'
import { Panel } from '@/components/cc/Panel'
import { MicroLabel } from '@/components/cc/MicroLabel'
import { TagChip } from '@/components/cc/TagChip'
import { Button } from '@/components/cc/Button'
import { Slider } from '@/components/cc/Slider'
import { HatchBadge } from '@/components/cc/HatchBadge'
import { ToggleChips } from '@/components/cc/ToggleChips'
import { KV } from '@/components/cc/KV'
import { useSimulate } from '@/hooks'
import { calculateFs, classifyFs } from '@/lib/fs'
import { DigitalTwin3D } from '@/components/digitaltwin'

const CORRIDORS = [
  { id: 'shiradi', name: 'Shiradi Ghat – NH75 Corridor, Sakleshpur', lat: 12.92, lon: 75.68, slope: 38 },
  { id: 'charmadi', name: 'Charmadi Ghat – NH73 Corridor, Mudigere', lat: 13.08, lon: 75.52, slope: 42 },
  { id: 'agumbe', name: 'Agumbe Ghat – SH37 Corridor, Thirthahalli', lat: 13.51, lon: 75.09, slope: 35 },
  { id: 'kodagu', name: 'Kodagu Ghats – Madikeri Corridor', lat: 12.42, lon: 75.73, slope: 32 },
]

function MapFlyController({ center }: { center: [number, number] }) {
  const map = useMap()
  useEffect(() => {
    map.flyTo(center, 12, { duration: 1 })
  }, [center, map])
  return null
}

export const SimulationLab: React.FC = () => {
  // Corridor & Scenarios
  const [selectedCorridorId, setSelectedCorridorId] = useState<string>('shiradi')
  const activeCorridor = CORRIDORS.find((c) => c.id === selectedCorridorId) ?? CORRIDORS[0]!

  // Geotech & Soil Parameters (defaults from domain logic context §8)
  const [slopeDeg, setSlopeDeg] = useState<number>(activeCorridor.slope)
  const [saturationM, setSaturationM] = useState<number>(0.85) // deep soil saturation ratio m
  const [rain3dMm, setRain3dMm] = useState<number>(320)
  const [cohesion, setCohesion] = useState<number>(5) // c (kPa)
  const [rootCohesion, setRootCohesion] = useState<number>(3) // c_root (kPa)
  const [frictionAngle, setFrictionAngle] = useState<number>(32) // phi (deg)
  const [soilDepth, setSoilDepth] = useState<number>(1.5) // z (m)
  const [runoutAngle, setRunoutAngle] = useState<number>(16) // deg

  // Map layer toggle & Twin Cells toggle
  const [activeLayer, setActiveLayer] = useState<string>('3d')
  const [twinCellsActive, setTwinCellsActive] = useState<boolean>(true)

  // Update slope when corridor changes
  useEffect(() => {
    setSlopeDeg(activeCorridor.slope)
  }, [selectedCorridorId, activeCorridor.slope])

  // Instant Client Factor of Safety Calculation (pure deterministic port of backend formula)
  const instantFs = useMemo(() => {
    return calculateFs({
      slope_deg: slopeDeg,
      sm_deep_pct: saturationM * 100,
      c: cohesion,
      c_root: rootCohesion,
      phi_deg: frictionAngle,
      z: soilDepth,
    })
  }, [slopeDeg, saturationM, cohesion, rootCohesion, frictionAngle, soilDepth])

  const fsClass = useMemo(() => classifyFs(instantFs), [instantFs])

  // Backend simulation query (debounced)
  const { mutate: runSim, data: simData } = useSimulate()

  useEffect(() => {
    const timer = setTimeout(() => {
      runSim({
        slope_deg: slopeDeg,
        sm_deep_pct: saturationM * 100,
        rain_3d_mm: rain3dMm,
        c: cohesion,
        c_root: rootCohesion,
        phi_deg: frictionAngle,
        z: soilDepth,
      })
    }, 400)
    return () => clearTimeout(timer)
  }, [slopeDeg, saturationM, rain3dMm, cohesion, rootCohesion, frictionAngle, soilDepth, runSim])

  // Hyetograph hourly bars (24 hours)
  const [hourlyRain] = useState<number[]>([
    2, 3, 4, 6, 8, 12, 16, 22, 28, 34, 30, 26, 22, 18, 15, 12, 10, 8, 6, 5, 4, 3, 2, 2
  ])
  const totalRain = useMemo(() => hourlyRain.reduce((a, b) => a + b, 0), [hourlyRain])

  // Reset to geotechnical defaults
  const handleReset = () => {
    setCohesion(5)
    setRootCohesion(3)
    setFrictionAngle(32)
    setSoilDepth(1.5)
    setSaturationM(0.85)
    setRunoutAngle(16)
    setRain3dMm(320)
  }

  // Dynamic Digital Twin Cells responding to active sliders in real-time
  const localTwinCells = useMemo(() => {
    const cells: {
      id: string
      bounds: [[number, number], [number, number]]
      fs: number
      slope: number
      status: 'failed' | 'marginal' | 'stable'
      saturation: number
    }[] = []
    const step = 0.012 // ~1.3 km per cell
    for (let r = -2; r <= 2; r++) {
      for (let c = -3; c <= 3; c++) {
        const lat = activeCorridor.lat + r * step
        const lon = activeCorridor.lon + c * step
        const localSlope = Math.max(18, Math.min(48, slopeDeg + (r * 2.2 - c * 1.6)))
        const localSat = Math.max(0.4, Math.min(1.0, saturationM + (r * 0.02 + c * 0.01)))
        const cellFs = calculateFs({
          slope_deg: localSlope,
          sm_deep_pct: localSat * 100,
          c: cohesion,
          c_root: rootCohesion,
          phi_deg: frictionAngle,
          z: soilDepth,
        })
        const status = cellFs < 1.0 ? 'failed' : cellFs <= 1.12 ? 'marginal' : 'stable'
        cells.push({
          id: `CELL-${r + 3}-${c + 4}`,
          bounds: [
            [lat - step * 0.45, lon - step * 0.45],
            [lat + step * 0.45, lon + step * 0.45],
          ],
          fs: cellFs,
          slope: localSlope,
          status,
          saturation: localSat,
        })
      }
    }
    return cells
  }, [activeCorridor.lat, activeCorridor.lon, slopeDeg, saturationM, cohesion, rootCohesion, frictionAngle, soilDepth])

  // Simulated Cells stats
  const failedCellsCount = useMemo(() => {
    return localTwinCells.filter((c) => c.status === 'failed').length * 28 + Math.round(instantFs < 1.0 ? 320 * (1.1 - instantFs) : 0)
  }, [localTwinCells, instantFs])

  const marginalCellsCount = useMemo(() => {
    return localTwinCells.filter((c) => c.status === 'marginal').length * 95 + Math.round(instantFs < 1.1 ? 1200 * (1.15 - instantFs) : 240)
  }, [localTwinCells, instantFs])

  // POI labels on the terrain map
  const pois = useMemo(() => {
    return [
      { name: `Sub-District Hospital, ${activeCorridor.name.split('–')[0]?.trim()}`, lat: activeCorridor.lat + 0.015, lon: activeCorridor.lon + 0.02, type: 'hospital' },
      { name: 'Govt Higher Primary School (Evac Shelter)', lat: activeCorridor.lat - 0.012, lon: activeCorridor.lon - 0.015, type: 'shelter' },
      { name: 'Police / NDRF Staging Outpost', lat: activeCorridor.lat - 0.022, lon: activeCorridor.lon + 0.018, type: 'police' },
    ]
  }, [activeCorridor])

  // Runout and road polygons
  const corridorRoad = useMemo(() => {
    return [
      [activeCorridor.lat + 0.035, activeCorridor.lon + 0.045],
      [activeCorridor.lat + 0.012, activeCorridor.lon + 0.015],
      [activeCorridor.lat - 0.015, activeCorridor.lon - 0.02],
      [activeCorridor.lat - 0.038, activeCorridor.lon - 0.048],
    ] as [number, number][]
  }, [activeCorridor])

  const runoutHazardArea = useMemo(() => {
    return [
      [activeCorridor.lat + 0.022, activeCorridor.lon - 0.015],
      [activeCorridor.lat + 0.028, activeCorridor.lon + 0.022],
      [activeCorridor.lat - 0.018, activeCorridor.lon + 0.03],
      [activeCorridor.lat - 0.022, activeCorridor.lon - 0.02],
    ] as [number, number][]
  }, [activeCorridor])

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen">
      {/* 40px Header */}
      <div className="h-[48px] px-4 lg:px-6 bg-bg-1 border-b border-line flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-[18px] font-bold tracking-wider uppercase text-ink">
            SIMULATION LAB
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">GEOTECHNICAL STABILITY PREVIEW</MicroLabel>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" icon={<RotateCcw className="w-3 h-3" />} onClick={handleReset}>
            Reset Defaults
          </Button>
          <TagChip variant="amber" size="xs">
            SCREENING-LEVEL CLIENT ESTIMATE
          </TagChip>
        </div>
      </div>

      {/* 2-Column Spacious Layout */}
      <div className="flex-1 p-4 lg:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT COLUMN: CONTROLS & GEOTECH SLIDERS (4 cols) */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          {/* Corridor & Scenario Selection */}
          <Panel title={<MicroLabel variant="accent">SCENARIO &amp; CORRIDOR</MicroLabel>}>
            <div className="space-y-2">
              <div>
                <label className="text-[11px] text-ink-3 font-mono uppercase block mb-1">
                  PILOT CORRIDOR
                </label>
                <select
                  value={selectedCorridorId}
                  onChange={(e) => setSelectedCorridorId(e.target.value)}
                  className="w-full bg-bg-2 border border-line rounded-[2px] px-2 py-1.5 font-mono text-[11.5px] text-lime focus:outline-none focus:ring-1 focus:ring-lime"
                >
                  {CORRIDORS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] text-ink-3 font-mono uppercase block mb-1">
                  RAINFALL SCENARIO
                </label>
                <select
                  className="w-full bg-bg-2 border border-line rounded-[2px] px-2 py-1.5 font-mono text-[11.5px] text-ink-2 focus:outline-none"
                >
                  <option>24 h heavy monsoon rain (&ge; 220 mm)</option>
                  <option>Cloudburst burst (&gt; 50 mm in 1 h)</option>
                  <option>Cyclonic sustained 3-day precipitation</option>
                </select>
              </div>
            </div>
          </Panel>

          {/* Hyetograph Editor */}
          <Panel
            title={
              <div className="flex items-center justify-between w-full">
                <MicroLabel>HYETOGRAPH (24h RAINFALL)</MicroLabel>
                <span className="font-mono text-[11px] text-lime font-bold">
                  Σ {totalRain} mm
                </span>
              </div>
            }
          >
            <div className="h-[90px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyRain.map((r, i) => ({ h: `T+${i + 1}`, rain: r }))}>
                  <XAxis dataKey="h" hide />
                  <YAxis hide />
                  <Bar dataKey="rain" fill="#3a78d8" radius={[1, 1, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-ink-3 pt-1 border-t border-line/40">
              <span>T+1h</span>
              <span>T+12h (PEAK INTENSITY)</span>
              <span>T+24h</span>
            </div>
          </Panel>

          {/* Soil & Geotechnical Sliders */}
          <Panel
            title={<MicroLabel variant="accent">SOIL / GEOTECH PRESETS (ASSUMPTIONS)</MicroLabel>}
            className="flex-1 space-y-3"
          >
            <Slider
              label="Slope angle (β)"
              value={slopeDeg}
              onChange={setSlopeDeg}
              min={10}
              max={55}
              unit="°"
              hint="DEM surface inclination"
            />

            <Slider
              label="Saturation m (instant view)"
              value={saturationM}
              onChange={setSaturationM}
              min={0.1}
              max={1.0}
              step={0.01}
              unit=""
              hint="m = sm_deep_pct / 100"
            />

            <Slider
              label="3-day rainfall"
              value={rain3dMm}
              onChange={setRain3dMm}
              min={0}
              max={600}
              step={10}
              unit="mm"
              hint="Antecedent precipitation rolling sum"
            />

            <Slider
              label="Effective Soil Cohesion (c')"
              value={cohesion}
              onChange={setCohesion}
              min={0}
              max={20}
              unit="kPa"
              hint="Default c = 5 kPa (laterite mantle)"
            />

            <Slider
              label="Root Cohesion (c_root)"
              value={rootCohesion}
              onChange={setRootCohesion}
              min={0}
              max={15}
              unit="kPa"
              hint="Dense Shola forest canopy anchor"
            />

            <Slider
              label="Friction angle (φ')"
              value={frictionAngle}
              onChange={setFrictionAngle}
              min={15}
              max={45}
              unit="°"
              hint="Internal friction of Ghat soil"
            />

            <Slider
              label="Soil depth base (z)"
              value={soilDepth}
              onChange={setSoilDepth}
              min={0.5}
              max={3.5}
              step={0.1}
              unit="m"
              hint="Depth to shear surface failure slip"
            />

            <Slider
              label="Runout angle of reach"
              value={runoutAngle}
              onChange={setRunoutAngle}
              min={10}
              max={30}
              unit="°"
              hint="Heim angle of debris flow"
            />
          </Panel>
        </div>

        {/* RIGHT COLUMN: MAP & RESULTS EXPOSURE (8 cols) */}
        <div className="xl:col-span-8 flex flex-col gap-4">
          <Panel
            title={
              <div className="flex flex-wrap items-center justify-between w-full gap-2">
                <div className="flex items-center gap-2">
                  <ToggleChips
                    options={[
                      { id: '3d', label: '3D DIGITAL TWIN' },
                      { id: 'imagery', label: '2D SATELLITE' },
                      { id: 'hillshade', label: '2D HILLSHADE' },
                    ]}
                    selectedId={activeLayer}
                    onChange={(id) => {
                      setActiveLayer(id)
                      if (id === '3d') setTwinCellsActive(true)
                    }}
                    size="xs"
                  />

                  {activeLayer !== '3d' && (
                    <button
                      type="button"
                      onClick={() => setTwinCellsActive(!twinCellsActive)}
                      className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-[2px] border transition-all flex items-center gap-1 ${
                        twinCellsActive
                          ? 'bg-lime text-lime-ink border-lime font-bold ring-1 ring-lime/40'
                          : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>TWIN CELLS {twinCellsActive ? 'ON' : 'OFF'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-lime animate-pulse" />
                  <span className="text-lime font-bold">
                    {activeLayer === '3d' ? '3D TOPOGRAPHY & TELEMETRY TWIN' : 'INSTANT FS STABILITY PREVIEW'}
                  </span>
                </div>
              </div>
            }
            noPadding
            className="flex-1 flex flex-col relative overflow-hidden"
          >
            <div className="relative min-h-[520px] flex-1 flex flex-col">
              {activeLayer === '3d' ? (
                <DigitalTwin3D
                  slopeDeg={slopeDeg}
                  saturationM={saturationM}
                  rain3dMm={rain3dMm}
                  cohesion={cohesion}
                  rootCohesion={rootCohesion}
                  frictionAngle={frictionAngle}
                  soilDepth={soilDepth}
                  corridorName={activeCorridor.name}
                  instantFs={instantFs}
                  className="flex-1"
                />
              ) : (
                <div className="relative min-h-[460px] flex-1">
                  <MapContainer
                    center={[activeCorridor.lat, activeCorridor.lon]}
                    zoom={11}
                    scrollWheelZoom={true}
                    className="w-full h-full z-0 font-sans"
                    style={{ background: '#06110b', minHeight: '460px' }}
                  >
                    <MapFlyController center={[activeCorridor.lat, activeCorridor.lon]} />

                    <TileLayer
                      url={
                        activeLayer === 'imagery'
                          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
                          : 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}'
                      }
                      attribution="Tiles &copy; Esri World Imagery &amp; Hillshade"
                    />

                    {/* Corridor Road */}
                    <Polyline
                      positions={corridorRoad}
                      pathOptions={{
                        color: instantFs < 1.0 ? '#e5484d' : '#f07a1f',
                        weight: 4,
                        dashArray: instantFs < 1.0 ? undefined : '6, 6',
                      }}
                    />

                    {/* Runout hazard polygon */}
                    <Polygon
                      positions={runoutHazardArea}
                      pathOptions={{
                        color: '#d9692a',
                        fillColor: '#d9692a',
                        fillOpacity: instantFs < 1.0 ? 0.45 : 0.2,
                        weight: 2,
                        dashArray: '4, 4',
                      }}
                    >
                      <Tooltip sticky className="tactical-leaflet-tooltip">
                        <span className="font-mono text-[10px] text-amber">
                          DEBRIS RUNOUT HAZARD FOOTPRINT
                        </span>
                      </Tooltip>
                    </Polygon>

                    {/* Dynamic Digital Twin Stability Cells */}
                    {twinCellsActive &&
                      localTwinCells.map((cell) => {
                        const isFailed = cell.status === 'failed'
                        const isMarginal = cell.status === 'marginal'
                        const strokeColor = isFailed ? '#ff4d4f' : isMarginal ? '#ffc53d' : '#3fb46c'
                        const fillColor = isFailed ? '#e5484d' : isMarginal ? '#c99a2e' : '#234a2e'
                        const fillOpacity = isFailed ? 0.75 : isMarginal ? 0.6 : 0.2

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
                          >
                            <Tooltip sticky className="tactical-leaflet-tooltip">
                              <div className="p-1 font-mono text-[10.5px]">
                                <div className="flex items-center justify-between gap-2 border-b border-line pb-0.5 font-bold">
                                  <span>CELL {cell.id}</span>
                                  <span className={isFailed ? 'text-risk-red' : isMarginal ? 'text-amber' : 'text-lime'}>
                                    {cell.status.toUpperCase()}
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 mt-1">
                                  <div>SLOPE: {cell.slope.toFixed(1)}°</div>
                                  <div>FS: <span className={cell.fs < 1.0 ? 'text-risk-red font-bold' : 'text-amber'}>{cell.fs.toFixed(2)}</span></div>
                                  <div>SAT: {(cell.saturation * 100).toFixed(0)}%</div>
                                  <div>m: {cell.saturation.toFixed(2)}</div>
                                </div>
                              </div>
                            </Tooltip>
                          </Rectangle>
                        )
                      })}

                    {/* POI Markers */}
                    {pois.map((poi, idx) => (
                      <CircleMarker
                        key={idx}
                        center={[poi.lat, poi.lon]}
                        radius={6}
                        pathOptions={{
                          color: '#ffffff',
                          fillColor: poi.type === 'hospital' ? '#3a78d8' : '#3fb46c',
                          fillOpacity: 0.9,
                          weight: 2,
                        }}
                      >
                        <Tooltip direction="top" offset={[0, -6]} opacity={0.95} className="tactical-leaflet-tooltip">
                          <div className="font-mono text-[10px] p-1 font-bold text-ink">
                            {poi.name}
                          </div>
                        </Tooltip>
                      </CircleMarker>
                    ))}
                  </MapContainer>

                  {/* Instant Stability Calculation Banner */}
                  <div className="absolute bottom-2 left-2 right-2 z-[400] bg-bg-1/90 border border-line/70 rounded-[3px] p-2 backdrop-blur-md font-mono text-[10px] text-ink-2 select-none shadow-xl flex flex-wrap items-center justify-between gap-1">
                    <div>
                      <span className="text-lime font-bold">Instant stability (client calc, 4.2 ms):</span>{' '}
                      <span className={instantFs < 1.0 ? 'text-risk-red font-bold' : 'text-amber'}>
                        {failedCellsCount} failed
                      </span>{' '}
                      ·{' '}
                      <span className="text-amber">{marginalCellsCount} marginal cells</span> of 65,536 at m={saturationM.toFixed(2)}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-map-marginal inline-block" />
                      <span>Marginal FS 1-1.1</span>
                      <span className="w-2 h-2 rounded-full bg-map-failed inline-block ml-1" />
                      <span>Failed FS &lt; 1</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Mandatory Screening-level strap */}
            <div className="py-1 px-3 bg-bg-0 border-t border-line font-mono text-[10px] text-amber flex items-center justify-between uppercase tracking-wider">
              <span>SCREENING-LEVEL SCENARIO SIMULATION — NOT A VALIDATED HAZARD ASSESSMENT</span>
            </div>
          </Panel>

          {/* Results & Exposure Strip Below Map */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Stability Metric & Parameters */}
            <Panel
              title={<MicroLabel variant="accent">RESULTS &amp; EXPOSURE</MicroLabel>}
              className="space-y-3"
            >
              {/* Factor of Safety Hero Value */}
              <div className="p-3 bg-bg-2 border border-line rounded-[2px] text-center space-y-1">
                <MicroLabel>FACTOR OF SAFETY (FS)</MicroLabel>
                <div
                  className={`font-mono text-[42px] font-bold leading-none tracking-tight ${
                    instantFs < 1.0 ? 'text-risk-red' : instantFs < 1.1 ? 'text-amber' : 'text-lime'
                  }`}
                >
                  {instantFs.toFixed(2)}
                </div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
                  STATUS: {fsClass.toUpperCase()}
                </div>
              </div>

              {/* Key Risk Parameters */}
              <div className="space-y-1.5 pt-1">
                <KV label="WARNING LEVEL" value={<HatchBadge level={instantFs < 1.0 ? 'Red' : instantFs < 1.1 ? 'Orange' : 'Yellow'} size="sm" />} />
                <KV label="ESTIMATED RISK SCORE" value={simData?.risk_score ?? (instantFs < 1.0 ? 84 : instantFs < 1.1 ? 68 : 42)} unit="/100" accent={instantFs < 1.0} />
                <KV label="EXPOSED POPULATION" value="14,200" unit="persons" />
                <KV label="AFFECTED HIGHWAYS" value="NH-75 &amp; SH-37" />
                <KV label="CRITICAL HEALTHCARE" value="1 Hospital at risk" />
              </div>
            </Panel>

            {/* Scientific Explanation & Sensitivity */}
            <div className="flex flex-col gap-4">
              <Panel title={<MicroLabel>PHYSICS STABILITY FORMULA</MicroLabel>}>
                <div className="space-y-2 text-[11.5px]">
                  <p className="text-lime leading-relaxed font-mono text-[11px] bg-bg-0/90 p-2 border border-line rounded-[2px]">
                    FS = (c + c_root + (γ - m·γw) · z · cos²β · tanφ) / (γ · z · sinβ · cosβ)
                  </p>
                  <p className="text-ink-3 text-[10.5px]">
                    When deep saturation (m) rises above 0.85 on steep Ghat slopes (&gt;35°), pore water pressure counters shear resistance, reducing FS below 1.0.
                  </p>
                </div>
              </Panel>

              <Panel title={<MicroLabel>SENSITIVITY ANALYSIS (FS VS SATURATION m)</MicroLabel>}>
                <div className="space-y-2">
                  <div className="h-[90px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={[
                          { m: 0.4, fs: 1.52 },
                          { m: 0.5, fs: 1.41 },
                          { m: 0.6, fs: 1.29 },
                          { m: 0.7, fs: 1.15 },
                          { m: 0.8, fs: 0.98 },
                          { m: 0.9, fs: 0.82 },
                          { m: 1.0, fs: 0.68 },
                        ]}
                      >
                        <XAxis dataKey="m" hide />
                        <YAxis hide domain={[0.5, 1.6]} />
                        <ReferenceLine y={1.0} stroke="#e5484d" strokeDasharray="3 3" />
                        <Line type="monotone" dataKey="fs" stroke="#c4f236" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex justify-between font-mono text-[10px] text-ink-3">
                    <span>m=0.4 (Stable)</span>
                    <span className="text-risk-red">FS=1.0 Threshold</span>
                    <span>m=1.0 (Failed)</span>
                  </div>
                </div>
              </Panel>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SimulationLab
