import React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Sliders,
  FileText,
  Activity,
  Layers,
  ShieldCheck,
  Radio,
  WifiOff,
  Languages,
  Smartphone,
  FileCheck2,
} from 'lucide-react'
import { Button } from '@/components/cc/Button'
import { TagChip } from '@/components/cc/TagChip'
import { MicroLabel } from '@/components/cc/MicroLabel'
import { HatchBadge } from '@/components/cc/HatchBadge'
import { Panel } from '@/components/cc/Panel'

const AGENTS_LIST = [
  { name: 'Orchestrator', role: 'DAG Coordinator' },
  { name: 'Sentinel', role: 'Rainfall & Triggers' },
  { name: 'Terrain/Geo', role: 'DEM & Slopes' },
  { name: 'Field Intel', role: 'Verification' },
  { name: 'Simulation', role: 'Physics FS' },
  { name: 'Risk Analyst', role: 'ML & Confidence' },
  { name: 'Verifier', role: 'Assumptions Gate' },
  { name: 'Impact', role: 'Exposure & Census' },
  { name: 'Route', role: 'Road Status' },
  { name: 'Resource', role: 'Shelters & Teams' },
  { name: 'Planner', role: 'Action Synthesis' },
  { name: 'Dispatcher', role: 'Multilingual Alerts' },
  { name: 'Ask Mission Control', role: 'Explainability' },
  { name: 'Learner', role: 'Season Metrics' },
  { name: 'Device Health', role: 'Sensor Telemetry' },
  { name: 'Data Fusion', role: 'Quality Score' },
  { name: 'Hazard Interaction', role: 'Compound Flag' },
  { name: 'Climate Advisor', role: 'Preparedness' },
]

export const Landing: React.FC = () => {
  const navigate = useNavigate()

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink">
      {/* Hero Section with Full-Bleed 3D Terrain Visual */}
      <section className="relative min-h-[580px] lg:min-h-[640px] flex flex-col justify-center px-4 sm:px-8 lg:px-14 py-12 border-b border-line overflow-hidden">
        {/* Background Layer: Mountain hero photography & tactical scrims */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <img
            src="/images/hero-mountain.jpg"
            alt="Karnataka Western Ghats Mountains"
            className="w-full h-full object-cover object-center opacity-60 scale-105 filter contrast-110 brightness-90"
          />
          {/* Tactical overlays for crisp text contrast */}
          <div className="absolute inset-0 bg-gradient-to-r from-bg-0/95 via-bg-0/75 to-bg-0/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-bg-0 via-transparent to-bg-0/55" />
          {/* Subtle tactical scanline grid */}
          <div className="absolute inset-0 tactical-grid-bg opacity-45" />
        </div>

        {/* Floating Callout Labels on Terrain */}
        <div className="hidden lg:block absolute right-16 top-20 z-10 pointer-events-none font-mono text-[10px] space-y-4">
          <div className="flex items-center gap-2 bg-bg-1/80 border border-line px-2.5 py-1 rounded-[2px] backdrop-blur">
            <span className="w-1.5 h-1.5 rounded-full bg-lime animate-ping" />
            <span className="text-lime font-semibold">PILOT CORRIDOR 01:</span>
            <span className="text-ink-2">SHIRADI GHAT (NH-75)</span>
          </div>
          <div className="flex items-center gap-2 bg-bg-1/80 border border-line px-2.5 py-1 rounded-[2px] backdrop-blur ml-8">
            <span className="w-1.5 h-1.5 rounded-full bg-amber" />
            <span className="text-amber font-semibold">PILOT CORRIDOR 02:</span>
            <span className="text-ink-2">CHARMADI GHAT (NH-73)</span>
          </div>
          <div className="flex items-center gap-2 bg-bg-1/80 border border-line px-2.5 py-1 rounded-[2px] backdrop-blur ml-4">
            <span className="w-1.5 h-1.5 rounded-full bg-risk-green" />
            <span className="text-risk-green font-semibold">PILOT CORRIDOR 03:</span>
            <span className="text-ink-2">AGUMBE GHAT & KODAGU</span>
          </div>
        </div>

        {/* Content Container */}
        <div className="relative z-10 max-w-4xl space-y-6">
          <div className="flex items-center gap-2">
            <MicroLabel variant="accent">
              KARNATAKA WESTERN GHATS · LANDSLIDE EARLY WARNING INTELLIGENCE
            </MicroLabel>
          </div>

          {/* Condensed Caps Headline with Lime Punchline */}
          <h1 className="font-display text-[44px] sm:text-[62px] lg:text-[76px] font-bold tracking-tight leading-[0.98] uppercase text-ink">
            EIGHTEEN AGENTS.
            <br />
            ONE DIGITAL TWIN.
            <br />
            <span className="text-lime">ZERO UNAPPROVED ALERTS.</span>
          </h1>

          {/* Mission Description */}
          <p className="font-sans text-[14px] sm:text-[16px] text-ink-2 leading-relaxed max-w-2xl">
            ClimateGuard AI fuses real-time rainfall, soil moisture, and steep terrain telemetry to simulate slope failure and debris runout in the Western Ghats. Intelligent agents draft multilingual response plans, re-computing automatically when roads block or cracks form. Every siren, evacuation, and alert remains strictly gated by human authority.
          </p>

          {/* Action Buttons Row */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              variant="primary"
              size="md"
              icon={<ArrowRight className="w-4 h-4" />}
              onClick={() => navigate('/mission')}
            >
              Open Mission Control
            </Button>

            <Button
              variant="ghost"
              size="md"
              icon={<Radio className="w-4 h-4 text-cyan-300" />}
              onClick={() => navigate('/lora-portal')}
            >
              LoRa Offline Portal
            </Button>

            <Button
              variant="ghost"
              size="md"
              icon={<Sliders className="w-4 h-4 text-lime" />}
              onClick={() => navigate('/simulation')}
            >
              Simulation Lab
            </Button>

            <Button
              variant="ghost"
              size="md"
              icon={<FileText className="w-4 h-4 text-amber" />}
              onClick={() => navigate('/field-reports')}
            >
              File a Field Report
            </Button>
          </div>

          {/* Dashed Mono Tag Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <TagChip variant="lime" size="xs">
              LIVE CORRIDORS: SHIRADI · CHARMADI · AGUMBE · KODAGU
            </TagChip>
            <TagChip variant="amber" size="xs">
              DECISION-SUPPORT PROTOTYPE — NOT A CERTIFIED WARNING SERVICE
            </TagChip>
          </div>
        </div>
      </section>

      {/* 3 Core Architecture Pillars Row */}
      <section className="py-8 px-4 sm:px-8 lg:px-14 border-b border-line bg-bg-1/50">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Panel
            title={
              <div className="flex items-center gap-1.5 text-lime">
                <Activity className="w-3.5 h-3.5" />
                <span>AGENTS AT WORK, VISIBLY</span>
              </div>
            }
            className="bg-bg-1 hover:border-line-strong transition-all"
          >
            <p className="text-[13px] text-ink-2 leading-relaxed">
              Live directed acyclic graph (DAG) of 18 specialised agents. Every tool invocation, latency, confidence penalty, and narrative translation is fully traceable, reproducible, and verifiable.
            </p>
          </Panel>

          <Panel
            title={
              <div className="flex items-center gap-1.5 text-lime">
                <Layers className="w-3.5 h-3.5" />
                <span>LANDSLIDE DIGITAL TWIN</span>
              </div>
            }
            className="bg-bg-1 hover:border-line-strong transition-all"
          >
            <p className="text-[13px] text-ink-2 leading-relaxed">
              Real physics: infinite-slope Factor of Safety + D8 cellular debris runout modeling. Computes slope failure pore pressures, unstable cell cascades, and exposed settlements in sub-second time.
            </p>
          </Panel>

          <Panel
            title={
              <div className="flex items-center gap-1.5 text-amber">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>RE-PLANNING WITH A HUMAN GATE</span>
              </div>
            }
            className="bg-bg-1 hover:border-line-strong transition-all"
          >
            <p className="text-[13px] text-ink-2 leading-relaxed">
              New sensor burst or verified crack report? The Verifier invalidates prior assumptions, re-running only affected downstream agents. Plan V2 is generated with diffs and awaits human sign-off.
            </p>
          </Panel>
        </div>
      </section>

      {/* The Crew Section: You Coordinate, Tools Compute */}
      <section className="py-10 px-4 sm:px-8 lg:px-14 border-b border-line">
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <MicroLabel variant="accent">DETERMINISTIC VERIFICATION</MicroLabel>
              <h2 className="font-display text-[26px] sm:text-[32px] uppercase font-bold text-ink tracking-tight mt-1">
                YOU COORDINATE. TOOLS COMPUTE.
              </h2>
              <p className="text-[13px] text-ink-2 max-w-2xl mt-1">
                LLMs plan, explain, and translate. Risk scores, factor of safety, runout footprints, and population exposure come exclusively from deterministic, tested Python services. Prompt injections in citizen reports are automatically quarantined.
              </p>
            </div>

            {/* Risk Legend Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <HatchBadge level="Green" label="LOW RISK" size="sm" />
              <HatchBadge level="Yellow" label="MODERATE" size="sm" />
              <HatchBadge level="Orange" label="HIGH RISK" size="sm" />
              <HatchBadge level="Red" label="SEVERE" size="sm" />
            </div>
          </div>

          {/* 18 Agent Chips Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            {AGENTS_LIST.map((agent, i) => (
              <div
                key={agent.name}
                className="p-2 bg-bg-1 border border-line rounded-[2px] flex flex-col justify-between hover:border-lime/40 transition-colors"
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-ink-3">
                  <span>#{String(i + 1).padStart(2, '0')}</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-lime/60" />
                </div>
                <div className="font-mono text-[11px] font-bold text-ink mt-1 truncate">
                  {agent.name}
                </div>
                <div className="font-mono text-[9.5px] text-ink-3 truncate">
                  {agent.role}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 Small Capability Cards Grid */}
      <section className="py-8 px-4 sm:px-8 lg:px-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1.5">
            <div className="flex items-center gap-2 text-lime font-mono text-[11px] uppercase font-semibold">
              <WifiOff className="w-3.5 h-3.5" />
              <span>OFFLINE-FIRST</span>
            </div>
            <p className="text-[12px] text-ink-2">
              Field intelligence queues in browser IndexedDB and syncs idempotently when connectivity restores.
            </p>
          </div>

          <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1.5">
            <div className="flex items-center gap-2 text-lime font-mono text-[11px] uppercase font-semibold">
              <Languages className="w-3.5 h-3.5" />
              <span>22 LANGUAGES</span>
            </div>
            <p className="text-[12px] text-ink-2">
              All 22 Eighth Schedule official Indian languages synthesized with native scripts for citizen alerts — always marked for human review.
            </p>
          </div>

          <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1.5">
            <div className="flex items-center gap-2 text-lime font-mono text-[11px] uppercase font-semibold">
              <Smartphone className="w-3.5 h-3.5" />
              <span>FIELD PWA</span>
            </div>
            <p className="text-[12px] text-ink-2">
              Geo-tagged mobile camera reports for slope cracks and drainage blockages feed directly into replanning.
            </p>
          </div>

          <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-1.5">
            <div className="flex items-center gap-2 text-amber font-mono text-[11px] uppercase font-semibold">
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>HASH-CHAINED AUDIT</span>
            </div>
            <p className="text-[12px] text-ink-2">
              SHA-256 cryptographic provenance logs every human approval, change request, and siren trigger.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}

export default Landing
