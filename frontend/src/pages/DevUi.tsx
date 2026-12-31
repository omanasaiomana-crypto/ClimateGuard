import { useState } from 'react'
import {
  Activity,
  Layers,
  Send,
  RotateCcw,
  CheckCircle,
  Siren,
} from 'lucide-react'
import {
  Panel,
  MicroLabel,
  HatchBadge,
  TagChip,
  Button,
  TabBar,
  ToggleChips,
  Slider,
  RiskBar,
  StatusRow,
  AgentNode,
  LocationCard,
  TimelineScrubber,
  KV,
  Skeleton,
  EmptyState,
  ErrorState,
  useToast,
} from '@/components/cc'
import { Modal } from '@/components/ui/Modal'

export default function DevUi() {
  const { toast } = useToast()

  // Interactive component states
  const [activeTab, setActiveTab] = useState('tab1')
  const [activeLayer, setActiveLayer] = useState('TWIN')
  const [sliderVal1, setSliderVal1] = useState(88)
  const [sliderVal2, setSliderVal2] = useState(38)
  const [sliderVal3, setSliderVal3] = useState(32)
  const [timelineStep, setTimelineStep] = useState(6)
  const [isPlaying, setIsPlaying] = useState(false)
  const [selectedLoc, setSelectedLoc] = useState<number | null>(1)
  const [isModalOpen, setIsModalOpen] = useState(false)

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* Header bar */}
      <div className="border-b border-line bg-bg-1/80 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MicroLabel variant="accent">SYSTEM VALIDATION</MicroLabel>
            <TagChip variant="amber" size="xs">INTERNAL HARNESS</TagChip>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wider text-ink mt-0.5">
            Command Center UI Component Gallery (/dev/ui)
          </h1>
          <p className="font-sans text-[12px] text-ink-2">
            Living showcase for all 15 signature Command Center components per ui-command-center.md specification.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={() => {
              setSliderVal1(88)
              setSliderVal2(38)
              setSliderVal3(32)
              setTimelineStep(0)
            }}
          >
            Reset Test State
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Send className="w-3.5 h-3.5" />}
            onClick={() =>
              toast({
                title: 'COMPONENT HARNESS OK',
                description: 'All 15 Command Center signature components mounted cleanly.',
                variant: 'success',
              })
            }
          >
            Trigger Toast
          </Button>
        </div>
      </div>

      <div className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {/* 1. Panel & MicroLabel */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Panel
            title="01. PANEL (STANDARD)"
            titleRight={
              <div className="flex items-center gap-1.5">
                <TagChip variant="lime" size="xs">ACTIVE</TagChip>
                <Button size="sm" variant="ghost">ACTION</Button>
              </div>
            }
            footer="FOOTER STRAP · PROTOTYPE DECISION SUPPORT ONLY"
          >
            <div className="space-y-2 text-[12.5px] text-ink-2">
              <p>Standard panel container with title bar, micro-label on left, action controls on right, and bottom strap.</p>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-line/60">
                <MicroLabel>DEFAULT LABEL</MicroLabel>
                <MicroLabel variant="accent">ACCENT (LIME)</MicroLabel>
                <MicroLabel variant="amber">AMBER (HUMAN GATE)</MicroLabel>
                <MicroLabel variant="muted">MUTED (SECONDARY)</MicroLabel>
              </div>
            </div>
          </Panel>

          <Panel
            title="02. DENSE / HIGHLIGHT PANEL"
            highlight
            dense
            titleRight={<MicroLabel variant="accent">HIGHLIGHT BORDER</MicroLabel>}
          >
            <div className="space-y-2 text-[12px] text-ink-2">
              <p>Dense variant with reduced padding for maximum tactical information density. Used in sidebars and monitors.</p>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line/60 font-mono text-[11px]">
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[10px]">RADAR TILE</div>
                  <div className="text-lime font-bold">ACTIVE STREAM</div>
                </div>
                <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                  <div className="text-ink-3 text-[10px]">LATENCY</div>
                  <div className="text-ink font-bold">142 MS</div>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* 2. HatchBadges & TagChips */}
        <Panel title="03. HATCHBADGES & TAGCHIPS (RISK & STATUS DEFINITIONS)">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <MicroLabel>RISK LEVEL HATCHBADGES (ALWAYS COLOR + TEXT + ICON)</MicroLabel>
              <div className="flex flex-wrap items-center gap-2">
                <HatchBadge level="Green" />
                <HatchBadge level="Yellow" />
                <HatchBadge level="Orange" />
                <HatchBadge level="Red" />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <HatchBadge level="Green" size="md" />
                <HatchBadge level="Yellow" size="md" />
                <HatchBadge level="Orange" size="md" />
                <HatchBadge level="Red" size="md" />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line/50">
                <HatchBadge label="PENDING APPROVAL" color="amber" hatched icon="Clock" />
                <HatchBadge label="DISPATCHED" color="red" hatched icon="Siren" />
                <HatchBadge label="STABLE SLOPE" color="green" icon="ShieldCheck" />
              </div>
            </div>

            <div className="space-y-3">
              <MicroLabel>HONESTY & TACTICAL TAGCHIPS (1PX DASHED BORDER, MONO CAPS)</MicroLabel>
              <div className="flex flex-wrap items-center gap-2">
                <TagChip variant="amber">PROTOTYPE · SIMULATED DATA</TagChip>
                <TagChip variant="amber">SIMULATED DELIVERY</TagChip>
                <TagChip variant="lime">LIVE STREAM</TagChip>
                <TagChip variant="red">EVACUATION CORRIDOR</TagChip>
                <TagChip variant="muted">MODEL RUN: 2024-07-31</TagChip>
              </div>
              <div className="pt-2">
                <TagChip variant="amber" size="xs">
                  SCREENING-LEVEL SIMULATION — NOT A VALIDATED HAZARD ASSESSMENT
                </TagChip>
              </div>
            </div>
          </div>
        </Panel>

        {/* 3. Buttons & TabBar */}
        <Panel title="04. BUTTONS & TAB NAVIGATION">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <MicroLabel>TACTICAL BUTTON VARIANTS (SM: 28PX, MD: 32PX)</MicroLabel>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button variant="primary" size="md" icon={<Send className="w-3.5 h-3.5" />}>
                  Primary (Lime)
                </Button>
                <Button variant="gate" size="md" icon={<CheckCircle className="w-3.5 h-3.5" />}>
                  Gate (Approve)
                </Button>
                <Button variant="ghost" size="md" icon={<Activity className="w-3.5 h-3.5" />}>
                  Ghost Button
                </Button>
                <Button variant="danger-ghost" size="md" icon={<Siren className="w-3.5 h-3.5" />}>
                  Reject V1
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line/50">
                <Button variant="primary" size="sm">Small Primary</Button>
                <Button variant="gate" size="sm">Approve V1</Button>
                <Button variant="ghost" size="sm">Ghost sm</Button>
                <Button variant="primary" size="sm" loading>Loading</Button>
                <Button variant="primary" size="sm" disabled>Disabled</Button>
              </div>
            </div>

            <div className="space-y-3">
              <MicroLabel>TABBAR (ICON + TEXT + BADGE + LIME INDICATOR)</MicroLabel>
              <TabBar
                activeId={activeTab}
                onChange={setActiveTab}
                tabs={[
                  { id: 'tab1', label: 'Situation', icon: <Activity className="w-3.5 h-3.5" />, badge: 'LIVE' },
                  { id: 'tab2', label: 'Agent Graph', icon: <Layers className="w-3.5 h-3.5" />, badge: 18 },
                  { id: 'tab3', label: 'Assumptions' },
                  { id: 'tab4', label: 'Audit Log' },
                ]}
              />
              <div className="p-3 bg-bg-2 border border-line rounded-[2px] font-mono text-[11px] text-ink-2">
                Active tab: <span className="text-lime font-bold">{activeTab.toUpperCase()}</span>
              </div>
            </div>
          </div>
        </Panel>

        {/* 4. ToggleChips, Sliders, RiskBar */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Panel title="05. TOGGLE CHIPS">
            <div className="space-y-3">
              <MicroLabel>MAP LAYER SELECTION</MicroLabel>
              <div>
                <ToggleChips
                  options={[
                    { id: 'IMAGERY', label: 'IMAGERY' },
                    { id: 'HILLSHADE', label: 'HILLSHADE' },
                    { id: 'TWIN', label: 'TWIN OVERLAY' },
                    { id: '3D', label: '3D' },
                  ]}
                  selectedId={activeLayer}
                  onChange={setActiveLayer}
                />
              </div>
              <div className="font-mono text-[11px] text-ink-3 pt-2">
                Selected layer: <span className="text-lime font-bold">{activeLayer}</span>
              </div>
            </div>
          </Panel>

          <Panel title="06. GEOTECH SLIDERS" className="lg:col-span-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Slider
                label="Deep Soil Saturation (m)"
                min={0}
                max={100}
                step={1}
                unit="%"
                value={sliderVal1}
                onChange={setSliderVal1}
                hint="Critical > 85%"
              />
              <Slider
                label="Slope Angle (β)"
                min={10}
                max={60}
                step={1}
                unit="°"
                value={sliderVal2}
                onChange={setSliderVal2}
                hint="Western Ghats steep"
              />
              <Slider
                label="Friction Angle (φ)"
                min={20}
                max={45}
                step={1}
                unit="°"
                value={sliderVal3}
                onChange={setSliderVal3}
                hint="Granite/laterite default 32°"
              />
            </div>
          </Panel>
        </div>

        {/* 5. StatusRow & RiskBar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Panel title="07. DATA SOURCE STATUS ROWS">
            <div className="divide-y divide-line/40 -mx-3 -my-2">
              <div className="grid grid-cols-12 px-3 py-1 font-mono text-[10px] text-ink-3 uppercase tracking-wider bg-bg-2">
                <div className="col-span-5">SOURCE</div>
                <div className="col-span-3">PROBE STATUS</div>
                <div className="col-span-2">LATENCY</div>
                <div className="col-span-2 text-right">NOTES</div>
              </div>
              <StatusRow name="Open-Meteo Forecast" status="OK" latencyMs={440} note="Hourly synop" />
              <StatusRow name="AWS Terrain Tiles (DEM)" status="OK" latencyMs={210} note="30m post" />
              <StatusRow name="Esri World Imagery" status="OK" latencyMs={320} note="Basemap" />
              <StatusRow name="Anthropic Claude (LLM)" status="OK" latencyMs={740} note="Key set" />
              <StatusRow name="Piezometer Sensor Mesh" status="SIMULATED" note="Virtual nodes" />
              <StatusRow name="IMD Doppler Radar (InSAR)" status="NOT IMPLEMENTED" note="Roadmap" />
              <StatusRow name="Backup Telco Gateway" status="DOWN" latencyMs={12000} note="Timeout" />
            </div>
          </Panel>

          <Panel title="08. RISK CONTRIBUTION BARS">
            <div className="space-y-3">
              <RiskBar label="3-day Antecedent Rain (389 mm)" value={82} maxValue={100} unit="pts" />
              <RiskBar label="Deep Soil Moisture (89.4 %)" value={74} maxValue={100} unit="pts" />
              <RiskBar label="Slope Failure Susceptibility (38°)" value={65} maxValue={100} unit="pts" />
              <RiskBar label="Vegetation Root Cohesion Buffer (-4 kPa)" value={-28} maxValue={100} color="green" unit="pts" />
            </div>
          </Panel>
        </div>

        {/* 6. AgentNode & LocationCard */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Panel title="09. AGENT GRAPH NODES">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <AgentNode label="Orchestrator" status="active" latencyMs={120} />
              <AgentNode label="Sentinel" status="success" latencyMs={45} />
              <AgentNode label="Simulation" status="success" latencyMs={280} />
              <AgentNode label="Risk Analyst" status="active" latencyMs={195} />
              <AgentNode label="Planner" status="idle" usesLlm latencyMs={620} />
              <AgentNode label="Dispatcher" status="warning" usesLlm latencyMs={780} />
              <AgentNode label="Verifier" status="idle" />
              <AgentNode label="Route Intel" status="error" latencyMs={940} />
              <AgentNode label="Device Health" status="success" latencyMs={32} />
            </div>
          </Panel>

          <Panel title="10. PRIORITISED LOCATION CARDS">
            <div className="space-y-2">
              <LocationCard
                id={1}
                name="Shiradi Ghat (NH-75)"
                district="Hassan"
                level="Red"
                riskScore={86}
                fs={0.92}
                slopeDeg={38}
                population={4200}
                inRunout
                selected={selectedLoc === 1}
                onClick={() => setSelectedLoc(1)}
              />
              <LocationCard
                id={2}
                name="Charmadi Ghat (NH-73)"
                district="Chikkamagaluru"
                level="Orange"
                riskScore={72}
                fs={1.04}
                slopeDeg={34}
                population={3100}
                inRunout
                selected={selectedLoc === 2}
                onClick={() => setSelectedLoc(2)}
              />
              <LocationCard
                id={3}
                name="Agumbe Ghat"
                district="Shivamogga"
                level="Yellow"
                riskScore={58}
                fs={1.14}
                slopeDeg={29}
                population={1800}
                selected={selectedLoc === 3}
                onClick={() => setSelectedLoc(3)}
              />
            </div>
          </Panel>
        </div>

        {/* 7. Timeline Scrubber & KV pairs */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Panel title="11. TIMELINE SCRUBBER" className="lg:col-span-2">
            <div className="space-y-3">
              <TimelineScrubber
                currentStep={timelineStep}
                totalSteps={12}
                stepLabel={`T+${timelineStep * 4}h`}
                dateLabel="2024-07-31 16:00 IST"
                metricsLabel="Rain 8.5 mm/h · Cum 228 mm · Sat 0.89"
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying(!isPlaying)}
                onStepChange={setTimelineStep}
                onReset={() => setTimelineStep(0)}
              />
              <div className="font-mono text-[11px] text-ink-3">
                Scrubber active: Step <span className="text-lime">{timelineStep}</span> of 11 (T+{(timelineStep * 4)}h impact projection)
              </div>
            </div>
          </Panel>

          <Panel title="12. MONO KV PAIRS">
            <div className="space-y-1.5 divide-y divide-line/40">
              <KV label="Incident ID" value="INC-2024-07-31" />
              <KV label="Active Plan" value="Plan V2" accent />
              <KV label="Confidence" value="82.4%" unit="calc" />
              <KV label="Population Exposed" value="7,300" unit="persons" />
              <KV label="Blocked Roads" value="NH-75 km 82" />
              <KV label="Model Baseline" value="Logistic Reg" dim />
            </div>
          </Panel>
        </div>

        {/* 8. Skeleton, EmptyState, ErrorState, Modal */}
        <Panel title="13. SKELETONS, FEEDBACK & MODALS">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-3 p-3 bg-bg-2 border border-line rounded-[2px]">
              <MicroLabel>SKELETON LOADERS</MicroLabel>
              <div className="space-y-2">
                <Skeleton variant="text" className="w-3/4" />
                <Skeleton variant="text" className="w-1/2" />
                <Skeleton variant="rectangular" className="h-16 w-full" />
              </div>
            </div>

            <EmptyState
              title="NO ANOMALIES DETECTED"
              message="All 12 telemetry piezometer nodes reporting nominal pore-water pressure."
            />

            <ErrorState
              title="TELEMETRY TIMEOUT"
              message="Sensor node-kodagu-04 failed to acknowledge handshake after 3 retries."
              onRetry={() =>
                toast({
                  title: 'RETRY DISPATCHED',
                  description: 'Re-polling sensor node-kodagu-04 via gateway mesh.',
                  variant: 'warning',
                })
              }
            />
          </div>

          <div className="mt-4 pt-3 border-t border-line flex items-center justify-between">
            <span className="font-mono text-[11px] text-ink-3">
              Press Escape or click below to inspect modal behavior:
            </span>
            <Button size="sm" variant="ghost" onClick={() => setIsModalOpen(true)}>
              Open Test Modal
            </Button>
          </div>
        </Panel>
      </div>

      {/* Test Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="COMMAND CENTER TEST MODAL"
        description="Modal dialog built with sharp radius (3px), focus trapping, Esc closure, and tactical tokens."
        footer={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="gate" onClick={() => setIsModalOpen(false)}>
              Confirm Action
            </Button>
          </div>
        }
      >
        <div className="space-y-3 font-sans text-[12.5px] text-ink-2">
          <p>This modal meets strict government-tech standards: dark theme surface, sharp hairlines, mono headers, accessible focus containment.</p>
          <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] font-mono text-[11px]">
            <KV label="Target Node" value="node-shiradi-01" />
            <KV label="Command" value="RESTORE_NOMINAL" accent />
          </div>
        </div>
      </Modal>
    </div>
  )
}
