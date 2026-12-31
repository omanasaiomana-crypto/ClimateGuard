import React from 'react'
import clsx from 'clsx'

interface KVProps {
  label: string
  value: React.ReactNode
  unit?: string
  accent?: boolean
  dim?: boolean
  className?: string
}

export const KV: React.FC<KVProps> = ({
  label,
  value,
  unit,
  accent = false,
  dim = false,
  className,
}) => {
  return (
    <div className={clsx('flex items-baseline justify-between gap-2 font-mono text-[11.5px]', className)}>
      <span className="text-ink-3 uppercase tracking-wider text-[10.5px] truncate">{label}</span>
      <span
        className={clsx(
          'tabular-nums font-medium truncate text-right',
          accent ? 'text-lime font-semibold' : dim ? 'text-ink-2' : 'text-ink'
        )}
      >
        {value}
        {unit && <span className="text-ink-3 ml-0.5 text-[10px] font-normal">{unit}</span>}
      </span>
    </div>
  )
}
