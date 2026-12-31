import React from 'react'
import clsx from 'clsx'
import { Loader2 } from 'lucide-react'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'gate' | 'ghost' | 'danger-ghost' | 'subtle'
  size?: 'sm' | 'md'
  icon?: React.ReactNode
  loading?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      icon,
      loading = false,
      disabled,
      className,
      ...props
    },
    ref
  ) => {
    const base =
      'inline-flex items-center justify-center font-mono uppercase tracking-wider rounded-[2px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime select-none disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap'

    const sizeStyles = {
      sm: 'h-[28px] px-2.5 text-[11px] gap-1.5',
      md: 'h-[32px] px-3.5 text-[12px] gap-2',
    }[size]

    const variantStyles = {
      primary: 'bg-lime text-lime-ink hover:bg-lime-dim font-semibold border border-lime shadow-none',
      gate: 'bg-amber text-amber-ink hover:bg-amber/90 font-semibold border border-amber shadow-none',
      ghost: 'bg-transparent text-ink-2 hover:text-ink hover:bg-bg-3 border border-line',
      'danger-ghost': 'bg-transparent text-risk-red hover:bg-risk-red-bg border border-risk-red/40',
      subtle: 'bg-bg-2 text-ink hover:bg-bg-3 border border-line',
    }[variant]

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={clsx(base, sizeStyles, variantStyles, className)}
        {...props}
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          icon && <span className="inline-flex shrink-0">{icon}</span>
        )}
        {children && <span>{children}</span>}
      </button>
    )
  }
)

Button.displayName = 'Button'
