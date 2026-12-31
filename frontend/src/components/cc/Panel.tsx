import React from 'react'
import clsx from 'clsx'
import { MicroLabel } from './MicroLabel'

interface PanelProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode
  titleRight?: React.ReactNode
  footer?: React.ReactNode
  noPadding?: boolean
  dense?: boolean
  highlight?: boolean
}

export const Panel: React.FC<PanelProps> = ({
  title,
  titleRight,
  footer,
  children,
  className,
  noPadding = false,
  dense = false,
  highlight = false,
  ...props
}) => {
  return (
    <section
      className={clsx(
        'bg-bg-1 border border-line rounded-[3px] flex flex-col',
        highlight && 'border-lime/40',
        className
      )}
      {...props}
    >
      {(title || titleRight) && (
        <div className="flex items-center justify-between px-3 py-2 border-b border-line bg-bg-1/80 min-h-[34px]">
          <div className="flex items-center gap-2">
            {typeof title === 'string' ? <MicroLabel>{title}</MicroLabel> : title}
          </div>
          {titleRight && <div className="flex items-center gap-1.5">{titleRight}</div>}
        </div>
      )}
      <div
        className={clsx(
          'flex-1 text-ink',
          !noPadding && (dense ? 'p-2.5 md:p-3' : 'p-3 md:p-4')
        )}
      >
        {children}
      </div>
      {footer && (
        <div className="px-3 py-1.5 border-t border-line bg-bg-0/60 font-mono text-[10.5px] text-ink-3">
          {footer}
        </div>
      )}
    </section>
  )
}
