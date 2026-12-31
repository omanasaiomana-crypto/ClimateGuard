import React from 'react'
import clsx from 'clsx'
import { MicroLabel } from './MicroLabel'

interface SliderProps {
  label: string
  value: number
  onChange: (val: number) => void
  min: number
  max: number
  step?: number
  unit?: string
  hint?: string
  disabled?: boolean
  className?: string
}

export const Slider: React.FC<SliderProps> = ({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
  hint,
  disabled = false,
  className,
}) => {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))

  return (
    <div className={clsx('space-y-1 select-none', className)}>
      <div className="flex items-center justify-between gap-2">
        <label className="text-[12px] text-ink font-medium">{label}</label>
        <span className="font-mono text-[12px] text-lime tabular-nums font-semibold">
          {value}
          {unit && <span className="text-ink-3 ml-0.5 font-normal">{unit}</span>}
        </span>
      </div>

      <div className="relative h-5 flex items-center">
        {/* Custom Track Background */}
        <div className="w-full h-[2px] bg-line-strong rounded-none relative">
          <div
            className="absolute left-0 top-0 bottom-0 bg-lime"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Real HTML input for keyboard & mouse dragging */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />

        {/* Visual 12px Square Thumb */}
        <div
          className="absolute w-[12px] h-[12px] bg-lime border border-lime-ink rounded-[1px] pointer-events-none transform -translate-x-1/2 shadow-sm"
          style={{ left: `${pct}%` }}
        />
      </div>

      {hint && (
        <div className="flex justify-between items-center text-[10px] text-ink-3">
          <MicroLabel variant="muted">{hint}</MicroLabel>
          <span className="font-mono text-[10px] text-ink-3/80">
            {min} … {max} {unit}
          </span>
        </div>
      )}
    </div>
  )
}
