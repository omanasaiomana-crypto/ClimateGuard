import { useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Play,
  Radio,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  CartesianGrid,
} from 'recharts'
import {
  Panel,
  MicroLabel,
  TagChip,
  HatchBadge,
  Button,
  KV,
  RiskBar,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/cc'
import { RiskMap } from '@/components/map/RiskMap'
import { useAsOf } from '@/lib/asOfContext'
import { useRole } from '@/lib/roleContext'
import {
  useLocation,
  useLocationRisk,
  useLocationTimeline,
  useNodes,
  useCreateIncident,
} from '@/hooks'
import { formatDate } from '@/lib/format'
import { MOCK_LOCATIONS_SEED } from '@/mocks/seed'

export default function LocationDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { asOf } = useAsOf()
  const { role } = useRole()

  const locationId = parseInt(id || '1', 10)
  const isValidId = !isNaN(locationId) && locationId >= 1 && locationId <= 30

  // Static meta fallback from seed
  const seedMeta = useMemo(
    () => MOCK_LOCATIONS_SEED.find((m) => m.id === locationId),
    [locationId]
  )

  // API Queries
  const { data: location } = useLocation(locationId, asOf)

  const {
    data: risk,
    isLoading: isRiskLoading,
    isError: isRiskError,
  } = useLocationRisk(locationId, asOf)

  const { data: timeline } = useLocationTimeline(locationId)

  const { data: nodes } = useNodes()
  const linkedNode = useMemo(
    () => nodes?.find((n) => n.location_id === locationId) || null,
    [nodes, locationId]
  )

  const createIncidentMutation = useCreateIncident()

  const handleRunResponsePlan = async () => {
    try {
      const resp = await createIncidentMutation.mutateAsync({
        title: `Response Plan for ${risk?.name || 'Station'}`,
        as_of: asOf,
        location_ids: [locationId],
      })
      navigate(`/agents?incident=${resp.incident.id}`)
    } catch (err) {
      console.error('Failed to create incident:', err)
    }
  }

  if (!isValidId) {
    return (
      <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen p-6">
        <EmptyState
          title="STATION NOT FOUND"
          message={`No monitoring station exists with ID #${id}. Valid station IDs are 1 through 30.`}
          action={
            <Button variant="primary" onClick={() => navigate('/mission')}>
              Return to Mission Control
            </Button>
          }
        />
      </div>
    )
  }

  const name = risk?.name || location?.name || seedMeta?.name || `Station #${locationId}`
  const district = risk?.district || location?.district || seedMeta?.district || 'Western Ghats'
  const roadName = location?.road_name || seedMeta?.road_name || 'Ghat Corridor'
  const elevation = location?.elevation_m || seedMeta?.elevation_m || 800
  const slope = location?.slope_deg || seedMeta?.slope_deg || 32
  const population = location?.population_5km || seedMeta?.population_5km || 35000

  const isFieldReporter = role === 'Field Reporter'

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            STATION DOSSIER: {name.toUpperCase()}
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">{district.toUpperCase()} DISTRICT · {roadName.toUpperCase()}</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          {risk && <HatchBadge level={risk.level} size="sm" />}
          {isFieldReporter ? (
            <TagChip variant="amber" size="xs">READ-ONLY FIELD ROLE</TagChip>
          ) : (
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="w-3.5 h-3.5" />}
              loading={createIncidentMutation.isPending}
              onClick={handleRunResponsePlan}
            >
              Run Response Plan
            </Button>
          )}
        </div>
      </div>

      <div className="p-4 max-w-[1440px] mx-auto w-full space-y-4">
        {/* KPI Row (5 Cards) */}
        {isRiskLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-2">
                <Skeleton variant="text" className="w-20" />
                <Skeleton variant="rectangular" className="h-8 w-full" />
              </div>
            ))}
          </div>
        ) : isRiskError || !risk ? (
          <ErrorState
            title="STATION DATA UNAVAILABLE"
            message="Failed to load geotechnical risk indicators for this station."
          />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
            {/* KPI 1: Risk Score */}
            <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1">
              <MicroLabel>RISK SCORE</MicroLabel>
              <div className="text-[28px] font-bold text-lime leading-tight">
                {risk.risk_score}
                <span className="text-[12px] text-ink-3 ml-1 font-normal">/100</span>
              </div>
              <div className="text-[10px] text-ink-3">Formula: 0.6·p + 0.25·L + 0.15·E</div>
            </div>

            {/* KPI 2: Warning Level */}
            <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1">
              <MicroLabel>WARNING LEVEL</MicroLabel>
              <div className="pt-1">
                <HatchBadge level={risk.level} size="md" />
              </div>
              <div className="text-[10px] text-ink-3 pt-1">IMD Warning Category</div>
            </div>

            {/* KPI 3: Factor of Safety */}
            <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1">
              <MicroLabel>FACTOR OF SAFETY (FS)</MicroLabel>
              <div
                className={`text-[28px] font-bold leading-tight ${
                  risk.fs < 1.0 ? 'text-risk-red' : risk.fs < 1.1 ? 'text-amber' : 'text-lime'
                }`}
              >
                {risk.fs.toFixed(2)}
              </div>
              <div className="text-[10px] text-ink-3 uppercase">Status: {risk.fs_class}</div>
            </div>

            {/* KPI 4: Confidence */}
            <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1">
              <div className="flex items-center justify-between">
                <MicroLabel>CONFIDENCE</MicroLabel>
                <ShieldAlert className="w-3.5 h-3.5 text-lime" />
              </div>
              <div className="text-[28px] font-bold text-ink leading-tight">
                {Math.round(risk.confidence.value * 100)}
                <span className="text-[12px] text-ink-3 ml-1 font-normal">%</span>
              </div>
              <div className="text-[10px] text-ink-3 truncate">
                {risk.confidence.penalties.length > 0
                  ? `${risk.confidence.penalties.length} active penalties`
                  : 'Zero sensor penalties'}
              </div>
            </div>

            {/* KPI 5: Landslides Recorded */}
            <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1">
              <MicroLabel>SEASON LANDSLIDES</MicroLabel>
              <div className="text-[28px] font-bold text-amber leading-tight">
                {risk.landslides_to_date}
              </div>
              <div className="text-[10px] text-ink-3">Events to Date (2024)</div>
            </div>
          </div>
        )}

        {/* Why this warning level? Decision-Rule & Top Drivers Panel */}
        {risk && (
          <Panel
            title={
              <div className="flex items-center gap-2">
                <MicroLabel variant="accent">WHY THIS WARNING LEVEL?</MicroLabel>
                <span className="text-ink-3 font-mono text-[10px]">DETERMINISTIC RULE &amp; TOP 3 DRIVERS</span>
              </div>
            }
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 p-3 bg-bg-2 border border-line rounded-[2px] space-y-1 font-mono text-[11px]">
                <div className="text-ink-3 text-[10px] uppercase font-bold">TRIGGERED RULE:</div>
                <div className="text-lime font-semibold leading-relaxed">
                  {risk.rule_fired}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-2">
                <div className="text-ink-3 font-mono text-[10px] uppercase font-bold">TOP CONTRIBUTING RISK DRIVERS:</div>
                <div className="space-y-2">
                  {risk.top_drivers.map((d, i) => (
                    <RiskBar
                      key={i}
                      label={d.label}
                      value={Math.round(d.contribution * 100)}
                      maxValue={100}
                      unit="%"
                    />
                  ))}
                </div>
              </div>
            </div>
          </Panel>
        )}

        {/* Three Timeseries Charts (Dark Command Center Styling) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Chart 1: Precipitation Timeseries */}
          <Panel
            title={<MicroLabel>PRECIPITATION (DAILY &amp; 3D ROLLING)</MicroLabel>}
            footer="YELLOW: 100MM · ORANGE: 200MM · RED: 300MM"
          >
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={timeline || []} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke="#1b3727" />
                  <XAxis dataKey="date" stroke="#62806c" fontSize={10} tickLine={false} />
                  <YAxis yAxisId="left" stroke="#3a78d8" fontSize={10} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" stroke="#c4f236" fontSize={10} tickLine={false} domain={[0, 600]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a1a12',
                      borderColor: '#1b3727',
                      borderRadius: '2px',
                      fontSize: '11px',
                      fontFamily: 'JetBrains Mono',
                      color: '#e2eee5',
                    }}
                    labelFormatter={(l) => formatDate(String(l))}
                  />
                  <ReferenceLine yAxisId="left" x={asOf} stroke="#f2a93b" strokeDasharray="3 3" />
                  <ReferenceLine yAxisId="right" y={300} stroke="#e5484d" strokeDasharray="2 2" />
                  <Bar yAxisId="left" dataKey="rain_mm" name="Daily Rain (mm)" fill="#3a78d8" opacity={0.8} />
                  <Line yAxisId="right" type="monotone" dataKey="rain_3d_mm" name="3D Rain (mm)" stroke="#c4f236" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* Chart 2: Soil Saturation */}
          <Panel
            title={<MicroLabel>SOIL SATURATION (SHALLOW &amp; DEEP)</MicroLabel>}
            footer="WATCH: 85% · CRITICAL ENVELOPE: 88%"
          >
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeline || []} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke="#1b3727" />
                  <XAxis dataKey="date" stroke="#62806c" fontSize={10} tickLine={false} />
                  <YAxis domain={[50, 100]} stroke="#62806c" fontSize={10} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a1a12',
                      borderColor: '#1b3727',
                      borderRadius: '2px',
                      fontSize: '11px',
                      fontFamily: 'JetBrains Mono',
                      color: '#e2eee5',
                    }}
                    labelFormatter={(l) => formatDate(String(l))}
                  />
                  <ReferenceLine x={asOf} stroke="#f2a93b" strokeDasharray="3 3" />
                  <ReferenceLine y={88} stroke="#e5484d" strokeDasharray="2 2" />
                  <Line type="monotone" dataKey="sm_shallow_pct" name="Shallow SM (%)" stroke="#3a78d8" strokeWidth={1.5} dot={false} />
                  <Line type="monotone" dataKey="sm_deep_pct" name="Deep SM (%)" stroke="#c4f236" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* Chart 3: Factor of Safety (FS) */}
          <Panel
            title={<MicroLabel>FACTOR OF SAFETY DYNAMICS</MicroLabel>}
            footer="PHYSICAL EQUILIBRIUM · FAILURE FS < 1.0"
          >
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeline || []} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke="#1b3727" />
                  <XAxis dataKey="date" stroke="#62806c" fontSize={10} tickLine={false} />
                  <YAxis domain={[0.6, 1.8]} stroke="#62806c" fontSize={10} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a1a12',
                      borderColor: '#1b3727',
                      borderRadius: '2px',
                      fontSize: '11px',
                      fontFamily: 'JetBrains Mono',
                      color: '#e2eee5',
                    }}
                    labelFormatter={(l) => formatDate(String(l))}
                  />
                  <ReferenceArea y1={0.6} y2={1.0} fill="#e5484d" fillOpacity={0.15} />
                  <ReferenceLine x={asOf} stroke="#f2a93b" strokeDasharray="3 3" />
                  <ReferenceLine y={1.0} stroke="#e5484d" strokeWidth={2} />
                  <Line type="monotone" dataKey="fs" name="FS" stroke="#f2a93b" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        {/* Bottom 3 Panels: Geotechnical Facts, Linked Sensor Node & Spatial Setting */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Geotechnical Facts (4 cols) */}
          <Panel title={<MicroLabel>GEOTECHNICAL &amp; TERRAIN SPECS</MicroLabel>} className="lg:col-span-4">
            <div className="space-y-2 divide-y divide-line/40">
              <KV label="Latitude / Longitude" value={`${seedMeta?.lat.toFixed(2)}°N, ${seedMeta?.lon.toFixed(2)}°E`} />
              <KV label="Slope Angle (β)" value={`${slope}°`} accent />
              <KV label="Station Elevation" value={`${elevation} m`} />
              <KV label="Population (5km)" value={population.toLocaleString('en-IN')} />
              <KV label="Corridor Highway" value={roadName} />
              <KV label="As-Of Date" value={asOf} dim />
            </div>
          </Panel>

          {/* Linked Sensor Node (4 cols) */}
          <Panel title={<MicroLabel>LINKED IOT SENSOR NODE</MicroLabel>} className="lg:col-span-4">
            {linkedNode ? (
              <div className="space-y-3 font-mono text-[11px]">
                <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] flex items-center justify-between">
                  <div>
                    <div className="font-bold text-ink text-[12px]">{linkedNode.node_id}</div>
                    <div className="text-[10px] text-ink-3">Simulated Geotechnical Sensor Node</div>
                  </div>
                  <TagChip variant={linkedNode.status === 'online' ? 'lime' : 'amber'} size="xs">
                    {linkedNode.status.toUpperCase()}
                  </TagChip>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                    <div className="text-ink-3 text-[9.5px]">NODE LEVEL</div>
                    <div className="text-lime font-bold mt-0.5">{linkedNode.level || 'NORMAL'}</div>
                  </div>
                  <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                    <div className="text-ink-3 text-[9.5px]">LAST SEEN</div>
                    <div className="text-ink-2 truncate mt-0.5">
                      {linkedNode.last_seen ? formatDate(linkedNode.last_seen) : 'JUST NOW'}
                    </div>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => navigate('/sensors')}
                  icon={<ExternalLink className="w-3.5 h-3.5" />}
                >
                  Inspect Sensor Stream
                </Button>
              </div>
            ) : (
              <div className="text-center py-6 text-ink-3 text-xs space-y-2 font-mono">
                <Radio className="w-6 h-6 mx-auto text-ink-3 opacity-40" />
                <p>No dedicated slope sensor node linked to this station.</p>
                <p className="text-[10px] text-amber">Regional risk derived from terrain &amp; synoptic radar models.</p>
              </div>
            )}
          </Panel>

          {/* Mini Spatial Map (4 cols) */}
          <Panel title={<MicroLabel>LOCAL TERRAIN SETTING</MicroLabel>} className="lg:col-span-4" noPadding>
            {risk ? (
              <div className="h-[210px] w-full">
                <RiskMap locations={[risk]} height={210} />
              </div>
            ) : (
              <Skeleton className="h-[210px] w-full" />
            )}
          </Panel>
        </div>
      </div>
    </div>
  )
}
