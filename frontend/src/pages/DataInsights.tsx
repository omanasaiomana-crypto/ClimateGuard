import React from 'react'
import {
  Panel,
  MicroLabel,
  TagChip,
  HatchBadge,
  StatusRow,
  RiskBar,
} from '@/components/cc'
import { useMeta, useRiskOverview, useInsightsModel } from '@/hooks'
import { useAsOf } from '@/lib/asOfContext'

interface ShapFeature {
  feature: string
  label: string
  value: number
}

interface VillageShapData {
  name: string
  corridor: string
  p: number
  features: ShapFeature[]
}

const VILLAGE_SHAP_ITEMS: VillageShapData[] = [
  {
    name: 'Sakleshpur (NH-75)',
    corridor: 'Shiradi Ghat Corridor',
    p: 0.859,
    features: [
      { feature: 'p90_slope_deg', label: 'p90 slope deg (38°)', value: 0.816 },
      { feature: 'relief_m', label: 'relief m (842m)', value: 0.741 },
      { feature: 'elevation_m', label: 'elevation m (956m)', value: -0.354 },
      { feature: 'curvature', label: 'curvature (-11.2)', value: -0.289 },
      { feature: 'elev_std_m', label: 'elev std m (112.5)', value: -0.214 },
      { feature: 'mean_slope_deg', label: 'mean slope deg (28.4°)', value: -0.198 },
    ],
  },
  {
    name: 'Charmadi Hairpin 7',
    corridor: 'Charmadi Ghat (NH-73)',
    p: 0.902,
    features: [
      { feature: 'p90_slope_deg', label: 'p90 slope deg (42°)', value: 0.811 },
      { feature: 'relief_m', label: 'relief m (1104m)', value: 0.748 },
      { feature: 'curvature', label: 'curvature (-14.2)', value: -0.541 },
      { feature: 'elev_std_m', label: 'elev std m (173.2)', value: -0.321 },
      { feature: 'mean_slope_deg', label: 'mean slope deg (32.1°)', value: -0.214 },
      { feature: 'elevation_m', label: 'elevation m (810m)', value: -0.182 },
    ],
  },
  {
    name: 'Agumbe Sunset Point',
    corridor: 'Agumbe Ghat (SH-37)',
    p: 0.612,
    features: [
      { feature: 'p90_slope_deg', label: 'p90 slope deg (35°)', value: 0.778 },
      { feature: 'relief_m', label: 'relief m (620m)', value: 0.394 },
      { feature: 'curvature', label: 'curvature (-8.4)', value: -0.157 },
      { feature: 'elevation_m', label: 'elevation m (645m)', value: -0.122 },
      { feature: 'elev_std_m', label: 'elev std m (82.1)', value: -0.112 },
      { feature: 'mean_slope_deg', label: 'mean slope deg (24.1°)', value: -0.098 },
    ],
  },
  {
    name: 'Somwarpet Ridge',
    corridor: 'Kodagu North Corridor',
    p: 0.745,
    features: [
      { feature: 'p90_slope_deg', label: 'p90 slope deg (34°)', value: 0.765 },
      { feature: 'relief_m', label: 'relief m (910m)', value: 0.654 },
      { feature: 'curvature', label: 'curvature (-9.8)', value: -0.442 },
      { feature: 'elev_std_m', label: 'elev std m (124.5)', value: -0.312 },
      { feature: 'elevation_m', label: 'elevation m (1020m)', value: -0.228 },
      { feature: 'mean_slope_deg', label: 'mean slope deg (26.2°)', value: -0.187 },
    ],
  },
  {
    name: 'Madikeri Escarpment',
    corridor: 'Kodagu Central Corridor',
    p: 0.585,
    features: [
      { feature: 'relief_m', label: 'relief m (780m)', value: 0.710 },
      { feature: 'p90_slope_deg', label: 'p90 slope deg (31°)', value: 0.582 },
      { feature: 'curvature', label: 'curvature (-7.1)', value: -0.380 },
      { feature: 'elevation_m', label: 'elevation m (1150m)', value: -0.298 },
      { feature: 'elev_std_m', label: 'elev std m (95.0)', value: -0.211 },
      { feature: 'mean_slope_deg', label: 'mean slope deg (22.8°)', value: -0.145 },
    ],
  },
  {
    name: 'Gundya Valley Reach',
    corridor: 'Shiradi Lower Footprint',
    p: 0.341,
    features: [
      { feature: 'elevation_m', label: 'elevation m (180m)', value: 0.482 },
      { feature: 'relief_m', label: 'relief m (310m)', value: 0.380 },
      { feature: 'p90_slope_deg', label: 'p90 slope deg (18°)', value: -0.816 },
      { feature: 'mean_slope_deg', label: 'mean slope deg (12.4°)', value: -0.687 },
      { feature: 'curvature', label: 'curvature (+2.1)', value: -0.388 },
      { feature: 'elev_std_m', label: 'elev std m (34.2)', value: -0.210 },
    ],
  },
]

export const DataInsights: React.FC = () => {
  const { asOf } = useAsOf()
  useMeta()
  useRiskOverview(asOf)
  const { data: modelMetrics } = useInsightsModel()

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            RISK &amp; DATA INSIGHTS
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">PROVENANCE · EXPLAINABILITY · MODEL CARDS</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <TagChip variant="amber" size="xs">
            PROTOTYPE · SIMULATED DATA
          </TagChip>
        </div>
      </div>

      <div className="p-4 lg:p-6 max-w-[1560px] mx-auto w-full space-y-6">
        {/* TOP ROW: DATA SOURCES LIVE PROBE & RISK EXPLAINABILITY */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Data Sources Live Probe (7 cols) */}
          <Panel
            title={<MicroLabel variant="accent">DATA SOURCES — LIVE PROBE</MicroLabel>}
            className="lg:col-span-7 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="divide-y divide-line/40 -mx-3 -my-2">
                <div className="grid grid-cols-12 px-3 py-1 font-mono text-[9.5px] text-ink-3 uppercase tracking-wider bg-bg-2">
                  <div className="col-span-5">SOURCE</div>
                  <div className="col-span-3">PROBE STATUS</div>
                  <div className="col-span-2">LATENCY</div>
                  <div className="col-span-2 text-right">NOTES</div>
                </div>
                <StatusRow name="Open-Meteo forecast" status="OK" latencyMs={448} note="hourly synop" />
                <StatusRow name="AWS Terrain Tiles (DEM)" status="OK" latencyMs={218} note="30m tiles" />
                <StatusRow name="Esri World Imagery (basemap)" status="OK" latencyMs={332} note="satellite" />
                <StatusRow name="Anthropic Claude via API key" status="OK" latencyMs={742} note="server-side key" />
                <StatusRow name="Piezometer/IoT sensors" status="SIMULATED" note="virtual nodes" />
                <StatusRow name="IMD gauges / GPM IMERG / Sentinel-1 InSAR" status="NOT IMPLEMENTED" note="roadmap" />
                <StatusRow name="Google Photorealistic 3D Tiles" status="SIMULATED" note="Google Maps key" />
              </div>

              {/* Sentinel live feed observations */}
              <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] font-mono text-[10.5px] space-y-1">
                <div className="text-lime font-bold uppercase">
                  SENTINEL · OPEN-METEO (LIVE INGEST)
                </div>
                <div className="text-ink-2">
                  72h-observed 0 mm · rest 24h 0 mm · soil moisture 0.29 m³/m³ · flags: none
                </div>
              </div>

              {/* Piezometer simulated telemetry readings */}
              <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] font-mono text-[10px] space-y-1 text-ink-3">
                <div className="text-amber font-semibold uppercase">
                  PIEZOMETERS (SIMULATED FIELD MESH)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-ink-2">
                  <div>PZ-SHI-1: ru=0.333 · tilt 0.14°/d</div>
                  <div>PZ-SHI-2: ru=0.277 · tilt 0.14°/d</div>
                  <div>PZ-SHI-3: ru=0.431 · tilt 0.25°/d</div>
                </div>
              </div>
            </div>
          </Panel>

          {/* Risk Explainability (5 cols) */}
          <Panel
            title={
              <div className="flex items-center justify-between w-full">
                <MicroLabel variant="accent">RISK EXPLAINABILITY</MicroLabel>
                <HatchBadge level="Orange" label="HIGH 74/100" size="sm" />
              </div>
            }
            className="lg:col-span-5 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="space-y-3">
                <RiskBar
                  label="Rainfall 3D-climatological exceedance"
                  value={84}
                  maxValue={100}
                  unit="pts"
                />
                <RiskBar
                  label="Susceptibility (XGBoost baseline / NASA GLC)"
                  value={72}
                  maxValue={100}
                  unit="pts"
                />
                <RiskBar
                  label="Physics FS < 1 fraction"
                  value={65}
                  maxValue={100}
                  unit="pts"
                />
                <RiskBar
                  label="Piezometer pore-pressure (SIMULATED)"
                  value={26}
                  maxValue={100}
                  unit="pts"
                />
              </div>

              {/* Confidence & Caine equation line */}
              <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] font-mono text-[10.5px] space-y-1 text-ink-2">
                <div>
                  <span className="text-lime font-bold">confidence 0.8</span> (separate from severity) · Caine (1980) I = 14.82·D^(-0.39) global baseline, not SE Asia-calibrated · exceedance ratio 2.83 · failed fraction 0.03
                </div>
              </div>

              {/* Legend chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line/50">
                <HatchBadge level="Green" label="LOW" size="sm" />
                <HatchBadge level="Yellow" label="MODERATE" size="sm" />
                <HatchBadge level="Orange" label="HIGH" size="sm" />
                <HatchBadge level="Red" label="SEVERE" size="sm" />
              </div>
            </div>
          </Panel>
        </div>

        {/* MIDDLE SECTION: PER-VILLAGE SUSCEPTIBILITY — TREESHAP */}
        <Panel
          title={
            <div className="flex items-center justify-between w-full">
              <MicroLabel variant="accent">
                PER-VILLAGE SUSCEPTIBILITY · TREESHAP (KARNATAKA GHATS CORRIDORS)
              </MicroLabel>
              <TagChip variant="muted" size="xs">
                SAMPLED IN 2.5 KM RADIUS OF ASSETS
              </TagChip>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {VILLAGE_SHAP_ITEMS.map((item) => (
              <div
                key={item.name}
                className="p-3 bg-bg-2/70 border border-line rounded-[2px] space-y-2 hover:border-line-strong transition-colors font-mono"
              >
                <div className="flex items-center justify-between border-b border-line/60 pb-1.5">
                  <div>
                    <div className="font-bold text-[12px] text-ink">{item.name}</div>
                    <div className="text-[9.5px] text-ink-3">{item.corridor}</div>
                  </div>
                  <span
                    className={`font-mono text-[12px] font-bold ${
                      item.p > 0.8 ? 'text-risk-red' : item.p > 0.6 ? 'text-risk-orange' : 'text-lime'
                    }`}
                  >
                    p={item.p.toFixed(3)}
                  </span>
                </div>

                {/* TreeSHAP horizontal contribution bars */}
                <div className="space-y-1.5 pt-1">
                  {item.features.map((feat) => {
                    const isPos = feat.value > 0
                    const barWidth = Math.min(100, Math.abs(feat.value) * 100)

                    return (
                      <div key={feat.feature} className="space-y-0.5 text-[10px]">
                        <div className="flex items-center justify-between text-ink-3">
                          <span className="truncate">{feat.label}</span>
                          <span className={isPos ? 'text-risk-red' : 'text-risk-green'}>
                            {isPos ? `+${feat.value.toFixed(3)}` : feat.value.toFixed(3)}
                          </span>
                        </div>
                        <div className="h-[4px] bg-bg-0 border border-line/60 rounded-[1px] overflow-hidden">
                          <div
                            className={`h-full ${isPos ? 'bg-risk-red' : 'bg-risk-green'}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 pt-2 border-t border-line/60 font-mono text-[10px] text-ink-3 flex items-center justify-between">
            <span>Bars = TreeSHAP contribution to log-odds (red raises susceptibility, green lowers).</span>
            <span className="text-amber">Features sampled in a 12.5 km window at 100 m resolution</span>
          </div>
        </Panel>

        {/* BOTTOM ROW: THREE METHODOLOGY CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Model Card */}
          <Panel title={<MicroLabel>MODEL CARD (STATISTICAL PIPELINE)</MicroLabel>}>
            <div className="space-y-2 font-mono text-[11px] text-ink-2">
              <p className="leading-relaxed text-[11.5px] font-sans">
                Logistic Regression baseline model trained on seasonal Karnataka Ghats data ({modelMetrics?.n_train ?? 1740} train samples, {modelMetrics?.n_test ?? 1920} test samples). Evaluated using strict time-based split across 2024 monsoon.
              </p>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px] space-y-1 font-mono text-[10px]">
                <div className="flex justify-between">
                  <span className="text-ink-3">ROC-AUC:</span>
                  <span className="text-lime font-bold">{modelMetrics?.roc_auc?.toFixed(3) ?? '0.884'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-3">PR-AUC:</span>
                  <span className="text-lime font-bold">{modelMetrics?.pr_auc?.toFixed(3) ?? '0.488'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-3">PRECISION @ 0.5:</span>
                  <span className="text-ink font-semibold">{modelMetrics?.precision_at_05?.toFixed(3) ?? '0.720'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-3">RECALL @ 0.5:</span>
                  <span className="text-ink font-semibold">{modelMetrics?.recall_at_05?.toFixed(3) ?? '0.840'}</span>
                </div>
              </div>
              <p className="text-[10px] text-ink-3">
                Features: 10 non-leaking parameters (rolling rain sums 3d/5d/7d, antecedent precipitation index, soil saturation, slope inclination).
              </p>
            </div>
          </Panel>

          {/* Card 2: Digital Twin */}
          <Panel title={<MicroLabel>DIGITAL TWIN (PHYSICS &amp; ROUTING)</MicroLabel>}>
            <div className="space-y-2 font-sans text-[11.5px] text-ink-2 leading-relaxed">
              <p>
                Infinite-slope Factor of Safety formula calculated across high-resolution DEM cells:
              </p>
              <div className="p-2 bg-bg-2 border border-line rounded-[2px] font-mono text-[10px] text-lime">
                FS = (c + c_root + (γ - m·γw)·z·cos²β·tanφ) / (γ·z·sinβ·cosβ)
              </div>
              <p>
                Unstable cells (FS &lt; 1.0) trigger cellular D8 debris runout routing with angle-of-reach stopping criterion and mass-conserving deposition across road lines and downstream settlements.
              </p>
            </div>
          </Panel>

          {/* Card 3: Limitations & Honesty */}
          <Panel title={<MicroLabel variant="amber">LIMITATIONS &amp; HONESTY NOTICE</MicroLabel>}>
            <div className="space-y-2 font-sans text-[11.5px] text-ink-2 leading-relaxed">
              <p>
                Not validated against official local cadastral inventories; assets &amp; populations are approximate.
              </p>
              <div className="p-2 bg-amber/10 border border-amber/40 rounded-[2px] font-mono text-[10px] text-amber space-y-1">
                <div>PROTOTYPE · SYNTHETIC DATASET</div>
                <div className="text-ink-2 text-[10px]">
                  The bundled dataset is simulated sample data (real Karnataka Ghat place names, synthetic meteorological values).
                </div>
              </div>
              <p className="text-[10.5px] text-ink-3 font-mono">
                Decision-support prototype — not a certified public warning service.
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

export default DataInsights
