/**
 * Runtime API and WebSocket URL resolver.
 * Uses Vite env vars on localhost, and automatically targets the active LAN host
 * when another laptop opens the UI over a local Wi-Fi / mobile hotspot.
 */

function isLoopbackHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL || "http://localhost:8000";
  if (typeof window === "undefined") return configured;

  const browserHost = window.location.hostname;
  if (!isLoopbackHost(browserHost)) {
    try {
      const parsed = new URL(configured);
      if (isLoopbackHost(parsed.hostname)) {
        return `${window.location.protocol}//${browserHost}:${parsed.port || "8000"}`;
      }
    } catch {
      return `${window.location.protocol}//${browserHost}:8000`;
    }
  }
  return configured;
}

export function getWsUrl(): string {
  const configured = import.meta.env.VITE_WS_URL || "ws://localhost:8000/ws/live";
  if (typeof window === "undefined") return configured;

  const browserHost = window.location.hostname;
  if (!isLoopbackHost(browserHost)) {
    try {
      const parsed = new URL(configured);
      if (isLoopbackHost(parsed.hostname)) {
        const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
        return `${wsProto}//${browserHost}:${parsed.port || "8000"}${parsed.pathname}`;
      }
    } catch {
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProto}//${browserHost}:8000/ws/live`;
    }
  }
  return configured;
}
