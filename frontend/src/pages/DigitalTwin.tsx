import React from 'react'
import { MicroLabel, TagChip } from '@/components/cc'
import { DualDigitalTwinDashboard } from '@/components/digitaltwin'

export const DigitalTwin: React.FC = () => {
  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-14">
      {/* Subheader */}
      <div className="h-[44px] px-4 lg:px-6 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            DIGITAL TWIN COMMAND
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">
            REAL-WORLD API TWIN &amp; SOFTWARE SENSOR REPLICA
          </MicroLabel>
        </div>
        <div className="hidden sm:flex items-center gap-2">
          <TagChip variant="cyan" size="xs">
            OPEN-METEO + SRTM DEM
          </TagChip>
          <TagChip variant="amber" size="xs">
            SOFTWARE SIMULATOR + WS SYNC
          </TagChip>
        </div>
      </div>

      <div className="p-4 lg:p-6 max-w-[1680px] mx-auto w-full">
        <DualDigitalTwinDashboard />
      </div>
    </div>
  )
}

export default DigitalTwin
