import React from 'react'
import clsx from 'clsx'

interface MicroLabelProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode
  variant?: 'default' | 'accent' | 'amber' | 'muted'
}

export const MicroLabel: React.FC<MicroLabelProps> = ({
  children,
  className,
  variant = 'default',
  ...props
}) => {
  const variantStyles = {
    default: 'text-ink-3',
    accent: 'text-lime',
    amber: 'text-amber',
    muted: 'text-ink-3/70',
  }[variant]

  return (
    <span
      className={clsx(
        'font-mono text-[10.5px] uppercase tracking-[0.14em] font-medium select-none',
        variantStyles,
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}
