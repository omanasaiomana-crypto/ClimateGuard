import React from "react";
import clsx from "clsx";

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  headerBorder?: boolean;
}

export function Card({
  title,
  subtitle,
  actions,
  headerBorder = false,
  className,
  children,
  ...props
}: CardProps) {
  const hasHeader = title || subtitle || actions;

  return (
    <div
      className={clsx(
        "bg-surface rounded-xl border border-line shadow-sm overflow-hidden",
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div
          className={clsx(
            "p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3",
            headerBorder && "border-b border-line"
          )}
        >
          <div>
            {title && (
              <h2 className="text-lg font-semibold text-navy-800 font-display">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-sm text-ink-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={clsx(hasHeader ? "p-5 pt-0" : "p-5")}>{children}</div>
    </div>
  );
}
