import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import type { WsMessage } from "./types";
import { getWsUrl } from "./runtimeUrls";

export type LiveStatus = "live" | "connecting" | "offline";

export type MessageHandler<T = unknown> = (data: T) => void;

interface LiveContextValue {
  status: LiveStatus;
  subscribe: <T = unknown>(type: string, handler: MessageHandler<T>) => () => void;
  send: (msg: unknown) => void;
  isMock: boolean;
}

const LiveContext = createContext<LiveContextValue | undefined>(undefined);

const WS_URL = getWsUrl();
const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<LiveStatus>(USE_MOCKS ? "live" : "offline");
  const listenersRef = useRef<Map<string, Set<MessageHandler>>>(new Map());
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const backoffRef = useRef(1000);
  const pingIntervalRef = useRef<number | null>(null);

  const notify = useCallback((type: string, data: unknown) => {
    const handlers = listenersRef.current.get(type);
    if (handlers) {
      handlers.forEach((h) => {
        try {
          h(data);
        } catch (e) {
          console.error(`[WebSocket Handler Error] type=${type}:`, e);
        }
      });
    }
  }, []);

  const subscribe = useCallback(<T = unknown>(type: string, handler: MessageHandler<T>) => {
    if (!listenersRef.current.has(type)) {
      listenersRef.current.set(type, new Set());
    }
    const h = handler as MessageHandler;
    listenersRef.current.get(type)!.add(h);

    return () => {
      listenersRef.current.get(type)?.delete(h);
    };
  }, []);

  const send = useCallback((msg: unknown) => {
    if (USE_MOCKS) {
      // Echo or ignore in mock
      return;
    }
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(typeof msg === "string" ? msg : JSON.stringify(msg));
    }
  }, []);

  // Mock mode event emitter
  useEffect(() => {
    if (!USE_MOCKS) return;

    setStatus("live");

    const nodes = ["node-shiradi-01", "node-charmadi-01", "node-agumbe-01"];
    let readingCounter = 9000;

    const interval = setInterval(() => {
      const targetNode = nodes[Math.floor(Math.random() * nodes.length)]!;
      readingCounter++;

      const isWarning = Math.random() < 0.15;
      const reading = {
        id: readingCounter,
        node_id: targetNode,
        ts: new Date().toISOString(),
        rain_pct: Math.round(80 + Math.random() * 18),
        soil_shallow_pct: Math.round(82 + Math.random() * 12),
        soil_deep_pct: Math.round(85 + Math.random() * 10),
        crack_mm: targetNode === "node-shiradi-01" ? 14.5 + Math.random() * 0.5 : 3.2,
        tilt_x: Math.round((0.8 + Math.random() * 0.5) * 10) / 10,
        tilt_y: 0.3,
        vibration: isWarning ? 6.2 : Math.round(Math.random() * 2 * 10) / 10,
        temp_c: 23.2,
        humidity_pct: 94,
        level: isWarning ? "Warning" : "Watch",
      };

      notify("telemetry", { reading });

      if (isWarning) {
        notify("node_status", {
          node_id: targetNode,
          status: "online",
          level: "Warning",
        });
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [notify]);

  // Real WebSocket client mode
  useEffect(() => {
    if (USE_MOCKS) return;

    let isMounted = true;

    function connect() {
      if (!isMounted) return;
      setStatus("connecting");

      try {
        const ws = new WebSocket(WS_URL);
        socketRef.current = ws;

        ws.onopen = () => {
          if (!isMounted) return;
          setStatus("live");
          backoffRef.current = 1000;

          // Ping every 25s
          pingIntervalRef.current = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "ping" }));
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data) as WsMessage;
            if (parsed.type) {
              notify(parsed.type, parsed.data);
            }
          } catch {
            // Ignore non-json frames
          }
        };

        ws.onclose = () => {
          if (!isMounted) return;
          setStatus("offline");
          if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);

          const delay = Math.min(30000, backoffRef.current);
          backoffRef.current = Math.min(30000, backoffRef.current * 1.5);
          reconnectTimeoutRef.current = window.setTimeout(connect, delay);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setStatus("offline");
        reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
      }
    }

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (socketRef.current) socketRef.current.close();
    };
  }, [notify]);

  return (
    <LiveContext.Provider value={{ status, subscribe, send, isMock: USE_MOCKS }}>
      {children}
    </LiveContext.Provider>
  );
}

export function useLive(): LiveContextValue {
  const ctx = useContext(LiveContext);
  if (!ctx) {
    throw new Error("useLive must be used within a LiveProvider");
  }
  return ctx;
}
