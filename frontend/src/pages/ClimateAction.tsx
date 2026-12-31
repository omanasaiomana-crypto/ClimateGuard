import React, { useState, useMemo } from 'react'
import {
  Droplets,
  Thermometer,
  Shield,
} from 'lucide-react'
import {
  Panel,
  MicroLabel,
  TagChip,
  Slider,
} from '@/components/cc'

export const ClimateAction: React.FC = () => {
  // Rainwater harvesting calculator state
  const [roofArea, setRoofArea] = useState<number>(120) // m^2
  const [annualRainMm, setAnnualRainMm] = useState<number>(3800) // Western Ghats rainfall
  const [runoffCoeff, setRunoffCoeff] = useState<number>(0.85) // GI sheet / tiled roof

  // Harvest calculation in liters: Area * Rain * Coeff * 0.9 (first-flush filter loss)
  const harvestedLiters = useMemo(() => {
    return Math.round(roofArea * annualRainMm * runoffCoeff * 0.9)
  }, [roofArea, annualRainMm, runoffCoeff])

  // Heat Index & humidity calculator
  const [temperatureC, setTemperatureC] = useState<number>(32)
  const [humidityPct, setHumidityPct] = useState<number>(85)

  const heatIndexC = useMemo(() => {
    // Steadman formula approximation
    const t = temperatureC
    const r = humidityPct
    const hi = t + 0.33 * (r / 100 * 6.105 * Math.exp(17.27 * t / (237.7 + t))) - 4.0
    return Math.round(hi)
  }, [temperatureC, humidityPct])

  // Household preparedness checklist state
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({
    c1: true,
    c2: true,
    c3: false,
    c4: false,
    c5: true,
  })

  const toggleCheck = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const checklistItems = [
    { id: 'c1', title: 'Clear hillside drainage trenches', desc: 'Inspect cut-slope toe drains and clear monsoon silt, debris, and leaf litter.' },
    { id: 'c2', title: 'Monitor structural ground tension cracks', desc: 'Place tape or plaster monitors over road shoulder or masonry foundation fissures.' },
    { id: 'c3', title: 'Pre-pack 72-hour family evacuation kit', desc: 'Essential medicines, battery radio, waterproof document pouch, torch, potable water.' },
    { id: 'c4', title: 'Program Karnataka Disaster Helplines (1070 / 112)', desc: 'Store local Sakleshpur, Mudigere, and Madikeri emergency cell numbers in mobile speed-dial.' },
    { id: 'c5', title: 'Identify designated cyclone/landslide relief shelters', desc: 'Confirm designated higher primary school shelter elevation above runout flow paths.' },
  ]

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            CLIMATE ACTION &amp; PREPAREDNESS
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">COMMUNITY RESILIENCE · HARVESTING · SLOPE SAFETY</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <TagChip variant="lime" size="xs">
            PRACTICAL ADAPTATION TOOLS
          </TagChip>
        </div>
      </div>

      <div className="p-4 max-w-[1440px] mx-auto w-full space-y-4">
        {/* Top Row: Rainwater Harvesting & Heat Index Calculators */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Rainwater Harvesting Calculator (7 cols) */}
          <Panel
            title={
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-lime" />
                <MicroLabel variant="accent">ROOFTOP RAINWATER HARVESTING POTENTIAL</MicroLabel>
              </div>
            }
            className="lg:col-span-7 flex flex-col justify-between"
            footer="FORMULA: AREA × ANNUAL RAIN × RUNOFF COEFF × 0.9 (FILTER EFFICIENCY)"
          >
            <div className="space-y-4">
              <p className="font-sans text-[12px] text-ink-2 leading-relaxed">
                Calculate household and tea-estate rainwater capture potential to reduce slope runoff pressure while securing summer potable supply in high-precipitation Western Ghats taluks.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Slider
                  label="Rooftop Area"
                  min={50}
                  max={600}
                  step={10}
                  unit="m²"
                  value={roofArea}
                  onChange={setRoofArea}
                  hint="Typical house 100-150m²"
                />

                <Slider
                  label="Annual Rainfall"
                  min={2000}
                  max={6000}
                  step={100}
                  unit="mm"
                  value={annualRainMm}
                  onChange={setAnnualRainMm}
                  hint="Agumbe: ~4,500 mm"
                />

                <Slider
                  label="Runoff Coefficient"
                  min={0.6}
                  max={0.95}
                  step={0.05}
                  unit=""
                  value={runoffCoeff}
                  onChange={setRunoffCoeff}
                  hint="Tiles: 0.85 · Metal: 0.90"
                />
              </div>

              {/* Yield Display */}
              <div className="p-4 bg-bg-2 border border-line rounded-[2px] flex flex-col sm:flex-row items-center justify-between gap-3 font-mono">
                <div>
                  <div className="text-[10px] text-ink-3 uppercase">ESTIMATED ANNUAL HARVESTABLE POTENTIAL</div>
                  <div className="text-[32px] font-bold text-lime leading-tight mt-0.5">
                    {harvestedLiters.toLocaleString('en-IN')}
                    <span className="text-[14px] text-ink-3 ml-1.5 font-normal">Liters / Season</span>
                  </div>
                </div>
                <div className="text-right text-[11px] text-ink-2 space-y-0.5 sm:border-l sm:border-line sm:pl-4">
                  <div>Equal to <span className="text-lime font-bold">{(harvestedLiters / 1000).toFixed(0)} m³</span> water</div>
                  <div>Sustains a 5-person family for <span className="text-lime font-bold">{Math.round(harvestedLiters / (5 * 135))}</span> days</div>
                </div>
              </div>
            </div>
          </Panel>

          {/* Bioclimatic Heat Index Calculator (5 cols) */}
          <Panel
            title={
              <div className="flex items-center gap-2">
                <Thermometer className="w-4 h-4 text-amber" />
                <MicroLabel variant="accent">BIOCLIMATIC HEAT / HUMIDITY STRESS</MicroLabel>
              </div>
            }
            className="lg:col-span-5 flex flex-col justify-between"
            footer="STEADMAN APPARENT TEMPERATURE · PRE-MONSOON STRESS"
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Slider
                  label="Ambient Temp"
                  min={24}
                  max={45}
                  unit="°C"
                  value={temperatureC}
                  onChange={setTemperatureC}
                />

                <Slider
                  label="Relative Humidity"
                  min={40}
                  max={100}
                  unit="%"
                  value={humidityPct}
                  onChange={setHumidityPct}
                />
              </div>

              <div className="p-4 bg-bg-2 border border-line rounded-[2px] text-center font-mono space-y-1">
                <MicroLabel>APPARENT HEAT INDEX</MicroLabel>
                <div
                  className={`text-[36px] font-bold leading-none ${
                    heatIndexC >= 42
                      ? 'text-risk-red'
                      : heatIndexC >= 36
                      ? 'text-amber'
                      : 'text-lime'
                  }`}
                >
                  {heatIndexC}°C
                </div>
                <div className="text-[10.5px] uppercase text-ink-3">
                  {heatIndexC >= 42
                    ? 'DANGER: HEAT EXHAUSTION / CRAMPS LIKELY'
                    : heatIndexC >= 36
                    ? 'EXTREME CAUTION: FATIGUE POSSIBLE'
                    : 'NORMAL: COMFORTABLE RANGE'}
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* Bottom Section: Monsoon Hillside Household Safety Checklist */}
        <Panel
          title={
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-lime" />
                <MicroLabel variant="accent">MONSOON SLOPE-SAFETY PREPAREDNESS CHECKLIST</MicroLabel>
              </div>
              <TagChip variant="lime" size="xs">
                {Object.values(checkedItems).filter(Boolean).length} / {checklistItems.length} COMPLETED
              </TagChip>
            </div>
          }
        >
          <div className="space-y-2.5 font-mono text-[11px]">
            {checklistItems.map((item) => {
              const isChecked = !!checkedItems[item.id]
              return (
                <div
                  key={item.id}
                  onClick={() => toggleCheck(item.id)}
                  className={`p-3 rounded-[2px] border cursor-pointer select-none transition-all flex items-start gap-3 ${
                    isChecked
                      ? 'bg-bg-2/80 border-lime/40 text-ink'
                      : 'bg-bg-1 border-line text-ink-3 hover:text-ink-2'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {}}
                    className="mt-0.5 w-4 h-4 rounded-[2px] accent-lime cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <div className={`font-bold text-[12px] ${isChecked ? 'text-lime' : 'text-ink'}`}>
                      {item.title}
                    </div>
                    <div className="text-ink-2 font-sans text-[11.5px] leading-relaxed">
                      {item.desc}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
      </div>
    </div>
  )
}

export default ClimateAction
