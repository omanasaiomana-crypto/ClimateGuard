import React from "react";
import clsx from "clsx";
import type { RiskLevel } from "@/lib/types";

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  icon?: React.ReactNode;
  riskAccent?: RiskLevel | "accent";
  className?: string;
}

export function KpiCard({
  label,
  value,
  caption,
  icon,
  riskAccent,
  className,
}: KpiCardProps) {
  const accentStyles: Record<RiskLevel | "accent", string> = {
    Green: "border-l-4 border-l-risk-green",
    Yellow: "border-l-4 border-l-risk-yellow",
    Orange: "border-l-4 border-l-risk-orange",
    Red: "border-l-4 border-l-risk-red",
    accent: "border-l-4 border-l-accent-500",
  };

  return (
    <div
      className={clsx(
        "bg-surface rounded-xl border border-line shadow-sm p-5 flex flex-col justify-between transition-all",
        riskAccent && accentStyles[riskAccent],
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs uppercase tracking-wider font-semibold text-ink-500">
          {label}
        </span>
        {icon && <span className="text-ink-500 shrink-0">{icon}</span>}
      </div>
      <div className="mt-3">
        <div className="text-2xl sm:text-3xl font-mono font-medium text-navy-800 tracking-tight">
          {value}
        </div>
        {caption && (
          <div className="text-xs text-ink-500 mt-1.5 flex items-center gap-1.5">
            {caption}
          </div>
        )}
      </div>
    </div>
  );
}
