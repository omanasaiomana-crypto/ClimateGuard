import clsx from "clsx";
import { CheckCircle2, AlertTriangle, AlertOctagon, Siren } from "lucide-react";
import type { RiskLevel } from "@/lib/types";

export interface RiskBadgeProps {
  level: RiskLevel;
  size?: "sm" | "md";
  showIcon?: boolean;
  className?: string;
}

export function RiskBadge({
  level,
  size = "md",
  showIcon = true,
  className,
}: RiskBadgeProps) {
  const iconSize = size === "sm" ? 14 : 16;

  const icons: Record<RiskLevel, React.ReactNode> = {
    Green: <CheckCircle2 size={iconSize} className="shrink-0" />,
    Yellow: <AlertTriangle size={iconSize} className="shrink-0" />,
    Orange: <AlertOctagon size={iconSize} className="shrink-0" />,
    Red: <Siren size={iconSize} className="shrink-0" />,
  };

  const badgeStyles: Record<RiskLevel, string> = {
    Green: "bg-[#2E9E5B]/15 text-[#1F7A46] border border-[#2E9E5B]/30",
    Yellow: "bg-[#F2C230]/25 text-[#735A00] border border-[#F2C230]/40",
    Orange: "bg-[#F07F22]/20 text-[#A64F08] border border-[#F07F22]/40",
    Red: "bg-[#D7263D]/15 text-[#B51E32] border border-[#D7263D]/40 font-semibold",
  };

  const sizeStyles = {
    sm: "text-xs px-2 py-0.5 gap-1",
    md: "text-xs px-2.5 py-1 gap-1.5 font-medium",
  };

  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full tracking-wide",
        badgeStyles[level],
        sizeStyles[size],
        className
      )}
    >
      {showIcon && icons[level]}
      <span>{level}</span>
    </span>
  );
}
