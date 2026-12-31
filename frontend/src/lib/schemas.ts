import { z } from "zod";
import type * as T from "./types";

// Date regex: YYYY-MM-DD
export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ISO 8601 UTC timestamp regex ending in Z (e.g. 2024-07-31T10:15:02Z)
export const IsoUtcTimestampSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);

// 1. Enums
export const RiskLevelSchema = z.enum(["Green", "Yellow", "Orange", "Red"]);
export const FsClassSchema = z.enum(["Stable", "Marginal", "Failed"]);
export const NodeLevelSchema = z.enum(["Normal", "Watch", "Warning", "Critical"]);
export const NodeStatusSchema = z.enum(["online", "stale", "offline"]);
export const RoleSchema = z.enum(["Operator", "Approver", "Field Reporter"]);
export const PlanStatusSchema = z.enum([
  "Draft",
  "PendingApproval",
  "ChangesRequested",
  "Approved",
  "Rejected",
  "Dispatched",
  "Superseded",
]);
export const DecisionSchema = z.enum(["Approve", "RequestChanges", "Reject"]);
export const AlertStatusSchema = z.enum(["Drafted", "Approved", "Dispatched", "Acknowledged"]);
export const LanguageSchema = z.enum(["en", "kn", "hi"]);
export const CommandActionSchema = z.enum(["ALERT_HIGH", "ALERT_CRITICAL", "RESTORE"]);
export const EventTypeSchema = z.enum([
  "escalate_rain",
  "crack_report",
  "sensor_anomaly",
  "node_offline",
  "restore",
]);
export const ReportCategorySchema = z.enum(["crack", "blockage", "waterlogging", "rockfall", "other"]);
export const ImdClassSchema = z.enum([
  "No rain",
  "Very light",
  "Light",
  "Moderate",
  "Heavy",
  "Very heavy",
  "Extremely heavy",
]);

// 2. Shared Objects
export const ConfidenceSchema = z.object({
  value: z.number(),
  penalties: z.array(
    z.object({
      reason: z.string(),
      delta: z.number(),
    })
  ),
});

export const FeaturesSchema = z.object({
  rain_mm: z.number(),
  rain_3d_mm: z.number(),
  rain_5d_mm: z.number(),
  rain_7d_mm: z.number(),
  api_mm: z.number(),
  wet_spell_days: z.number(),
  heavy_rain: z.union([z.literal(0), z.literal(1)]),
  humidity_pct: z.number(),
  sm_deep_pct: z.number(),
  slope_x_saturation: z.number(),
});

export const LocationSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  district: z.string(),
  lat: z.number(),
  lon: z.number(),
  elevation_m: z.number(),
  slope_deg: z.number(),
  population_5km: z.number(),
  road_name: z.string().nullable(),
  level: RiskLevelSchema,
  risk_score: z.number(),
  fs: z.number(),
});

export const TopDriverSchema = z.object({
  feature: z.enum([
    "rain_mm",
    "rain_3d_mm",
    "rain_5d_mm",
    "rain_7d_mm",
    "api_mm",
    "wet_spell_days",
    "heavy_rain",
    "humidity_pct",
    "sm_deep_pct",
    "slope_x_saturation",
  ]),
  label: z.string(),
  contribution: z.number(),
});

export const LocationRiskSchema = z.object({
  location_id: z.number(),
  name: z.string(),
  district: z.string(),
  as_of: IsoDateSchema,
  features: FeaturesSchema,
  fs: z.number(),
  fs_class: FsClassSchema,
  level: RiskLevelSchema,
  p_ml: z.number(),
  risk_score: z.number(),
  confidence: ConfidenceSchema,
  top_drivers: z.array(TopDriverSchema),
  rule_fired: z.string(),
  landslides_to_date: z.number(),
});

export const ObservationSchema = z.object({
  date: IsoDateSchema,
  rain_mm: z.number(),
  tmax_c: z.number(),
  tmin_c: z.number(),
  humidity_pct: z.number(),
  sm_shallow_pct: z.number(),
  sm_deep_pct: z.number(),
  landslide: z.union([z.literal(0), z.literal(1)]),
});

export const TimelinePointSchema = z.object({
  date: IsoDateSchema,
  rain_mm: z.number(),
  rain_3d_mm: z.number(),
  sm_shallow_pct: z.number(),
  sm_deep_pct: z.number(),
  fs: z.number(),
  level: RiskLevelSchema,
  landslide: z.union([z.literal(0), z.literal(1)]),
});

export const SensorReadingSchema = z.object({
  id: z.number(),
  node_id: z.string(),
  ts: IsoUtcTimestampSchema,
  rain_pct: z.number(),
  soil_shallow_pct: z.number(),
  soil_deep_pct: z.number(),
  crack_mm: z.number(),
  tilt_x: z.number(),
  tilt_y: z.number(),
  vibration: z.number(),
  temp_c: z.number().nullable(),
  humidity_pct: z.number().nullable(),
  level: NodeLevelSchema,
});

export const SensorNodeSchema = z.object({
  node_id: z.string(),
  location_id: z.number(),
  location_name: z.string(),
  status: NodeStatusSchema,
  last_seen: IsoUtcTimestampSchema.nullable(),
  level: NodeLevelSchema.nullable(),
  latest: SensorReadingSchema.nullable(),
});

export const DeviceCommandSchema = z.object({
  id: z.number(),
  command_id: z.string(),
  node_id: z.string(),
  action: CommandActionSchema,
  plan_id: z.number(),
  plan_version: z.number(),
  signature: z.string(),
  delivery: z.enum(["published", "queued"]),
  acked: z.boolean(),
  created_at: IsoUtcTimestampSchema,
  acked_at: IsoUtcTimestampSchema.nullable(),
});

export const ActionSchema = z.object({
  id: z.string(),
  priority: z.enum(["P1", "P2", "P3"]),
  kind: z.enum(["alert", "road_closure", "evacuation", "siren", "resource", "monitor"]),
  description: z.string(),
  location_id: z.number().nullable(),
  owner: z.string(),
  requires_approval: z.boolean(),
});

export const AffectedLocationSchema = z.object({
  location_id: z.number(),
  name: z.string(),
  level: RiskLevelSchema,
  risk_score: z.number(),
  road_name: z.string().nullable(),
  road_status: z.enum(["Open", "At risk", "Closed (recommended)"]),
  shelter: z.string().nullable(),
  hospital: z.string().nullable(),
  teams: z.number(),
});

export const AssumptionSchema = z.object({
  key: z.string(),
  value: z.string(),
  source: z.string(),
  valid: z.boolean(),
});

export const AgentRunSchema = z.object({
  agent: z.string(),
  label: z.string(),
  uses_llm: z.boolean(),
  status: z.enum(["ran", "reused", "skipped"]),
  latency_ms: z.number(),
  confidence: z.number(),
  started_at: IsoUtcTimestampSchema,
});

export const PlanDiffSchema = z.object({
  risk_delta: z.number(),
  confidence_delta: z.number(),
  changed: z.array(
    z.object({
      field: z.string(),
      from: z.string(),
      to: z.string(),
    })
  ),
  actions_added: z.array(ActionSchema),
  actions_removed: z.array(ActionSchema),
});

export const AlertSchema = z.object({
  id: z.number(),
  plan_id: z.number(),
  plan_version: z.number(),
  location_id: z.number(),
  location_name: z.string(),
  level: RiskLevelSchema,
  language: LanguageSchema,
  text: z.string(),
  reviewed: z.boolean(),
  machine_translated: z.boolean(),
  status: AlertStatusSchema,
  created_at: IsoUtcTimestampSchema,
  commands: z.array(DeviceCommandSchema),
});

export const PlanSummarySchema = z.object({
  id: z.number(),
  incident_id: z.number(),
  version: z.number(),
  status: PlanStatusSchema,
  risk_score: z.number(),
  level: RiskLevelSchema,
  created_at: IsoUtcTimestampSchema,
  actions_needing_approval: z.number(),
});

export const PlanSchema = PlanSummarySchema.extend({
  confidence: ConfidenceSchema,
  summary: z.object({
    situation: z.string(),
    intent: z.string(),
    narrative: z.string(),
    narrative_source: z.enum(["llm", "template"]),
    actions: z.array(ActionSchema),
    affected: z.array(AffectedLocationSchema),
    population_exposed: z.number(),
  }),
  diff: PlanDiffSchema.nullable(),
  assumptions: z.array(AssumptionSchema),
  agent_runs: z.array(AgentRunSchema),
  alerts: z.array(AlertSchema),
});

export const IncidentSchema = z.object({
  id: z.number(),
  title: z.string(),
  as_of: IsoDateSchema,
  location_ids: z.array(z.number()),
  status: z.enum(["Open", "Closed"]),
  created_at: IsoUtcTimestampSchema,
  latest_plan_id: z.number().nullable(),
  latest_version: z.number().nullable(),
});

export const FieldReportSchema = z.object({
  id: z.number(),
  client_uuid: z.string(),
  lat: z.number(),
  lon: z.number(),
  location_id: z.number().nullable(),
  location_name: z.string().nullable(),
  category: ReportCategorySchema,
  description_safe: z.string(),
  quarantined: z.boolean(),
  quarantine_reasons: z.array(z.string()),
  has_photo: z.boolean(),
  verified: z.boolean(),
  created_at: IsoUtcTimestampSchema,
});

export const AuditEntrySchema = z.object({
  seq: z.number(),
  ts: IsoUtcTimestampSchema,
  actor_role: z.union([RoleSchema, z.literal("system")]),
  event: z.string(),
  payload: z.record(z.unknown()),
  prev_hash: z.string(),
  hash: z.string(),
});

export const ModelMetricsSchema = z.object({
  trained_at: IsoUtcTimestampSchema,
  n_train: z.number(),
  n_test: z.number(),
  positives_train: z.number(),
  positives_test: z.number(),
  pr_auc: z.number(),
  roc_auc: z.number(),
  precision_at_05: z.number(),
  recall_at_05: z.number(),
  features: z.array(z.string()),
  coefficients: z.record(z.number()),
  note: z.string(),
});

// 3. API Requests & Responses
export const HealthResponseSchema = z.object({
  status: z.string(),
  service: z.string(),
});

export const MetaResponseSchema = z.object({
  as_of: IsoDateSchema,
  date_min: IsoDateSchema,
  date_max: IsoDateSchema,
  locations: z.number(),
  observations: z.number(),
  landslide_days: z.number(),
  mqtt_enabled: z.boolean(),
  mqtt_connected: z.boolean(),
  llm_enabled: z.boolean(),
  model: ModelMetricsSchema.nullable(),
});

export const RiskOverviewKpisSchema = z.object({
  locations: z.number(),
  red: z.number(),
  orange: z.number(),
  yellow: z.number(),
  green: z.number(),
  max_risk_score: z.number(),
  max_risk_location: z.string(),
  landslide_days_to_date: z.number(),
});

export const RiskOverviewSchema = z.object({
  as_of: IsoDateSchema,
  kpis: RiskOverviewKpisSchema,
  locations: z.array(LocationRiskSchema),
});

export const RiskTimelinePointSchema = z.object({
  date: IsoDateSchema,
  mean_rain_mm: z.number(),
  n_orange: z.number(),
  n_red: z.number(),
  landslides: z.number(),
});

export const SimulateRequestSchema = z.object({
  slope_deg: z.number(),
  sm_deep_pct: z.number(),
  rain_3d_mm: z.number(),
  c: z.number().optional(),
  c_root: z.number().optional(),
  phi_deg: z.number().optional(),
  z: z.number().optional(),
  humidity_pct: z.number().optional(),
});

export const SimulateResponseSchema = z.object({
  fs: z.number(),
  fs_class: FsClassSchema,
  level: RiskLevelSchema,
  p_ml: z.number(),
  risk_score: z.number(),
  explanation: z.string(),
  assumptions: z.array(z.string()),
});

export const IngestResponseSchema = z.object({
  stored: z.boolean(),
  reading_id: z.number(),
  level_changed: z.boolean(),
});

export const AckResponseSchema = z.object({
  acked: z.boolean(),
});

export const CreateIncidentResponseSchema = z.object({
  incident: IncidentSchema,
  plan: PlanSchema,
});

export const PlanDecisionResponseSchema = z.object({
  plan: PlanSchema,
  dispatched: z
    .object({
      alerts: z.number(),
      commands: z.number(),
    })
    .nullable(),
});

export const RestoreResponseSchema = z.object({
  commands: z.number(),
});

export const VerifyReportResponseSchema = z.object({
  report: FieldReportSchema,
  plan_id: z.number().nullable(),
});

export const AuditVerifyResponseSchema = z.object({
  valid: z.boolean(),
  checked: z.number(),
  first_bad_seq: z.number().nullable(),
});

export const AskResponseSchema = z.object({
  answer: z.string(),
  sources: z.array(z.string()),
  used_llm: z.boolean(),
});

export const InsightsSummarySchema = z.object({
  rows: z.number(),
  locations: z.number(),
  districts: z.number(),
  date_min: IsoDateSchema,
  date_max: IsoDateSchema,
  landslide_days: z.number(),
  prevalence_pct: z.number(),
  peak_month: z.string(),
  peak_month_share_pct: z.number(),
});

export const InsightsMonthlySchema = z.object({
  month: z.string(),
  mean_rain_per_site_mm: z.number(),
  heavy_rain_days: z.number(),
  mean_deep_sm_pct: z.number(),
  landslides: z.number(),
  share_pct: z.number(),
});

export const InsightsSiteSchema = z.object({
  location_id: z.number(),
  name: z.string(),
  district: z.string(),
  season_rain_mm: z.number(),
  max_1day_mm: z.number(),
  heavy_days: z.number(),
  mean_deep_sm_pct: z.number(),
  slope_deg: z.number(),
  landslide_days: z.number(),
});

export const InsightsRainClassSchema = z.object({
  imd_class: ImdClassSchema,
  days: z.number(),
  landslides: z.number(),
  rate_pct: z.number(),
});

export const InsightsThresholdCellSchema = z.object({
  sm_bin: z.string(),
  rain_bin: z.string(),
  days: z.number(),
  rate_pct: z.number().nullable(),
});

export const InsightsThresholdGridSchema = z.object({
  sm_bins: z.array(z.string()),
  rain_bins: z.array(z.string()),
  cells: z.array(InsightsThresholdCellSchema),
});

export const InsightsWindowSchema = z.object({
  window_days: z.number(),
  r: z.number(),
});

// Compile-time Type-Equality and Compatibility Assertions
// (If a schema drifts from types.ts, TypeScript compilation will fail here)
type AssertExtends<Sub, Super> = Sub extends Super ? true : never;

export const _checkRiskLevel: AssertExtends<z.infer<typeof RiskLevelSchema>, T.RiskLevel> = true;
export const _checkFsClass: AssertExtends<z.infer<typeof FsClassSchema>, T.FsClass> = true;
export const _checkNodeLevel: AssertExtends<z.infer<typeof NodeLevelSchema>, T.NodeLevel> = true;
export const _checkNodeStatus: AssertExtends<z.infer<typeof NodeStatusSchema>, T.NodeStatus> = true;
export const _checkRole: AssertExtends<z.infer<typeof RoleSchema>, T.Role> = true;
export const _checkPlanStatus: AssertExtends<z.infer<typeof PlanStatusSchema>, T.PlanStatus> = true;
export const _checkConfidence: AssertExtends<z.infer<typeof ConfidenceSchema>, T.Confidence> = true;
export const _checkFeatures: AssertExtends<z.infer<typeof FeaturesSchema>, T.Features> = true;
export const _checkLocationSummary: AssertExtends<z.infer<typeof LocationSummarySchema>, T.LocationSummary> = true;
export const _checkLocationRisk: AssertExtends<z.infer<typeof LocationRiskSchema>, T.LocationRisk> = true;
export const _checkObservation: AssertExtends<z.infer<typeof ObservationSchema>, T.Observation> = true;
export const _checkTimelinePoint: AssertExtends<z.infer<typeof TimelinePointSchema>, T.TimelinePoint> = true;
export const _checkSensorReading: AssertExtends<z.infer<typeof SensorReadingSchema>, T.SensorReading> = true;
export const _checkSensorNode: AssertExtends<z.infer<typeof SensorNodeSchema>, T.SensorNode> = true;
export const _checkDeviceCommand: AssertExtends<z.infer<typeof DeviceCommandSchema>, T.DeviceCommand> = true;
export const _checkAction: AssertExtends<z.infer<typeof ActionSchema>, T.Action> = true;
export const _checkAffectedLocation: AssertExtends<z.infer<typeof AffectedLocationSchema>, T.AffectedLocation> = true;
export const _checkAssumption: AssertExtends<z.infer<typeof AssumptionSchema>, T.Assumption> = true;
export const _checkAgentRun: AssertExtends<z.infer<typeof AgentRunSchema>, T.AgentRun> = true;
export const _checkPlanDiff: AssertExtends<z.infer<typeof PlanDiffSchema>, T.PlanDiff> = true;
export const _checkAlert: AssertExtends<z.infer<typeof AlertSchema>, T.Alert> = true;
export const _checkPlanSummary: AssertExtends<z.infer<typeof PlanSummarySchema>, T.PlanSummary> = true;
export const _checkPlan: AssertExtends<z.infer<typeof PlanSchema>, T.Plan> = true;
export const _checkIncident: AssertExtends<z.infer<typeof IncidentSchema>, T.Incident> = true;
export const _checkFieldReport: AssertExtends<z.infer<typeof FieldReportSchema>, T.FieldReport> = true;
export const _checkAuditEntry: AssertExtends<z.infer<typeof AuditEntrySchema>, T.AuditEntry> = true;
export const _checkModelMetrics: AssertExtends<z.infer<typeof ModelMetricsSchema>, T.ModelMetrics> = true;
export const _checkRiskOverview: AssertExtends<z.infer<typeof RiskOverviewSchema>, T.RiskOverview> = true;
export const _checkSimulateResponse: AssertExtends<z.infer<typeof SimulateResponseSchema>, T.SimulateResponse> = true;
export const _checkInsightsSummary: AssertExtends<z.infer<typeof InsightsSummarySchema>, T.InsightsSummary> = true;
export const _checkInsightsMonthly: AssertExtends<z.infer<typeof InsightsMonthlySchema>, T.InsightsMonthly> = true;
export const _checkInsightsSite: AssertExtends<z.infer<typeof InsightsSiteSchema>, T.InsightsSite> = true;
export const _checkInsightsRainClass: AssertExtends<z.infer<typeof InsightsRainClassSchema>, T.InsightsRainClass> = true;
export const _checkInsightsThresholdGrid: AssertExtends<z.infer<typeof InsightsThresholdGridSchema>, T.InsightsThresholdGrid> = true;
export const _checkInsightsWindow: AssertExtends<z.infer<typeof InsightsWindowSchema>, T.InsightsWindow> = true;
