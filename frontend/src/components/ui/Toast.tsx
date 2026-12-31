import React, { createContext, useContext, useState, useCallback } from "react";
import clsx from "clsx";
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from "lucide-react";

export type ToastVariant = "success" | "warning" | "error" | "info";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastContextValue {
  toast: (msg: Omit<ToastMessage, "id">) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "info", duration = 4000 }: Omit<ToastMessage, "id">) => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, title, description, variant, duration }]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ toast, removeToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => {
          const icons = {
            success: <CheckCircle2 className="w-4 h-4 text-risk-green shrink-0 mt-0.5" />,
            warning: <AlertTriangle className="w-4 h-4 text-amber shrink-0 mt-0.5" />,
            error: <AlertCircle className="w-4 h-4 text-risk-red shrink-0 mt-0.5" />,
            info: <Info className="w-4 h-4 text-lime shrink-0 mt-0.5" />,
          };

          return (
            <div
              key={t.id}
              role="status"
              className={clsx(
                "pointer-events-auto bg-bg-1 rounded-[3px] border border-line shadow-md p-3 flex items-start gap-2.5 transition-all text-ink font-sans"
              )}
            >
              {icons[t.variant || "info"]}
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-semibold text-ink font-mono uppercase tracking-wide">{t.title}</p>
                {t.description && (
                  <p className="text-[11.5px] text-ink-2 mt-0.5">{t.description}</p>
                )}
              </div>
              <button
                onClick={() => removeToast(t.id)}
                aria-label="Dismiss toast"
                className="text-ink-3 hover:text-ink p-0.5 rounded-[2px] transition-colors"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
