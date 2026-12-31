import React, { useState, useMemo } from "react";
import clsx from "clsx";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render?: (row: T, index: number) => React.ReactNode;
  sortable?: boolean;
  isNumeric?: boolean;
  className?: string;
  headerClassName?: string;
  sortValue?: (row: T) => string | number;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  keyExtractor?: (row: T, index: number) => string | number;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  className?: string;
  stickyHeader?: boolean;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  emptyMessage = "No data available",
  onRowClick,
  className,
  stickyHeader = true,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const handleSort = (col: Column<T>) => {
    if (!col.sortable) return;
    if (sortKey === col.key) {
      if (sortDir === "asc") {
        setSortDir("desc");
      } else {
        setSortKey(null);
        setSortDir("asc");
      }
    } else {
      setSortKey(col.key);
      setSortDir("asc");
    }
  };

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return data;

    return [...data].sort((a, b) => {
      const aRecord = a as Record<string, unknown>;
      const bRecord = b as Record<string, unknown>;
      const aVal: unknown = col.sortValue ? col.sortValue(a) : aRecord[sortKey];
      const bVal: unknown = col.sortValue ? col.sortValue(b) : bRecord[sortKey];

      if (typeof aVal === "string" && typeof bVal === "string") {
        return sortDir === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      }
      if (typeof aVal === "number" && typeof bVal === "number") {
        return sortDir === "asc" ? aVal - bVal : bVal - aVal;
      }
      return 0;
    });
  }, [data, sortKey, sortDir, columns]);

  return (
    <div className={clsx("w-full overflow-x-auto", className)}>
      <table className="w-full text-left text-sm border-collapse">
        <thead>
          <tr className="border-b border-line bg-canvas/75 text-ink-500 font-semibold text-xs uppercase tracking-wider">
            {columns.map((col) => (
              <th
                key={col.key}
                onClick={() => handleSort(col)}
                className={clsx(
                  "p-3.5 transition-colors",
                  stickyHeader && "sticky top-0 z-10 bg-canvas",
                  col.sortable && "cursor-pointer select-none hover:text-navy-800",
                  col.isNumeric ? "text-right" : "text-left",
                  col.headerClassName
                )}
              >
                <div
                  className={clsx(
                    "inline-flex items-center gap-1.5",
                    col.isNumeric && "justify-end w-full"
                  )}
                >
                  <span>{col.header}</span>
                  {col.sortable && (
                    <span className="shrink-0 text-ink-500">
                      {sortKey === col.key ? (
                        sortDir === "asc" ? (
                          <ArrowUp size={13} className="text-accent-500" />
                        ) : (
                          <ArrowDown size={13} className="text-accent-500" />
                        )
                      ) : (
                        <ArrowUpDown size={13} className="opacity-40" />
                      )}
                    </span>
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line bg-surface">
          {sortedData.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="p-8 text-center text-ink-500 text-sm italic"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sortedData.map((row, index) => {
              const aRecord = row as Record<string, unknown>;
              const rowKey = keyExtractor
                ? keyExtractor(row, index)
                : (aRecord["id"] as string | number | undefined) ?? index;

              return (
                <tr
                  key={rowKey}
                  onClick={() => onRowClick && onRowClick(row)}
                  className={clsx(
                    "transition-colors",
                    onRowClick && "cursor-pointer hover:bg-canvas/80",
                    !onRowClick && "hover:bg-canvas/40"
                  )}
                >
                  {columns.map((col) => {
                    const content = col.render
                      ? col.render(row, index)
                      : (aRecord[col.key] as React.ReactNode);

                    return (
                      <td
                        key={col.key}
                        className={clsx(
                          "p-3.5 text-ink-700 align-middle",
                          col.isNumeric && "text-right font-mono tabular-nums",
                          col.className
                        )}
                      >
                        {content}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
