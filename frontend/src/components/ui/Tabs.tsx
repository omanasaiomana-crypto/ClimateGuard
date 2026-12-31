import React from "react";
import clsx from "clsx";

export interface TabItem {
  id: string;
  label: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  variant?: "underline" | "pills";
  className?: string;
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
  variant = "underline",
  className,
}: TabsProps) {
  return (
    <div
      role="tablist"
      className={clsx(
        "flex items-center gap-1 overflow-x-auto no-scrollbar",
        variant === "underline" && "border-b border-line",
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;

        if (variant === "pills") {
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={clsx(
                "px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all inline-flex items-center gap-2 shrink-0 focus-visible:ring-2 focus-visible:ring-accent-500",
                isActive
                  ? "bg-navy-900 text-white shadow-sm"
                  : "text-ink-500 hover:text-navy-800 hover:bg-canvas",
                tab.disabled && "opacity-40 cursor-not-allowed"
              )}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={clsx(
                    "text-xs px-1.5 py-0.2 rounded-full",
                    isActive ? "bg-white/20 text-white" : "bg-line text-ink-700"
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        }

        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            disabled={tab.disabled}
            onClick={() => onChange(tab.id)}
            className={clsx(
              "px-4 py-2.5 text-sm font-medium transition-all relative inline-flex items-center gap-2 shrink-0 focus-visible:ring-2 focus-visible:ring-accent-500",
              isActive
                ? "text-navy-800 font-semibold"
                : "text-ink-500 hover:text-navy-800",
              tab.disabled && "opacity-40 cursor-not-allowed"
            )}
          >
            <span>{tab.label}</span>
            {tab.badge && (
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-canvas text-ink-700 border border-line">
                {tab.badge}
              </span>
            )}
            {isActive && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent-500 rounded-t" />
            )}
          </button>
        );
      })}
    </div>
  );
}
