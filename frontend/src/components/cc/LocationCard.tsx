import React from 'react'
import clsx from 'clsx'
import type { RiskLevel } from '@/lib/types'
import { HatchBadge } from './HatchBadge'

interface LocationCardProps {
  id: number
  name: string
  district?: string
  level: RiskLevel
  riskScore: number
  fs: number
  slopeDeg: number
  population?: number
  inRunout?: boolean
  selected?: boolean
  onClick?: () => void
  className?: string
}

export const LocationCard: React.FC<LocationCardProps> = ({
  name,
  district,
  level,
  riskScore,
  fs,
  slopeDeg,
  population,
  inRunout = false,
  selected = false,
  onClick,
  className,
}) => {
  const isSevere = level === 'Red'
  const isHigh = level === 'Orange'
  const isModerate = level === 'Yellow'

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      className={clsx(
        'p-3 rounded-[3px] border text-left transition-all select-none relative group',
        selected
          ? 'bg-bg-2 border-lime/70 ring-1 ring-lime/40 shadow-lg'
          : 'bg-bg-1/90 border-line/70 hover:bg-bg-2 hover:border-line-strong',
        isSevere
          ? 'border-l-[3.5px] border-l-risk-red'
          : isHigh
          ? 'border-l-[3.5px] border-l-risk-orange'
          : isModerate
          ? 'border-l-[3.5px] border-l-risk-yellow'
          : 'border-l-[3.5px] border-l-risk-green',
        onClick && 'cursor-pointer',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[13.5px] text-ink truncate flex items-center gap-1.5 group-hover:text-lime transition-colors">
            <span className="truncate">{name}</span>
            {district && (
              <span className="text-ink-3 font-mono text-[10px] tracking-wide shrink-0">· {district}</span>
            )}
          </div>
          <div className="font-mono text-[10px] text-ink-3 mt-1 flex flex-wrap items-center gap-1.5 uppercase tracking-wider">
            {inRunout ? (
              <span className="text-amber font-semibold px-1 py-0.2 bg-amber/10 border border-amber/30 rounded-[1px]">
                IN RUNOUT
              </span>
            ) : (
              <span className="text-ink-3">SURVEILLANCE</span>
            )}
            {population && (
              <span>POP: {population > 1000 ? `${(population / 1000).toFixed(0)}k` : population}</span>
            )}
            <span>SLOPE: {slopeDeg.toFixed(0)}°</span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <HatchBadge level={level} size="sm" />
          <div className="font-mono text-[10px] text-ink-3">
            SCORE <span className="text-lime font-bold text-[11px]">{riskScore}</span>
          </div>
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-line/40 flex items-center justify-between font-mono text-[10.5px]">
        <div className="flex items-center gap-1">
          <span className="text-ink-3">FACTOR OF SAFETY:</span>
          <span className={clsx('font-bold', fs < 1.0 ? 'text-risk-red' : fs < 1.1 ? 'text-amber' : 'text-lime')}>
            {fs.toFixed(2)}
          </span>
          <span className="text-[9.5px] text-ink-3">
            ({fs < 1.0 ? 'FAILED' : fs < 1.1 ? 'MARGINAL' : 'STABLE'})
          </span>
        </div>

        <span className="text-[10px] text-ink-3 group-hover:text-lime transition-colors">
          VIEW &rarr;
        </span>
      </div>
    </div>
  )
}
