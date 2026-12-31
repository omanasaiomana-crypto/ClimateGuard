import React, { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  ExternalLink,
  Zap,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from 'recharts'
import {
  Panel,
  MicroLabel,
  TagChip,
  HatchBadge,
  Button,
  Skeleton,
  useToast,
} from '@/components/cc'
import { useNodes, useReadings } from '@/hooks'
import { useLive } from '@/lib/ws'
import { formatDate } from '@/lib/format'
import type { SensorNode, SensorReading, NodeLevel } from '@/lib/types'

export const SensorNetwork: React.FC = () => {
  const { toast } = useToast()
  const { status: wsStatus, subscribe } = useLive()
  const { data: nodes, isLoading: isNodesLoading, refetch: refetchNodes } = useNodes()

  const [selectedNodeId, setSelectedNodeId] = useState<string>('node-shiradi-01')

  // Real-time telemetry readings for selected node
  const { data: readingsData } = useReadings(selectedNodeId, 120)
  const [liveReadings, setLiveReadings] = useState<SensorReading[]>([])

  // Initialize and append live readings
  useEffect(() => {
    if (readingsData) {
      setLiveReadings(readingsData)
    }
  }, [readingsData])

  // Listen to WebSocket telemetry for the active node
  useEffect(() => {
    const unsub = subscribe('telemetry', (payload: unknown) => {
      const data = payload as { reading?: SensorReading }
      const reading = data?.reading
      if (reading && reading.node_id === selectedNodeId) {
        setLiveReadings((prev) => [...prev.slice(-119), reading])
      }
    })

    const unsubStatus = subscribe('node_status', (payload: unknown) => {
      const data = payload as { node_id?: string; level?: NodeLevel | null }
      if (data?.level === 'Warning' || data?.level === 'Critical') {
        toast({
          title: `NODE HAZARD TRIGGER: ${data.node_id}`,
          description: `Telemetry crossed threshold: Node switched to ${data.level}.`,
          variant: data.level === 'Critical' ? 'error' : 'warning',
        })
      }
      refetchNodes()
    })

    return () => {
      unsub()
      unsubStatus()
    }
  }, [selectedNodeId, subscribe, toast, refetchNodes])

  // Summary counts
  const summary = useMemo(() => {
    const list = nodes || []
    return {
      total: list.length,
      online: list.filter((n) => n.status === 'online').length,
      stale: list.filter((n) => n.status === 'stale').length,
      offline: list.filter((n) => n.status === 'offline').length,
      critical: list.filter((n) => n.level === 'Critical').length,
      warning: list.filter((n) => n.level === 'Warning').length,
      watch: list.filter((n) => n.level === 'Watch').length,
      normal: list.filter((n) => n.level === 'Normal').length,
    }
  }, [nodes])

  const activeNode: SensorNode | undefined = useMemo(() => {
    return nodes?.find((n) => n.node_id === selectedNodeId) || nodes?.[0]
  }, [nodes, selectedNodeId])

  const activeLatest = liveReadings[liveReadings.length - 1] ?? activeNode?.latest

  // Chart data with calculated tilt magnitude
  const chartData = useMemo(() => {
    return liveReadings.map((r, i) => {
      const tiltMag = Math.sqrt((r.tilt_x ?? 0) ** 2 + (r.tilt_y ?? 0) ** 2)
      return {
        idx: i + 1,
        time: r.ts ? new Date(r.ts).toLocaleTimeString() : `#${i + 1}`,
        soil_deep: r.soil_deep_pct,
        tilt_mag: parseFloat(tiltMag.toFixed(2)),
        crack_mm: r.crack_mm,
        level: r.level,
      }
    })
  }, [liveReadings])

  const getNodeLevelMeta = (level: NodeLevel | null) => {
    switch (level) {
      case 'Critical':
        return { color: 'red', text: 'text-risk-red', border: 'border-risk-red/50', bg: 'bg-risk-red-bg/50' }
      case 'Warning':
        return { color: 'orange', text: 'text-risk-orange', border: 'border-risk-orange/40', bg: 'bg-risk-orange/10' }
      case 'Watch':
        return { color: 'amber', text: 'text-amber', border: 'border-amber/40', bg: 'bg-amber/10' }
      default:
        return { color: 'green', text: 'text-lime', border: 'border-line', bg: 'bg-bg-1' }
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            SENSOR NETWORK
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">SOFTWARE GEOTECHNICAL TELEMETRY MESH</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-bg-2 border border-line rounded-[2px] font-mono text-[10.5px]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                wsStatus === 'live' ? 'bg-lime animate-pulse' : 'bg-amber'
              }`}
            />
            <span className="text-ink-3">WS:</span>
            <span className={wsStatus === 'live' ? 'text-lime font-bold' : 'text-amber'}>
              {wsStatus.toUpperCase()}
            </span>
          </div>

          <TagChip variant="amber" size="xs">
            SOFTWARE SIMULATOR
          </TagChip>
        </div>
      </div>

      <div className="p-4 lg:p-6 max-w-[1560px] mx-auto w-full space-y-5">
        {/* Network Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 font-mono text-[11px]">
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">TOTAL NODES</div>
            <div className="text-[18px] font-bold text-ink mt-0.5">{summary.total}</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">ONLINE</div>
            <div className="text-[18px] font-bold text-lime mt-0.5">{summary.online}</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">STALE</div>
            <div className="text-[18px] font-bold text-amber mt-0.5">{summary.stale}</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">OFFLINE</div>
            <div className="text-[18px] font-bold text-ink-3 mt-0.5">{summary.offline}</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">CRITICAL</div>
            <div className="text-[18px] font-bold text-risk-red mt-0.5">{summary.critical}</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">WARNING</div>
            <div className="text-[18px] font-bold text-risk-orange mt-0.5">{summary.warning}</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">WATCH</div>
            <div className="text-[18px] font-bold text-amber mt-0.5">{summary.watch}</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[10px]">NORMAL</div>
            <div className="text-[18px] font-bold text-lime mt-0.5">{summary.normal}</div>
          </div>
        </div>

        {/* Selected Node Real-time Telemetry Workspace */}
        {activeNode && (
          <Panel
            title={
              <div className="flex items-center gap-2">
                <MicroLabel variant="accent">LIVE TELEMETRY STREAM:</MicroLabel>
                <span className="font-mono text-lime font-bold text-[12px]">{activeNode.node_id}</span>
                <span className="text-ink-3">·</span>
                <span className="font-mono text-ink text-[11px]">{activeNode.location_name}</span>
                <HatchBadge
                  label={activeLatest?.level || activeNode.level || 'NORMAL'}
                  color={
                    (activeLatest?.level || activeNode.level) === 'Critical'
                      ? 'red'
                      : (activeLatest?.level || activeNode.level) === 'Warning'
                      ? 'orange'
                      : 'green'
                  }
                  hatched={
                    (activeLatest?.level || activeNode.level) === 'Critical' ||
                    (activeLatest?.level || activeNode.level) === 'Warning'
                  }
                  size="sm"
                />
              </div>
            }
            titleRight={
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Zap className="w-3 h-3 text-amber" />}
                  onClick={() =>
                    toast({
                      title: 'MOCK SLIP INJECTED',
                      description: `Pore-pressure burst simulated on ${activeNode.node_id}.`,
                      variant: 'warning',
                    })
                  }
                >
                  Simulate Slip
                </Button>
                <Link
                  to={`/locations/${activeNode.location_id}`}
                  className="px-2 py-1 bg-bg-2 hover:bg-bg-3 border border-line rounded-[2px] font-mono text-[10.5px] text-lime inline-flex items-center gap-1"
                >
                  <span>STATION DOSSIER</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </Link>
              </div>
            }
            footer="MAX RECENT CACHE: 120 TELEMETRY SAMPLES · AUTO-REFRESH VIA WEBSOCKET (NO POLLING)"
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Chart 1: Deep Soil Saturation */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-ink-3">DEEP SOIL MOISTURE (%)</span>
                  <span className="text-lime font-bold">
                    {activeLatest?.soil_deep_pct ?? '—'} %
                  </span>
                </div>
                <div className="h-[180px] w-full bg-bg-2 border border-line rounded-[2px] p-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="2 2" stroke="#1b3727" />
                      <XAxis dataKey="time" hide />
                      <YAxis domain={[30, 100]} stroke="#62806c" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0a1a12',
                          borderColor: '#1b3727',
                          borderRadius: '2px',
                          fontSize: '10px',
                          fontFamily: 'JetBrains Mono',
                          color: '#e2eee5',
                        }}
                      />
                      <ReferenceLine y={50} stroke="#f2a93b" strokeDasharray="3 3" />
                      <ReferenceLine y={88} stroke="#e5484d" strokeDasharray="2 2" />
                      <Line
                        type="monotone"
                        dataKey="soil_deep"
                        stroke="#c4f236"
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-between text-[9.5px] font-mono text-ink-3">
                  <span>THRESHOLD: 50% WATCH</span>
                  <span className="text-risk-red">CRITICAL: 88%</span>
                </div>
              </div>

              {/* Chart 2: Tilt Magnitude */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-ink-3">TILT MAGNITUDE (°)</span>
                  <span className="text-amber font-bold">
                    {Math.sqrt(
                      (activeLatest?.tilt_x ?? 0) ** 2 + (activeLatest?.tilt_y ?? 0) ** 2
                    ).toFixed(2)}
                    °
                  </span>
                </div>
                <div className="h-[180px] w-full bg-bg-2 border border-line rounded-[2px] p-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="2 2" stroke="#1b3727" />
                      <XAxis dataKey="time" hide />
                      <YAxis domain={[0, 5]} stroke="#62806c" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0a1a12',
                          borderColor: '#1b3727',
                          borderRadius: '2px',
                          fontSize: '10px',
                          fontFamily: 'JetBrains Mono',
                          color: '#e2eee5',
                        }}
                      />
                      <ReferenceLine y={0.5} stroke="#f2a93b" strokeDasharray="3 3" />
                      <ReferenceLine y={1.5} stroke="#e5484d" strokeDasharray="2 2" />
                      <Line
                        type="monotone"
                        dataKey="tilt_mag"
                        stroke="#f2a93b"
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-between text-[9.5px] font-mono text-ink-3">
                  <span>DISPLACEMENT DELTA: &gt; 0.5°/60s</span>
                  <span className="text-risk-red">SLIP: &gt; 1.5°</span>
                </div>
              </div>

              {/* Chart 3: Crack Displacement */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-ink-3">CRACK DISPLACEMENT (MM)</span>
                  <span className="text-risk-red font-bold">
                    {activeLatest?.crack_mm ?? '0.0'} mm
                  </span>
                </div>
                <div className="h-[180px] w-full bg-bg-2 border border-line rounded-[2px] p-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="2 2" stroke="#1b3727" />
                      <XAxis dataKey="time" hide />
                      <YAxis domain={[0, 20]} stroke="#62806c" fontSize={9} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0a1a12',
                          borderColor: '#1b3727',
                          borderRadius: '2px',
                          fontSize: '10px',
                          fontFamily: 'JetBrains Mono',
                          color: '#e2eee5',
                        }}
                      />
                      <ReferenceLine y={2.0} stroke="#f2a93b" strokeDasharray="3 3" />
                      <ReferenceLine y={8.0} stroke="#e5484d" strokeDasharray="2 2" />
                      <Line
                        type="monotone"
                        dataKey="crack_mm"
                        stroke="#e5484d"
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-between text-[9.5px] font-mono text-ink-3">
                  <span>CRACK DILATATION: 2.0 MM</span>
                  <span className="text-risk-red">BREACH: 8.0 MM</span>
                </div>
              </div>
            </div>

            {/* Telemetry Channels Strip */}
            <div className="mt-3 pt-3 border-t border-line grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono text-[10.5px]">
              <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                <div className="text-ink-3 text-[9px]">RAIN INTENSITY</div>
                <div className="text-ink font-bold mt-0.5">
                  {activeLatest?.rain_pct !== undefined ? `${activeLatest.rain_pct}%` : '—'}
                </div>
              </div>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                <div className="text-ink-3 text-[9px]">SOIL (SHALLOW / DEEP)</div>
                <div className="text-cyan-300 font-bold mt-0.5">
                  {activeLatest
                    ? `${activeLatest.soil_shallow_pct}% / ${activeLatest.soil_deep_pct}%`
                    : '—'}
                </div>
              </div>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                <div className="text-ink-3 text-[9px]">PITCH / ROLL</div>
                <div className="text-amber font-bold mt-0.5">
                  {activeLatest ? `${activeLatest.tilt_x.toFixed(1)}° / ${activeLatest.tilt_y.toFixed(1)}°` : '—'}
                </div>
              </div>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                <div className="text-ink-3 text-[9px]">VIBRATION</div>
                <div className="text-ink font-bold mt-0.5">
                  {activeLatest?.vibration !== undefined ? `${activeLatest.vibration}/s` : '—'}
                </div>
              </div>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                <div className="text-ink-3 text-[9px]">TEMP / HUM</div>
                <div className="text-ink font-bold mt-0.5">
                  {activeLatest?.temp_c != null ? `${activeLatest.temp_c}°C` : '—'}
                  {activeLatest?.humidity_pct != null ? ` / ${activeLatest.humidity_pct}%` : ''}
                </div>
              </div>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                <div className="text-ink-3 text-[9px]">TELEMETRY LINK</div>
                <div className="text-lime font-bold mt-0.5 truncate">
                  API / WS
                </div>
              </div>
            </div>

            {/* Level Timeline Strip (120 blocks) */}
            <div className="mt-3 pt-3 border-t border-line space-y-1">
              <div className="flex items-center justify-between font-mono text-[10px] text-ink-3">
                <span>RECENT READINGS TIMELINE (120 SAMPLES)</span>
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-lime inline-block" /> Normal
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber inline-block" /> Watch
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-risk-orange inline-block" /> Warning
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-risk-red inline-block" /> Critical
                  </span>
                </div>
              </div>
              <div className="flex gap-[2px] h-[6px] overflow-hidden rounded-[1px] bg-bg-2">
                {liveReadings.map((r, i) => {
                  const barColor =
                    r.level === 'Critical'
                      ? 'bg-risk-red'
                      : r.level === 'Warning'
                      ? 'bg-risk-orange'
                      : r.level === 'Watch'
                      ? 'bg-amber'
                      : 'bg-lime'
                  return <div key={i} className={`flex-1 ${barColor}`} />
                })}
              </div>
            </div>
          </Panel>
        )}

        {/* Node Cards Grid */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <MicroLabel variant="accent">FIELD NODE CLUSTER (CLICK TO INSPECT TELEMETRY)</MicroLabel>
            <span className="font-mono text-[10.5px] text-ink-3">{nodes?.length || 0} DEPLOYED NODES</span>
          </div>

          {isNodesLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-2">
                  <Skeleton variant="text" className="w-24" />
                  <Skeleton variant="rectangular" className="h-20 w-full" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {nodes?.map((node) => {
                const isSelected = selectedNodeId === node.node_id
                const meta = getNodeLevelMeta(node.level)
                const lat = node.latest
                const tiltMag = lat
                  ? Math.sqrt((lat.tilt_x ?? 0) ** 2 + (lat.tilt_y ?? 0) ** 2).toFixed(2)
                  : '0.00'

                return (
                  <div
                    key={node.node_id}
                    onClick={() => setSelectedNodeId(node.node_id)}
                    className={`p-3 rounded-[2px] border transition-all cursor-pointer select-none space-y-2.5 font-mono ${
                      isSelected
                        ? 'border-l-4 border-l-lime bg-bg-2/80'
                        : meta.bg
                    } ${meta.border} hover:border-line-strong`}
                  >
                    {/* Node Header */}
                    <div className="flex items-start justify-between gap-2 border-b border-line/60 pb-2">
                      <div>
                        <div className="font-bold text-[13px] text-ink flex items-center gap-1.5">
                          <span>{node.node_id}</span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              node.status === 'online'
                                ? 'bg-lime animate-pulse'
                                : node.status === 'stale'
                                ? 'bg-amber'
                                : 'bg-ink-3'
                            }`}
                          />
                        </div>
                        <div className="text-[10px] text-ink-3 uppercase mt-0.5">
                          {node.location_name}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <HatchBadge
                          label={node.level || 'NORMAL'}
                          color={node.level === 'Critical' ? 'red' : node.level === 'Warning' ? 'orange' : 'green'}
                          hatched={node.level === 'Critical' || node.level === 'Warning'}
                          size="sm"
                        />
                        <span className="text-[9.5px] text-ink-3">
                          {node.last_seen ? formatDate(node.last_seen) : 'JUST NOW'}
                        </span>
                      </div>
                    </div>

                    {/* Sensor Metric Grid */}
                    <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                      <div className="p-1.5 bg-bg-0/60 rounded-[1px] border border-line/40">
                        <div className="text-ink-3 text-[9px]">DEEP SM</div>
                        <div className="text-lime font-bold mt-0.5">
                          {lat?.soil_deep_pct !== undefined ? `${lat.soil_deep_pct}%` : '—'}
                        </div>
                      </div>
                      <div className="p-1.5 bg-bg-0/60 rounded-[1px] border border-line/40">
                        <div className="text-ink-3 text-[9px]">SHALLOW SM</div>
                        <div className="text-ink-2 mt-0.5">
                          {lat?.soil_shallow_pct !== undefined ? `${lat.soil_shallow_pct}%` : '—'}
                        </div>
                      </div>
                      <div className="p-1.5 bg-bg-0/60 rounded-[1px] border border-line/40">
                        <div className="text-ink-3 text-[9px]">CRACK</div>
                        <div
                          className={`font-bold mt-0.5 ${
                            (lat?.crack_mm ?? 0) > 2 ? 'text-risk-red' : 'text-ink-2'
                          }`}
                        >
                          {lat?.crack_mm !== undefined ? `${lat.crack_mm}mm` : '—'}
                        </div>
                      </div>
                      <div className="p-1.5 bg-bg-0/60 rounded-[1px] border border-line/40">
                        <div className="text-ink-3 text-[9px]">TILT MAG</div>
                        <div
                          className={`font-bold mt-0.5 ${
                            parseFloat(tiltMag) > 0.5 ? 'text-amber' : 'text-ink-2'
                          }`}
                        >
                          {tiltMag}°
                        </div>
                      </div>
                      <div className="p-1.5 bg-bg-0/60 rounded-[1px] border border-line/40">
                        <div className="text-ink-3 text-[9px]">VIBRATION</div>
                        <div className="text-ink-2 mt-0.5">
                          {lat?.vibration !== undefined ? `${lat.vibration}/s` : '0/s'}
                        </div>
                      </div>
                      <div className="p-1.5 bg-bg-0/60 rounded-[1px] border border-line/40">
                        <div className="text-ink-3 text-[9px]">RAIN / TEMP / HUM</div>
                        <div className="text-ink-2 mt-0.5 truncate">
                          {lat?.rain_pct !== undefined ? `${lat.rain_pct}%` : '—'}
                          {' · '}
                          {lat?.temp_c != null ? `${lat.temp_c}°C` : '—'}
                          {lat?.humidity_pct != null ? ` ${lat.humidity_pct}%` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Software Simulator Deployment Guidance */}
        <Panel
          title={<MicroLabel variant="amber">SOFTWARE NODE SIMULATOR GUIDANCE</MicroLabel>}
        >
          <div className="space-y-2 font-mono text-[11px] text-ink-2">
            <p className="leading-relaxed">
              Launch the software sensor simulator to stream synthetic slope telemetry (<span className="text-lime">normal</span>, <span className="text-amber">rain</span>, or <span className="text-risk-red">slip</span>) directly into the backend over HTTP or MQTT:
            </p>
            <div className="p-2.5 bg-bg-0 border border-line rounded-[2px] text-ink-2 select-all">
              cd backend ; python simulator\sensor_sim.py --transport http --mode slip
            </div>
            <div className="flex flex-wrap items-center justify-between text-[10px] text-ink-3 pt-1">
              <span>Simulated nodes: node-shiradi-01 · node-charmadi-01 · node-agumbe-01</span>
              <span className="text-amber">Transport: HTTP ingest (/api/sensors/ingest) or optional MQTT</span>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}

export default SensorNetwork
