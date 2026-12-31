import { useState, useCallback } from "react";
import { Play, CheckCircle2, XCircle, Clock, ShieldCheck } from "lucide-react";
import { z, type ZodTypeAny } from "zod";
import { PageHeader } from "@/components/layout";
import { Button, Card } from "@/components/ui";
import { apiGet, apiPost } from "@/lib/api";
import {
  AlertSchema,
  AuditEntrySchema,
  AuditVerifyResponseSchema,
  DeviceCommandSchema,
  FieldReportSchema,
  HealthResponseSchema,
  IncidentSchema,
  InsightsMonthlySchema,
  InsightsRainClassSchema,
  InsightsSiteSchema,
  InsightsSummarySchema,
  InsightsThresholdGridSchema,
  InsightsWindowSchema,
  LocationRiskSchema,
  LocationSummarySchema,
  MetaResponseSchema,
  ModelMetricsSchema,
  ObservationSchema,
  PlanSchema,
  PlanSummarySchema,
  RiskOverviewSchema,
  RiskTimelinePointSchema,
  SensorNodeSchema,
  SensorReadingSchema,
  SimulateResponseSchema,
  TimelinePointSchema,
  AskResponseSchema,
} from "@/lib/schemas";

interface ContractTestCase {
  id: string;
  name: string;
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  schema: ZodTypeAny;
}

interface TestResult {
  id: string;
  status: "idle" | "running" | "pass" | "fail";
  durationMs?: number;
  issue?: string;
  dataSnippet?: string;
}

const CONTRACT_TESTS: ContractTestCase[] = [
  { id: "health", name: "Health Check", method: "GET", path: "/api/health", schema: HealthResponseSchema },
  { id: "meta", name: "System Metadata", method: "GET", path: "/api/meta", schema: MetaResponseSchema },
  { id: "locations", name: "All Locations (30)", method: "GET", path: "/api/locations", schema: z.array(LocationSummarySchema) },
  { id: "location-1", name: "Location Detail (1)", method: "GET", path: "/api/locations/1", schema: LocationSummarySchema },
  { id: "location-obs", name: "Observations (1)", method: "GET", path: "/api/locations/1/observations", schema: z.array(ObservationSchema) },
  { id: "location-features", name: "Location Features/Risk (1)", method: "GET", path: "/api/locations/1/features", schema: LocationRiskSchema },
  { id: "location-timeline", name: "Location Timeline (1)", method: "GET", path: "/api/locations/1/timeline", schema: z.array(TimelinePointSchema) },
  { id: "risk-overview", name: "Risk Overview & KPIs", method: "GET", path: "/api/risk/overview", schema: RiskOverviewSchema },
  { id: "risk-timeline", name: "Season Risk Timeline", method: "GET", path: "/api/risk/timeline", schema: z.array(RiskTimelinePointSchema) },
  {
    id: "risk-simulate",
    name: "Risk Simulation (POST)",
    method: "POST",
    path: "/api/risk/simulate",
    body: { slope_deg: 34, sm_deep_pct: 72.9, rain_3d_mm: 220 },
    schema: SimulateResponseSchema,
  },
  { id: "sensor-nodes", name: "Sensor Nodes List", method: "GET", path: "/api/sensors/nodes", schema: z.array(SensorNodeSchema) },
  { id: "sensor-readings", name: "Sensor Readings (node-shiradi-01)", method: "GET", path: "/api/sensors/node-shiradi-01/readings", schema: z.array(SensorReadingSchema) },
  { id: "sensor-commands", name: "Node Commands (node-shiradi-01)", method: "GET", path: "/api/sensors/node-shiradi-01/commands", schema: z.array(DeviceCommandSchema) },
  { id: "incidents", name: "Incidents List", method: "GET", path: "/api/incidents", schema: z.array(IncidentSchema) },
  { id: "incident-detail", name: "Incident Detail (1)", method: "GET", path: "/api/incidents/1", schema: IncidentSchema },
  { id: "incident-plans", name: "Incident Plans (1)", method: "GET", path: "/api/incidents/1/plans", schema: z.array(PlanSummarySchema) },
  { id: "plans-pending", name: "Pending Approval Plans", method: "GET", path: "/api/plans/pending", schema: z.array(PlanSummarySchema) },
  { id: "plan-detail", name: "Plan Full Detail (1)", method: "GET", path: "/api/plans/1", schema: PlanSchema },
  { id: "alerts", name: "Alerts List", method: "GET", path: "/api/alerts", schema: z.array(AlertSchema) },
  { id: "alerts-cap", name: "CAP 1.2 XML Feed", method: "GET", path: "/api/alerts/1/cap", schema: z.string().min(10) },
  { id: "field-reports", name: "Field Reports List", method: "GET", path: "/api/field-reports", schema: z.array(FieldReportSchema) },
  { id: "audit", name: "Audit Log Entries", method: "GET", path: "/api/audit", schema: z.array(AuditEntrySchema) },
  { id: "audit-verify", name: "Audit Chain Verify", method: "GET", path: "/api/audit/verify", schema: AuditVerifyResponseSchema },
  {
    id: "ask",
    name: "Ask Mission Control (POST)",
    method: "POST",
    path: "/api/ask",
    body: { question: "Which roads are at risk?" },
    schema: AskResponseSchema,
  },
  { id: "insights-summary", name: "Insights Summary", method: "GET", path: "/api/insights/summary", schema: InsightsSummarySchema },
  { id: "insights-monthly", name: "Monthly Insights", method: "GET", path: "/api/insights/monthly", schema: z.array(InsightsMonthlySchema) },
  { id: "insights-sites", name: "Site Rankings", method: "GET", path: "/api/insights/sites", schema: z.array(InsightsSiteSchema) },
  { id: "insights-rain-class", name: "IMD Rain-Class Rates", method: "GET", path: "/api/insights/rain-class", schema: z.array(InsightsRainClassSchema) },
  { id: "insights-thresholds", name: "Threshold Heatmap Grid", method: "GET", path: "/api/insights/threshold-grid", schema: InsightsThresholdGridSchema },
  { id: "insights-windows", name: "Rain Windows Correlation", method: "GET", path: "/api/insights/windows", schema: z.array(InsightsWindowSchema) },
  { id: "insights-model", name: "ML Model Metrics", method: "GET", path: "/api/insights/model", schema: ModelMetricsSchema },
];

export default function DevContract() {
  const isMock = import.meta.env.VITE_USE_MOCKS === "true";
  const [results, setResults] = useState<Record<string, TestResult>>(() => {
    const init: Record<string, TestResult> = {};
    CONTRACT_TESTS.forEach((t) => {
      init[t.id] = { id: t.id, status: "idle" };
    });
    return init;
  });
  const [isRunningAll, setIsRunningAll] = useState(false);

  const runSingleTest = useCallback(async (test: ContractTestCase): Promise<TestResult> => {
    setResults((prev) => ({
      ...prev,
      [test.id]: { id: test.id, status: "running" },
    }));

    const start = performance.now();
    try {
      let data: unknown;
      if (test.method === "POST") {
        data = await apiPost(test.path, test.body);
      } else {
        data = await apiGet(test.path);
      }
      const durationMs = Math.round(performance.now() - start);

      const parsed = test.schema.safeParse(data);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        const issueStr = firstIssue
          ? `${firstIssue.path.join(".")}: ${firstIssue.message}`
          : "Zod contract schema validation failed";

        const failRes: TestResult = {
          id: test.id,
          status: "fail",
          durationMs,
          issue: issueStr,
          dataSnippet: typeof data === "string" ? data.substring(0, 100) : JSON.stringify(data).substring(0, 120),
        };
        setResults((prev) => ({ ...prev, [test.id]: failRes }));
        return failRes;
      }

      const passRes: TestResult = {
        id: test.id,
        status: "pass",
        durationMs,
        dataSnippet: typeof data === "string" ? data.substring(0, 80) : JSON.stringify(data).substring(0, 80),
      };
      setResults((prev) => ({ ...prev, [test.id]: passRes }));
      return passRes;
    } catch (err: unknown) {
      const durationMs = Math.round(performance.now() - start);
      const failRes: TestResult = {
        id: test.id,
        status: "fail",
        durationMs,
        issue:
          err && typeof err === "object" && "detail" in err
            ? String((err as { detail: unknown }).detail)
            : err instanceof Error
            ? err.message
            : "Network / Fetch error",
      };
      setResults((prev) => ({ ...prev, [test.id]: failRes }));
      return failRes;
    }
  }, []);

  const runAllTests = async () => {
    setIsRunningAll(true);
    for (const test of CONTRACT_TESTS) {
      await runSingleTest(test);
    }
    setIsRunningAll(false);
  };

  const passCount = Object.values(results).filter((r) => r.status === "pass").length;
  const failCount = Object.values(results).filter((r) => r.status === "fail").length;
  const totalCount = CONTRACT_TESTS.length;

  return (
    <div className="flex-1 flex flex-col pb-16">
      <PageHeader
        title="API Contract Validation Suite (/dev/contract)"
        description="Live end-to-end Zod schema verification for every API endpoint against the binding contract v1.0."
        breadcrumb={[
          { label: "Mission Control", to: "/" },
          { label: "Contract Suite" },
        ]}
        actions={
          <div className="flex items-center gap-3">
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                isMock
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                  : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
              }`}
            >
              Mode: {isMock ? "Mock Data" : "Live Backend API"}
            </span>
            <Button
              variant="primary"
              onClick={runAllTests}
              isLoading={isRunningAll}
              leftIcon={<Play size={15} />}
            >
              Run All ({totalCount})
            </Button>
          </div>
        }
      />

      <div className="max-w-content mx-auto px-4 sm:px-6 w-full mt-8 space-y-6">
        {/* KPI Summary Card */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-surface rounded-xl border border-line p-5 shadow-sm">
            <span className="text-xs uppercase text-ink-500 font-semibold tracking-wider">Total Endpoints</span>
            <div className="text-3xl font-mono font-medium text-navy-800 mt-2">{totalCount}</div>
          </div>
          <div className="bg-surface rounded-xl border border-line p-5 border-l-4 border-l-risk-green shadow-sm">
            <span className="text-xs uppercase text-ink-500 font-semibold tracking-wider">Passed</span>
            <div className="text-3xl font-mono font-medium text-risk-green mt-2">{passCount}</div>
          </div>
          <div className="bg-surface rounded-xl border border-line p-5 border-l-4 border-l-risk-red shadow-sm">
            <span className="text-xs uppercase text-ink-500 font-semibold tracking-wider">Failed</span>
            <div className="text-3xl font-mono font-medium text-risk-red mt-2">{failCount}</div>
          </div>
          <div className="bg-surface rounded-xl border border-line p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs uppercase text-ink-500 font-semibold tracking-wider">Compliance</span>
              <div className="text-3xl font-mono font-medium text-navy-800 mt-2">
                {totalCount > 0 ? `${Math.round((passCount / totalCount) * 100)} %` : "0 %"}
              </div>
            </div>
            <ShieldCheck size={32} className={passCount === totalCount ? "text-risk-green" : "text-ink-500"} />
          </div>
        </div>

        {/* Test Matrix Table */}
        <Card title="Contract Endpoints Matrix" subtitle="Strict Zod validation without type coercion">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-line bg-canvas/75 text-ink-500 text-xs font-semibold uppercase tracking-wider">
                  <th className="p-3">Endpoint</th>
                  <th className="p-3">Method &amp; Path</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-right">Latency</th>
                  <th className="p-3">Result Details / Issue</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {CONTRACT_TESTS.map((t) => {
                  const res = results[t.id];
                  const status = res?.status || "idle";

                  return (
                    <tr key={t.id} className="hover:bg-canvas/50 transition-colors">
                      <td className="p-3 font-medium text-navy-800">{t.name}</td>
                      <td className="p-3 font-mono text-xs text-ink-700">
                        <span
                          className={`px-1.5 py-0.5 rounded mr-1.5 text-[10px] font-bold ${
                            t.method === "POST"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {t.method}
                        </span>
                        {t.path}
                      </td>
                      <td className="p-3 text-center">
                        {status === "idle" && (
                          <span className="text-xs text-ink-500 font-mono">Ready</span>
                        )}
                        {status === "running" && (
                          <span className="inline-flex items-center gap-1 text-xs text-accent-500 animate-pulse font-medium">
                            <Clock size={12} /> Testing…
                          </span>
                        )}
                        {status === "pass" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-risk-green/15 text-risk-green border border-risk-green/30">
                            <CheckCircle2 size={13} /> PASS
                          </span>
                        )}
                        {status === "fail" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-risk-red/15 text-risk-red border border-risk-red/30">
                            <XCircle size={13} /> FAIL
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right font-mono text-xs tabular-nums text-ink-500">
                        {res?.durationMs !== undefined ? `${res.durationMs} ms` : "—"}
                      </td>
                      <td className="p-3 text-xs max-w-xs truncate">
                        {status === "fail" && (
                          <span className="text-danger font-mono text-[11px] block truncate" title={res?.issue}>
                            {res?.issue}
                          </span>
                        )}
                        {status === "pass" && (
                          <span className="text-ink-500 font-mono text-[11px] block truncate" title={res?.dataSnippet}>
                            {res?.dataSnippet}
                          </span>
                        )}
                        {status === "idle" && <span className="text-ink-500 italic">—</span>}
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={status === "running"}
                          onClick={() => runSingleTest(t)}
                        >
                          Test
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
