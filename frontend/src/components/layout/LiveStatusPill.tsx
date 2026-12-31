import clsx from "clsx";

export interface LiveStatusPillProps {
  status?: "live" | "connecting" | "offline";
  className?: string;
}

export function LiveStatusPill({
  status = "offline",
  className,
}: LiveStatusPillProps) {
  const isLive = status === "live";
  const isConnecting = status === "connecting";

  return (
    <div
      className={clsx(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
        isLive
          ? "bg-risk-green/10 text-risk-green border-risk-green/30"
          : isConnecting
          ? "bg-warning/10 text-warning border-warning/30"
          : "bg-surface/10 text-ink-500 border-white/10",
        className
      )}
    >
      <span className="relative flex h-2 w-2">
        {isLive && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-risk-green opacity-75" />
        )}
        <span
          className={clsx(
            "relative inline-flex rounded-full h-2 w-2",
            isLive ? "bg-risk-green" : isConnecting ? "bg-warning" : "bg-ink-500"
          )}
        />
      </span>
      <span className="capitalize">{status}</span>
    </div>
  );
}
