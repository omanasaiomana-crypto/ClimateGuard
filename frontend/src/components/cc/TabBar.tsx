import React from 'react'
import clsx from 'clsx'

export interface TabItem {
  id: string
  label: string
  icon?: React.ReactNode
  badge?: string | number
}

interface TabBarProps {
  tabs: TabItem[]
  activeId: string
  onChange: (id: string) => void
  size?: 'sm' | 'md'
  className?: string
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeId,
  onChange,
  size = 'md',
  className,
}) => {
  return (
    <div
      role="tablist"
      className={clsx(
        'flex items-center gap-1 border-b border-line overflow-x-auto no-scrollbar',
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeId
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={clsx(
              'relative flex items-center font-mono uppercase tracking-wider transition-colors select-none shrink-0',
              size === 'sm'
                ? 'h-[28px] px-2.5 text-[11px] gap-1.5'
                : 'h-[34px] px-3 text-[12px] gap-2',
              isActive
                ? 'text-lime font-semibold'
                : 'text-ink-2 hover:text-ink hover:bg-bg-2/50'
            )}
          >
            {tab.icon && <span className="inline-flex shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={clsx(
                  'ml-1 px-1 py-0.2 text-[9.5px] rounded-[2px]',
                  isActive ? 'bg-lime text-lime-ink' : 'bg-bg-3 text-ink-3'
                )}
              >
                {tab.badge}
              </span>
            )}
            {isActive && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-lime" />
            )}
          </button>
        )
      })}
    </div>
  )
}
