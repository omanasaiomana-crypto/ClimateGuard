import React from 'react'
import { AlertCircle } from 'lucide-react'

export const DisclaimerBar: React.FC = () => {
  return (
    <div className="h-[24px] bg-bg-0/90 border-b border-line/40 flex items-center justify-center px-4 select-none">
      <div className="flex items-center gap-2 font-mono text-[10px] tracking-widest uppercase text-ink-3">
        <AlertCircle className="w-3 h-3 text-amber/80 shrink-0" />
        <span className="truncate">
          Decision-support prototype — not a certified warning service · Western Ghats Landslide Pilot
        </span>
      </div>
    </div>
  )
}
