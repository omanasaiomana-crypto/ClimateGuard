// ClimateGuard AI — TypeScript Types (Mirrors API & WebSocket Contract v1.0)

// 1. Shared Enums
export type RiskLevel = "Green" | "Yellow" | "Orange" | "Red";
export type FsClass = "Stable" | "Marginal" | "Failed";
export type NodeLevel = "Normal" | "Watch" | "Warning" | "Critical";
export type NodeStatus = "online" | "stale" | "offline";
export type Role = "Operator" | "Approver" | "Field Reporter";
export type PlanStatus =
  | "Draft"
  | "PendingApproval"
  | "ChangesRequested"
  | "Approved"
  | "Rejected"
  | "Dispatched"
  | "Superseded";
export type Decision = "Approve" | "RequestChanges" | "Reject";
export type AlertStatus = "Drafted" | "Approved" | "Dispatched" | "Acknowledged";
export type Language = "en" | "kn" | "hi";
export type ScheduledLanguage =
  | Language
  | "kok" // Konkani
  | "ml"  // Malayalam
  | "ta"  // Tamil
  | "te"  // Telugu
  | "mr"  // Marathi
  | "bn"  // Bengali
  | "gu"  // Gujarati
  | "or"  // Odia
  | "pa"  // Punjabi
  | "as"  // Assamese
  | "ur"  // Urdu
  | "sa"  // Sanskrit
  | "ne"  // Nepali
  | "ks"  // Kashmiri
  | "mai" // Maithili
  | "mni" // Manipuri (Meitei)
  | "brx" // Bodo
  | "sat" // Santali
  | "doi" // Dogri
  | "sd"; // Sindhi
export type CommandAction = "ALERT_HIGH" | "ALERT_CRITICAL" | "RESTORE";
export type EventType =
  | "escalate_rain"
  | "crack_report"
  | "sensor_anomaly"
  | "node_offline"
  | "restore";
export type ReportCategory = "crack" | "blockage" | "waterlogging" | "rockfall" | "other";
export type ImdClass =
  | "No rain"
  | "Very light"
  | "Light"
  | "Moderate"
  | "Heavy"
  | "Very heavy"
  | "Extremely heavy";

// 2. Shared Objects
export interface Confidence {
  value: number;
  penalties: { reason: string; delta: number }[];
}

export interface Features {
  rain_mm: number;
  rain_3d_mm: number;
  rain_5d_mm: number;
  rain_7d_mm: number;
  api_mm: number;
  wet_spell_days: number;
  heavy_rain: 0 | 1;
  humidity_pct: number;
  sm_deep_pct: number;
  slope_x_saturation: number;
}

export interface LocationSummary {
  id: number;
  name: string;
  district: string;
  lat: number;
  lon: number;
  elevation_m: number;
  slope_deg: number;
  population_5km: number;
  road_name: string | null;
  level: RiskLevel;
  risk_score: number;
  fs: number;
}

export interface LocationRisk {
  location_id: number;
  name: string;
  district: string;
  as_of: string;
  features: Features;
  fs: number;
  fs_class: FsClass;
  level: RiskLevel;
  p_ml: number;
  risk_score: number;
  confidence: Confidence;
  top_drivers: { feature: keyof Features; label: string; contribution: number }[];
  rule_fired: string;
  landslides_to_date: number;
}

export interface Observation {
  date: string;
  rain_mm: number;
  tmax_c: number;
  tmin_c: number;
  humidity_pct: number;
  sm_shallow_pct: number;
  sm_deep_pct: number;
  landslide: 0 | 1;
}

export interface TimelinePoint {
  date: string;
  rain_mm: number;
  rain_3d_mm: number;
  sm_shallow_pct: number;
  sm_deep_pct: number;
  fs: number;
  level: RiskLevel;
  landslide: 0 | 1;
}

export interface SensorReading {
  id: number;
  node_id: string;
  ts: string;
  rain_pct: number;
  soil_shallow_pct: number;
  soil_deep_pct: number;
  crack_mm: number;
  tilt_x: number;
  tilt_y: number;
  vibration: number;
  temp_c: number | null;
  humidity_pct: number | null;
  level: NodeLevel;
}

export interface SensorNode {
  node_id: string;
  location_id: number;
  location_name: string;
  status: NodeStatus;
  last_seen: string | null;
  level: NodeLevel | null;
  latest: SensorReading | null;
}

export interface DeviceCommand {
  id: number;
  command_id: string;
  node_id: string;
  action: CommandAction;
  plan_id: number;
  plan_version: number;
  signature: string;
  delivery: "published" | "queued";
  acked: boolean;
  created_at: string;
  acked_at: string | null;
}

export interface Action {
  id: string;
  priority: "P1" | "P2" | "P3";
  kind: "alert" | "road_closure" | "evacuation" | "siren" | "resource" | "monitor";
  description: string;
  location_id: number | null;
  owner: string;
  requires_approval: boolean;
}

export interface AffectedLocation {
  location_id: number;
  name: string;
  level: RiskLevel;
  risk_score: number;
  road_name: string | null;
  road_status: "Open" | "At risk" | "Closed (recommended)";
  shelter: string | null;
  hospital: string | null;
  teams: number;
}

export interface Assumption {
  key: string;
  value: string;
  source: string;
  valid: boolean;
}

export interface AgentRun {
  agent: string;
  label: string;
  uses_llm: boolean;
  status: "ran" | "reused" | "skipped";
  latency_ms: number;
  confidence: number;
  started_at: string;
}

export interface PlanDiff {
  risk_delta: number;
  confidence_delta: number;
  changed: { field: string; from: string; to: string }[];
  actions_added: Action[];
  actions_removed: Action[];
}

export interface Alert {
  id: number;
  plan_id: number;
  plan_version: number;
  location_id: number;
  location_name: string;
  level: RiskLevel;
  language: Language;
  text: string;
  reviewed: boolean;
  machine_translated: boolean;
  status: AlertStatus;
  created_at: string;
  commands: DeviceCommand[];
}

export interface PlanSummary {
  id: number;
  incident_id: number;
  version: number;
  status: PlanStatus;
  risk_score: number;
  level: RiskLevel;
  created_at: string;
  actions_needing_approval: number;
}

export interface Plan extends PlanSummary {
  confidence: Confidence;
  summary: {
    situation: string;
    intent: string;
    narrative: string;
    narrative_source: "llm" | "template";
    actions: Action[];
    affected: AffectedLocation[];
    population_exposed: number;
  };
  diff: PlanDiff | null;
  assumptions: Assumption[];
  agent_runs: AgentRun[];
  alerts: Alert[];
}

export interface Incident {
  id: number;
  title: string;
  as_of: string;
  location_ids: number[];
  status: "Open" | "Closed";
  created_at: string;
  latest_plan_id: number | null;
  latest_version: number | null;
}

export interface FieldReport {
  id: number;
  client_uuid: string;
  lat: number;
  lon: number;
  location_id: number | null;
  location_name: string | null;
  category: ReportCategory;
  description_safe: string;
  quarantined: boolean;
  quarantine_reasons: string[];
  has_photo: boolean;
  verified: boolean;
  created_at: string;
}

export interface AuditEntry {
  seq: number;
  ts: string;
  actor_role: Role | "system";
  event: string;
  payload: Record<string, unknown>;
  prev_hash: string;
  hash: string;
}

export interface ModelMetrics {
  trained_at: string;
  n_train: number;
  n_test: number;
  positives_train: number;
  positives_test: number;
  pr_auc: number;
  roc_auc: number;
  precision_at_05: number;
  recall_at_05: number;
  features: string[];
  coefficients: Record<string, number>;
  note: string;
}

// 3. API Request / Response Wrappers
export interface HealthResponse {
  status: string;
  service: string;
}

export interface MetaResponse {
  as_of: string;
  date_min: string;
  date_max: string;
  locations: number;
  observations: number;
  landslide_days: number;
  mqtt_enabled: boolean;
  mqtt_connected: boolean;
  llm_enabled: boolean;
  model: ModelMetrics | null;
}

export interface RiskOverviewKpis {
  locations: number;
  red: number;
  orange: number;
  yellow: number;
  green: number;
  max_risk_score: number;
  max_risk_location: string;
  landslide_days_to_date: number;
}

export interface RiskOverview {
  as_of: string;
  kpis: RiskOverviewKpis;
  locations: LocationRisk[];
}

export interface RiskTimelinePoint {
  date: string;
  mean_rain_mm: number;
  n_orange: number;
  n_red: number;
  landslides: number;
}

export interface SimulateRequest {
  slope_deg: number;
  sm_deep_pct: number;
  rain_3d_mm: number;
  c?: number;
  c_root?: number;
  phi_deg?: number;
  z?: number;
  humidity_pct?: number;
}

export interface SimulateResponse {
  fs: number;
  fs_class: FsClass;
  level: RiskLevel;
  p_ml: number;
  risk_score: number;
  explanation: string;
  assumptions: string[];
}

export interface TelemetryIn {
  node_id: string;
  ts?: string;
  rain_pct: number;
  soil_shallow_pct: number;
  soil_deep_pct: number;
  crack_mm: number;
  tilt_x: number;
  tilt_y: number;
  vibration: number;
  temp_c: number | null;
  humidity_pct: number | null;
  level: NodeLevel;
}

export interface IngestResponse {
  stored: boolean;
  reading_id: number;
  level_changed: boolean;
}

export interface AckRequest {
  command_id: string;
  status: "ok";
}

export interface AckResponse {
  acked: boolean;
}

export interface CreateIncidentRequest {
  title: string;
  as_of?: string;
  location_ids?: number[];
}

export interface CreateIncidentResponse {
  incident: Incident;
  plan: Plan;
}

export interface InjectEventRequest {
  type: EventType;
  location_id?: number;
  value?: number;
}

export interface PlanDecisionRequest {
  decision: Decision;
  notes: string;
}

export interface PlanDecisionResponse {
  plan: Plan;
  dispatched: { alerts: number; commands: number } | null;
}

export interface RestoreResponse {
  commands: number;
}

export interface UpdateAlertRequest {
  text?: string;
  reviewed?: boolean;
}

export interface VerifyReportResponse {
  report: FieldReport;
  plan_id: number | null;
}

export interface AuditVerifyResponse {
  valid: boolean;
  checked: number;
  first_bad_seq: number | null;
}

export interface AskRequest {
  question: string;
  incident_id?: number;
}

export interface AskResponse {
  answer: string;
  sources: string[];
  used_llm: boolean;
}

export interface InsightsSummary {
  rows: number;
  locations: number;
  districts: number;
  date_min: string;
  date_max: string;
  landslide_days: number;
  prevalence_pct: number;
  peak_month: string;
  peak_month_share_pct: number;
}

export interface InsightsMonthly {
  month: string;
  mean_rain_per_site_mm: number;
  heavy_rain_days: number;
  mean_deep_sm_pct: number;
  landslides: number;
  share_pct: number;
}

export interface InsightsSite {
  location_id: number;
  name: string;
  district: string;
  season_rain_mm: number;
  max_1day_mm: number;
  heavy_days: number;
  mean_deep_sm_pct: number;
  slope_deg: number;
  landslide_days: number;
}

export interface InsightsRainClass {
  imd_class: ImdClass;
  days: number;
  landslides: number;
  rate_pct: number;
}

export interface InsightsThresholdCell {
  sm_bin: string;
  rain_bin: string;
  days: number;
  rate_pct: number | null;
}

export interface InsightsThresholdGrid {
  sm_bins: string[];
  rain_bins: string[];
  cells: InsightsThresholdCell[];
}

export interface InsightsWindow {
  window_days: number;
  r: number;
}

// 4. WebSocket Messages (/ws/live)
export type WsMessage =
  | { type: "telemetry"; data: { reading: SensorReading } }
  | { type: "node_status"; data: { node_id: string; status: NodeStatus; level: NodeLevel | null } }
  | { type: "plan"; data: { incident_id: number; plan_id: number; version: number; status: PlanStatus; reason: string } }
  | { type: "alert"; data: { event: "dispatched" | "acked"; alert_id?: number; command_id?: string; node_id?: string } }
  | { type: "field_report"; data: { event: "received" | "verified"; report_id: number } }
  | { type: "audit"; data: { seq: number; event: string } }
  | { type: "pong"; data: Record<string, never> };
