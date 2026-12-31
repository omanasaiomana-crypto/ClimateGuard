import React, { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Send, Zap, ChevronDown, Radio } from 'lucide-react'
import clsx from 'clsx'
import { useAsOf } from '@/lib/asOfContext'
import { useRole } from '@/lib/roleContext'
import {
  useRiskOverview,
  usePendingPlans,
  usePlan,
  useDecision,
  useInjectEvent,
  useAsk,
  useNodes,
  useLoraPackets,
} from '@/hooks'
import { useLive } from '@/lib/ws'
import { Panel } from '@/components/cc/Panel'
import { MicroLabel } from '@/components/cc/MicroLabel'
import { TagChip } from '@/components/cc/TagChip'
import { Button } from '@/components/cc/Button'
import { HatchBadge } from '@/components/cc/HatchBadge'
import { LocationCard } from '@/components/cc/LocationCard'
import { TimelineScrubber } from '@/components/cc/TimelineScrubber'
import { AgentNode } from '@/components/cc/AgentNode'
import { RiskMap } from '@/components/map/RiskMap'
import { DualDigitalTwinDashboard } from '@/components/digitaltwin'
import { MOCK_LOCATIONS_SEED } from '@/mocks/seed'
import type { EventType, AskResponse } from '@/lib/types'

// Corridor options
const CORRIDORS = [
  { id: 'shiradi', name: 'Shiradi Ghat – NH75 Corridor, Sakleshpur', defaultCenter: [12.92, 75.68] },
  { id: 'charmadi', name: 'Charmadi Ghat – NH73 Corridor, Mudigere', defaultCenter: [13.08, 75.52] },
  { id: 'agumbe', name: 'Agumbe Ghat – SH37 Corridor, Thirthahalli', defaultCenter: [13.51, 75.09] },
  { id: 'kodagu', name: 'Kodagu Ghats – Madikeri Corridor', defaultCenter: [12.42, 75.73] },
]

// All 18 specialized agents in the ClimateGuard AI DAG
const AGENT_DAG = [
  { id: 'orch', name: 'Orchestrator', latency: 4, llm: false },
  { id: 'sentinel', name: 'Sentinel', latency: 12, llm: false },
  { id: 'terrain', name: 'Terrain/Geo', latency: 18, llm: false },
  { id: 'fusion', name: 'Data Fusion', latency: 15, llm: false },
  { id: 'health', name: 'Device Health', latency: 9, llm: false },
  { id: 'field', name: 'Field Intel', latency: 24, llm: false },
  { id: 'sim', name: 'Simulation', latency: 32, llm: false },
  { id: 'hazard', name: 'Hazard Interaction', latency: 19, llm: false },
  { id: 'analyst', name: 'Risk Analyst', latency: 28, llm: false },
  { id: 'impact', name: 'Impact', latency: 22, llm: false },
  { id: 'route', name: 'Route', latency: 16, llm: false },
  { id: 'resource', name: 'Resource', latency: 20, llm: false },
  { id: 'verifier', name: 'Verifier', latency: 14, llm: false },
  { id: 'planner', name: 'Planner', latency: 142, llm: true },
  { id: 'dispatcher', name: 'Dispatcher', latency: 210, llm: true },
  { id: 'learner', name: 'Learner', latency: 38, llm: false },
  { id: 'advisor', name: 'Climate Advisor', latency: 165, llm: true },
  { id: 'ask', name: 'Mission Q&A', latency: 180, llm: true },
]

export const MissionControl: React.FC = () => {
  const navigate = useNavigate()
  const { asOf } = useAsOf()
  const { role } = useRole()
  const { subscribe } = useLive()
  const [liveEvents, setLiveEvents] = useState<{ type: string; ts: string; data: unknown }[]>([])

  useEffect(() => {
    const types = ['telemetry', 'lora_packet', 'node_status', 'plan', 'alert', 'field_report', 'audit']
    const unsubs = types.map((t) =>
      subscribe(t, (data: unknown) => {
        setLiveEvents((prev) => [
          { type: t, ts: new Date().toISOString(), data },
          ...prev.slice(0, 19),
        ])
      })
    )
    return () => unsubs.forEach((u) => u())
  }, [subscribe])

  // State
  const [selectedCorridor, setSelectedCorridor] = useState<string>('shiradi')
  const [selectedScenario, setSelectedScenario] = useState<string>('heavy_monsoon')
  const [selectedLocationId, setSelectedLocationId] = useState<number | undefined>(undefined)
  const [sidebarTab, setSidebarTab] = useState<'hazards' | 'agents' | 'stream'>('hazards')
  const [stageMode, setStageMode] = useState<'map' | 'twins'>('twins')
  const [eventMenuOpen, setEventMenuOpen] = useState<boolean>(false)
  const [activeAgentTab, setActiveAgentTab] = useState<'graph' | 'ask'>('graph')
  const [decisionNotes, setDecisionNotes] = useState<string>('')
  const [askQuery, setAskQuery] = useState<string>('')
  const [askHistory, setAskHistory] = useState<{ q: string; a: string; sources: string[] }[]>([
    {
      q: 'Why is Sakleshpur / Shiradi Ghat flagged as RED?',
      a: 'Sakleshpur crossed the dual failure envelope: 3-day rainfall of 389 mm (≥ 300 mm threshold) coupled with deep soil saturation at 91.2% (≥ 88% threshold) and active slope creep detected on node-shiradi-01.',
      sources: ['Sentinel Agent', 'Physics FS = 0.88', 'IMD Red Threshold Matrix'],
    },
  ])

  // Timeline scrubber state
  const [timelineStep, setTimelineStep] = useState<number>(6) // T+24h
  const [isPlaying, setIsPlaying] = useState<boolean>(false)

  // Autoplay timer
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null
    if (isPlaying) {
      timer = setInterval(() => {
        setTimelineStep((prev) => (prev >= 12 ? 0 : prev + 1))
      }, 1800)
    }
    return () => {
      if (timer) clearInterval(timer)
    }
  }, [isPlaying])

  // Queries
  const { data: overview, refetch: refetchOverview } = useRiskOverview(asOf)
  const { data: pendingPlans, refetch: refetchPlans } = usePendingPlans()
  const { data: sensorNodes } = useNodes()
  const { data: loraPackets } = useLoraPackets(5)
  const activePlanId = pendingPlans && pendingPlans.length > 0 ? pendingPlans[0]!.id : 1
  const { data: planData } = usePlan(activePlanId)

  // Mutations
  const { mutate: submitDecision, isPending: isDecisionPending } = useDecision(activePlanId)
  const { mutate: injectEvent, isPending: isEventPending } = useInjectEvent(planData?.incident_id || 1)
  const { mutate: askMissionControl, isPending: isAskPending } = useAsk()

  const latestLoraPacket = loraPackets?.[0]

  const locationsList = useMemo(() => {
    const base = overview?.locations || []
    if (!sensorNodes || sensorNodes.length === 0) return base

    const nodeByLoc = new Map(
      sensorNodes
        .filter((n) => n.status === 'online' && n.latest)
        .map((n) => [n.location_id, n])
    )
    return base.map((loc) => {
      const liveNode = nodeByLoc.get(loc.location_id)
      if (!liveNode?.latest) return loc
      const latest = liveNode.latest
      let liveLevel = loc.level
      let liveScore = loc.risk_score
      let liveFs = loc.fs
      if (latest.level === 'Critical') {
        liveLevel = 'Red'
        liveScore = Math.max(loc.risk_score, 92)
        liveFs = Math.min(loc.fs, 0.86)
      } else if (latest.level === 'Warning') {
        liveLevel = loc.level === 'Red' ? 'Red' : 'Orange'
        liveScore = Math.max(loc.risk_score, 78)
        liveFs = Math.min(loc.fs, 1.02)
      } else if (latest.level === 'Watch' && loc.level === 'Green') {
        liveLevel = 'Yellow'
        liveScore = Math.max(loc.risk_score, 58)
      }
      return {
        ...loc,
        level: liveLevel,
        risk_score: liveScore,
        fs: liveFs,
        features: {
          ...loc.features,
          sm_deep_pct: latest.soil_deep_pct,
        },
      }
    })
  }, [overview?.locations, sensorNodes])

  // Road Network Status for Western Ghats
  const roadNetwork = [
    {
      id: 'nh75',
      name: 'NH75 Shiradi Ghat - Sakleshpur',
      impact: 'Impact T+12h',
      status: 'AT RISK',
      statusColor: 'text-amber',
      evacStatus: 'Evac route: CONDITIONAL (usable only before predicted impact window)',
    },
    {
      id: 'nh73',
      name: 'NH73 Charmadi Ghat - Mudigere',
      impact: 'Impact T+15h',
      status: 'BLOCKED',
      statusColor: 'text-risk-red',
      evacStatus: 'Evac route: UNUSABLE (rockfall at Hairpin 7)',
    },
    {
      id: 'sh37',
      name: 'SH37 Agumbe Ghat - Someshwara',
      impact: 'Impact T+20h',
      status: 'OPEN',
      statusColor: 'text-lime',
      evacStatus: 'Evac route: CLEAR (emergency corridor active)',
    },
  ]

  // Handlers for Scenario Event Injection
  const handleInjectEvent = (type: EventType) => {
    injectEvent(
      {
        type,
        location_id: selectedLocationId || 10,
        value: type === 'escalate_rain' ? 85 : 1,
      },
      {
        onSuccess: () => {
          refetchOverview()
          refetchPlans()
        },
      }
    )
  }

  // Handle Approvals
  const handleDecision = (decision: 'Approve' | 'RequestChanges' | 'Reject') => {
    if (!activePlanId) return
    submitDecision(
      {
        decision,
        notes: decisionNotes || `${decision} executed by ${role}`,
      },
      {
        onSuccess: () => {
          setDecisionNotes('')
          refetchPlans()
        },
      }
    )
  }

  // Handle Ask Mission Control
  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault()
    if (!askQuery.trim()) return

    const currentQ = askQuery
    setAskQuery('')

    askMissionControl(
      { question: currentQ, incident_id: 1 },
      {
        onSuccess: (res: AskResponse) => {
          setAskHistory((prev) => [
            {
              q: currentQ,
              a: res.answer,
              sources: res.sources || ['Orchestrator Verified Knowledge Base'],
            },
            ...prev,
          ])
        },
      }
    )
  }

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen">
      {/* Tactical Scenario Header Strip - Spacious & Calm */}
      <div className="px-4 lg:px-6 py-2.5 bg-bg-1 border-b border-line flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-display text-[18px] font-bold tracking-wider uppercase text-ink">
              MISSION CONTROL
            </span>
            <TagChip variant="lime" size="xs">
              ACTIVE
            </TagChip>
          </div>
          <span className="text-line-strong hidden sm:inline">|</span>

          {/* Corridor Select */}
          <select
            value={selectedCorridor}
            onChange={(e) => {
              const val = e.target.value
              setSelectedCorridor(val)
              const locMap: Record<string, number> = {
                shiradi: 2,
                charmadi: 3,
                agumbe: 10,
                kodagu: 16,
              }
              if (locMap[val]) {
                setSelectedLocationId(locMap[val])
              }
            }}
            className="bg-bg-2 border border-line rounded-[2px] px-3 py-1.5 font-mono text-[11.5px] text-lime focus:outline-none focus:ring-1 focus:ring-lime"
          >
            {CORRIDORS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Scenario Select */}
          <select
            value={selectedScenario}
            onChange={(e) => setSelectedScenario(e.target.value)}
            className="bg-bg-2 border border-line rounded-[2px] px-3 py-1.5 font-mono text-[11.5px] text-ink-2 focus:outline-none"
          >
            <option value="heavy_monsoon">24 h heavy monsoon rain (&ge; 220 mm)</option>
            <option value="cloudburst">Intense convective burst (80 mm/h)</option>
            <option value="sustained_spell">7-day antecedent saturation spell</option>
          </select>

          <Button
            variant="primary"
            size="sm"
            onClick={() => handleInjectEvent('escalate_rain')}
            loading={isEventPending}
          >
            Run Scenario
          </Button>

          <Button
            variant="gate"
            size="sm"
            onClick={() => handleInjectEvent('crack_report')}
          >
            Presenter Demo
          </Button>
        </div>

        {/* Right: Inject Event Menu & Actions */}
        <div className="flex items-center gap-2">
          {/* Inject Event Dropdown */}
          <div className="relative">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEventMenuOpen(!eventMenuOpen)}
              className="flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-amber" />
              <span>Inject Event</span>
              <ChevronDown className={clsx('w-3 h-3 text-ink-3 transition-transform', eventMenuOpen && 'rotate-180')} />
            </Button>

            {eventMenuOpen && (
              <div className="absolute right-0 top-full mt-1 w-64 bg-bg-1 border border-line rounded-[3px] shadow-2xl py-1 z-50">
                <div className="px-3 py-1.5 border-b border-line/60">
                  <MicroLabel variant="muted">SELECT HAZARD EVENT TO INJECT</MicroLabel>
                </div>
                {[
                  { type: 'escalate_rain', label: '+ Escalate Rain (400 mm)', desc: 'Increase rainfall rate across corridor' },
                  { type: 'crack_report', label: '+ Road Blockage (NH75)', desc: 'Report landslide debris & blocked hairpin' },
                  { type: 'crack_report', label: '+ Tension Crack (14 mm)', desc: 'Verified citizen report in village' },
                  { type: 'sensor_anomaly', label: '+ Piezometer Anomaly', desc: 'Pore pressure burst on active node' },
                  { type: 'node_offline', label: '+ Sensor Node Offline', desc: 'Simulate telemetry disconnect' },
                ].map((ev, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setEventMenuOpen(false)
                      handleInjectEvent(ev.type as EventType)
                    }}
                    className="w-full text-left px-3 py-2 text-ink-2 hover:text-lime hover:bg-bg-2 transition-colors flex flex-col group"
                  >
                    <span className="font-mono text-[11.5px] uppercase font-semibold text-ink group-hover:text-lime">
                      {ev.label}
                    </span>
                    <span className="text-[10px] text-ink-3 font-sans">
                      {ev.desc}
                    </span>
                  </button>
                ))}
                <div className="pt-1 mt-1 border-t border-line/60">
                  <button
                    type="button"
                    onClick={() => {
                      setEventMenuOpen(false)
                      handleInjectEvent('restore')
                    }}
                    className="w-full text-left px-3 py-1.5 font-mono text-[11px] uppercase text-risk-red hover:bg-risk-red/10 transition-colors"
                  >
                    Restore Nominal Baseline
                  </button>
                </div>
              </div>
            )}
          </div>

          <Button
            variant="danger-ghost"
            size="sm"
            onClick={() => handleInjectEvent('restore')}
            title="Restore sensors to nominal baseline"
          >
            Restore
          </Button>
        </div>
      </div>

      {/* Live LoRa Station Telemetry Strip (Updates across whole Mission Control) */}
      {(latestLoraPacket || (sensorNodes && sensorNodes.some((n) => n.status === 'online' && n.latest))) && (
        <div className="px-4 lg:px-6 py-2 bg-bg-1/90 border-b border-lime/30 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 text-lime font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>
                {latestLoraPacket
                  ? `LIVE LORA RX #${latestLoraPacket.seq} (${latestLoraPacket.node_id || 'node-shiradi-01'})`
                  : 'LIVE SENSOR NODE TELEMETRY'}
              </span>
            </span>
            {latestLoraPacket ? (
              <>
                <span className="text-ink-2">
                  RAIN <strong className="text-sky-300">{latestLoraPacket.decoded.rainPct.toFixed(0)}%</strong> ·
                  SOIL <strong className="text-lime">{latestLoraPacket.decoded.soilPct.toFixed(0)}%</strong> ·
                  CRACK <strong className="text-amber">{latestLoraPacket.decoded.crackMm.toFixed(1)}mm</strong> ·
                  TILT <strong className="text-ink">{latestLoraPacket.decoded.tiltDeg.toFixed(1)}°</strong>
                </span>
                <span className="text-cyan-300">
                  {latestLoraPacket.freqMhz}MHz SF{latestLoraPacket.sf} · RSSI {latestLoraPacket.rssiDbm} dBm ·{' '}
                  <span className={latestLoraPacket.crcOk ? 'text-lime' : 'text-risk-red'}>
                    {latestLoraPacket.crcOk ? 'CRC OK' : 'DROPPED'}
                  </span>
                </span>
              </>
            ) : (
              (() => {
                const onlineNode = sensorNodes?.find((n) => n.status === 'online' && n.latest)
                const lat = onlineNode?.latest
                return lat ? (
                  <span className="text-ink-2">
                    {onlineNode?.node_id} · RAIN {lat.rain_pct}% · SOIL {lat.soil_deep_pct}% · CRACK {lat.crack_mm}mm · LEVEL{' '}
                    <strong className="text-amber">{lat.level}</strong>
                  </span>
                ) : null
              })()
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/lora-portal')}
              className="px-2 py-0.5 bg-lime/15 hover:bg-lime/25 border border-lime/50 rounded-[2px] text-lime text-[10px] font-bold"
            >
              OPEN LORA PORTAL
            </button>
            <button
              type="button"
              onClick={() => navigate('/sensors')}
              className="px-2 py-0.5 bg-bg-2 hover:bg-bg-3 border border-line rounded-[2px] text-ink-2 text-[10px]"
            >
              SENSOR MESH
            </button>
          </div>
        </div>
      )}

      {/* 2-Column Spacious Tactical Command Layout */}
      <div className="flex-1 p-4 lg:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* MAIN STAGE: DUAL DIGITAL TWIN OR TACTICAL MAP, SCRUBBER, AND RESPONSE PLAN (8 cols) */}
        <div className="xl:col-span-8 flex flex-col gap-4">
          {/* Stage Switcher: Dual Digital Twins vs 2D Tactical Map */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-1 border border-line px-3 py-2 rounded-[2px]">
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <MicroLabel variant="accent">DASHBOARD STAGE:</MicroLabel>
              <button
                type="button"
                onClick={() => setStageMode('twins')}
                className={clsx(
                  'px-2.5 py-1 rounded-[2px] border transition-colors',
                  stageMode === 'twins'
                    ? 'bg-lime text-lime-ink border-lime font-bold'
                    : 'bg-bg-2 border-line text-ink-2 hover:text-ink'
                )}
              >
                DUAL 3D DIGITAL TWINS (REAL-WORLD API + HARDWARE)
              </button>
              <button
                type="button"
                onClick={() => setStageMode('map')}
                className={clsx(
                  'px-2.5 py-1 rounded-[2px] border transition-colors',
                  stageMode === 'map'
                    ? 'bg-lime text-lime-ink border-lime font-bold'
                    : 'bg-bg-2 border-line text-ink-2 hover:text-ink'
                )}
              >
                2D TACTICAL CORRIDOR MAP
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate('/digital-twin')}
              className="font-mono text-[10.5px] text-cyan-300 hover:text-lime underline"
            >
              Open Fullscreen Dual Digital Twin &rarr;
            </button>
          </div>

          {stageMode === 'twins' ? (
            <DualDigitalTwinDashboard compact={true} />
          ) : (
            <RiskMap
              locations={locationsList}
              selectedId={selectedLocationId}
              onSelectLocation={(id) => setSelectedLocationId(id)}
              height={440}
            />
          )}

          {/* Timeline Scrubber */}
          <TimelineScrubber
            currentStep={timelineStep}
            totalSteps={13}
            stepLabel={`T+${timelineStep * 4}h`}
            dateLabel="31 Jul 2024"
            metricsLabel={`rain ${timelineStep * 1.8} mm/h · cum ${timelineStep * 28} mm · sat ${(0.65 + timelineStep * 0.02).toFixed(2)} · failed ${timelineStep * 85} cells · runout ${timelineStep * 1150} cells`}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying(!isPlaying)}
            onStepChange={(step) => setTimelineStep(step)}
            onReset={() => setTimelineStep(0)}
          />

          {/* Response Plan & Amber Human Gate */}
          <Panel
            title={
              <div className="flex items-center gap-2.5">
                <MicroLabel variant="accent">RESPONSE PLAN</MicroLabel>
                <span className="font-mono text-[11.5px] text-lime font-bold">
                  PLAN V{planData?.version || 1}
                </span>
                <HatchBadge
                  label={planData?.status || 'PENDING_APPROVAL'}
                  color="amber"
                  borderColor="border-amber"
                  textColor="text-amber"
                  hatched={true}
                  icon="Clock"
                  size="sm"
                />
                <span className="font-mono text-[11px] text-ink-3">
                  SCORE <span className="text-risk-red font-bold">{planData?.risk_score || 74}/100</span> · CONF <span className="text-lime">{planData?.confidence?.value ? (planData.confidence.value * 100).toFixed(0) : 80}%</span>
                </span>
              </div>
            }
            className="flex-1"
          >
            <div className="space-y-4">
              {/* Situation & Intent */}
              <div className="space-y-2 text-[13px] font-sans">
                <p className="text-ink leading-relaxed">
                  <span className="font-mono text-[11px] text-lime font-bold uppercase mr-1.5 px-1.5 py-0.5 bg-lime/10 border border-lime/30 rounded-[2px]">
                    Situation
                  </span>
                  {planData?.summary?.situation ||
                    'A HIGH landslide risk (score 74/100, confidence 80%) threatens 3 villages and 2 critical roads in the Shiradi Ghat corridor, with an estimated 14,000 persons exposed; the evacuation route remains CONDITIONAL.'}
                </p>
                <p className="text-ink-2 leading-relaxed">
                  <span className="font-mono text-[11px] text-amber font-bold uppercase mr-1.5 px-1.5 py-0.5 bg-amber/10 border border-amber/30 rounded-[2px]">
                    Intent
                  </span>
                  {planData?.summary?.intent ||
                    'Immediately close NH75 Shiradi Ghat to non-essential transport, pre-position NDRF Team Alpha at Sakleshpur, issue a HIGH advisory in English, Kannada, and Hindi, and deploy engineers for slope verification.'}
                </p>
              </div>

              {/* AMBER HUMAN GATE BOX */}
              <div className="p-4 bg-amber/10 border border-amber/60 rounded-[3px] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber animate-pulse" />
                    <span className="font-mono text-[12px] font-bold text-amber tracking-wider uppercase">
                      HUMAN GATE — APPROVAL BOUND TO V{planData?.version || 1}
                    </span>
                  </div>
                  <TagChip variant="amber" size="xs">
                    CONSEQUENTIAL ACTIONS LOCKED
                  </TagChip>
                </div>

                {/* Decision input */}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={decisionNotes}
                    onChange={(e) => setDecisionNotes(e.target.value)}
                    placeholder="Enter official decision notes (logged in tamper-evident audit)..."
                    className="flex-1 bg-bg-0 border border-amber/50 rounded-[2px] px-3 py-1.5 text-[12px] font-mono text-ink placeholder:text-ink-3 focus:outline-none focus:ring-1 focus:ring-amber"
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      variant="gate"
                      size="sm"
                      loading={isDecisionPending}
                      onClick={() => handleDecision('Approve')}
                    >
                      Approve V{planData?.version || 1}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={isDecisionPending}
                      onClick={() => handleDecision('RequestChanges')}
                    >
                      Changes
                    </Button>
                    <Button
                      variant="danger-ghost"
                      size="sm"
                      loading={isDecisionPending}
                      onClick={() => handleDecision('Reject')}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* CONTEXT WORKSPACE (4 cols) */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          {/* Workspace Tabs - Sleek & Refined */}
          <div className="flex items-center border-b border-line bg-bg-1/90 rounded-t-[3px] p-1 gap-1">
            <button
              type="button"
              onClick={() => setSidebarTab('hazards')}
              className={clsx(
                'flex-1 py-1.5 px-2 rounded-[2px] font-mono text-[11px] uppercase font-semibold tracking-wider transition-all text-center',
                sidebarTab === 'hazards'
                  ? 'bg-bg-2 text-lime border-b-2 border-b-lime shadow-sm'
                  : 'text-ink-3 hover:text-ink hover:bg-bg-2/50'
              )}
            >
              Hazards &amp; Roads ({locationsList.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('agents')}
              className={clsx(
                'flex-1 py-1.5 px-2 rounded-[2px] font-mono text-[11px] uppercase font-semibold tracking-wider transition-all text-center',
                sidebarTab === 'agents'
                  ? 'bg-bg-2 text-lime border-b-2 border-b-lime shadow-sm'
                  : 'text-ink-3 hover:text-ink hover:bg-bg-2/50'
              )}
            >
              Agent Intel
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('stream')}
              className={clsx(
                'flex-1 py-1.5 px-2 rounded-[2px] font-mono text-[11px] uppercase font-semibold tracking-wider transition-all text-center',
                sidebarTab === 'stream'
                  ? 'bg-bg-2 text-lime border-b-2 border-b-lime shadow-sm'
                  : 'text-ink-3 hover:text-ink hover:bg-bg-2/50'
              )}
            >
              Live Feed
            </button>
          </div>

          {/* TAB 1: HAZARDS & ROADS */}
          {sidebarTab === 'hazards' && (
            <div className="flex flex-col gap-4">
              <Panel
                title={<MicroLabel variant="accent">PRIORITISED GHAT LOCATIONS</MicroLabel>}
                noPadding
                className="flex-1"
              >
                <div className="p-3 space-y-2 max-h-[460px] overflow-y-auto no-scrollbar">
                  {locationsList.map((loc) => {
                    const seed = MOCK_LOCATIONS_SEED.find((s) => s.id === loc.location_id)
                    return (
                      <LocationCard
                        key={loc.location_id}
                        id={loc.location_id}
                        name={loc.name}
                        district={loc.district}
                        level={loc.level}
                        riskScore={loc.risk_score}
                        fs={loc.fs}
                        slopeDeg={seed?.slope_deg ?? 34}
                        population={seed?.population_5km ?? 15000}
                        inRunout={loc.level === 'Red' || loc.level === 'Orange'}
                        selected={selectedLocationId === loc.location_id}
                        onClick={() => setSelectedLocationId(loc.location_id)}
                      />
                    )
                  })}
                </div>
              </Panel>

              <Panel
                title={<MicroLabel>ROAD NETWORK &amp; EVACUATION ROUTES</MicroLabel>}
                className="bg-bg-1"
              >
                <div className="space-y-3">
                  {roadNetwork.map((road) => (
                    <div
                      key={road.id}
                      className="p-3 bg-bg-2 border border-line rounded-[2px] font-mono text-[11.5px] space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink">{road.name}</span>
                        <span className={`font-semibold ${road.statusColor}`}>
                          {road.status}
                        </span>
                      </div>
                      <div className="text-ink-3 text-[10.5px]">{road.impact}</div>
                      <div className="text-[10.5px] text-ink-2 pt-1 border-t border-line/40">
                        {road.evacStatus}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* TAB 2: AGENT INTEL & Q&A */}
          {sidebarTab === 'agents' && (
            <Panel
              title={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveAgentTab('graph')}
                    className={`font-mono text-[11px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-[2px] ${
                      activeAgentTab === 'graph'
                        ? 'bg-lime text-lime-ink'
                        : 'text-ink-3 hover:text-ink'
                    }`}
                  >
                    18-AGENT DAG
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAgentTab('ask')}
                    className={`font-mono text-[11px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-[2px] ${
                      activeAgentTab === 'ask'
                        ? 'bg-lime text-lime-ink'
                        : 'text-ink-3 hover:text-ink'
                    }`}
                  >
                    ASK MISSION CONTROL
                  </button>
                </div>
              }
              className="flex-1"
            >
              {activeAgentTab === 'graph' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-mono text-ink-3 border-b border-line pb-1.5">
                    <span>18 SPECIALISTS ACTIVE</span>
                    <span className="text-lime">DETERMINISTIC TOOLS VERIFIED</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 max-h-[500px] overflow-y-auto no-scrollbar">
                    {AGENT_DAG.map((agent) => (
                      <AgentNode
                        key={agent.id}
                        label={agent.name}
                        status="active"
                        latencyMs={agent.latency}
                        usesLlm={agent.llm}
                        onClick={() => navigate('/agents')}
                        className="cursor-pointer hover:border-lime"
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col h-full space-y-3">
                  <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[440px] text-[11.5px] font-mono no-scrollbar">
                    {askHistory.map((item, idx) => (
                      <div key={idx} className="p-3 bg-bg-2 border border-line rounded-[2px] space-y-1.5">
                        <div className="text-lime font-semibold">Q: {item.q}</div>
                        <div className="text-ink-2 leading-relaxed">{item.a}</div>
                        <div className="flex flex-wrap gap-1 text-[10px] text-ink-3 pt-1 border-t border-line/40">
                          <span>SOURCES:</span>
                          {item.sources.map((s, i) => (
                            <span key={i} className="text-amber">[{s}]</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAsk} className="flex gap-2 pt-2 border-t border-line">
                    <input
                      type="text"
                      value={askQuery}
                      onChange={(e) => setAskQuery(e.target.value)}
                      placeholder="Ask mission question..."
                      className="flex-1 bg-bg-0 border border-line rounded-[2px] px-3 py-1.5 text-[11.5px] font-mono text-ink placeholder:text-ink-3 focus:outline-none focus:ring-1 focus:ring-lime"
                    />
                    <Button variant="primary" size="sm" loading={isAskPending} type="submit">
                      <Send className="w-3.5 h-3.5" />
                    </Button>
                  </form>
                </div>
              )}
            </Panel>
          )}

          {/* TAB 3: LIVE STREAM */}
          {sidebarTab === 'stream' && (
            <Panel
              title={<MicroLabel>LIVE TELEMETRY &amp; TOOL CALL STREAM</MicroLabel>}
              className="flex-1"
              noPadding
            >
              <div className="p-3 space-y-2 max-h-[560px] overflow-y-auto font-mono text-[11px] no-scrollbar">
                {liveEvents.length > 0 ? (
                  liveEvents.slice(0, 15).map((ev, i) => (
                    <div
                      key={i}
                      className="p-2.5 bg-bg-2 border border-line/60 rounded-[2px] hover:border-lime/30 transition-colors"
                    >
                      <div className="flex items-center justify-between text-ink-3 text-[10px]">
                        <span className="text-lime font-bold">#{ev.type.toUpperCase()}</span>
                        <span>{ev.ts ? new Date(ev.ts).toLocaleTimeString() : 'JUST NOW'}</span>
                      </div>
                      <div className="text-ink mt-1 break-words">
                        {typeof ev.data === 'string' ? ev.data : JSON.stringify(ev.data).slice(0, 100)}
                      </div>
                    </div>
                  ))
                ) : (
                  <>
                    <div className="p-2.5 bg-bg-2 border border-line/60 rounded-[2px]">
                      <div className="flex items-center justify-between text-ink-3 text-[10px]">
                        <span className="text-lime font-bold">#01 DISPATCHER</span>
                        <span>10:14:02 IST</span>
                      </div>
                      <div className="text-ink-2 mt-1">
                        Alert draft translated into Kannada (kn) and Hindi (hi) · flagged for human sign-off.
                      </div>
                    </div>
                    <div className="p-2.5 bg-bg-2 border border-line/60 rounded-[2px]">
                      <div className="flex items-center justify-between text-ink-3 text-[10px]">
                        <span className="text-amber font-bold">#02 FIELD INTEL</span>
                        <span>10:12:45 IST</span>
                      </div>
                      <div className="text-ink-2 mt-1">
                        Citizen report R-402 verified: 12 mm tension crack at Hairpin 4, Shiradi Ghat.
                      </div>
                    </div>
                    <div className="p-2.5 bg-bg-2 border border-line/60 rounded-[2px]">
                      <div className="flex items-center justify-between text-ink-3 text-[10px]">
                        <span className="text-lime font-bold">#03 SIMULATION</span>
                        <span>10:11:18 IST</span>
                      </div>
                      <div className="text-ink-2 mt-1">
                        Physics FS recomputed: 71 cells failed (&lt; 1.0) on 38° slope.
                      </div>
                    </div>
                  </>
                )}
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}

export default MissionControl
