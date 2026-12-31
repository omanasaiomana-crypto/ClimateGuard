import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import type { RiskTimelinePoint } from "@/lib/types";
import { formatDate } from "@/lib/format";

export interface SeasonChartProps {
  data: RiskTimelinePoint[];
  asOf: string;
}

export function SeasonChart({ data, asOf }: SeasonChartProps) {
  // Format X-axis ticks (every 10-15 days)
  const formatXAxis = (tick: string) => {
    try {
      const parts = tick.split("-");
      const monthNames = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return `${parts[2]} ${monthNames[parseInt(parts[1]!, 10)]}`;
    } catch {
      return tick;
    }
  };

  return (
    <div className="w-full h-72 sm:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 20, left: 0, bottom: 20 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E3E7EE" />
          <XAxis
            dataKey="date"
            tickFormatter={formatXAxis}
            stroke="#6A7385"
            fontSize={12}
            tickLine={false}
          />
          {/* Left Y Axis for Rainfall */}
          <YAxis
            yAxisId="left"
            stroke="#2C6FBB"
            fontSize={12}
            tickLine={false}
            unit=" mm"
          />
          {/* Right Y Axis for Station Counts */}
          <YAxis
            yAxisId="right"
            orientation="right"
            stroke="#D7263D"
            fontSize={12}
            tickLine={false}
            domain={[0, 15]}
            unit=" stns"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E3E7EE",
              borderRadius: "0.5rem",
              boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
              fontSize: "12px",
            }}
            labelFormatter={(label) => `Date: ${formatDate(String(label))}`}
          />
          <Legend
            verticalAlign="top"
            height={36}
            formatter={(value) => (
              <span className="text-xs text-ink-700 font-medium">{value}</span>
            )}
          />
          <ReferenceLine
            yAxisId="left"
            x={asOf}
            stroke="#E8792B"
            strokeWidth={2}
            strokeDasharray="4 4"
            label={{
              value: "Selected As of",
              position: "insideTopRight",
              fill: "#E8792B",
              fontSize: 11,
              fontWeight: 600,
            }}
          />
          <Bar
            yAxisId="left"
            dataKey="mean_rain_mm"
            name="Mean Rainfall (mm)"
            fill="#2C6FBB"
            radius={[2, 2, 0, 0]}
            opacity={0.85}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="n_orange"
            name="Orange Stations (High)"
            stroke="#F07F22"
            strokeWidth={2}
            dot={false}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="n_red"
            name="Red Stations (Severe)"
            stroke="#D7263D"
            strokeWidth={2.5}
            dot={{ r: 3, fill: "#D7263D" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
