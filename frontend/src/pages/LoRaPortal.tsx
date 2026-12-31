import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Radio,
  WifiOff,
  Cpu,
  Mountain,
  Send,
  Bell,
  Columns,
  Activity,
  Terminal,
  ShieldCheck,
  Zap,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { Panel, MicroLabel, TagChip, Button, Slider, HatchBadge } from '@/components/cc'
import { LoRaPcbBoard3D } from '@/components/lora/LoRaPcbBoard3D'
import { HillStationLoRa3D } from '@/components/lora/HillStationLoRa3D'
import {
  computeLoraLinkMetrics,
  encodeLoraHexFrame,
  type LoraBandMhz,
  type SpreadingFactor,
  type BandwidthKhz,
  type LoraRadioConfig,
  type LoraSensorPayload,
  type LoraPacketFrame,
} from '@/lib/loraRadioEngine'
import { useLive } from '@/lib/ws'
import { apiGet } from '@/lib/api'
import { startSirenLoop, stopSirenLoop } from '@/lib/sirenAudio'
import type { SensorReading } from '@/lib/types'

export const LoRaPortal: React.FC = () => {
  const navigate = useNavigate()
  const { subscribe } = useLive()

  const [viewMode, setViewMode] = useState<'split' | 'pcb' | 'hill'>('split')
  const [autoBeacon, setAutoBeacon] = useState<boolean>(true)
  const [syncLiveSim, setSyncLiveSim] = useState<boolean>(false)
  const [gatewayLiveMode, setGatewayLiveMode] = useState<boolean>(false)
  const [lastNodeId, setLastNodeId] = useState<string>('LOCAL_BROWSER')
  const [sirenAudioEnabled, setSirenAudioEnabled] = useState<boolean>(true)

  // Completely offline radio & hill-station configuration
  const [radioConfig, setRadioConfig] = useState<LoraRadioConfig>({
    bandMhz: 433,
    sf: 10,
    bwKhz: 125,
    txPowerDbm: 20,
    distanceKm: 6.4,
    hillElevationM: 1180,
    rainIntensityPct: 35,
    networkBlackout: true, // Demonstrates zero-internet / zero-cellular offline operation by default
  })

  // Physical sensor payload on the 3D PCB
  const [sensorPayload, setSensorPayload] = useState<LoraSensorPayload>({
    soilPct: 62,
    rainPct: 45,
    crackMm: 2.4,
    tiltDeg: 0.8,
    vibration: 1,
    tempC: 22.6,
    humidityPct: 91,
    batteryV: 3.92,
    sirenActive: false,
  })

  const [txPulseTrigger, setTxPulseTrigger] = useState<number>(1)
  const [packetSeq, setPacketSeq] = useState<number>(101)
  const [packetLog, setPacketLog] = useState<LoraPacketFrame[]>([])
  const seededRef = React.useRef(false)

  // Loud Web Audio API emergency siren whenever sirenActive is true and audio is enabled
  useEffect(() => {
    if (!sensorPayload.sirenActive || !sirenAudioEnabled) {
      stopSirenLoop()
      return
    }
    startSirenLoop(0.55)
    return () => {
      stopSirenLoop()
    }
  }, [sensorPayload.sirenActive, sirenAudioEnabled])

  // Auto-trigger siren on Laptop/Browser LoRa Portal when an approved alert is dispatched over WS
  useEffect(() => {
    const unsubAlert = subscribe('alert', (payload: unknown) => {
      const ev = (payload as { event?: string })?.event
      if (ev === 'dispatched' || ev === 'acked') {
        setSensorPayload((prev) => ({ ...prev, sirenActive: true }))
        setTxPulseTrigger((t) => t + 1)
      }
    })
    return () => unsubAlert()
  }, [subscribe])

  // Optional live software simulator telemetry passthrough
  useEffect(() => {
    if (!syncLiveSim) return
    const unsub = subscribe('telemetry', (payload: unknown) => {
      const r = (payload as { reading?: SensorReading })?.reading
      if (!r) return
      setSensorPayload((prev) => ({
        ...prev,
        soilPct: r.soil_deep_pct,
        rainPct: r.rain_pct,
        crackMm: r.crack_mm,
        tiltDeg: Math.round(Math.hypot(r.tilt_x, r.tilt_y) * 10) / 10,
        vibration: r.vibration,
        tempC: r.temp_c ?? prev.tempC,
        humidityPct: r.humidity_pct ?? prev.humidityPct,
      }))
    })
    return () => unsub()
  }, [syncLiveSim, subscribe])

  const linkMetrics = useMemo(() => computeLoraLinkMetrics(radioConfig, 0), [radioConfig])

  const transmitLoRaPacket = useCallback(
    (overridePayload?: LoraSensorPayload) => {
      const activePayload = overridePayload ?? sensorPayload
      const jitter = (Math.random() - 0.5) * 1.4
      const m = computeLoraLinkMetrics(radioConfig, jitter)
      const crcOk = m.linkStatus !== 'LOST' && Math.random() * 100 <= m.packetSuccessPct

      setPacketSeq((prevSeq) => {
        const nextSeq = prevSeq + 1
        const hexFrame = encodeLoraHexFrame(nextSeq, activePayload)
        const frame: LoraPacketFrame = {
          seq: nextSeq,
          ts: new Date().toLocaleTimeString('en-GB', { hour12: false }),
          hop: 'NODE -> HILL_RELAY -> MONITOR',
          freqMhz: radioConfig.bandMhz,
          sf: radioConfig.sf,
          bwKhz: radioConfig.bwKhz,
          rssiDbm: m.rssiDbm,
          snrDb: m.snrDb,
          toaMs: m.timeOnAirMs,
          crcOk,
          payloadBytes: 22,
          hexFrame,
          decoded: { ...activePayload },
          offlineMode: radioConfig.networkBlackout,
        }
        setPacketLog((old) => [frame, ...old.slice(0, 39)])
        return nextSeq
      })
      setTxPulseTrigger((t) => t + 1)
    },
    [radioConfig, sensorPayload]
  )

  // Listen for real incoming packets relayed by backend /api/sensors/lora/rx (from lora_server.py)
  useEffect(() => {
    let active = true
    apiGet<Array<LoraPacketFrame & { node_id?: string }>>('/api/sensors/lora/packets?limit=20')
      .then((rows) => {
        if (!active || !Array.isArray(rows) || rows.length === 0) return
        setGatewayLiveMode(true)
        setAutoBeacon(false)
        setPacketLog(rows)
        const latest = rows[0]
        if (latest) {
          setPacketSeq(latest.seq)
          setSensorPayload(latest.decoded)
          if (latest.node_id) setLastNodeId(latest.node_id)
        }
      })
      .catch(() => {
        // Ignore in offline/mock mode
      })

    const unsubLora = subscribe('lora_packet', (payload: unknown) => {
      const pkt = payload as LoraPacketFrame & { node_id?: string }
      if (!pkt || typeof pkt.seq !== 'number' || !pkt.decoded) return
      setGatewayLiveMode(true)
      setAutoBeacon(false)
      setPacketSeq(pkt.seq)
      setSensorPayload(pkt.decoded)
      if (pkt.node_id) setLastNodeId(pkt.node_id)
      setRadioConfig((prev) => ({
        ...prev,
        bandMhz: (pkt.freqMhz as LoraBandMhz) || prev.bandMhz,
        sf: (pkt.sf as SpreadingFactor) || prev.sf,
        bwKhz: (pkt.bwKhz as BandwidthKhz) || prev.bwKhz,
      }))
      setPacketLog((old) => [pkt, ...old.slice(0, 39)])
      setTxPulseTrigger((t) => t + 1)
    })

    return () => {
      active = false
      unsubLora()
    }
  }, [subscribe])

  // Seed initial offline packet + periodic auto-beacon every 2.5s (when not receiving live gateway RX)
  useEffect(() => {
    if (!seededRef.current) {
      seededRef.current = true
      transmitLoRaPacket()
    }
    if (!autoBeacon || gatewayLiveMode) return
    const timer = setInterval(() => {
      transmitLoRaPacket()
    }, 2500)
    return () => clearInterval(timer)
  }, [autoBeacon, gatewayLiveMode, transmitLoRaPacket])

  const chartData = useMemo(() => {
    return [...packetLog]
      .reverse()
      .slice(-20)
      .map((p) => ({
        seq: `#${p.seq}`,
        rssi: p.rssiDbm,
        snr: p.snrDb,
        soil: p.decoded.soilPct,
        rain: p.decoded.rainPct,
      }))
  }, [packetLog])

  return (
    <div className="min-h-screen flex flex-col bg-[#060d13] text-ink">
      {/* Standalone Separate Portal Top Bar */}
      <header className="px-4 lg:px-6 py-2.5 bg-[#09141d] border-b border-line flex flex-wrap items-center justify-between gap-3 sticky top-0 z-40">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/mission')}
            className="px-2.5 py-1 bg-bg-2 hover:bg-bg-3 border border-line rounded-[2px] font-mono text-[11px] text-ink-2 hover:text-lime flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>CLIMATEGUARD PORTAL</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-[2px] bg-cyan-400 text-black flex items-center justify-center font-mono font-bold">
              <Radio className="w-4 h-4" />
            </div>
            <span className="font-display text-[19px] font-bold tracking-wider uppercase text-ink">
              ANTIGRAVITY · LORA OFFLINE RADIO PORTAL
            </span>
          </div>

          <TagChip variant={gatewayLiveMode ? 'lime' : radioConfig.networkBlackout ? 'amber' : 'lime'} size="xs">
            {gatewayLiveMode
              ? `LIVE LORA SERVER RX (${lastNodeId})`
              : radioConfig.networkBlackout
              ? 'ZERO INTERNET / CELLULAR BLACKOUT MODE'
              : 'OFFLINE RF MESH'}
          </TagChip>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Network Blackout Simulator Switch */}
          <button
            type="button"
            onClick={() =>
              setRadioConfig((c) => ({ ...c, networkBlackout: !c.networkBlackout }))
            }
            className={`px-3 py-1 rounded-[2px] border font-mono text-[10.5px] uppercase flex items-center gap-1.5 transition-all ${
              radioConfig.networkBlackout
                ? 'bg-amber/20 border-amber text-amber font-bold'
                : 'bg-bg-2 border-line text-ink-2 hover:text-ink'
            }`}
          >
            <WifiOff className="w-3.5 h-3.5" />
            <span>
              {radioConfig.networkBlackout ? 'NETWORK BLACKOUT: ON (100% OFFLINE)' : 'SIMULATE NETWORK BLACKOUT'}
            </span>
          </button>

          {/* 3D Viewport Layout Mode */}
          <div className="flex items-center bg-bg-0 border border-line rounded-[2px] p-0.5 font-mono text-[10.5px]">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`px-2 py-1 rounded-[2px] flex items-center gap-1 ${
                viewMode === 'split' ? 'bg-lime text-lime-ink font-bold' : 'text-ink-2 hover:text-ink'
              }`}
            >
              <Columns className="w-3 h-3" />
              <span>BOTH 3D</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pcb')}
              className={`px-2 py-1 rounded-[2px] flex items-center gap-1 ${
                viewMode === 'pcb' ? 'bg-cyan-400 text-black font-bold' : 'text-ink-2 hover:text-ink'
              }`}
            >
              <Cpu className="w-3 h-3" />
              <span>3D PCB</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('hill')}
              className={`px-2 py-1 rounded-[2px] flex items-center gap-1 ${
                viewMode === 'hill' ? 'bg-amber text-black font-bold' : 'text-ink-2 hover:text-ink'
              }`}
            >
              <Mountain className="w-3 h-3" />
              <span>HILL STATION</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Portal Body */}
      <div className="flex-1 p-4 lg:p-5 max-w-[1720px] mx-auto w-full space-y-4">
        {/* Offline Link Status Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 font-mono text-[11px]">
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[9px]">CELLULAR / WI-FI</div>
            <div className={`font-bold mt-0.5 ${radioConfig.networkBlackout ? 'text-risk-red' : 'text-amber'}`}>
              {radioConfig.networkBlackout ? 'NO NETWORK (0%)' : 'STANDBY'}
            </div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[9px]">LORA OFFLINE LINK</div>
            <div
              className={`font-bold mt-0.5 ${
                linkMetrics.linkStatus === 'LOST' ? 'text-risk-red' : 'text-lime'
              }`}
            >
              {linkMetrics.linkStatus} ({radioConfig.bandMhz} MHz)
            </div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[9px]">MONITOR RSSI</div>
            <div className="text-cyan-300 font-bold mt-0.5">{linkMetrics.rssiDbm} dBm</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[9px]">CHIRP SNR</div>
            <div className="text-lime font-bold mt-0.5">{linkMetrics.snrDb} dB</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[9px]">LINK MARGIN</div>
            <div className="text-amber font-bold mt-0.5">+{linkMetrics.linkMarginDb} dB</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[9px]">TIME ON AIR (22B)</div>
            <div className="text-ink font-bold mt-0.5">{linkMetrics.timeOnAirMs} ms</div>
          </div>
          <div className="p-2.5 bg-bg-1 border border-line rounded-[2px]">
            <div className="text-ink-3 text-[9px]">PACKETS DELIVERED</div>
            <div className="text-lime font-bold mt-0.5">
              #{packetSeq} ({linkMetrics.packetSuccessPct}%)
            </div>
          </div>
        </div>

        {/* 3D Simulation Dual Stage */}
        <div
          className={`grid gap-4 ${
            viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {(viewMode === 'split' || viewMode === 'pcb') && (
            <LoRaPcbBoard3D
              sensorPayload={sensorPayload}
              radioConfig={radioConfig}
              linkMetrics={linkMetrics}
              txPulseTrigger={txPulseTrigger}
              lastPacketSeq={packetSeq}
              className={viewMode === 'split' ? 'min-h-[500px]' : 'min-h-[600px]'}
            />
          )}

          {(viewMode === 'split' || viewMode === 'hill') && (
            <HillStationLoRa3D
              radioConfig={radioConfig}
              sensorPayload={sensorPayload}
              linkMetrics={linkMetrics}
              txPulseTrigger={txPulseTrigger}
              className={viewMode === 'split' ? 'min-h-[500px]' : 'min-h-[600px]'}
            />
          )}
        </div>

        {/* Lower Command Deck: Controls (Left 5 cols) + Offline Monitor & Signal Stream (Right 7 cols) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left: Hardware Sensor & LoRa RF Controls */}
          <div className="xl:col-span-5 space-y-4">
            <Panel
              title={<MicroLabel variant="accent">HARDWARE BOARD SENSORS &amp; LORA RADIO TUNER</MicroLabel>}
              titleRight={
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={gatewayLiveMode ? 'gate' : 'ghost'}
                    onClick={() => {
                      const next = !gatewayLiveMode
                      setGatewayLiveMode(next)
                      setAutoBeacon(!next)
                    }}
                  >
                    {gatewayLiveMode ? 'Live RX Mode' : 'Local Sim Mode'}
                  </Button>
                  <Button
                    size="sm"
                    variant={autoBeacon && !gatewayLiveMode ? 'primary' : 'ghost'}
                    icon={<Zap className="w-3 h-3" />}
                    onClick={() => {
                      setGatewayLiveMode(false)
                      setAutoBeacon(!autoBeacon)
                    }}
                  >
                    {autoBeacon && !gatewayLiveMode ? 'Auto TX (2.5s)' : 'Auto TX Off'}
                  </Button>
                  <Button
                    size="sm"
                    variant="gate"
                    icon={<Send className="w-3 h-3" />}
                    onClick={() => transmitLoRaPacket()}
                  >
                    Send Beacon
                  </Button>
                </div>
              }
            >
              <div className="space-y-4">
                {/* Sensor Controls driving the 3D PCB & Hill Station */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Slider
                    label="Soil Moisture Probe"
                    value={sensorPayload.soilPct}
                    min={0}
                    max={100}
                    step={2}
                    unit="%"
                    onChange={(v) => setSensorPayload((p) => ({ ...p, soilPct: v }))}
                  />
                  <Slider
                    label="Raindrop Sensor Plate"
                    value={sensorPayload.rainPct}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => setSensorPayload((p) => ({ ...p, rainPct: v }))}
                  />
                  <Slider
                    label="Crack Slide Potentiometer"
                    value={sensorPayload.crackMm}
                    min={0}
                    max={60}
                    step={0.5}
                    unit=" mm"
                    onChange={(v) => setSensorPayload((p) => ({ ...p, crackMm: v }))}
                  />
                  <Slider
                    label="MPU-6050 Slope Tilt"
                    value={sensorPayload.tiltDeg}
                    min={0}
                    max={25}
                    step={0.2}
                    unit="°"
                    onChange={(v) => setSensorPayload((p) => ({ ...p, tiltDeg: v }))}
                  />
                </div>

                {/* LoRa RF Parameters */}
                <div className="pt-3 border-t border-line space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-ink-3">BAND:</span>
                      {([433, 868, 915] as LoraBandMhz[]).map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setRadioConfig((c) => ({ ...c, bandMhz: b }))}
                          className={`px-2 py-0.5 rounded-[2px] border ${
                            radioConfig.bandMhz === b
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 font-bold'
                              : 'bg-bg-2 border-line text-ink-3'
                          }`}
                        >
                          {b}MHz
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-ink-3">BW:</span>
                      {([125, 250, 500] as BandwidthKhz[]).map((bw) => (
                        <button
                          key={bw}
                          type="button"
                          onClick={() => setRadioConfig((c) => ({ ...c, bwKhz: bw }))}
                          className={`px-2 py-0.5 rounded-[2px] border ${
                            radioConfig.bwKhz === bw
                              ? 'bg-lime/20 border-lime text-lime font-bold'
                              : 'bg-bg-2 border-line text-ink-3'
                          }`}
                        >
                          {bw}k
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Slider
                      label="Spreading Factor (SF)"
                      value={radioConfig.sf}
                      min={7}
                      max={12}
                      step={1}
                      unit=""
                      onChange={(v) => setRadioConfig((c) => ({ ...c, sf: v as SpreadingFactor }))}
                    />
                    <Slider
                      label="TX Power (PA)"
                      value={radioConfig.txPowerDbm}
                      min={2}
                      max={20}
                      step={1}
                      unit=" dBm"
                      onChange={(v) => setRadioConfig((c) => ({ ...c, txPowerDbm: v }))}
                    />
                    <Slider
                      label="Hill Station Distance"
                      value={radioConfig.distanceKm}
                      min={0.5}
                      max={22}
                      step={0.5}
                      unit=" km"
                      onChange={(v) => setRadioConfig((c) => ({ ...c, distanceKm: v }))}
                    />
                    <Slider
                      label="Hill Station Elevation"
                      value={radioConfig.hillElevationM}
                      min={600}
                      max={1800}
                      step={20}
                      unit=" m"
                      onChange={(v) => setRadioConfig((c) => ({ ...c, hillElevationM: v }))}
                    />
                  </div>
                </div>

                {/* Remote Siren LoRa Command + Live Simulator Toggle */}
                <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant={sensorPayload.sirenActive ? 'danger-ghost' : 'gate'}
                    icon={<Bell className="w-3 h-3" />}
                    onClick={() => {
                      const next = { ...sensorPayload, sirenActive: !sensorPayload.sirenActive }
                      setSensorPayload(next)
                      transmitLoRaPacket(next)
                    }}
                  >
                    {sensorPayload.sirenActive ? 'LoRa Cmd: SILENCE SIREN' : 'LoRa Cmd: TEST SIREN'}
                  </Button>

                  <button
                    type="button"
                    onClick={() => setSirenAudioEnabled(!sirenAudioEnabled)}
                    className={`px-2.5 py-1 rounded-[2px] border font-mono text-[10px] uppercase flex items-center gap-1 ${
                      sirenAudioEnabled
                        ? 'bg-amber/20 border-amber text-amber font-bold'
                        : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
                    }`}
                  >
                    {sirenAudioEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                    <span>{sirenAudioEnabled ? 'SIREN AUDIO: LOUD' : 'SIREN AUDIO: MUTED'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSyncLiveSim(!syncLiveSim)}
                    className={`px-2.5 py-1 rounded-[2px] border font-mono text-[10px] uppercase ${
                      syncLiveSim
                        ? 'bg-lime/20 border-lime text-lime font-bold'
                        : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
                    }`}
                  >
                    {syncLiveSim ? 'LIVE SIMULATOR SYNC: ON' : 'SYNC LIVE SIMULATOR'}
                  </button>
                </div>
              </div>
            </Panel>
          </div>

          {/* Right: Offline Monitor Receiver Console & Signal Charts */}
          <div className="xl:col-span-7 space-y-4">
            <Panel
              title={
                <div className="flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-lime" />
                  <MicroLabel variant="accent">OFFLINE MONITOR RECEIVER · RSSI / SNR &amp; TELEMETRY</MicroLabel>
                </div>
              }
              titleRight={
                <HatchBadge
                  label={linkMetrics.linkStatus === 'LOST' ? 'SIGNAL LOST' : 'OFFLINE RX OK'}
                  color={linkMetrics.linkStatus === 'LOST' ? 'red' : 'green'}
                  size="sm"
                />
              }
            >
              <div className="h-[175px] w-full bg-bg-2 border border-line rounded-[2px] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="2 2" stroke="#1b3727" />
                    <XAxis dataKey="seq" stroke="#62806c" fontSize={9} />
                    <YAxis stroke="#62806c" fontSize={9} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0a1a12',
                        borderColor: '#1b3727',
                        fontSize: '10px',
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                    <Line type="monotone" dataKey="rssi" name="RSSI (dBm)" stroke="#38bdf8" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="soil" name="Soil (%)" stroke="#c4f236" strokeWidth={2} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="rain" name="Rain (%)" stroke="#f2a93b" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title={
                <div className="flex items-center gap-2">
                  <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                  <MicroLabel variant="accent">DECODED LORA OFFLINE PACKET TERMINAL (22-BYTE CSS FRAMES)</MicroLabel>
                </div>
              }
              titleRight={
                <span className="font-mono text-[10px] text-lime flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> CRC-16 CCITT VERIFIED
                </span>
              }
            >
              <div className="max-h-[250px] overflow-y-auto space-y-1.5 font-mono text-[10.5px] pr-1">
                {packetLog.map((pkt, idx) => (
                  <div
                    key={`${pkt.seq}-${pkt.ts}-${idx}`}
                    className={`p-2 rounded-[2px] border ${
                      pkt.crcOk
                        ? 'bg-bg-2/90 border-line'
                        : 'bg-risk-red/10 border-risk-red/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-lime font-bold">
                        [{pkt.ts}] PKT #{pkt.seq} · {pkt.hop}
                      </span>
                      <span className="text-cyan-300">
                        {pkt.freqMhz}MHz SF{pkt.sf} | RSSI {pkt.rssiDbm} dBm | SNR {pkt.snrDb} dB |{' '}
                        <span className={pkt.crcOk ? 'text-lime' : 'text-risk-red'}>
                          {pkt.crcOk ? 'CRC OK' : 'DROPPED'}
                        </span>
                      </span>
                    </div>
                    <div className="text-ink-2 mt-0.5">
                      SOIL {pkt.decoded.soilPct.toFixed(0)}% · RAIN {pkt.decoded.rainPct.toFixed(0)}% · CRACK{' '}
                      {pkt.decoded.crackMm.toFixed(1)}mm · TILT {pkt.decoded.tiltDeg.toFixed(1)}° ·{' '}
                      {pkt.decoded.sirenActive ? 'SIREN ON' : 'SIREN OFF'} ·{' '}
                      <span className="text-amber">{pkt.offlineMode ? 'OFFLINE RF' : 'RELAY OK'}</span>
                    </div>
                    <div className="text-[9.5px] text-ink-3 truncate mt-0.5">HEX: {pkt.hexFrame}</div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  )
}

export default LoRaPortal
