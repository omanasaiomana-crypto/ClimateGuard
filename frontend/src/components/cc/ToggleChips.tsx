import React from 'react'
import clsx from 'clsx'

export interface ToggleChipOption {
  id: string
  label: string
  badge?: string
}

interface ToggleChipsProps {
  options: ToggleChipOption[]
  selectedId: string
  onChange: (id: string) => void
  multiSelect?: boolean
  selectedIds?: string[]
  onToggle?: (id: string) => void
  size?: 'xs' | 'sm' | 'md'
  className?: string
}

export const ToggleChips: React.FC<ToggleChipsProps> = ({
  options,
  selectedId,
  onChange,
  multiSelect = false,
  selectedIds = [],
  onToggle,
  size = 'sm',
  className,
}) => {
  const isSelected = (id: string) =>
    multiSelect ? selectedIds.includes(id) : selectedId === id

  const handleClick = (id: string) => {
    if (multiSelect && onToggle) {
      onToggle(id)
    } else {
      onChange(id)
    }
  }

  const sizeStyles = {
    xs: 'h-[22px] px-2 text-[9.5px]',
    sm: 'h-[26px] px-2.5 text-[10.5px]',
    md: 'h-[30px] px-3 text-[11.5px]',
  }[size]

  return (
    <div className={clsx('inline-flex items-center gap-1 p-0.5 bg-bg-0/80 border border-line rounded-[2px]', className)}>
      {options.map((opt) => {
        const active = isSelected(opt.id)
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleClick(opt.id)}
            className={clsx(
              'font-mono uppercase tracking-wider transition-colors rounded-[2px] flex items-center gap-1 select-none font-medium',
              sizeStyles,
              active
                ? 'bg-lime text-lime-ink font-semibold shadow-sm'
                : 'bg-transparent text-ink-2 hover:text-ink hover:bg-bg-2'
            )}
          >
            <span>{opt.label}</span>
            {opt.badge && (
              <span className={clsx('text-[9px] px-1 rounded-[2px]', active ? 'bg-lime-ink/20 text-lime-ink' : 'text-ink-3')}>
                {opt.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
