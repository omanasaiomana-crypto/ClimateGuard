import React from 'react'
import {
  Layers,
  Cpu,
  Lock,
  FileCheck2,
  Radio,
} from 'lucide-react'
import {
  Panel,
  MicroLabel,
  TagChip,
  KV,
} from '@/components/cc'

export const About: React.FC = () => {
  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            ABOUT CLIMATEGUARD AI
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">MISSION · TRANSPARENT ARCHITECTURE · DATA HONESTY</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <TagChip variant="amber" size="xs">
            PROTOTYPE DECISION SUPPORT
          </TagChip>
        </div>
      </div>

      <div className="p-4 max-w-[1440px] mx-auto w-full space-y-4">
        {/* Mission Statement Hero */}
        <Panel
          title={<MicroLabel variant="accent">THE CLIMATEGUARD AI MISSION</MicroLabel>}
          footer="GOVERNMENT-TECH OPERATIONAL PLATFORM · PILOT REGION: KARNATAKA WESTERN GHATS"
        >
          <div className="space-y-3 font-sans leading-relaxed text-[13px] text-ink-2 max-w-4xl">
            <p className="text-ink text-[14px] font-medium leading-relaxed">
              ClimateGuard AI is an advanced decision-support web platform engineered for landslide early warning across the vulnerable corridors of the Karnataka Western Ghats: <span className="text-lime font-bold">Shiradi Ghat (NH-75)</span>, <span className="text-amber font-bold">Charmadi Ghat (NH-73)</span>, <span className="text-lime font-bold">Agumbe Ghat (SH-37)</span>, and <span className="text-amber font-bold">Kodagu district</span>.
            </p>
            <p>
              By fusing antecedent rainfall, root-zone soil saturation, and digital elevation model (DEM) terrain inclination, ClimateGuard AI runs a deterministic, transparent physics model (<span className="text-ink font-semibold">Factor of Safety equilibrium</span>) alongside a calibrated machine learning risk classifier. Software agents draft comprehensive incident response plans in sub-second time, but <span className="text-lime font-bold">never issue a public broadcast or sound an emergency siren without explicit, authenticated human approval</span>.
            </p>
          </div>
        </Panel>

        {/* 5-Stage Transparent Architecture Flow */}
        <Panel title={<MicroLabel variant="accent">TRANSPARENT 5-STAGE DECISION ARCHITECTURE</MicroLabel>}>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 font-mono text-[11px]">
            <div className="p-3 bg-bg-2 border border-line rounded-[2px] space-y-1.5">
              <div className="flex items-center justify-between text-ink-3 text-[10px]">
                <span>STAGE 01</span>
                <Radio className="w-3.5 h-3.5 text-lime" />
              </div>
              <div className="font-bold text-ink text-[12px]">INGESTION &amp; MESH</div>
              <p className="font-sans text-[11px] text-ink-2 leading-relaxed">
                Software sensor nodes stream pore pressure, tilt, and crack metrics via HTTP/MQTT/WS; fused with Open-Meteo synoptic radar.
              </p>
            </div>

            <div className="p-3 bg-bg-2 border border-line rounded-[2px] space-y-1.5">
              <div className="flex items-center justify-between text-ink-3 text-[10px]">
                <span>STAGE 02</span>
                <Cpu className="w-3.5 h-3.5 text-lime" />
              </div>
              <div className="font-bold text-ink text-[12px]">PHYSICS &amp; ML</div>
              <p className="font-sans text-[11px] text-ink-2 leading-relaxed">
                Deterministic infinite-slope Factor of Safety + logistic regression pipeline evaluate failure probability.
              </p>
            </div>

            <div className="p-3 bg-bg-2 border border-line rounded-[2px] space-y-1.5">
              <div className="flex items-center justify-between text-ink-3 text-[10px]">
                <span>STAGE 03</span>
                <Layers className="w-3.5 h-3.5 text-lime" />
              </div>
              <div className="font-bold text-ink text-[12px]">18-AGENT DAG</div>
              <p className="font-sans text-[11px] text-ink-2 leading-relaxed">
                Specialized agents synthesize evacuation routes, NDRF pre-positioning, resource allocation, and 22-language advisories across all Eighth Schedule constitutional scripts.
              </p>
            </div>

            <div className="p-3 bg-bg-2 border border-amber/40 rounded-[2px] space-y-1.5 bg-amber/5">
              <div className="flex items-center justify-between text-amber text-[10px]">
                <span>STAGE 04</span>
                <Lock className="w-3.5 h-3.5 text-amber" />
              </div>
              <div className="font-bold text-amber text-[12px]">HUMAN GATE</div>
              <p className="font-sans text-[11px] text-ink-2 leading-relaxed">
                Consequential actions stay locked until a District Collector or DDMA official signs the bound plan version.
              </p>
            </div>

            <div className="p-3 bg-bg-2 border border-line rounded-[2px] space-y-1.5">
              <div className="flex items-center justify-between text-ink-3 text-[10px]">
                <span>STAGE 05</span>
                <FileCheck2 className="w-3.5 h-3.5 text-lime" />
              </div>
              <div className="font-bold text-ink text-[12px]">IMMUTABLE AUDIT</div>
              <p className="font-sans text-[11px] text-ink-2 leading-relaxed">
                Every human approval, change request, and siren dispatch is committed to a tamper-evident SHA-256 hash ledger.
              </p>
            </div>
          </div>
        </Panel>

        {/* Data Honesty, Synthetic Notice & Tech Specs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Data Honesty & Disclaimer (7 cols) */}
          <Panel
            title={<MicroLabel variant="amber">DATA HONESTY &amp; LEGAL DISCLAIMER</MicroLabel>}
            className="lg:col-span-7 flex flex-col justify-between"
          >
            <div className="space-y-3 font-sans text-[12px] text-ink-2 leading-relaxed">
              <div className="p-3 bg-amber/10 border border-amber/50 rounded-[2px] font-mono text-[11px] text-amber space-y-1">
                <div className="font-bold">MANDATORY NOTICE: SIMULATED SAMPLE DATA</div>
                <p className="text-ink text-[11.5px] font-sans">
                  The meteorological and soil telemetry bundled in this prototype is simulated data based on real geographic names in the Western Ghats (Sakleshpur, Charmadi, Agumbe, Somwarpet, Madikeri). It is designed to rigorously demonstrate multi-agent coordination, deterministic physics calculations, and human-gated decision workflows.
                </p>
              </div>

              <p>
                <span className="font-mono text-lime font-bold uppercase mr-1">Decision-support prototype:</span>
                This system is a proof-of-concept engineering prototype and is <span className="text-ink font-semibold">not a certified public meteorological warning service</span>. In an actual emergency, always follow official directives from the Karnataka State Natural Disaster Monitoring Centre (KSNDMC), IMD, and local District Disaster Management Authorities.
              </p>
            </div>
          </Panel>

          {/* System & Hardware Specifications (5 cols) */}
          <Panel
            title={<MicroLabel>TECHNICAL SPECIFICATIONS</MicroLabel>}
            className="lg:col-span-5 flex flex-col justify-between"
          >
            <div className="space-y-2 divide-y divide-line/40 font-mono text-[11px]">
              <KV label="Backend Framework" value="FastAPI · Python 3.11" />
              <KV label="Frontend Stack" value="React 18 · Vite 5 · Tailwind 3.4" accent />
              <KV label="Machine Learning" value="Scikit-Learn Logistic Regression" />
              <KV label="Physics Model" value="Infinite-Slope Factor of Safety (FS)" />
              <KV label="Multilingual Synthesis" value="22 Official Languages (8th Schedule)" accent />
              <KV label="Sensor Simulation" value="Python Node Simulator · HTTP / MQTT / WS" />
              <KV label="Command Authentication" value="HMAC-SHA256 Signatures" dim />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

export default About
