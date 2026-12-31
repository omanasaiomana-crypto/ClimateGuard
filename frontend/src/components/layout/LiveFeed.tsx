import { useState, useEffect } from "react";
import {
  AlertTriangle,
  Radio,
  FileCheck,
  Send,
  Bell,
  Terminal,
} from "lucide-react";
import { useLive } from "@/lib/ws";
import { Card, EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

export interface FeedEvent {
  id: string;
  type: "telemetry" | "lora_packet" | "node_status" | "plan" | "alert" | "field_report";
  text: string;
  ts: string;
  icon: React.ReactNode;
}

export function LiveFeed() {
  const { subscribe } = useLive();
  const [events, setEvents] = useState<FeedEvent[]>([]);

  useEffect(() => {
    // 1. Telemetry updates (show all levels including Normal/Watch/Warning/Critical)
    const unsubTelemetry = subscribe("telemetry", (data: unknown) => {
      const d = data as { reading?: { node_id: string; level: string; rain_pct: number; soil_deep_pct: number; tilt_x: number; crack_mm: number; ts?: string } };
      if (d?.reading) {
        const r = d.reading;
        const isHigh = r.level === "Warning" || r.level === "Critical";
        const ev: FeedEvent = {
          id: Math.random().toString(36).substring(2, 9),
          type: "telemetry",
          text: `${r.node_id} [${r.level}] Rain ${r.rain_pct}% · Soil ${r.soil_deep_pct}% · Tilt ${r.tilt_x}° · Crack ${r.crack_mm}mm`,
          ts: r.ts || new Date().toISOString(),
          icon: isHigh
            ? <AlertTriangle size={15} className="text-risk-red shrink-0" />
            : <Radio size={15} className="text-lime shrink-0" />,
        };
        setEvents((prev) => [ev, ...prev.slice(0, 9)]);
      }
    });

    // 1b. Live LoRa Gateway Packets
    const unsubLora = subscribe("lora_packet", (pkt: unknown) => {
      const p = pkt as { seq?: number; node_id?: string; freqMhz?: number; rssiDbm?: number; crcOk?: boolean; decoded?: { rainPct?: number; soilPct?: number } };
      if (typeof p?.seq === "number") {
        const ev: FeedEvent = {
          id: Math.random().toString(36).substring(2, 9),
          type: "lora_packet",
          text: `LoRa RX #${p.seq} (${p.node_id || "node"}) ${p.freqMhz || 433}MHz RSSI ${p.rssiDbm}dBm · Rain ${p.decoded?.rainPct ?? 0}% Soil ${p.decoded?.soilPct ?? 0}% [${p.crcOk ? "OK" : "DROP"}]`,
          ts: new Date().toISOString(),
          icon: <Radio size={15} className="text-cyan-400 shrink-0" />,
        };
        setEvents((prev) => [ev, ...prev.slice(0, 9)]);
      }
    });

    // 2. Node status
    const unsubNode = subscribe("node_status", (data: unknown) => {
      const d = data as { node_id?: string; status?: string; level?: string | null };
      if (d?.node_id) {
        const ev: FeedEvent = {
          id: Math.random().toString(36).substring(2, 9),
          type: "node_status",
          text: `Node status change: ${d.node_id} is ${d.status}${d.level ? ` (${d.level})` : ""}`,
          ts: new Date().toISOString(),
          icon: <Radio size={15} className="text-accent-500 shrink-0" />,
        };
        setEvents((prev) => [ev, ...prev.slice(0, 9)]);
      }
    });

    // 3. Plan events
    const unsubPlan = subscribe("plan", (data: unknown) => {
      const d = data as { incident_id?: number; version?: number; status?: string };
      const ev: FeedEvent = {
        id: Math.random().toString(36).substring(2, 9),
        type: "plan",
        text: `Incident #${d?.incident_id || 1} response plan V${d?.version || 1} ${d?.status || "updated"}`,
        ts: new Date().toISOString(),
        icon: <FileCheck size={15} className="text-teal-600 shrink-0" />,
      };
      setEvents((prev) => [ev, ...prev.slice(0, 9)]);
    });

    // 4. Alert events
    const unsubAlert = subscribe("alert", (data: unknown) => {
      const d = data as { event?: string; node_id?: string };
      const ev: FeedEvent = {
        id: Math.random().toString(36).substring(2, 9),
        type: "alert",
        text: `Hardware Siren Alert ${d?.event || "event"} on ${d?.node_id || "Ghat network"}`,
        ts: new Date().toISOString(),
        icon: <Bell size={15} className="text-warning shrink-0" />,
      };
      setEvents((prev) => [ev, ...prev.slice(0, 9)]);
    });

    // 5. Field report events
    const unsubFieldReport = subscribe("field_report", (data: unknown) => {
      const d = data as { report_id?: number; event?: string };
      const ev: FeedEvent = {
        id: Math.random().toString(36).substring(2, 9),
        type: "field_report",
        text: `Ground intelligence report #${d?.report_id || 1} ${d?.event || "submitted"}`,
        ts: new Date().toISOString(),
        icon: <Send size={15} className="text-ink-500 shrink-0" />,
      };
      setEvents((prev) => [ev, ...prev.slice(0, 9)]);
    });

    return () => {
      unsubTelemetry();
      unsubLora();
      unsubNode();
      unsubPlan();
      unsubAlert();
      unsubFieldReport();
    };
  }, [subscribe]);

  return (
    <Card
      title="Live Operations Feed"
      subtitle="Real-time telemetry anomalies, node heartbeats, and plan approvals"
    >
      <div aria-live="polite" className="space-y-2.5">
        {events.length === 0 ? (
          <EmptyState
            icon={<Terminal className="w-6 h-6 text-accent-500" />}
            title="No live events yet"
            message="Start the sensor simulator to broadcast real-time telemetry bursts:"
            action={
              <code className="text-xs bg-canvas px-3 py-1.5 rounded-lg border border-line font-mono text-ink-700 block mt-2">
                python simulator\sensor_sim.py --transport http --mode slip
              </code>
            }
          />
        ) : (
          <div className="divide-y divide-line">
            {events.map((e) => (
              <div
                key={e.id}
                className="py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5">{e.icon}</span>
                  <span className="text-ink-700 font-medium leading-relaxed truncate">
                    {e.text}
                  </span>
                </div>
                <span className="text-ink-500 font-mono shrink-0">
                  {formatDateTime(e.ts).split(", ")[1] || formatDateTime(e.ts)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
