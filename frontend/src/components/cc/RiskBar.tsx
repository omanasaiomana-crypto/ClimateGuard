import React from 'react'
import clsx from 'clsx'

interface RiskBarProps {
  label: string
  value: number
  maxValue?: number
  unit?: string
  color?: 'orange' | 'red' | 'green' | 'lime' | 'amber'
  invertSign?: boolean
  className?: string
}

export const RiskBar: React.FC<RiskBarProps> = ({
  label,
  value,
  maxValue = 100,
  unit = '',
  color,
  className,
}) => {
  const pct = Math.min(100, Math.max(0, (Math.abs(value) / maxValue) * 100))

  const barColor =
    color ??
    (value > 60
      ? 'bg-risk-red'
      : value > 30
      ? 'bg-risk-orange'
      : value > 10
      ? 'bg-amber'
      : 'bg-risk-green')

  return (
    <div className={clsx('space-y-1', className)}>
      <div className="flex items-center justify-between text-[11px] gap-2">
        <span className="text-ink-2 truncate">{label}</span>
        <span className="font-mono text-ink tabular-nums text-[11px] shrink-0">
          {value > 0 ? `+${value}` : value} {unit}
        </span>
      </div>
      <div className="h-[5px] bg-bg-2 border border-line rounded-[1px] overflow-hidden">
        <div
          className={clsx('h-full transition-all duration-300', barColor)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
