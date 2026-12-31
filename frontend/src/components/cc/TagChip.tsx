import React from 'react'
import clsx from 'clsx'

interface TagChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode
  variant?: 'amber' | 'lime' | 'red' | 'muted' | 'cyan'
  size?: 'xs' | 'sm' | 'md'
}

export const TagChip: React.FC<TagChipProps> = ({
  children,
  variant = 'amber',
  size = 'sm',
  className,
  ...props
}) => {
  const variantStyles = {
    amber: 'border-amber/80 text-amber bg-amber/5',
    lime: 'border-lime/70 text-lime bg-lime/5',
    red: 'border-risk-red/70 text-risk-red bg-risk-red/5',
    muted: 'border-line-strong text-ink-3 bg-bg-2/50',
    cyan: 'border-cyan-400/70 text-cyan-300 bg-cyan-500/10',
  }[variant]

  const sizeStyles = {
    xs: 'text-[9.5px] px-1.5 py-0.5 tracking-[0.14em]',
    sm: 'text-[10.5px] px-2 py-0.5 tracking-[0.12em]',
    md: 'text-[11.5px] px-2.5 py-1 tracking-[0.12em]',
  }[size]

  return (
    <span
      className={clsx(
        'inline-flex items-center font-mono font-medium uppercase border border-dashed rounded-[2px] select-none whitespace-nowrap',
        variantStyles,
        sizeStyles,
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}
