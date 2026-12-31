import React from "react";
import clsx from "clsx";
import { Inbox } from "lucide-react";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title?: string;
  message: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={clsx(
        "flex flex-col items-center justify-center text-center p-8 bg-bg-1 border border-line rounded-[3px]",
        className
      )}
    >
      <div className="w-10 h-10 rounded-[2px] bg-bg-2 border border-line flex items-center justify-center text-ink-3 mb-3">
        {icon || <Inbox className="w-5 h-5 text-ink-3" />}
      </div>
      {title && (
        <h3 className="text-[14px] font-semibold text-ink font-display uppercase tracking-wide mb-1">
          {title}
        </h3>
      )}
      <p className="text-[12.5px] text-ink-2 max-w-sm mb-3 leading-relaxed">
        {message}
      </p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
