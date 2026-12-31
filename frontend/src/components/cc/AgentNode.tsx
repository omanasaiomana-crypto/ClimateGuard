import React from 'react'
import clsx from 'clsx'

interface AgentNodeProps {
  label: string
  status?: 'idle' | 'active' | 'success' | 'warning' | 'error'
  latencyMs?: number
  usesLlm?: boolean
  onClick?: () => void
  className?: string
}

export const AgentNode: React.FC<AgentNodeProps> = ({
  label,
  status = 'idle',
  latencyMs,
  usesLlm,
  onClick,
  className,
}) => {
  const dotColor = {
    idle: 'bg-ink-3',
    active: 'bg-lime animate-pulse',
    success: 'bg-risk-green',
    warning: 'bg-amber',
    error: 'bg-risk-red',
  }[status]

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      className={clsx(
        'px-2.5 py-1.5 rounded-[2px] border text-left transition-all select-none',
        status === 'active'
          ? 'bg-bg-3 border-lime shadow-[0_0_0_1px_var(--lime)] text-lime'
          : 'bg-bg-1 border-line hover:border-line-strong text-ink',
        onClick && 'cursor-pointer',
        className
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 truncate">
          <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', dotColor)} />
          <span className="font-mono text-[11px] uppercase tracking-wider font-semibold truncate">
            {label}
          </span>
        </div>
        {usesLlm && (
          <span className="font-mono text-[8.5px] uppercase text-amber px-1 border border-amber/30 rounded-[1px] bg-amber/5 shrink-0">
            LLM
          </span>
        )}
      </div>
      {latencyMs !== undefined && (
        <div className="mt-0.5 font-mono text-[9.5px] text-ink-3 tabular-nums">
          {latencyMs}ms
        </div>
      )}
    </div>
  )
}
