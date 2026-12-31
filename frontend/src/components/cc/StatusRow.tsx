import React from 'react'
import clsx from 'clsx'

export type ProbeStatus = 'OK' | 'SIMULATED' | 'NOT IMPLEMENTED' | 'DOWN'

interface StatusRowProps {
  name: string
  status: ProbeStatus
  latencyMs?: number | string
  note?: string
  className?: string
}

export const StatusRow: React.FC<StatusRowProps> = ({
  name,
  status,
  latencyMs,
  note,
  className,
}) => {
  const statusStyles = {
    OK: 'text-lime border-lime/40 bg-lime/10',
    SIMULATED: 'text-amber border-amber/40 bg-amber/10',
    'NOT IMPLEMENTED': 'text-ink-3 border-line bg-bg-2',
    DOWN: 'text-risk-red border-risk-red/40 bg-risk-red/10',
  }[status]

  return (
    <div
      className={clsx(
        'grid grid-cols-12 items-center py-1.5 px-2 border-b border-line/60 text-[11.5px] hover:bg-bg-2/40 transition-colors',
        className
      )}
    >
      <div className="col-span-5 font-medium text-ink truncate">{name}</div>
      <div className="col-span-3">
        <span
          className={clsx(
            'inline-block px-1.5 py-0.2 font-mono text-[9.5px] uppercase tracking-wider rounded-[2px] border font-semibold select-none',
            statusStyles
          )}
        >
          {status}
        </span>
      </div>
      <div className="col-span-2 font-mono text-ink-3 text-[11px] tabular-nums">
        {latencyMs !== undefined ? `${latencyMs} ms` : '—'}
      </div>
      <div className="col-span-2 font-mono text-[10.5px] text-ink-3 truncate text-right">
        {note || '—'}
      </div>
    </div>
  )
}
