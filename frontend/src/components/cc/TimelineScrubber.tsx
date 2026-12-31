import React from 'react'
import clsx from 'clsx'
import { Play, Pause, RotateCcw } from 'lucide-react'

interface TimelineScrubberProps {
  currentStep: number
  totalSteps: number
  stepLabel?: string
  dateLabel?: string
  metricsLabel?: string
  isPlaying?: boolean
  onTogglePlay?: () => void
  onStepChange: (step: number) => void
  onReset?: () => void
  className?: string
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  currentStep,
  totalSteps,
  stepLabel = `T+${currentStep * 4}h`,
  dateLabel,
  metricsLabel,
  isPlaying = false,
  onTogglePlay,
  onStepChange,
  onReset,
  className,
}) => {
  const pct = totalSteps > 1 ? (currentStep / (totalSteps - 1)) * 100 : 0

  return (
    <div
      className={clsx(
        'p-2 bg-bg-1/95 border border-line rounded-[2px] backdrop-blur flex flex-col gap-1.5 select-none',
        className
      )}
    >
      <div className="flex items-center justify-between text-[11px] font-mono gap-2">
        <div className="flex items-center gap-2">
          {onTogglePlay && (
            <button
              type="button"
              onClick={onTogglePlay}
              className="w-6 h-6 flex items-center justify-center rounded-[2px] bg-bg-2 border border-line text-lime hover:bg-bg-3"
            >
              {isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
            </button>
          )}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="w-6 h-6 flex items-center justify-center rounded-[2px] bg-bg-2 border border-line text-ink-3 hover:text-ink"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <span className="text-lime font-bold text-[12px]">{stepLabel}</span>
          {dateLabel && <span className="text-ink-3">· {dateLabel}</span>}
        </div>

        {metricsLabel && (
          <div className="text-ink-2 text-[10.5px] truncate">
            {metricsLabel}
          </div>
        )}
      </div>

      <div className="relative h-4 flex items-center">
        <div className="w-full h-[3px] bg-line-strong rounded-none relative">
          <div
            className="absolute left-0 top-0 bottom-0 bg-lime"
            style={{ width: `${pct}%` }}
          />
        </div>

        <input
          type="range"
          min={0}
          max={totalSteps - 1}
          value={currentStep}
          onChange={(e) => onStepChange(Number(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer"
        />

        <div
          className="absolute w-[10px] h-[10px] bg-lime border border-lime-ink rounded-[1px] pointer-events-none transform -translate-x-1/2"
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  )
}
