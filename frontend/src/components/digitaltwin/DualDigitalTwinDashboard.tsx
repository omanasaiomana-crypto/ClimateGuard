import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  CloudRain,
  Cpu,
  Globe,
  MapPin,
  RefreshCw,
  Search,
  Sliders,
  Droplets,
  Waves,
  Compass,
  Thermometer,
  Wind,
  AlertTriangle,
  Radio,
  Columns,
  Maximize2,
} from 'lucide-react'
import { Panel, MicroLabel, TagChip, HatchBadge, Button, Slider } from '@/components/cc'
import { DigitalTwin3D } from './DigitalTwin3D'
import type { LiveHardwareState } from './sensorNodes'
import { useNodes, useReadings, useIngestTelemetry } from '@/hooks'
import { useLive } from '@/lib/ws'
import {
  fetchRealWorldWeather,
  fetchTerrainDemGrid,
  searchLocationsGeo,
  computeInfiniteSlopeFs,
  type RealWorldWeatherData,
  type DemGridData,
  type GeoSearchResult,
} from '@/lib/realWorldTwinApi'
import type { NodeLevel, SensorReading } from '@/lib/types'

interface PresetGeoSite {
  id: string
  name: string
  lat: number
  lon: number
  slopeDeg: number
  nodeId?: string
}

const PRESET_SITES: PresetGeoSite[] = [
  { id: 'shiradi', name: 'Shiradi Ghat (NH-75, Sakleshpur)', lat: 12.9234, lon: 75.6812, slopeDeg: 35, nodeId: 'node-shiradi-01' },
  { id: 'charmadi', name: 'Charmadi Ghat (NH-73, Mudigere)', lat: 13.0891, lon: 75.5213, slopeDeg: 37, nodeId: 'node-charmadi-01' },
  { id: 'agumbe', name: 'Agumbe Ghat (SH-37, Thirthahalli)', lat: 13.5042, lon: 75.0934, slopeDeg: 38, nodeId: 'node-agumbe-01' },
  { id: 'kodagu', name: 'Kodagu Ridge (NH-275, Madikeri)', lat: 12.4244, lon: 75.7382, slopeDeg: 32 },
  { id: 'munnar', name: 'Munnar High Range (Idukki, Kerala)', lat: 10.0889, lon: 77.0595, slopeDeg: 34 },
]

export interface DualDigitalTwinDashboardProps {
  compact?: boolean
}

export const DualDigitalTwinDashboard: React.FC<DualDigitalTwinDashboardProps> = ({
  compact = false,
}) => {
  const [viewMode, setViewMode] = useState<'split' | 'hardware' | 'realworld'>('split')

  // ==================== TWIN 1: REAL-WORLD API DIGITAL TWIN STATE ====================
  const [rwSiteName, setRwSiteName] = useState<string>(PRESET_SITES[0]!.name)
  const [rwLat, setRwLat] = useState<number>(PRESET_SITES[0]!.lat)
  const [rwLon, setRwLon] = useState<number>(PRESET_SITES[0]!.lon)
  const [rwSlope, setRwSlope] = useState<number>(PRESET_SITES[0]!.slopeDeg)
  const [rwWeather, setRwWeather] = useState<RealWorldWeatherData | null>(null)
  const [rwDem, setRwDem] = useState<DemGridData | null>(null)
  const [rwLoading, setRwLoading] = useState<boolean>(false)
  const [rwError, setRwError] = useState<string | null>(null)
  const [rwQuery, setRwQuery] = useState<string>('')
  const [rwSearchResults, setRwSearchResults] = useState<GeoSearchResult[]>([])

  const loadRealWorldTwin = useCallback(async (lat: number, lon: number, slope: number) => {
    setRwLoading(true)
    setRwError(null)
    try {
      const [weather, dem] = await Promise.all([
        fetchRealWorldWeather(lat, lon, slope),
        fetchTerrainDemGrid(lat, lon, 0.045).catch(() => null),
      ])
      setRwWeather(weather)
      if (dem) setRwDem(dem)
    } catch (err) {
      setRwError(err instanceof Error ? err.message : 'Failed to fetch Open-Meteo data')
    } finally {
      setRwLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRealWorldTwin(rwLat, rwLon, rwSlope)
    const interval = setInterval(() => {
      loadRealWorldTwin(rwLat, rwLon, rwSlope)
    }, 60000)
    return () => clearInterval(interval)
  }, [rwLat, rwLon, rwSlope, loadRealWorldTwin])

  const handleRwSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rwQuery.trim()) return
    const results = await searchLocationsGeo(rwQuery)
    setRwSearchResults(results)
  }

  // ==================== TWIN 2: SOFTWARE SENSOR NODE DIGITAL TWIN STATE ====================
  const { status: wsStatus, subscribe } = useLive()
  const { data: nodes } = useNodes()
  const { mutate: ingestTelemetry } = useIngestTelemetry()

  const [hwNodeId, setHwNodeId] = useState<string>('node-shiradi-01')
  const [hwPlaceName, setHwPlaceName] = useState<string>('Shiradi Ghat Software Node (NH-75)')
  const [hwLat, setHwLat] = useState<number>(12.9234)
  const [hwLon, setHwLon] = useState<number>(75.6812)
  const [hwLatInput, setHwLatInput] = useState<string>('12.9234')
  const [hwLonInput, setHwLonInput] = useState<string>('75.6812')
  const [hwDem, setHwDem] = useState<DemGridData | null>(null)
  const [hwQuery, setHwQuery] = useState<string>('')
  const [hwSearchResults, setHwSearchResults] = useState<GeoSearchResult[]>([])

  // Live readings from backend + WebSocket
  const { data: readingsData } = useReadings(hwNodeId, 20)
  const [latestLiveReading, setLatestLiveReading] = useState<SensorReading | null>(null)

  // Bench override mode (when user wants to test twin visuals interactively)
  const [benchOverride, setBenchOverride] = useState<boolean>(false)
  const [demoRainPct, setDemoRainPct] = useState<number>(0)
  const [demoSoilPct, setDemoSoilPct] = useState<number>(38)
  const [demoCrackMm, setDemoCrackMm] = useState<number>(0.5)
  const [demoPitch, setDemoPitch] = useState<number>(0.2)
  const [demoRoll, setDemoRoll] = useState<number>(0.1)
  const [demoVib, setDemoVib] = useState<number>(0)
  const [demoSiren, setDemoSiren] = useState<boolean>(false)

  useEffect(() => {
    if (readingsData && readingsData.length > 0) {
      setLatestLiveReading(readingsData[readingsData.length - 1] ?? null)
    }
  }, [readingsData])

  useEffect(() => {
    const unsub = subscribe('telemetry', (payload: unknown) => {
      const reading = (payload as { reading?: SensorReading })?.reading
      if (reading && reading.node_id === hwNodeId) {
        setLatestLiveReading(reading)
      }
    })
    return () => unsub()
  }, [hwNodeId, subscribe])

  const loadHwDem = useCallback(async (lat: number, lon: number) => {
    try {
      const dem = await fetchTerrainDemGrid(lat, lon, 0.03)
      setHwDem(dem)
    } catch {
      // fallback to procedural valley terrain
    }
  }, [])

  useEffect(() => {
    loadHwDem(hwLat, hwLon)
  }, [hwLat, hwLon, loadHwDem])

  const handleHwSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!hwQuery.trim()) return
    const results = await searchLocationsGeo(hwQuery)
    setHwSearchResults(results)
  }

  const applyHwCoords = (name: string, lat: number, lon: number) => {
    setHwPlaceName(name)
    setHwLat(lat)
    setHwLon(lon)
    setHwLatInput(lat.toFixed(4))
    setHwLonInput(lon.toFixed(4))
    setHwSearchResults([])
  }

  const activeHwNode = useMemo(() => {
    return nodes?.find((n) => n.node_id === hwNodeId)
  }, [nodes, hwNodeId])
  const effectiveLiveReading = latestLiveReading ?? activeHwNode?.latest ?? null

  // Build effective Node State feeding the 3D Software Sensor Digital Twin
  const liveHardwareState: LiveHardwareState = useMemo(() => {
    if (benchOverride) {
      const tiltDelta = Math.sqrt(demoPitch ** 2 + demoRoll ** 2)
      let level: NodeLevel = 'Normal'
      if (demoVib >= 5) level = 'Critical'
      else if (tiltDelta > 0.5 || demoCrackMm > 2.0) level = 'Warning'
      else if (demoSoilPct >= 50 || demoRainPct >= 40) level = 'Watch'

      return {
        enabled: true,
        nodeId: hwNodeId,
        lat: hwLat,
        lon: hwLon,
        x: 0,
        z: 0,
        soilPct: demoSoilPct,
        rainPct: demoRainPct,
        crackMm: demoCrackMm,
        pitchDeg: demoPitch,
        rollDeg: demoRoll,
        vibration: demoVib,
        tempC: 26.4,
        humidityPct: 84,
        gasRaw: 320,
        level,
        sirenActive: demoSiren,
      }
    }

    const r = effectiveLiveReading
    return {
      enabled: true,
      nodeId: hwNodeId,
      lat: hwLat,
      lon: hwLon,
      x: 0,
      z: 0,
      soilPct: r?.soil_deep_pct ?? 35,
      rainPct: r?.rain_pct ?? 0,
      crackMm: r?.crack_mm ?? 0.5,
      pitchDeg: r?.tilt_x ?? 0,
      rollDeg: r?.tilt_y ?? 0,
      vibration: r?.vibration ?? 0,
      tempC: r?.temp_c ?? null,
      humidityPct: r?.humidity_pct ?? null,
      gasRaw: null,
      level: r?.level ?? 'Normal',
      sirenActive: r?.level === 'Critical',
    }
  }, [
    benchOverride,
    demoRainPct,
    demoSoilPct,
    demoCrackMm,
    demoPitch,
    demoRoll,
    demoVib,
    demoSiren,
    hwNodeId,
    hwLat,
    hwLon,
    effectiveLiveReading,
  ])

  const hwInstantFs = useMemo(() => {
    return computeInfiniteSlopeFs(34, liveHardwareState.soilPct / 100)
  }, [liveHardwareState.soilPct])

  const pushDemoReadingToBackend = () => {
    ingestTelemetry({
      node_id: hwNodeId,
      rain_pct: liveHardwareState.rainPct,
      soil_shallow_pct: liveHardwareState.soilPct,
      soil_deep_pct: liveHardwareState.soilPct,
      crack_mm: liveHardwareState.crackMm,
      tilt_x: liveHardwareState.pitchDeg,
      tilt_y: liveHardwareState.rollDeg,
      vibration: liveHardwareState.vibration,
      temp_c: 26.4,
      humidity_pct: 84,
      level: liveHardwareState.level,
    })
  }

  return (
    <div className="space-y-4">
      {/* Dual Twin Control Bar */}
      <div className="p-3 bg-bg-1 border border-line rounded-[2px] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-display text-[16px] font-bold tracking-wider uppercase text-ink">
            DUAL DIGITAL TWIN ENGINE
          </span>
          <TagChip variant="cyan" size="xs">
            TWIN 1: LIVE REAL-WORLD APIS
          </TagChip>
          <TagChip variant="amber" size="xs">
            TWIN 2: SOFTWARE SENSOR REPLICA
          </TagChip>
        </div>

        <div className="flex items-center gap-1.5 bg-bg-0 p-1 border border-line rounded-[2px] font-mono text-[10.5px]">
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`px-2.5 py-1 rounded-[2px] flex items-center gap-1.5 transition-colors ${
              viewMode === 'split'
                ? 'bg-lime text-lime-ink font-bold'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            <Columns className="w-3.5 h-3.5" />
            <span>SPLIT VIEW (BOTH TWINS)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('hardware')}
            className={`px-2.5 py-1 rounded-[2px] flex items-center gap-1.5 transition-colors ${
              viewMode === 'hardware'
                ? 'bg-amber text-black font-bold'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>NODE SENSOR TWIN</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('realworld')}
            className={`px-2.5 py-1 rounded-[2px] flex items-center gap-1.5 transition-colors ${
              viewMode === 'realworld'
                ? 'bg-cyan-400 text-black font-bold'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>REAL-WORLD API TWIN</span>
          </button>
        </div>
      </div>

      {/* Main Dual Grid */}
      <div
        className={`grid gap-4 ${
          viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* ==================== TWIN 1: REAL-WORLD API DIGITAL TWIN ==================== */}
        {(viewMode === 'split' || viewMode === 'realworld') && (
          <Panel
            title={
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                <MicroLabel variant="accent">TWIN 1 · REAL-WORLD GEOSPATIAL &amp; WEATHER API</MicroLabel>
              </div>
            }
            titleRight={
              <div className="flex items-center gap-2">
                <TagChip variant="cyan" size="xs">
                  {rwLoading ? 'SYNCING OPEN-METEO...' : 'LIVE OPEN-METEO + SRTM DEM'}
                </TagChip>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RefreshCw className={`w-3 h-3 ${rwLoading ? 'animate-spin' : ''}`} />}
                  onClick={() => loadRealWorldTwin(rwLat, rwLon, rwSlope)}
                >
                  Refresh
                </Button>
                {viewMode === 'split' && (
                  <button
                    type="button"
                    onClick={() => setViewMode('realworld')}
                    className="p-1 text-ink-3 hover:text-ink"
                    title="Expand Real-World Twin"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            }
          >
            <div className="space-y-3">
              {/* Real-world location selector + Geocoding search */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <select
                  value={PRESET_SITES.find((s) => Math.abs(s.lat - rwLat) < 0.001)?.id ?? 'custom'}
                  onChange={(e) => {
                    const site = PRESET_SITES.find((s) => s.id === e.target.value)
                    if (site) {
                      setRwSiteName(site.name)
                      setRwLat(site.lat)
                      setRwLon(site.lon)
                      setRwSlope(site.slopeDeg)
                    }
                  }}
                  className="bg-bg-2 border border-line rounded-[2px] px-2.5 py-1.5 font-mono text-[11px] text-cyan-300 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                >
                  {PRESET_SITES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  {!PRESET_SITES.some((s) => Math.abs(s.lat - rwLat) < 0.001) && (
                    <option value="custom">Custom: {rwSiteName}</option>
                  )}
                </select>

                <form onSubmit={handleRwSearch} className="flex gap-1.5 relative">
                  <input
                    type="text"
                    value={rwQuery}
                    onChange={(e) => setRwQuery(e.target.value)}
                    placeholder="Search any real city / ghat (Open-Meteo Geo)..."
                    className="flex-1 bg-bg-2 border border-line rounded-[2px] px-2.5 py-1.5 font-mono text-[11px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  />
                  <Button type="submit" size="sm" variant="ghost" icon={<Search className="w-3 h-3" />}>
                    Find
                  </Button>
                  {rwSearchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-bg-1 border border-cyan-500/50 rounded-[2px] shadow-2xl z-30 max-h-48 overflow-y-auto">
                      {rwSearchResults.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            setRwSiteName(`${res.name}${res.admin1 ? `, ${res.admin1}` : ''}`)
                            setRwLat(res.latitude)
                            setRwLon(res.longitude)
                            setRwSearchResults([])
                            setRwQuery('')
                          }}
                          className="w-full text-left px-2.5 py-1.5 font-mono text-[10.5px] text-ink-2 hover:bg-bg-2 hover:text-cyan-300 border-b border-line/40 flex justify-between"
                        >
                          <span>
                            {res.name}
                            {res.admin1 ? `, ${res.admin1}` : ''} ({res.country})
                          </span>
                          <span className="text-ink-3">
                            {res.latitude.toFixed(2)}, {res.longitude.toFixed(2)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </form>
              </div>

              {rwError && (
                <div className="p-2 bg-risk-red/10 border border-risk-red/40 rounded-[2px] font-mono text-[10.5px] text-risk-red">
                  API Notice: {rwError}
                </div>
              )}

              {/* Real-World 3D Twin Viewport */}
              <DigitalTwin3D
                mode="realworld"
                compact={compact || viewMode === 'split'}
                lat={rwLat}
                lon={rwLon}
                demGrid={rwDem}
                corridorName={rwSiteName}
                slopeDeg={rwSlope}
                saturationM={(rwWeather?.soilMoistureDeepPct ?? 55) / 100}
                rain3dMm={rwWeather?.rain72hMm ?? 0}
                currentRainMmh={rwWeather?.rainMmh ?? 0}
                cloudCoverPct={rwWeather?.cloudCoverPct ?? 35}
                cohesion={5.0}
                rootCohesion={3.0}
                frictionAngle={32.0}
                soilDepth={1.5}
                instantFs={rwWeather?.computedFs ?? 1.45}
              />

              {/* Live Open-Meteo Telemetry Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10.5px]">
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px] flex items-center gap-1">
                    <CloudRain className="w-3 h-3 text-sky-400" /> LIVE RAIN / 72H
                  </div>
                  <div className="text-sky-400 font-bold mt-0.5">
                    {rwWeather ? `${rwWeather.rainMmh} mm/h · ${rwWeather.rain72hMm} mm` : '—'}
                  </div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px] flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-cyan-400" /> SOIL SAT (0–27CM)
                  </div>
                  <div className="text-cyan-300 font-bold mt-0.5">
                    {rwWeather ? `${rwWeather.soilMoistureDeepPct}% (surf ${rwWeather.soilMoistureSurfacePct}%)` : '—'}
                  </div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px] flex items-center gap-1">
                    <Thermometer className="w-3 h-3 text-amber" /> TEMP / HUMIDITY
                  </div>
                  <div className="text-ink font-bold mt-0.5">
                    {rwWeather ? `${rwWeather.temperatureC}°C · ${rwWeather.humidityPct}%` : '—'}
                  </div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px] flex items-center gap-1">
                    <Wind className="w-3 h-3 text-lime" /> WIND / WEATHER
                  </div>
                  <div className="text-lime font-bold mt-0.5 truncate">
                    {rwWeather ? `${rwWeather.windSpeedKmh} km/h · ${rwWeather.weatherLabel}` : '—'}
                  </div>
                </div>
              </div>
            </div>
          </Panel>
        )}

        {/* ==================== TWIN 2: HARDWARE SENSOR DEMO DIGITAL TWIN ==================== */}
        {(viewMode === 'split' || viewMode === 'hardware') && (
          <Panel
            title={
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber" />
                <MicroLabel variant="amber">TWIN 2 · SOFTWARE SENSOR REPLICA</MicroLabel>
              </div>
            }
            titleRight={
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-bg-2 border border-line rounded-[2px] font-mono text-[10px]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      wsStatus === 'live' ? 'bg-lime animate-pulse' : 'bg-ink-3'
                    }`}
                  />
                  <span className={wsStatus === 'live' ? 'text-lime font-bold' : 'text-amber'}>
                    {benchOverride
                      ? 'SIMULATOR OVERRIDE'
                      : `WS ${wsStatus.toUpperCase()}`}
                  </span>
                </div>
                <HatchBadge
                  label={liveHardwareState.sirenActive ? 'SIREN ON' : liveHardwareState.level}
                  color={
                    liveHardwareState.sirenActive || liveHardwareState.level === 'Critical'
                      ? 'red'
                      : liveHardwareState.level === 'Warning'
                      ? 'orange'
                      : 'green'
                  }
                  hatched={liveHardwareState.sirenActive || liveHardwareState.level === 'Critical'}
                  size="sm"
                />
                {viewMode === 'split' && (
                  <button
                    type="button"
                    onClick={() => setViewMode('hardware')}
                    className="p-1 text-ink-3 hover:text-ink"
                    title="Expand Hardware Twin"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            }
          >
            <div className="space-y-3">
              {/* Hardware Node Binding & Geographic Location Picker */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                <select
                  value={hwNodeId}
                  onChange={(e) => {
                    const id = e.target.value
                    setHwNodeId(id)
                    const preset = PRESET_SITES.find((s) => s.nodeId === id)
                    if (preset) applyHwCoords(preset.name, preset.lat, preset.lon)
                  }}
                  className="md:col-span-4 bg-bg-2 border border-line rounded-[2px] px-2 py-1.5 font-mono text-[11px] text-amber focus:outline-none focus:ring-1 focus:ring-amber"
                >
                  {(nodes || [
                    { node_id: 'node-shiradi-01', location_name: 'Shiradi Ghat' },
                    { node_id: 'node-charmadi-01', location_name: 'Charmadi Ghat' },
                    { node_id: 'node-agumbe-01', location_name: 'Agumbe Ghat' },
                  ]).map((n) => (
                    <option key={n.node_id} value={n.node_id}>
                      {n.node_id} ({n.location_name})
                    </option>
                  ))}
                </select>

                {/* Geographic Placement Search */}
                <form onSubmit={handleHwSearch} className="md:col-span-4 flex gap-1 relative">
                  <input
                    type="text"
                    value={hwQuery}
                    onChange={(e) => setHwQuery(e.target.value)}
                    placeholder="Place virtual node at city/site..."
                    className="w-full bg-bg-2 border border-line rounded-[2px] px-2 py-1.5 font-mono text-[11px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-1 focus:ring-amber"
                  />
                  <Button type="submit" size="sm" variant="ghost" icon={<MapPin className="w-3 h-3" />}>
                    Set
                  </Button>
                  {hwSearchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-bg-1 border border-amber/60 rounded-[2px] shadow-2xl z-30 max-h-48 overflow-y-auto">
                      {hwSearchResults.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            applyHwCoords(
                              `${res.name}${res.admin1 ? `, ${res.admin1}` : ''}`,
                              res.latitude,
                              res.longitude
                            )
                            setHwQuery('')
                          }}
                          className="w-full text-left px-2.5 py-1.5 font-mono text-[10.5px] text-ink-2 hover:bg-bg-2 hover:text-amber border-b border-line/40 flex justify-between"
                        >
                          <span>{res.name}</span>
                          <span className="text-ink-3">
                            {res.latitude.toFixed(2)}, {res.longitude.toFixed(2)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </form>

                {/* Exact Lat/Lon Coordinate Inputs */}
                <div className="md:col-span-4 flex items-center gap-1 font-mono text-[10.5px]">
                  <input
                    type="text"
                    value={hwLatInput}
                    onChange={(e) => setHwLatInput(e.target.value)}
                    aria-label="Hardware Latitude"
                    className="w-20 bg-bg-2 border border-line rounded-[2px] px-1.5 py-1.5 text-ink"
                    placeholder="Lat"
                  />
                  <input
                    type="text"
                    value={hwLonInput}
                    onChange={(e) => setHwLonInput(e.target.value)}
                    aria-label="Hardware Longitude"
                    className="w-20 bg-bg-2 border border-line rounded-[2px] px-1.5 py-1.5 text-ink"
                    placeholder="Lon"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const lat = parseFloat(hwLatInput)
                      const lon = parseFloat(hwLonInput)
                      if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                        applyHwCoords(`Custom Node Site (${lat.toFixed(2)}, ${lon.toFixed(2)})`, lat, lon)
                      }
                    }}
                  >
                    Pin
                  </Button>
                </div>
              </div>

              {/* Hardware 3D Twin Viewport */}
              <DigitalTwin3D
                mode="hardware"
                compact={compact || viewMode === 'split'}
                lat={hwLat}
                lon={hwLon}
                demGrid={hwDem}
                corridorName={hwPlaceName}
                slopeDeg={34}
                saturationM={liveHardwareState.soilPct / 100}
                rain3dMm={liveHardwareState.rainPct * 3.5}
                cohesion={5.0}
                rootCohesion={3.0}
                frictionAngle={32.0}
                soilDepth={1.5}
                instantFs={hwInstantFs}
                liveHardware={liveHardwareState}
              />

              {/* Live Software Sensor Readout Strip */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono text-[10.5px]">
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px] flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-sky-400" /> RAIN PLATE
                  </div>
                  <div className="text-sky-400 font-bold mt-0.5">{liveHardwareState.rainPct.toFixed(1)}%</div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px] flex items-center gap-1">
                    <Waves className="w-3 h-3 text-cyan-400" /> SOIL MOIST
                  </div>
                  <div className="text-cyan-300 font-bold mt-0.5">{liveHardwareState.soilPct.toFixed(1)}%</div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px] flex items-center gap-1">
                    <Compass className="w-3 h-3 text-amber" /> PITCH / ROLL
                  </div>
                  <div className="text-amber font-bold mt-0.5">
                    {liveHardwareState.pitchDeg.toFixed(1)}° / {liveHardwareState.rollDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px]">CRACK / VIB</div>
                  <div className="text-ink font-bold mt-0.5">
                    {liveHardwareState.crackMm.toFixed(1)}mm · {liveHardwareState.vibration.toFixed(0)}/s
                  </div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px]">DHT22 T / H</div>
                  <div className="text-ink font-bold mt-0.5">
                    {liveHardwareState.tempC != null ? `${liveHardwareState.tempC}°C` : '—'}
                    {liveHardwareState.humidityPct != null ? ` · ${liveHardwareState.humidityPct}%` : ''}
                  </div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[9px]">SIREN STATUS</div>
                  <div
                    className={`font-bold mt-0.5 ${
                      liveHardwareState.sirenActive ? 'text-risk-red' : 'text-lime'
                    }`}
                  >
                    {liveHardwareState.sirenActive ? 'ALARM' : 'STANDBY'}
                  </div>
                </div>
              </div>

              {/* Interactive Software Node Override Toggle */}
              <div className="p-2.5 bg-bg-2/70 border border-line rounded-[2px] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-[10.5px]">
                    <Radio className={`w-3.5 h-3.5 ${benchOverride ? 'text-amber' : 'text-lime'}`} />
                    <span className="text-ink font-semibold">
                      {benchOverride
                        ? 'INTERACTIVE SCENARIO OVERRIDE (SOFTWARE SLIDERS)'
                        : 'LIVE SOFTWARE SIMULATOR STREAM (WS / HTTP)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={benchOverride ? 'gate' : 'ghost'}
                      icon={<Sliders className="w-3 h-3" />}
                      onClick={() => setBenchOverride(!benchOverride)}
                    >
                      {benchOverride ? 'Return to Live Stream' : 'Manual Scenario Sliders'}
                    </Button>
                    {benchOverride && (
                      <Button size="sm" variant="primary" onClick={pushDemoReadingToBackend}>
                        Push to Live DB
                      </Button>
                    )}
                  </div>
                </div>

                {benchOverride && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-line/60">
                    <Slider
                      label="Raindrop Sensor (%)"
                      value={demoRainPct}
                      min={0}
                      max={100}
                      step={5}
                      unit="%"
                      onChange={setDemoRainPct}
                    />
                    <Slider
                      label="Soil Moisture (%)"
                      value={demoSoilPct}
                      min={0}
                      max={100}
                      step={2}
                      unit="%"
                      onChange={setDemoSoilPct}
                    />
                    <Slider
                      label="Crack Gauge (mm)"
                      value={demoCrackMm}
                      min={0}
                      max={40}
                      step={0.5}
                      unit=" mm"
                      onChange={setDemoCrackMm}
                    />
                    <Slider
                      label="MPU Pitch (°)"
                      value={demoPitch}
                      min={-25}
                      max={25}
                      step={0.5}
                      unit="°"
                      onChange={setDemoPitch}
                    />
                    <Slider
                      label="MPU Roll (°)"
                      value={demoRoll}
                      min={-25}
                      max={25}
                      step={0.5}
                      unit="°"
                      onChange={setDemoRoll}
                    />
                    <div className="flex items-end gap-2">
                      <Button
                        size="sm"
                        variant={demoVib > 0 ? 'danger-ghost' : 'ghost'}
                        icon={<AlertTriangle className="w-3 h-3" />}
                        onClick={() => setDemoVib((v) => (v > 0 ? 0 : 7))}
                      >
                        {demoVib > 0 ? 'Stop Vibration' : 'Pulse Vib (7/s)'}
                      </Button>
                      <Button
                        size="sm"
                        variant={demoSiren ? 'gate' : 'ghost'}
                        onClick={() => setDemoSiren((s) => !s)}
                      >
                        {demoSiren ? 'Siren OFF' : 'Siren ON'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  )
}

export default DualDigitalTwinDashboard
