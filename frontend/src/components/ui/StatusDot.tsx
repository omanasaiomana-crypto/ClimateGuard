import clsx from "clsx";
import type { NodeStatus } from "@/lib/types";

export interface StatusDotProps {
  status: NodeStatus;
  showLabel?: boolean;
  className?: string;
}

export function StatusDot({
  status,
  showLabel = true,
  className,
}: StatusDotProps) {
  const dotColor: Record<NodeStatus, string> = {
    online: "bg-risk-green",
    stale: "bg-risk-yellow",
    offline: "bg-ink-500",
  };

  const statusLabels: Record<NodeStatus, string> = {
    online: "Online",
    stale: "Stale",
    offline: "Offline",
  };

  return (
    <span className={clsx("inline-flex items-center gap-1.5 text-xs font-medium", className)}>
      <span className="relative flex h-2 w-2">
        {status === "online" && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-risk-green opacity-60" />
        )}
        <span className={clsx("relative inline-flex rounded-full h-2 w-2", dotColor[status])} />
      </span>
      {showLabel && <span className="capitalize text-ink-700">{statusLabels[status]}</span>}
    </span>
  );
}
