import React from 'react'
import clsx from 'clsx'
import { ShieldCheck, AlertTriangle, Siren, Clock } from 'lucide-react'
import type { RiskLevel } from '@/lib/types'
import { getRiskMeta } from '@/lib/risk'

interface HatchBadgeProps {
  level?: RiskLevel
  label?: string
  color?: string
  borderColor?: string
  textColor?: string
  hatched?: boolean
  icon?: 'ShieldCheck' | 'AlertTriangle' | 'Siren' | 'Clock' | 'none'
  size?: 'sm' | 'md'
  className?: string
}

export const HatchBadge: React.FC<HatchBadgeProps> = ({
  level,
  label,
  color,
  borderColor,
  textColor,
  hatched,
  icon,
  size = 'sm',
  className,
}) => {
  if (level) {
    const meta = getRiskMeta(level)
    const isHatched = hatched !== undefined ? hatched : meta.hatched
    const displayLabel = label ?? meta.label

    const IconComp =
      meta.icon === 'Siren'
        ? Siren
        : meta.icon === 'AlertTriangle'
        ? AlertTriangle
        : ShieldCheck

    return (
      <span
        className={clsx(
          'inline-flex items-center font-mono font-semibold uppercase tracking-wider rounded-[2px] border select-none',
          meta.borderColor,
          meta.textColor,
          meta.bgColor,
          isHatched && meta.hatchedClass,
          size === 'sm' ? 'text-[10px] px-1.5 py-0.5 gap-1' : 'text-[11.5px] px-2 py-1 gap-1.5',
          className
        )}
      >
        <IconComp className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <span>{displayLabel}</span>
      </span>
    )
  }

  // Custom status badge (e.g. PENDING, DISPATCHED, STABLE)
  const isHatched = hatched ?? false
  let IconComponent = null
  if (icon === 'Clock') IconComponent = Clock
  else if (icon === 'AlertTriangle') IconComponent = AlertTriangle
  else if (icon === 'Siren') IconComponent = Siren
  else if (icon === 'ShieldCheck') IconComponent = ShieldCheck

  return (
    <span
      className={clsx(
        'inline-flex items-center font-mono font-semibold uppercase tracking-wider rounded-[2px] border select-none',
        borderColor || 'border-amber',
        textColor || 'text-amber',
        isHatched ? (color === 'red' ? 'hatched-severe' : 'hatched-pending') : 'bg-bg-2',
        size === 'sm' ? 'text-[10px] px-1.5 py-0.5 gap-1' : 'text-[11.5px] px-2 py-1 gap-1.5',
        className
      )}
    >
      {IconComponent && <IconComponent className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />}
      <span>{label}</span>
    </span>
  )
}
