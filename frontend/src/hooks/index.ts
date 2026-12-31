import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useEffect } from "react";
import { apiGet, apiPost, apiPatch, apiPostForm } from "../lib/api";
import {
  AckResponseSchema,
  AlertSchema,
  AuditEntrySchema,
  AuditVerifyResponseSchema,
  CreateIncidentResponseSchema,
  FieldReportSchema,
  HealthResponseSchema,
  IngestResponseSchema,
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
  PlanDecisionResponseSchema,
  PlanSchema,
  PlanSummarySchema,
  RestoreResponseSchema,
  RiskOverviewSchema,
  RiskTimelinePointSchema,
  SensorNodeSchema,
  SensorReadingSchema,
  SimulateResponseSchema,
  TimelinePointSchema,
  VerifyReportResponseSchema,
  AskResponseSchema,
} from "../lib/schemas";
import type {
  AckRequest,
  AckResponse,
  Alert,
  AskRequest,
  AskResponse,
  AuditEntry,
  AuditVerifyResponse,
  CreateIncidentRequest,
  CreateIncidentResponse,
  DeviceCommand,
  FieldReport,
  HealthResponse,
  Incident,
  IngestResponse,
  InjectEventRequest,
  InsightsMonthly,
  InsightsRainClass,
  InsightsSite,
  InsightsSummary,
  InsightsThresholdGrid,
  InsightsWindow,
  LocationRisk,
  LocationSummary,
  MetaResponse,
  ModelMetrics,
  Observation,
  Plan,
  PlanDecisionRequest,
  PlanDecisionResponse,
  PlanSummary,
  RestoreResponse,
  RiskOverview,
  RiskTimelinePoint,
  SensorNode,
  SensorReading,
  SimulateRequest,
  SimulateResponse,
  TelemetryIn,
  TimelinePoint,
  UpdateAlertRequest,
  VerifyReportResponse,
} from "../lib/types";
import { useLive } from "../lib/ws";
import { queryKeys } from "./keys";
import { z } from "zod";

// 1. System & Meta
export function useHealth() {
  return useQuery<HealthResponse>({
    queryKey: queryKeys.health,
    queryFn: () => apiGet("/api/health", HealthResponseSchema),
  });
}

export function useMeta() {
  return useQuery<MetaResponse>({
    queryKey: queryKeys.meta,
    queryFn: () => apiGet("/api/meta", MetaResponseSchema),
  });
}

// 2. Locations
export function useLocations(asOf?: string) {
  return useQuery<LocationSummary[]>({
    queryKey: queryKeys.locations(asOf),
    queryFn: () =>
      apiGet(
        `/api/locations${asOf ? `?as_of=${asOf}` : ""}`,
        z.array(LocationSummarySchema)
      ),
  });
}

export function useLocation(id: number, asOf?: string) {
  return useQuery<LocationSummary>({
    queryKey: queryKeys.location(id, asOf),
    queryFn: () =>
      apiGet(
        `/api/locations/${id}${asOf ? `?as_of=${asOf}` : ""}`,
        LocationSummarySchema
      ),
    enabled: !isNaN(id) && id > 0,
  });
}

export function useLocationObservations(id: number, start?: string, end?: string) {
  const queryParams = new URLSearchParams();
  if (start) queryParams.set("start", start);
  if (end) queryParams.set("end", end);
  const qStr = queryParams.toString() ? `?${queryParams.toString()}` : "";

  return useQuery<Observation[]>({
    queryKey: queryKeys.observations(id, start, end),
    queryFn: () =>
      apiGet(`/api/locations/${id}/observations${qStr}`, z.array(ObservationSchema)),
    enabled: !isNaN(id) && id > 0,
  });
}

export function useLocationRisk(id: number, asOf?: string) {
  return useQuery<LocationRisk>({
    queryKey: queryKeys.locationRisk(id, asOf),
    queryFn: () =>
      apiGet(
        `/api/locations/${id}/features${asOf ? `?as_of=${asOf}` : ""}`,
        LocationRiskSchema
      ),
    enabled: !isNaN(id) && id > 0,
  });
}

export function useLocationTimeline(id: number) {
  return useQuery<TimelinePoint[]>({
    queryKey: queryKeys.locationTimeline(id),
    queryFn: () =>
      apiGet(`/api/locations/${id}/timeline`, z.array(TimelinePointSchema)),
    enabled: !isNaN(id) && id > 0,
  });
}

// 3. Risk Overview & Timeline
export function useRiskOverview(asOf?: string) {
  return useQuery<RiskOverview>({
    queryKey: queryKeys.riskOverview(asOf),
    queryFn: () =>
      apiGet(
        `/api/risk/overview${asOf ? `?as_of=${asOf}` : ""}`,
        RiskOverviewSchema
      ),
    placeholderData: keepPreviousData,
  });
}

export function useRiskTimeline() {
  return useQuery<RiskTimelinePoint[]>({
    queryKey: queryKeys.riskTimeline,
    queryFn: () =>
      apiGet("/api/risk/timeline", z.array(RiskTimelinePointSchema)),
  });
}

export function useSimulate() {
  return useMutation<SimulateResponse, Error, SimulateRequest>({
    mutationFn: (body) =>
      apiPost("/api/risk/simulate", body, SimulateResponseSchema),
  });
}

// 4. Sensors
export function useNodes() {
  return useQuery<SensorNode[]>({
    queryKey: queryKeys.nodes,
    queryFn: () => apiGet("/api/sensors/nodes", z.array(SensorNodeSchema)),
  });
}

export function useReadings(nodeId: string, limit = 120) {
  return useQuery<SensorReading[]>({
    queryKey: queryKeys.readings(nodeId, limit),
    queryFn: () =>
      apiGet(
        `/api/sensors/${nodeId}/readings?limit=${limit}`,
        z.array(SensorReadingSchema)
      ),
    enabled: Boolean(nodeId),
  });
}

export function useCommands(nodeId: string) {
  return useQuery<DeviceCommand[]>({
    queryKey: queryKeys.commands(nodeId),
    queryFn: () => apiGet(`/api/sensors/${nodeId}/commands`, z.array(z.any())),
    enabled: Boolean(nodeId),
  });
}

export function useIngestTelemetry() {
  const queryClient = useQueryClient();
  return useMutation<IngestResponse, Error, TelemetryIn>({
    mutationFn: (body) =>
      apiPost("/api/sensors/ingest", body, IngestResponseSchema),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.readings(variables.node_id),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.nodes });
    },
  });
}

export function useAckCommand() {
  return useMutation<AckResponse, Error, AckRequest>({
    mutationFn: (body) => apiPost("/api/sensors/ack", body, AckResponseSchema),
  });
}

export interface LoraGatewayPacket {
  node_id?: string;
  seq: number;
  ts: string;
  hop: string;
  freqMhz: number;
  sf: number;
  bwKhz: number;
  rssiDbm: number;
  snrDb: number;
  toaMs: number;
  crcOk: boolean;
  payloadBytes: number;
  hexFrame: string;
  decoded: {
    soilPct: number;
    rainPct: number;
    crackMm: number;
    tiltDeg: number;
    vibration: number;
    tempC: number;
    humidityPct: number;
    batteryV: number;
    sirenActive: boolean;
  };
  offlineMode: boolean;
}

export function useLoraPackets(limit = 20) {
  return useQuery<LoraGatewayPacket[]>({
    queryKey: ["sensors", "lora", "packets", limit] as const,
    queryFn: async () => {
      if (import.meta.env.VITE_USE_MOCKS === "true") return [];
      return apiGet<LoraGatewayPacket[]>(`/api/sensors/lora/packets?limit=${limit}`);
    },
  });
}

// 5. Incidents & Plans
export function useIncidents() {
  return useQuery<Incident[]>({
    queryKey: queryKeys.incidents,
    queryFn: () => apiGet("/api/incidents"),
  });
}

export function useIncident(id: number) {
  return useQuery<Incident>({
    queryKey: queryKeys.incident(id),
    queryFn: () => apiGet(`/api/incidents/${id}`),
    enabled: !isNaN(id) && id > 0,
  });
}

export function usePlans(incidentId: number) {
  return useQuery<PlanSummary[]>({
    queryKey: queryKeys.incidentPlans(incidentId),
    queryFn: () =>
      apiGet(`/api/incidents/${incidentId}/plans`, z.array(PlanSummarySchema)),
    enabled: !isNaN(incidentId) && incidentId > 0,
  });
}

export function usePendingPlans() {
  return useQuery<PlanSummary[]>({
    queryKey: queryKeys.pendingPlans,
    queryFn: () => apiGet("/api/plans/pending", z.array(PlanSummarySchema)),
  });
}

export function usePlan(id: number) {
  return useQuery<Plan>({
    queryKey: queryKeys.plan(id),
    queryFn: () => apiGet(`/api/plans/${id}`, PlanSchema),
    enabled: !isNaN(id) && id > 0,
  });
}

export function useCreateIncident() {
  const queryClient = useQueryClient();
  return useMutation<CreateIncidentResponse, Error, CreateIncidentRequest>({
    mutationFn: (body) =>
      apiPost("/api/incidents", body, CreateIncidentResponseSchema),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.incidents });
      queryClient.invalidateQueries({ queryKey: queryKeys.pendingPlans });
    },
  });
}

export function useInjectEvent(incidentId: number) {
  const queryClient = useQueryClient();
  return useMutation<{ plan: Plan }, Error, InjectEventRequest>({
    mutationFn: (body) =>
      apiPost(`/api/incidents/${incidentId}/events`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.incidentPlans(incidentId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.pendingPlans });
      queryClient.invalidateQueries({ queryKey: queryKeys.incidents });
    },
  });
}

export function useDecision(planId: number) {
  const queryClient = useQueryClient();
  return useMutation<PlanDecisionResponse, Error, PlanDecisionRequest>({
    mutationFn: (body) =>
      apiPost(`/api/plans/${planId}/decision`, body, PlanDecisionResponseSchema),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.plan(planId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.pendingPlans });
      queryClient.invalidateQueries({ queryKey: queryKeys.alerts() });
    },
  });
}

export function useRestore(planId: number) {
  const queryClient = useQueryClient();
  return useMutation<RestoreResponse, Error, void>({
    mutationFn: () =>
      apiPost(`/api/plans/${planId}/restore`, undefined, RestoreResponseSchema),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.plan(planId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.nodes });
    },
  });
}

// 6. Alerts
export function useAlerts(status?: string, planId?: number) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (planId) params.set("plan_id", String(planId));
  const qStr = params.toString() ? `?${params.toString()}` : "";

  return useQuery<Alert[]>({
    queryKey: queryKeys.alerts(status, planId),
    queryFn: () => apiGet(`/api/alerts${qStr}`, z.array(AlertSchema)),
  });
}

export function useUpdateAlert(id: number) {
  const queryClient = useQueryClient();
  return useMutation<Alert, Error, UpdateAlertRequest>({
    mutationFn: (body) =>
      apiPatch(`/api/alerts/${id}`, body, AlertSchema),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.alerts() });
    },
  });
}

export function useAlertCap(id: number) {
  return useQuery<string>({
    queryKey: queryKeys.alertCap(id),
    queryFn: () => apiGet(`/api/alerts/${id}/cap`),
    enabled: !isNaN(id) && id > 0,
  });
}

// 7. Field Reports
export function useFieldReports(verified?: boolean) {
  const qStr = verified !== undefined ? `?verified=${verified}` : "";
  return useQuery<FieldReport[]>({
    queryKey: queryKeys.fieldReports(verified),
    queryFn: () =>
      apiGet(`/api/field-reports${qStr}`, z.array(FieldReportSchema)),
  });
}

export function useSubmitFieldReport() {
  const queryClient = useQueryClient();
  return useMutation<{ report: FieldReport; created: boolean }, Error, FormData>({
    mutationFn: (formData) => apiPostForm("/api/field-reports", formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fieldReports() });
    },
  });
}

export function useVerifyReport() {
  const queryClient = useQueryClient();
  return useMutation<VerifyReportResponse, Error, number>({
    mutationFn: (id) =>
      apiPost(`/api/field-reports/${id}/verify`, undefined, VerifyReportResponseSchema),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fieldReports() });
      queryClient.invalidateQueries({ queryKey: queryKeys.incidents });
    },
  });
}

// 8. Audit Log
export function useAudit(limit = 100, event?: string) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (event) params.set("event", event);

  return useQuery<AuditEntry[]>({
    queryKey: queryKeys.audit(limit, event),
    queryFn: () =>
      apiGet(`/api/audit?${params.toString()}`, z.array(AuditEntrySchema)),
  });
}

export function useAuditVerify() {
  return useMutation<AuditVerifyResponse, Error, void>({
    mutationFn: () => apiGet("/api/audit/verify", AuditVerifyResponseSchema),
  });
}

// 9. Ask Mission Control
export function useAsk() {
  return useMutation<AskResponse, Error, AskRequest>({
    mutationFn: (body) => apiPost("/api/ask", body, AskResponseSchema),
  });
}

// 10. Data Insights
export function useInsightsSummary() {
  return useQuery<InsightsSummary>({
    queryKey: queryKeys.insightsSummary,
    queryFn: () => apiGet("/api/insights/summary", InsightsSummarySchema),
  });
}

export function useInsightsMonthly() {
  return useQuery<InsightsMonthly[]>({
    queryKey: queryKeys.insightsMonthly,
    queryFn: () =>
      apiGet("/api/insights/monthly", z.array(InsightsMonthlySchema)),
  });
}

export function useInsightsSites() {
  return useQuery<InsightsSite[]>({
    queryKey: queryKeys.insightsSites,
    queryFn: () =>
      apiGet("/api/insights/sites", z.array(InsightsSiteSchema)),
  });
}

export function useInsightsRainClass() {
  return useQuery<InsightsRainClass[]>({
    queryKey: queryKeys.insightsRainClass,
    queryFn: () =>
      apiGet("/api/insights/rain-class", z.array(InsightsRainClassSchema)),
  });
}

export function useInsightsThresholdGrid() {
  return useQuery<InsightsThresholdGrid>({
    queryKey: queryKeys.insightsThresholdGrid,
    queryFn: () =>
      apiGet("/api/insights/threshold-grid", InsightsThresholdGridSchema),
  });
}

export function useInsightsWindows() {
  return useQuery<InsightsWindow[]>({
    queryKey: queryKeys.insightsWindows,
    queryFn: () =>
      apiGet("/api/insights/windows", z.array(InsightsWindowSchema)),
  });
}

export function useInsightsModel() {
  return useQuery<ModelMetrics>({
    queryKey: queryKeys.insightsModel,
    queryFn: () => apiGet("/api/insights/model", ModelMetricsSchema),
  });
}

// Live WS Cache Sync Hook
export function useLiveCacheSync() {
  const { subscribe } = useLive();
  const queryClient = useQueryClient();

  useEffect(() => {
    // 1. Telemetry updates: append to readings cache and update node latest metrics
    const unsubTelemetry = subscribe("telemetry", (data: { reading: SensorReading }) => {
      if (data?.reading?.node_id) {
        const reading = data.reading;
        queryClient.setQueriesData<SensorReading[]>(
          { queryKey: ["sensors", reading.node_id, "readings"] },
          (old) => (old ? [...old.slice(-119), reading] : [reading])
        );
        queryClient.setQueryData<SensorNode[]>(queryKeys.nodes, (old) =>
          old?.map((n) =>
            n.node_id === reading.node_id
              ? {
                  ...n,
                  status: "online",
                  last_seen: reading.ts,
                  level: reading.level,
                  latest: reading,
                }
              : n
          )
        );
      }
    });

    // 1b. Live LoRa Gateway packet updates
    const unsubLoraPacket = subscribe("lora_packet", (pkt: LoraGatewayPacket) => {
      if (pkt && typeof pkt.seq === "number") {
        queryClient.setQueriesData<LoraGatewayPacket[]>(
          { queryKey: ["sensors", "lora", "packets"] },
          (old) => (old ? [pkt, ...old.slice(0, 39)] : [pkt])
        );
      }
    });

    // 2. Node status updates
    const unsubNodeStatus = subscribe("node_status", () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.nodes });
      queryClient.invalidateQueries({ queryKey: queryKeys.riskOverview() });
    });

    // 3. Plan updates
    const unsubPlan = subscribe("plan", () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.pendingPlans });
      queryClient.invalidateQueries({ queryKey: queryKeys.incidents });
    });

    // 4. Alert updates
    const unsubAlert = subscribe("alert", () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.alerts() });
    });

    // 5. Field report updates
    const unsubFieldReport = subscribe("field_report", () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fieldReports() });
    });

    // 6. Audit updates
    const unsubAudit = subscribe("audit", () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.audit() });
    });

    return () => {
      unsubTelemetry();
      unsubLoraPacket();
      unsubNodeStatus();
      unsubPlan();
      unsubAlert();
      unsubFieldReport();
      unsubAudit();
    };
  }, [subscribe, queryClient]);
}
