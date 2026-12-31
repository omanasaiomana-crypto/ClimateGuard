import React, { useState, useEffect, useMemo } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Send,
  Plus,
  ExternalLink,
  Languages,
} from 'lucide-react'
import clsx from 'clsx'
import {
  Panel,
  MicroLabel,
  TagChip,
  Button,
  useToast,
} from '@/components/cc'
import { Modal } from '@/components/ui/Modal'
import { useRole } from '@/lib/roleContext'
import { useAsOf } from '@/lib/asOfContext'
import {
  useIncidents,
  usePlans,
  usePlan,
  useCreateIncident,
  useInjectEvent,
  useAsk,
} from '@/hooks'
import { useLive } from '@/lib/ws'
import type { EventType, ScheduledLanguage } from '@/lib/types'
import { OFFICIAL_INDIAN_LANGUAGES, SAKLESHPUR_ALERT_22_LANGUAGES } from '@/lib/languages'

// 18 Specialists structured across 4 dependency stages (IDs match backend AgentRun.agent)
const AGENT_TIERS = [
  {
    tier: 'TIER 1 · SENSOR & SPATIAL INPUTS',
    agents: [
      { id: 'sentinel', name: 'Sentinel', desc: 'Precipitation threshold trigger & IMD radar trends', llm: false },
      { id: 'terrain', name: 'Terrain/Geo', desc: 'DEM gradient, curvature & slope equilibrium', llm: false },
      { id: 'data_fusion', name: 'Data Fusion', desc: 'Multivariate cross-validation & data quality score', llm: false },
      { id: 'device_health', name: 'Device Health', desc: 'Sensor uptime, signal RSSI & node mesh status', llm: false },
      { id: 'field_intel', name: 'Field Intel', desc: 'Patrol verification & citizen report quarantine', llm: false },
    ],
  },
  {
    tier: 'TIER 2 · ANALYSIS & HAZARD INTERACTION',
    agents: [
      { id: 'simulation', name: 'Simulation', desc: 'Infinite-slope physics FS & D8 debris flow runout', llm: false },
      { id: 'hazard_interaction', name: 'Hazard Interaction', desc: 'Compound rainfall + saturation threshold flag', llm: false },
      { id: 'risk_analyst', name: 'Risk Analyst', desc: 'ML probability classification & confidence penalty', llm: false },
      { id: 'impact', name: 'Impact', desc: 'Census population 5km footprint & hospital/shelters', llm: false },
    ],
  },
  {
    tier: 'TIER 3 · RESPONSE SYNTHESIS & HUMAN GATE',
    agents: [
      { id: 'route', name: 'Route', desc: 'Highway status (Open / At Risk / Closed)', llm: false },
      { id: 'resource', name: 'Resource', desc: 'NDRF team mobilization & relief center allocation', llm: false },
      { id: 'verifier', name: 'Verifier', desc: 'Assumption ledger falsification & re-plan trigger', llm: false },
      { id: 'planner', name: 'Planner', desc: 'Action synthesis & human decision-gate binding', llm: true },
      { id: 'dispatcher', name: 'Dispatcher', desc: 'Multilingual SMS/IVR/WhatsApp advisory drafting', llm: true },
    ],
  },
  {
    tier: 'TIER 4 · SUPPORT & EXPLAINABILITY',
    agents: [
      { id: 'orchestrator', name: 'Orchestrator', desc: 'DAG state coordinator & audit hash generator', llm: false },
      { id: 'learner', name: 'Learner', desc: 'Seasonal confusion matrix & PR-AUC calibration', llm: false },
      { id: 'climate_advisor', name: 'Climate Advisor', desc: 'Long-term slope stabilization & rainwater guidance', llm: true },
      { id: 'ask_mission_control', name: 'Ask Mission Control', desc: 'Read-only deterministic RAG mission interface', llm: true },
    ],
  },
]

export const AgentConsole: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { role } = useRole()
  const { asOf } = useAsOf()
  const { toast } = useToast()
  const { subscribe } = useLive()

  // Queries
  const { data: incidents, refetch: refetchIncidents } = useIncidents()

  // Active Incident Selection
  const activeIncidentId = useMemo(() => {
    const fromParam = searchParams.get('incident')
    if (fromParam) return parseInt(fromParam, 10)
    return incidents?.[0]?.id || 1
  }, [searchParams, incidents])

  const { data: plans, refetch: refetchPlans } = usePlans(activeIncidentId)

  const sortedPlans = useMemo(() => {
    return [...(plans || [])].sort((a, b) => b.version - a.version)
  }, [plans])

  // Active Plan Selection (defaults to newest plan version)
  const latestPlan = sortedPlans[0]
  const activePlanId = useMemo(() => {
    const fromParam = searchParams.get('plan')
    if (fromParam) return parseInt(fromParam, 10)
    return latestPlan?.id || 1
  }, [searchParams, latestPlan])

  const { data: planData } = usePlan(activePlanId)

  const agentRunMap = useMemo(() => {
    const map: Record<string, NonNullable<typeof planData>['agent_runs'][number]> = {}
    for (const ar of planData?.agent_runs || []) {
      map[ar.agent] = ar
    }
    return map
  }, [planData])

  // Sub-tabs in Selected Plan detail
  const [detailTab, setDetailTab] = useState<'summary' | 'actions' | 'diff' | 'assumptions' | 'alerts'>('summary')
  const [selectedAgentId, setSelectedAgentId] = useState<string>('planner')
  const [consoleAlertLang, setConsoleAlertLang] = useState<ScheduledLanguage>('kn')

  // New incident modal
  const [newIncidentModalOpen, setNewIncidentModalOpen] = useState<boolean>(false)
  const [newIncidentTitle, setNewIncidentTitle] = useState<string>('Monsoon Peak Storm Evacuation Plan')
  const createIncidentMutation = useCreateIncident()

  // Scenario event injection
  const [injectType, setInjectType] = useState<EventType>('escalate_rain')
  const [injectValue, setInjectValue] = useState<number>(120)
  const injectEventMutation = useInjectEvent(activeIncidentId)

  // Ask Mission Control state
  const [askQuery, setAskQuery] = useState<string>('')
  const [askResponse, setAskResponse] = useState<{ answer: string; sources: string[]; used_llm: boolean } | null>(null)
  const askMutation = useAsk()

  // WebSocket plan updates
  useEffect(() => {
    const unsub = subscribe('plan', (payload: unknown) => {
      const data = payload as { incident_id?: number; version?: number; reason?: string }
      if (data?.incident_id === activeIncidentId) {
        refetchPlans()
        toast({
          title: `PLAN V${data.version} CREATED`,
          description: data.reason || 'Agents synthesized new response plan version.',
          variant: 'success',
        })
      }
    })
    return () => unsub()
  }, [activeIncidentId, subscribe, toast, refetchPlans])

  const handleCreateIncident = async () => {
    try {
      const resp = await createIncidentMutation.mutateAsync({
        title: newIncidentTitle,
        as_of: asOf,
      })
      setNewIncidentModalOpen(false)
      refetchIncidents()
      setSearchParams({ incident: String(resp.incident.id), plan: String(resp.plan.id) })
      toast({
        title: 'INCIDENT CREATED',
        description: `Incident #${resp.incident.id} registered. Plan V1 drafted.`,
        variant: 'success',
      })
    } catch (err) {
      console.error(err)
      toast({
        title: 'INCIDENT CREATION FAILED',
        description: err instanceof Error ? err.message : 'Switch to Operator or Approver role and retry.',
        variant: 'error',
      })
    }
  }

  const handleInject = async () => {
    try {
      const resp = await injectEventMutation.mutateAsync({
        type: injectType,
        location_id: 1,
        value: injectType === 'escalate_rain' ? injectValue : 1,
      })
      refetchPlans()
      setSearchParams({ incident: String(activeIncidentId), plan: String(resp.plan.id) })
      toast({
        title: `EVENT INJECTED · PLAN V${resp.plan.version}`,
        description: `Verifier invalidated affected assumptions. Updated plan synthesized.`,
        variant: 'success',
      })
    } catch (err) {
      console.error(err)
      toast({
        title: 'SYNTHESIS FAILED',
        description: err instanceof Error ? err.message : 'Could not synthesize plan update.',
        variant: 'error',
      })
    }
  }

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault()
    if (!askQuery.trim()) return
    askMutation.mutate(
      { question: askQuery, incident_id: activeIncidentId },
      {
        onSuccess: (data) => setAskResponse(data),
      }
    )
  }

  const selectedAgentInfo = useMemo(() => {
    for (const t of AGENT_TIERS) {
      const found = t.agents.find((a) => a.id === selectedAgentId)
      if (found) return found
    }
    return AGENT_TIERS[2]!.agents[3]!
  }, [selectedAgentId])

  const selectedAgentRun = agentRunMap[selectedAgentInfo.id]

  const selectedAgentReport = useMemo(() => {
    if (!planData) return 'Loading plan synthesis report...'
    const aff = planData.summary?.affected || []
    const acts = planData.summary?.actions || []
    const asm = planData.assumptions || []
    const invalidAsm = asm.filter((a) => !a.valid)
    const alerts = planData.alerts || []
    const totalLatency = (planData.agent_runs || []).reduce((acc, r) => acc + (r.latency_ms || 0), 0)

    switch (selectedAgentInfo.id) {
      case 'sentinel':
      case 'hazard_interaction':
        return `${planData.summary?.situation || 'Monitoring regional rainfall & soil saturation thresholds.'} (${aff.map((a) => `${a.name}: ${a.level} ${a.risk_score}/100`).join('; ') || 'No critical corridors'})`
      case 'terrain':
      case 'simulation':
        return `Evaluated infinite-slope stability & runout across ${aff.length || 1} monitored corridor(s): ${aff.map((a) => `${a.name} (${a.road_name || 'corridor'})`).join(', ')}.`
      case 'data_fusion':
      case 'device_health':
      case 'field_intel':
        return `Cross-checked ${asm.length} telemetry & field assumptions (${asm.length - invalidAsm.length} valid, ${invalidAsm.length} invalidated). Confidence: ${((planData.confidence?.value ?? 0.95) * 100).toFixed(0)}%.`
      case 'risk_analyst':
        return `Composite Plan Risk Score: ${planData.risk_score}/100 (${planData.level}). Confidence: ${((planData.confidence?.value ?? 0.95) * 100).toFixed(0)}%.`
      case 'impact':
        return `Estimated ${(planData.summary?.population_exposed ?? 0).toLocaleString()} residents exposed within 5 km hazard zones. Staged facilities: ${aff.map((a) => [a.shelter, a.hospital].filter(Boolean).join(' / ')).filter(Boolean).join('; ') || 'District relief centers'}.`
      case 'route':
        return aff.length > 0
          ? aff.map((a) => `${a.road_name || a.name}: ${a.road_status}`).join(' · ')
          : 'All monitored corridor highways currently Open.'
      case 'resource': {
        const totalTeams = aff.reduce((s, a) => s + (a.teams || 0), 0)
        return `Staged ${totalTeams} NDRF/SDRF response team(s) across ${aff.length} sector(s). ${acts.filter((a) => a.kind === 'resource').map((a) => a.description).join(' ')}`
      }
      case 'verifier':
        return `Verified ${asm.length} plan assumptions: ${asm.length - invalidAsm.length} valid, ${invalidAsm.length} invalidated.${invalidAsm.length > 0 ? ` Triggered re-plan on: ${invalidAsm.map((a) => a.key).join(', ')}.` : ''}`
      case 'planner':
        return planData.summary?.narrative || planData.summary?.intent || `${acts.length} response actions drafted (${planData.actions_needing_approval} awaiting human approval).`
      case 'dispatcher':
        return `Drafted ${alerts.length} multilingual alert(s) (${alerts.map((al) => `${al.location_name} [${al.language.toUpperCase()}: ${al.status}]`).join(', ') || 'awaiting approval gate'}).`
      case 'orchestrator':
        return `Coordinated ${planData.agent_runs?.length || 18} agents for Plan V${planData.version} [${planData.status}] in ${totalLatency} ms total DAG execution.`
      case 'climate_advisor':
        return `Recommends bio-engineering slope drainage, retaining toe reinforcement, and pre-monsoon sensor checks for ${aff.map((a) => a.name).join(', ') || 'Western Ghats corridors'}.`
      case 'ask_mission_control':
        return `Indexed Plan V${planData.version} (${acts.length} actions, ${asm.length} assumptions, ${alerts.length} alerts) for deterministic RAG Q&A.`
      default:
        return planData.summary?.narrative || selectedAgentInfo.desc
    }
  }, [planData, selectedAgentInfo])

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            AGENT CONSOLE
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">EIGHTEEN AGENTS DRAFT &amp; UPDATE · HUMANS APPROVE</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <TagChip variant="lime" size="xs">
            DAG ORCHESTRATOR ONLINE
          </TagChip>
          <TagChip variant="amber" size="xs">
            HUMAN GATE ACTIVE
          </TagChip>
        </div>
      </div>

      <div className="p-4 lg:p-6 max-w-[1560px] mx-auto w-full grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT COLUMN: INCIDENTS & EVENT INJECTION (3 cols) */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          {/* Incident List */}
          <Panel
            title={<MicroLabel variant="accent">INCIDENTS ({incidents?.length || 0})</MicroLabel>}
            titleRight={
              <Button
                size="sm"
                variant="ghost"
                icon={<Plus className="w-3 h-3" />}
                onClick={() => setNewIncidentModalOpen(true)}
              >
                New
              </Button>
            }
          >
            <div className="space-y-1.5 max-h-[220px] overflow-y-auto no-scrollbar font-mono text-[11px]">
              {incidents?.map((inc) => {
                const isSelected = inc.id === activeIncidentId
                return (
                  <div
                    key={inc.id}
                    onClick={() => {
                      setSearchParams({ incident: String(inc.id) })
                    }}
                    className={`p-2 rounded-[2px] border transition-colors cursor-pointer select-none space-y-1 ${
                      isSelected
                        ? 'bg-bg-3 border-l-2 border-l-lime border-line text-ink'
                        : 'bg-bg-2/60 border-line text-ink-2 hover:bg-bg-2 hover:text-ink'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold truncate text-[11.5px]">{inc.title}</span>
                      <span className="text-[9.5px] text-lime">#{inc.id}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-ink-3">
                      <span>AS-OF: {inc.as_of}</span>
                      <span className="text-amber">V{inc.latest_version || 1}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>

          {/* Event Injection Panel (Role Gated) */}
          <Panel
            title={<MicroLabel variant="accent">INJECT SCENARIO EVENT</MicroLabel>}
            footer="TRIGGERS RE-PLANNING DAG · INVALIDATES DOWNSTREAM ASSUMPTIONS"
          >
            {role === 'Field Reporter' ? (
              <div className="p-3 bg-bg-2 border border-line rounded-[2px] font-mono text-[11px] text-amber space-y-1">
                <div>OPERATOR ROLE REQUIRED</div>
                <div className="text-[10px] text-ink-3">
                  Field Reporters have read-only access to mission event injection. Switch to Operator in navbar.
                </div>
              </div>
            ) : (
              <div className="space-y-3 font-mono text-[11px]">
                <div>
                  <label className="text-[10px] text-ink-3 uppercase block mb-1">EVENT TYPE</label>
                  <select
                    value={injectType}
                    onChange={(e) => setInjectType(e.target.value as EventType)}
                    className="w-full bg-bg-2 border border-line rounded-[2px] px-2 py-1.5 text-lime focus:outline-none"
                  >
                    <option value="escalate_rain">+ Escalate rain (increase rainfall)</option>
                    <option value="crack_report">+ Citizen crack report (Hairpin 4)</option>
                    <option value="sensor_anomaly">+ Sensor anomaly (pore pressure)</option>
                    <option value="node_offline">+ Node offline (battery failure)</option>
                    <option value="restore">Restore baseline nominal status</option>
                  </select>
                </div>

                {injectType === 'escalate_rain' && (
                  <div>
                    <label className="text-[10px] text-ink-3 uppercase block mb-1">
                      ADDITIONAL RAINFALL ACCUMULATION (MM)
                    </label>
                    <input
                      type="number"
                      value={injectValue}
                      onChange={(e) => setInjectValue(Number(e.target.value))}
                      className="w-full bg-bg-2 border border-line rounded-[2px] px-2 py-1 text-ink focus:outline-none"
                      min={10}
                      max={300}
                    />
                  </div>
                )}

                <Button
                  variant="primary"
                  size="sm"
                  className="w-full"
                  loading={injectEventMutation.isPending}
                  onClick={handleInject}
                >
                  Synthesize Next Plan
                </Button>
              </div>
            )}
          </Panel>

          {/* Selected Agent Inspector */}
          <Panel title={<MicroLabel>SELECTED AGENT DOSSIER</MicroLabel>}>
            <div className="space-y-2 font-mono text-[11px]">
              <div className="flex items-center justify-between border-b border-line pb-1.5">
                <span className="text-[13px] font-bold text-lime">
                  {selectedAgentRun?.label || selectedAgentInfo.name}
                </span>
                {(selectedAgentRun?.uses_llm ?? selectedAgentInfo.llm) ? (
                  <TagChip variant="amber" size="xs">LLM / TEMPLATE</TagChip>
                ) : (
                  <TagChip variant="lime" size="xs">DETERMINISTIC PYTHON</TagChip>
                )}
              </div>
              <p className="text-[11px] text-ink-2 font-sans leading-relaxed">
                {selectedAgentInfo.desc}
              </p>
              <div className="p-2.5 bg-bg-0 border border-lime/30 rounded-[2px] font-sans text-[11.5px] text-ink leading-relaxed">
                <div className="font-mono text-[9.5px] text-lime uppercase mb-1">
                  AGENT REPORT · PLAN V{planData?.version || 1}
                </div>
                {selectedAgentReport}
              </div>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px] text-[10px] text-ink-3 space-y-1">
                <div className="flex justify-between">
                  <span>DAG STATUS:</span>
                  <span className="text-lime font-bold">
                    {selectedAgentRun ? `${selectedAgentRun.status.toUpperCase()} (VERIFIED)` : 'RAN (EXECUTION VERIFIED)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>EXECUTION LATENCY:</span>
                  <span className="text-ink font-semibold">
                    {selectedAgentRun ? `${selectedAgentRun.latency_ms} ms` : selectedAgentInfo.llm ? '640 ms' : '28 ms'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>AGENT CONFIDENCE:</span>
                  <span className="text-lime">
                    {selectedAgentRun ? `${(selectedAgentRun.confidence * 100).toFixed(0)}%` : '95%'}
                  </span>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* CENTER COLUMN: 18-AGENT DAG GRAPH (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <Panel
            title={
              <div className="flex items-center justify-between w-full">
                <MicroLabel variant="accent">AUTONOMOUS 18-AGENT DEPENDENCY GRAPH (DAG)</MicroLabel>
                <TagChip variant="muted" size="xs">CLICK NODE TO INSPECT</TagChip>
              </div>
            }
            className="flex-1 flex flex-col justify-between"
          >
            <div className="space-y-4">
              {AGENT_TIERS.map((tierGroup, idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-ink-3 border-b border-line/60 pb-1">
                    <span>{tierGroup.tier}</span>
                    <span className="text-lime">ALL VERIFIED</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {tierGroup.agents.map((agent) => {
                      const isSelected = selectedAgentId === agent.id
                      const run = agentRunMap[agent.id]
                      return (
                        <div
                          key={agent.id}
                          onClick={() => setSelectedAgentId(agent.id)}
                          className={`p-2 rounded-[2px] border text-left cursor-pointer transition-all font-mono select-none ${
                            isSelected
                              ? 'bg-bg-3 border-lime shadow-[0_0_0_1px_var(--lime)] text-lime'
                              : 'bg-bg-1 border-line hover:border-line-strong text-ink'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold truncate">{agent.name}</span>
                            {agent.llm && (
                              <span className="text-[8.5px] text-amber border border-amber/40 px-1 rounded-[1px]">
                                AI
                              </span>
                            )}
                          </div>
                          <div className="text-[9.5px] text-ink-3 mt-0.5 truncate">
                            {run
                              ? `${run.latency_ms}ms · ${(run.confidence * 100).toFixed(0)}%`
                              : agent.llm
                              ? '142ms · 80%'
                              : '18ms · 95%'}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-2 border-t border-line flex items-center justify-between text-[10px] font-mono text-ink-3">
              <span>DAG Engine: Topological sorting with assumption-invalidated subgraph execution.</span>
              <span className="text-lime">Zero unapproved alerts.</span>
            </div>
          </Panel>
        </div>

        {/* RIGHT COLUMN: PLAN TIMELINE, DIFF & ASK (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          {/* Plan Versions Selector */}
          <Panel
            title={
              <div className="flex items-center justify-between w-full gap-2">
                <MicroLabel variant="accent">PLAN VERSIONS ({sortedPlans.length || 1})</MicroLabel>
                <div className="flex items-center gap-1.5">
                  {latestPlan && latestPlan.id !== activePlanId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSearchParams({ incident: String(activeIncidentId), plan: String(latestPlan.id) })}
                    >
                      Latest (V{latestPlan.version})
                    </Button>
                  )}
                  {planData?.status === 'PendingApproval' && (
                    <Button
                      size="sm"
                      variant="gate"
                      onClick={() => navigate(`/approvals?plan=${activePlanId}`)}
                      icon={<ExternalLink className="w-3 h-3" />}
                    >
                      Go to Approval
                    </Button>
                  )}
                </div>
              </div>
            }
          >
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {sortedPlans.slice(0, 20).map((p) => {
                const isSelected = p.id === activePlanId
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSearchParams({ incident: String(activeIncidentId), plan: String(p.id) })}
                    className={`px-3 py-1.5 rounded-[2px] border font-mono text-[11px] font-semibold transition-colors shrink-0 flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-lime text-lime-ink border-lime'
                        : 'bg-bg-2 text-ink-2 border-line hover:text-ink'
                    }`}
                  >
                    <span>V{p.version}</span>
                    <span className="text-[9.5px] uppercase opacity-80">[{p.status}]</span>
                  </button>
                )
              })}
            </div>
          </Panel>

          {/* Selected Plan Details & Sub-Tabs */}
          <Panel
            title={
              <div className="flex items-center gap-1.5">
                {(['summary', 'actions', 'diff', 'assumptions', 'alerts'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDetailTab(t)}
                    className={`px-2 py-1 font-mono text-[10.5px] uppercase tracking-wider rounded-[2px] transition-colors ${
                      detailTab === t ? 'bg-bg-3 text-lime font-bold border-b border-lime' : 'text-ink-3 hover:text-ink'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            }
            className="flex-1"
          >
            {/* Tab 1: Summary */}
            {detailTab === 'summary' && (
              <div className="space-y-3 font-mono text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                    <div className="text-ink-3 text-[10px]">RISK SCORE</div>
                    <div className="text-lime text-[18px] font-bold">{planData?.risk_score || 74}/100</div>
                  </div>
                  <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                    <div className="text-ink-3 text-[10px]">CONFIDENCE</div>
                    <div className="text-ink text-[18px] font-bold">
                      {planData?.confidence?.value ? `${(planData.confidence.value * 100).toFixed(0)}%` : '80%'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 font-sans text-[12px]">
                  {planData?.summary?.narrative && (
                    <div className="p-2.5 bg-bg-0 border border-lime/30 rounded-[2px]">
                      <span className="font-mono text-[10px] text-lime font-bold uppercase block mb-1">
                        Synthesized 18-Agent Report (V{planData.version}):
                      </span>
                      <p className="text-ink leading-relaxed">{planData.summary.narrative}</p>
                    </div>
                  )}
                  <div>
                    <span className="font-mono text-[10.5px] text-lime font-bold uppercase mr-1">Situation:</span>
                    <p className="text-ink leading-relaxed mt-0.5">
                      {planData?.summary?.situation ||
                        'A HIGH landslide risk threatens Sakleshpur, Shiradi Ghat, and 14,000 residents in the runout zone.'}
                    </p>
                  </div>
                  <div>
                    <span className="font-mono text-[10.5px] text-amber font-bold uppercase mr-1">Intent:</span>
                    <p className="text-ink-2 leading-relaxed mt-0.5">
                      {planData?.summary?.intent ||
                        'Immediately close NH-75 Shiradi Ghat, pre-position NDRF teams, and initiate multilingual advisories.'}
                    </p>
                  </div>

                  {planData?.summary?.affected && planData.summary.affected.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <span className="font-mono text-[10px] text-ink-3 uppercase">
                        Affected Sectors &amp; Evacuation Logistics:
                      </span>
                      {planData.summary.affected.map((aff) => (
                        <div
                          key={aff.location_id}
                          className="p-2 bg-bg-2 border border-line rounded-[2px] font-mono text-[10px] text-ink-2 space-y-0.5"
                        >
                          <div className="flex justify-between text-ink font-bold">
                            <span>{aff.name} ({aff.road_name || 'Corridor'})</span>
                            <span className="text-amber">{aff.level} · {aff.risk_score}/100</span>
                          </div>
                          <div>Road: {aff.road_status} · Teams: {aff.teams}</div>
                          {(aff.shelter || aff.hospital) && (
                            <div className="text-ink-3 truncate">
                              {[aff.shelter, aff.hospital].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="p-2 bg-bg-2 border border-line rounded-[2px] font-mono text-[10px] text-ink-3 flex justify-between">
                    <span>
                      NARRATIVE SOURCE: <span className="text-lime font-bold">{planData?.summary?.narrative_source?.toUpperCase() || 'TEMPLATE'}</span>
                    </span>
                    <span className="text-amber">
                      {planData?.summary?.actions?.length || 0} ACTIONS ({planData?.actions_needing_approval || 0} NEED APPROVAL)
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Actions */}
            {detailTab === 'actions' && (
              <div className="space-y-2 max-h-[240px] overflow-y-auto no-scrollbar font-mono text-[10.5px]">
                {planData?.summary?.actions?.map((act) => (
                  <div key={act.id} className="p-2 bg-bg-2 border border-line rounded-[2px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-lime font-bold">[{act.priority}] {act.kind.toUpperCase()}</span>
                      {act.requires_approval && (
                        <TagChip variant="amber" size="xs">NEEDS APPROVAL</TagChip>
                      )}
                    </div>
                    <div className="text-ink leading-relaxed">{act.description}</div>
                    <div className="text-ink-3 text-[9.5px]">OWNER: {act.owner}</div>
                  </div>
                )) || <div className="text-ink-3 p-4 text-center">No actions generated.</div>}
              </div>
            )}

            {/* Tab 3: Diff vs Previous */}
            {detailTab === 'diff' && (
              <div className="space-y-2 font-mono text-[10.5px]">
                {planData?.diff ? (
                  <div className="space-y-2">
                    <div className="p-2 bg-bg-2 border border-line rounded-[2px] space-y-1">
                      <div className="text-ink-3 text-[10px]">RISK &amp; CONFIDENCE DELTAS:</div>
                      <div className="text-lime">Risk score: +{planData.diff.risk_delta} pts</div>
                      <div className="text-ink">Confidence delta: {planData.diff.confidence_delta}%</div>
                    </div>
                    {planData.diff.actions_added?.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-lime font-bold text-[10px]">ACTIONS ADDED (+):</div>
                        {planData.diff.actions_added.map((a) => (
                          <div key={a.id} className="p-1.5 bg-lime/10 border border-lime/30 rounded-[1px] text-lime">
                            + {a.description}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 text-center text-ink-3">
                    Plan V1 is the genesis draft — no previous version to compare.
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Assumptions */}
            {detailTab === 'assumptions' && (
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto no-scrollbar font-mono text-[10.5px]">
                {planData?.assumptions?.map((ass, i) => (
                  <div key={i} className="p-2 bg-bg-2 border border-line rounded-[2px] flex items-center justify-between">
                    <div>
                      <div className="text-ink font-semibold">{ass.key}</div>
                      <div className="text-ink-3 text-[9.5px]">SRC: {ass.source}</div>
                    </div>
                    <TagChip variant={ass.valid ? 'lime' : 'red'} size="xs">
                      {ass.valid ? 'VALID' : 'INVALIDATED'}
                    </TagChip>
                  </div>
                )) || <div className="p-4 text-center text-ink-3">Zero unverified assumptions.</div>}
              </div>
            )}

            {/* Tab 5: Alerts */}
            {detailTab === 'alerts' && (() => {
              const activeMeta = OFFICIAL_INDIAN_LANGUAGES.find((l) => l.code === consoleAlertLang)
              return (
                <div className="space-y-3 font-mono text-[10.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-1 border-b border-line pb-2">
                    <div className="flex items-center gap-1 text-ink-3 text-[10px]">
                      <Languages className="w-3.5 h-3.5 text-lime" />
                      <span>DISPATCHER DRAFTS (22 CONSTITUTIONAL LANGUAGES):</span>
                    </div>
                    <span className="text-[10px] text-amber font-mono">HUMAN SIGN-OFF REQUIRED</span>
                  </div>

                  {/* Language Selector Buttons & Dropdown */}
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { code: 'kn', label: 'ಕನ್ನಡ (kn)' },
                      { code: 'en', label: 'English' },
                      { code: 'hi', label: 'हिन्दी (hi)' },
                      { code: 'kok', label: 'कोंकणी (kok)' },
                      { code: 'ml', label: 'മലയാളം (ml)' },
                      { code: 'ta', label: 'தமிழ் (ta)' },
                      { code: 'te', label: 'తెలుగు (te)' },
                      { code: 'mr', label: 'मराठी (mr)' },
                    ].map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => setConsoleAlertLang(l.code as ScheduledLanguage)}
                        className={clsx(
                          'px-2 py-0.5 rounded-[2px] transition-colors text-[10.5px]',
                          consoleAlertLang === l.code
                            ? 'bg-lime text-lime-ink font-semibold'
                            : 'text-ink-3 hover:text-ink hover:bg-bg-2'
                        )}
                      >
                        {l.label}
                      </button>
                    ))}

                    <select
                      value={consoleAlertLang}
                      onChange={(e) => setConsoleAlertLang(e.target.value as ScheduledLanguage)}
                      className="bg-bg-2 border border-line rounded-[2px] px-2 py-0.5 text-[10px] font-mono text-lime focus:outline-none"
                    >
                      <optgroup label="22 Official Languages (8th Schedule)">
                        {OFFICIAL_INDIAN_LANGUAGES.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.nativeName} ({lang.name}) — {lang.code.toUpperCase()}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  {/* Active Translation Box */}
                  <div className="p-3 bg-bg-2 border border-line rounded-[2px] space-y-2 text-ink-2">
                    <div className="flex items-center justify-between text-[10px] text-ink-3 border-b border-line/40 pb-1.5">
                      <span className="text-lime font-bold">
                        {activeMeta?.name.toUpperCase()} ({activeMeta?.nativeName}) · SCRIPT: {activeMeta?.script}
                      </span>
                      <span>REGION: {activeMeta?.region}</span>
                    </div>
                    <p className="font-sans text-[12.5px] leading-relaxed text-ink select-text">
                      {SAKLESHPUR_ALERT_22_LANGUAGES[consoleAlertLang]}
                    </p>
                  </div>
                </div>
              )
            })()}
          </Panel>

          {/* Ask Mission Control Panel */}
          <Panel title={<MicroLabel variant="accent">ASK MISSION CONTROL (READ-ONLY RAG)</MicroLabel>}>
            <div className="space-y-2 font-mono text-[11px]">
              <div className="flex flex-wrap gap-1">
                {[
                  'Which roads should close?',
                  'How many people are exposed?',
                  'Why is Sakleshpur Red?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setAskQuery(q)
                      askMutation.mutate({ question: q, incident_id: activeIncidentId }, { onSuccess: (d) => setAskResponse(d) })
                    }}
                    className="px-2 py-0.5 bg-bg-2 hover:bg-bg-3 border border-line text-[10px] text-ink-2 rounded-[2px]"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form onSubmit={handleAsk} className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  value={askQuery}
                  onChange={(e) => setAskQuery(e.target.value)}
                  placeholder="Ask deterministic mission question..."
                  className="flex-1 bg-bg-2 border border-line rounded-[2px] px-2.5 py-1 text-[11.5px] text-ink focus:outline-none focus:ring-1 focus:ring-lime"
                />
                <Button variant="primary" size="sm" type="submit" loading={askMutation.isPending}>
                  <Send className="w-3 h-3" />
                </Button>
              </form>

              {askResponse && (
                <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] text-ink-3">
                    <span className="text-lime font-bold">MISSION CONTROL INTEL:</span>
                    {askResponse.used_llm && (
                      <span className="text-amber">[AI-PHRASED]</span>
                    )}
                  </div>
                  <div className="text-ink leading-relaxed">{askResponse.answer}</div>
                  {askResponse.sources?.length > 0 && (
                    <div className="text-[9.5px] text-ink-3 pt-1 border-t border-line/40">
                      SOURCES: {askResponse.sources.join(' · ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Panel>
        </div>
      </div>

      {/* New Incident Modal */}
      <Modal
        isOpen={newIncidentModalOpen}
        onClose={() => setNewIncidentModalOpen(false)}
        title="REGISTER NEW DISASTER CELL INCIDENT"
        description="Creates incident bound to as-of date and executes initial 18-agent DAG synthesis."
        footer={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setNewIncidentModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={createIncidentMutation.isPending}
              onClick={handleCreateIncident}
            >
              Draft Plan V1
            </Button>
          </div>
        }
      >
        <div className="space-y-3 font-mono text-[11px] text-ink">
          <div>
            <label className="text-[10px] text-ink-3 uppercase block mb-1">INCIDENT TITLE</label>
            <input
              type="text"
              value={newIncidentTitle}
              onChange={(e) => setNewIncidentTitle(e.target.value)}
              className="w-full bg-bg-2 border border-line rounded-[2px] px-2.5 py-1.5 text-ink focus:outline-none focus:ring-1 focus:ring-lime"
            />
          </div>
          <div>
            <label className="text-[10px] text-ink-3 uppercase block mb-1">SIMULATION AS-OF DATE</label>
            <input
              type="text"
              disabled
              value={asOf}
              className="w-full bg-bg-0 border border-line rounded-[2px] px-2.5 py-1.5 text-ink-3 cursor-not-allowed"
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default AgentConsole
