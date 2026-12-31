import clsx from "clsx";
import { ShieldCheck, Eye, AlertTriangle, AlertOctagon } from "lucide-react";
import type { NodeLevel } from "@/lib/types";

export interface NodeLevelBadgeProps {
  level: NodeLevel | null;
  size?: "sm" | "md";
  className?: string;
}

export function NodeLevelBadge({
  level,
  size = "md",
  className,
}: NodeLevelBadgeProps) {
  if (!level) {
    return (
      <span className="text-xs text-ink-500 font-mono">—</span>
    );
  }

  const iconSize = size === "sm" ? 13 : 15;

  const icons: Record<NodeLevel, React.ReactNode> = {
    Normal: <ShieldCheck size={iconSize} className="shrink-0" />,
    Watch: <Eye size={iconSize} className="shrink-0" />,
    Warning: <AlertTriangle size={iconSize} className="shrink-0" />,
    Critical: <AlertOctagon size={iconSize} className="shrink-0" />,
  };

  const badgeStyles: Record<NodeLevel, string> = {
    Normal: "bg-[#2E9E5B]/15 text-[#1F7A46] border border-[#2E9E5B]/30",
    Watch: "bg-[#F2C230]/25 text-[#735A00] border border-[#F2C230]/40",
    Warning: "bg-[#F07F22]/20 text-[#A64F08] border border-[#F07F22]/40",
    Critical: "bg-[#D7263D]/15 text-[#B51E32] border border-[#D7263D]/40 font-semibold",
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
      {icons[level]}
      <span>{level}</span>
    </span>
  );
}
