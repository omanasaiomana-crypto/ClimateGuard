export function formatDate(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = typeof dateStr === "string" ? new Date(dateStr) : dateStr;
    if (isNaN(d.getTime())) return String(dateStr);
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(d);
  } catch {
    return String(dateStr);
  }
}

export function formatDateTime(ts: string | Date | null | undefined): string {
  if (!ts) return "—";
  try {
    const d = typeof ts === "string" ? new Date(ts) : ts;
    if (isNaN(d.getTime())) return String(ts);
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: "UTC",
    }).format(d);
  } catch {
    return String(ts);
  }
}

export function formatRelative(ts: string | Date | null | undefined): string {
  if (!ts) return "—";
  try {
    const d = typeof ts === "string" ? new Date(ts) : ts;
    const now = Date.now();
    const diffMs = now - d.getTime();
    if (isNaN(diffMs)) return String(ts);

    const seconds = Math.floor(Math.abs(diffMs) / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (seconds < 45) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    if (hours < 24) return `${hours} h ago`;
    if (days < 30) return `${days} d ago`;
    return formatDate(ts);
  } catch {
    return String(ts);
  }
}

export function formatNumber(
  val: number | null | undefined,
  maximumFractionDigits = 0
): string {
  if (val === null || val === undefined || isNaN(val)) return "—";
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits,
  }).format(val);
}

export function formatPct(
  val: number | null | undefined,
  maximumFractionDigits = 1
): string {
  if (val === null || val === undefined || isNaN(val)) return "—";
  return `${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits,
  }).format(val)} %`;
}
