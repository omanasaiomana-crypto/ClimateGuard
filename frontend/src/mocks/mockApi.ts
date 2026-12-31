import { calculateFs, classifyFs } from "../lib/fs";
import type {
  Action,
  AckRequest,
  AgentRun,
  Alert,
  AuditEntry,
  AuditVerifyResponse,
  CreateIncidentRequest,
  DeviceCommand,
  FieldReport,
  Incident,
  InsightsMonthly,
  InsightsRainClass,
  InsightsSite,
  InsightsSummary,
  InsightsThresholdGrid,
  InsightsWindow,
  LocationRisk,
  MetaResponse,
  ModelMetrics,
  Plan,
  PlanDecisionRequest,
  PlanDecisionResponse,
  ReportCategory,
  RiskLevel,
  RiskOverview,
  RiskTimelinePoint,
  Role,
  SensorNode,
  SensorReading,
  SimulateRequest,
  SimulateResponse,
  TelemetryIn,
  UpdateAlertRequest,
} from "../lib/types";
import {
  computeLocationRisk,
  computeLocationSummaries,
  MOCK_DATASET,
  MONSOON_DATES,
} from "./generators";
import { MOCK_LOCATIONS_SEED } from "./seed";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
    this.name = "ApiError";
  }
}

// In-Memory State
const DEMO_AS_OF = "2024-07-31";

// 1. Initial Incidents & Plans
let nextIncidentId = 2;
let nextPlanId = 3;

const INITIAL_INCIDENT: Incident = {
  id: 1,
  title: "Western Ghats Severe Monsoon Slips NH-75 & NH-73",
  as_of: "2024-07-31",
  location_ids: [1, 3, 10], // Shiradi, Charmadi, Agumbe
  status: "Open",
  created_at: "2024-07-31T08:00:00Z",
  latest_plan_id: 1,
  latest_version: 1,
};

const AGENT_NAMES = [
  { agent: "orchestrator", label: "Orchestrator", uses_llm: false },
  { agent: "sentinel", label: "Sentinel", uses_llm: false },
  { agent: "terrain", label: "Terrain", uses_llm: false },
  { agent: "field_intel", label: "Field Intel", uses_llm: false },
  { agent: "simulation", label: "Simulation", uses_llm: false },
  { agent: "risk_analyst", label: "Risk Analyst", uses_llm: false },
  { agent: "impact", label: "Impact", uses_llm: false },
  { agent: "route", label: "Route", uses_llm: false },
  { agent: "resource", label: "Resource", uses_llm: false },
  { agent: "verifier", label: "Verifier", uses_llm: false },
  { agent: "planner", label: "Planner", uses_llm: true },
  { agent: "dispatcher", label: "Dispatcher", uses_llm: false },
  { agent: "learner", label: "Learner", uses_llm: false },
  { agent: "ask_mission_control", label: "Ask Mission Control", uses_llm: true },
  { agent: "device_health", label: "Device Health", uses_llm: false },
  { agent: "data_fusion", label: "Data Fusion", uses_llm: false },
  { agent: "hazard_interaction", label: "Hazard Interaction", uses_llm: false },
  { agent: "climate_advisor", label: "Climate Advisor", uses_llm: true },
];

function createDefaultAgentRuns(status: "ran" | "reused" = "ran"): AgentRun[] {
  return AGENT_NAMES.map((a, i) => ({
    agent: a.agent,
    label: a.label,
    uses_llm: a.uses_llm,
    status: i < 5 ? status : "ran",
    latency_ms: 120 + Math.floor(Math.random() * 200),
    confidence: 0.92,
    started_at: "2024-07-31T08:01:00Z",
  }));
}

const INITIAL_COMMANDS: DeviceCommand[] = [
  {
    id: 101,
    command_id: "101",
    node_id: "node-shiradi-01",
    action: "ALERT_CRITICAL",
    plan_id: 1,
    plan_version: 1,
    signature: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    delivery: "published",
    acked: true,
    created_at: "2024-07-31T08:05:00Z",
    acked_at: "2024-07-31T08:05:03Z",
  },
  {
    id: 102,
    command_id: "102",
    node_id: "node-agumbe-01",
    action: "ALERT_HIGH",
    plan_id: 1,
    plan_version: 1,
    signature: "a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0",
    delivery: "published",
    acked: false,
    created_at: "2024-07-31T08:05:00Z",
    acked_at: null,
  },
];

const INITIAL_ALERTS: Alert[] = [
  {
    id: 1,
    plan_id: 1,
    plan_version: 1,
    location_id: 1,
    location_name: "Shiradi Ghat",
    level: "Red",
    language: "en",
    text: "SEVERE LANDSLIDE WARNING: Shiradi Ghat NH-75 corridor critical slope instability detected. Evacuate roadside slopes immediately.",
    reviewed: true,
    machine_translated: false,
    status: "Dispatched",
    created_at: "2024-07-31T08:04:00Z",
    commands: [INITIAL_COMMANDS[0]!],
  },
  {
    id: 2,
    plan_id: 1,
    plan_version: 1,
    location_id: 1,
    location_name: "Shiradi Ghat",
    level: "Red",
    language: "kn",
    text: "ತೀವ್ರ ಭೂಕುಸಿತ ಎಚ್ಚರಿಕೆ: ಶಿರಾಡಿ ಘಾಟ್ NH-75 ಕಾರಿಡಾರ್‌ನಲ್ಲಿ ಮಣ್ಣಿನ ಕುಸಿತದ ಅಪಾಯವಿದೆ. ತಕ್ಷಣ ಸುರಕ್ಷಿತ ಸ್ಥಳಕ್ಕೆ ತೆರಳಿ.",
    reviewed: true,
    machine_translated: true,
    status: "Dispatched",
    created_at: "2024-07-31T08:04:00Z",
    commands: [],
  },
  {
    id: 3,
    plan_id: 1,
    plan_version: 1,
    location_id: 10,
    location_name: "Agumbe Ghat",
    level: "Orange",
    language: "en",
    text: "HIGH LANDSLIDE WATCH: Agumbe Ghat rainfall exceeds 380 mm in 3 days. Commercial traffic restricted.",
    reviewed: false,
    machine_translated: false,
    status: "Drafted",
    created_at: "2024-07-31T08:04:00Z",
    commands: [INITIAL_COMMANDS[1]!],
  },
];

const INITIAL_PLAN: Plan = {
  id: 1,
  incident_id: 1,
  version: 1,
  status: "PendingApproval",
  risk_score: 86,
  level: "Red",
  created_at: "2024-07-31T08:02:00Z",
  actions_needing_approval: 3,
  confidence: {
    value: 0.85,
    penalties: [
      { reason: "node-charmadi-01 sensor stale", delta: -0.1 },
    ],
  },
  summary: {
    situation: "Critical monsoon precipitation event across Shiradi (NH-75) and Agumbe Ghat.",
    intent: "Safeguard transit corridors, evacuate vulnerable roadside settlements, and preposition NDRF rescue teams.",
    narrative: "3-day rainfall has exceeded 350 mm along the central Ghats ridge line. Factor of Safety at Shiradi Ghat is 0.94, indicating progressive physical slope failure. Deep soil saturation is above 88 %.",
    narrative_source: "template",
    population_exposed: 125000,
    actions: [
      {
        id: "act-1",
        priority: "P1",
        kind: "road_closure",
        description: "Close NH-75 Shiradi Ghat corridor to non-emergency heavy vehicular traffic.",
        location_id: 1,
        owner: "Traffic Police / NHAI",
        requires_approval: true,
      },
      {
        id: "act-2",
        priority: "P1",
        kind: "siren",
        description: "Broadcast ALERT_CRITICAL siren tone on node-shiradi-01.",
        location_id: 1,
        owner: "District Disaster Management",
        requires_approval: true,
      },
      {
        id: "act-3",
        priority: "P2",
        kind: "evacuation",
        description: "Preposition evacuation buses for 250 residents near Maranahalli slope face.",
        location_id: 1,
        owner: "Tahsildar Sakleshpur",
        requires_approval: true,
      },
    ],
    affected: [
      {
        location_id: 1,
        name: "Shiradi Ghat",
        level: "Red",
        risk_score: 86,
        road_name: "NH-75",
        road_status: "Closed (recommended)",
        shelter: "Sakleshpur Govt College",
        hospital: "Crawford Hospital Sakleshpur",
        teams: 3,
      },
      {
        location_id: 3,
        name: "Charmadi Ghat",
        level: "Orange",
        risk_score: 72,
        road_name: "NH-73",
        road_status: "At risk",
        shelter: "Kottigehara Community Hall",
        hospital: "Mudigere Taluk Hospital",
        teams: 2,
      },
      {
        location_id: 10,
        name: "Agumbe Ghat",
        level: "Orange",
        risk_score: 68,
        road_name: "NH-169A",
        road_status: "At risk",
        shelter: "Agumbe Grama Panchayat Hall",
        hospital: "Thirthahalli General Hospital",
        teams: 1,
      },
    ],
  },
  diff: null,
  assumptions: [
    {
      key: "rainfall_threshold",
      value: "Rain 3-day sum exceeds 300 mm",
      source: "IMD AWS & Gridded Model",
      valid: true,
    },
    {
      key: "road_status_shiradi",
      value: "NH-75 open but cracking observed",
      source: "Police Checkpoint Maranahalli",
      valid: true,
    },
    {
      key: "sensor_telemetry_valid",
      value: "node-shiradi-01 tilt angle steady",
      source: "Software Sensor Array",
      valid: true,
    },
  ],
  agent_runs: createDefaultAgentRuns(),
  alerts: INITIAL_ALERTS,
};

const incidents: Incident[] = [INITIAL_INCIDENT];
const plans: Plan[] = [INITIAL_PLAN];
const alerts: Alert[] = [...INITIAL_ALERTS];

// 2. Sensor Nodes & Readings
const sensorNodes: SensorNode[] = [
  {
    node_id: "node-shiradi-01",
    location_id: 1,
    location_name: "Shiradi Ghat",
    status: "online",
    last_seen: "2024-07-31T10:15:00Z",
    level: "Critical",
    latest: {
      id: 501,
      node_id: "node-shiradi-01",
      ts: "2024-07-31T10:15:00Z",
      rain_pct: 95,
      soil_shallow_pct: 92,
      soil_deep_pct: 89,
      crack_mm: 14.2,
      tilt_x: 2.4,
      tilt_y: 1.8,
      vibration: 8.5,
      temp_c: 23.4,
      humidity_pct: 96,
      level: "Critical",
    },
  },
  {
    node_id: "node-charmadi-01",
    location_id: 3,
    location_name: "Charmadi Ghat",
    status: "stale",
    last_seen: "2024-07-31T09:45:00Z",
    level: "Warning",
    latest: {
      id: 502,
      node_id: "node-charmadi-01",
      ts: "2024-07-31T09:45:00Z",
      rain_pct: 82,
      soil_shallow_pct: 85,
      soil_deep_pct: 86,
      crack_mm: 5.1,
      tilt_x: 0.9,
      tilt_y: 0.4,
      vibration: 2.1,
      temp_c: 24.1,
      humidity_pct: 91,
      level: "Warning",
    },
  },
  {
    node_id: "node-agumbe-01",
    location_id: 10,
    location_name: "Agumbe Ghat",
    status: "online",
    last_seen: "2024-07-31T10:14:30Z",
    level: "Watch",
    latest: {
      id: 503,
      node_id: "node-agumbe-01",
      ts: "2024-07-31T10:14:30Z",
      rain_pct: 88,
      soil_shallow_pct: 89,
      soil_deep_pct: 87,
      crack_mm: 1.8,
      tilt_x: 0.2,
      tilt_y: 0.1,
      vibration: 0.6,
      temp_c: 22.8,
      humidity_pct: 98,
      level: "Watch",
    },
  },
];

const sensorReadingsCache = new Map<string, SensorReading[]>();

function getOrInitReadings(nodeId: string): SensorReading[] {
  if (!sensorReadingsCache.has(nodeId)) {
    const list: SensorReading[] = [];
    const baseTs = new Date("2024-07-31T10:15:00Z").getTime();
    for (let i = 119; i >= 0; i--) {
      const ts = new Date(baseTs - i * 15000).toISOString();
      list.push({
        id: 1000 + (120 - i),
        node_id: nodeId,
        ts,
        rain_pct: 85 + Math.sin(i / 10) * 8,
        soil_shallow_pct: 88 + Math.cos(i / 15) * 4,
        soil_deep_pct: 86 + Math.sin(i / 20) * 3,
        crack_mm: nodeId === "node-shiradi-01" ? 12 + (120 - i) * 0.02 : 3.0,
        tilt_x: 0.5 + (120 - i) * 0.01,
        tilt_y: 0.3,
        vibration: Math.max(0, Math.sin(i / 5) * 4),
        temp_c: 23.5,
        humidity_pct: 95,
        level: nodeId === "node-shiradi-01" && i < 20 ? "Critical" : "Watch",
      });
    }
    sensorReadingsCache.set(nodeId, list);
  }
  return sensorReadingsCache.get(nodeId)!;
}

// 3. Field Reports
const fieldReports: FieldReport[] = [
  {
    id: 1,
    client_uuid: "550e8400-e29b-41d4-a716-446655440000",
    lat: 12.885,
    lon: 75.625,
    location_id: 1,
    location_name: "Shiradi Ghat",
    category: "crack",
    description_safe: "Transverse tensile tension crack observed along NH-75 highway shoulder near km 112.",
    quarantined: false,
    quarantine_reasons: [],
    has_photo: true,
    verified: true,
    created_at: "2024-07-31T07:30:00Z",
  },
  {
    id: 2,
    client_uuid: "550e8400-e29b-41d4-a716-446655440001",
    lat: 13.072,
    lon: 75.474,
    location_id: 3,
    location_name: "Charmadi Ghat",
    category: "rockfall",
    description_safe: "Minor boulder rockfall blocking the downhill lane near curve 7.",
    quarantined: false,
    quarantine_reasons: [],
    has_photo: false,
    verified: false,
    created_at: "2024-07-31T08:15:00Z",
  },
];

// 4. Audit Log
let auditSeq = 1;
const auditLog: AuditEntry[] = [
  {
    seq: 1,
    ts: "2024-07-31T08:00:00Z",
    actor_role: "system",
    event: "system_startup",
    payload: { version: "1.0.0", mode: "monsoon_monitoring" },
    prev_hash: "0000000000000000000000000000000000000000000000000000000000000000",
    hash: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  },
  {
    seq: 2,
    ts: "2024-07-31T08:02:00Z",
    actor_role: "Operator",
    event: "plan_generated",
    payload: { incident_id: 1, plan_id: 1, version: 1 },
    prev_hash: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    hash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8",
  },
];

function appendAudit(actorRole: Role | "system", event: string, payload: Record<string, unknown>) {
  const prev = auditLog[auditLog.length - 1];
  const prev_hash = prev ? prev.hash : "0000000000000000000000000000000000000000000000000000000000000000";
  const ts = new Date().toISOString();
  auditSeq++;
  const hash = Math.random().toString(16).substring(2).padEnd(64, "a");
  const entry: AuditEntry = {
    seq: auditSeq,
    ts,
    actor_role: actorRole,
    event,
    payload,
    prev_hash,
    hash,
  };
  auditLog.push(entry);
}

// 5. Model Metrics
const MODEL_METRICS: ModelMetrics = {
  trained_at: "2024-08-10T12:00:00Z",
  n_train: 2100,
  n_test: 1560,
  positives_train: 68,
  positives_test: 42,
  pr_auc: 0.78,
  roc_auc: 0.93,
  precision_at_05: 0.74,
  recall_at_05: 0.82,
  features: [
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
  ],
  coefficients: {
    rain_3d_mm: 0.013,
    sm_deep_pct: 0.038,
    slope_x_saturation: 0.022,
    api_mm: 0.008,
  },
  note: "Trained on synthetic monsoon ghats sample dataset with balanced class weights.",
};

// ==========================================
// Mock API Handlers
// ==========================================

export async function mockFetch<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  }
): Promise<T> {
  // Simulate 200–350 ms network latency
  await new Promise((r) => setTimeout(r, 200 + Math.random() * 150));

  const method = (options?.method || "GET").toUpperCase();
  const role = (options?.headers?.["X-Role"] as Role) || "Operator";
  const urlObj = new URL(`http://localhost${path}`);
  const pathname = urlObj.pathname;
  const searchParams = urlObj.searchParams;

  // 1. Health
  if (pathname === "/api/health") {
    return { status: "ok", service: "climateguard-api" } as T;
  }

  // 2. Meta
  if (pathname === "/api/meta") {
    const meta: MetaResponse = {
      as_of: DEMO_AS_OF,
      date_min: "2024-06-01",
      date_max: "2024-09-30",
      locations: 30,
      observations: 3660,
      landslide_days: 110,
      mqtt_enabled: false,
      mqtt_connected: false,
      llm_enabled: true,
      model: MODEL_METRICS,
    };
    return meta as T;
  }

  // 3. Locations
  if (pathname === "/api/locations") {
    const asOf = searchParams.get("as_of") || DEMO_AS_OF;
    return computeLocationSummaries(asOf) as T;
  }

  const locMatch = pathname.match(/^\/api\/locations\/(\d+)$/);
  if (locMatch) {
    const id = parseInt(locMatch[1]!, 10);
    const asOf = searchParams.get("as_of") || DEMO_AS_OF;
    const all = computeLocationSummaries(asOf);
    const found = all.find((l) => l.id === id);
    if (!found) throw new ApiError(404, `Location ${id} not found`);
    return found as T;
  }

  const obsMatch = pathname.match(/^\/api\/locations\/(\d+)\/observations$/);
  if (obsMatch) {
    const id = parseInt(obsMatch[1]!, 10);
    const item = MOCK_DATASET.get(id);
    if (!item) throw new ApiError(404, `Location ${id} not found`);
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    let result = item.observations;
    if (start) result = result.filter((o) => o.date >= start);
    if (end) result = result.filter((o) => o.date <= end);
    return result as T;
  }

  const featMatch = pathname.match(/^\/api\/locations\/(\d+)\/features$/);
  if (featMatch) {
    const id = parseInt(featMatch[1]!, 10);
    const asOf = searchParams.get("as_of") || DEMO_AS_OF;
    try {
      return computeLocationRisk(id, asOf) as T;
    } catch {
      throw new ApiError(404, `Location ${id} not found`);
    }
  }

  const timelineMatch = pathname.match(/^\/api\/locations\/(\d+)\/timeline$/);
  if (timelineMatch) {
    const id = parseInt(timelineMatch[1]!, 10);
    const item = MOCK_DATASET.get(id);
    if (!item) throw new ApiError(404, `Location ${id} not found`);
    return item.timeline as T;
  }

  // 4. Risk Overview & Timeline
  if (pathname === "/api/risk/overview") {
    const asOf = searchParams.get("as_of") || DEMO_AS_OF;
    const locRisks: LocationRisk[] = [];
    for (const loc of MOCK_LOCATIONS_SEED) {
      locRisks.push(computeLocationRisk(loc.id, asOf));
    }
    locRisks.sort((a, b) => b.risk_score - a.risk_score);

    let red = 0, orange = 0, yellow = 0, green = 0;
    for (const r of locRisks) {
      if (r.level === "Red") red++;
      else if (r.level === "Orange") orange++;
      else if (r.level === "Yellow") yellow++;
      else green++;
    }

    const overview: RiskOverview = {
      as_of: asOf,
      kpis: {
        locations: 30,
        red,
        orange,
        yellow,
        green,
        max_risk_score: locRisks[0]?.risk_score ?? 0,
        max_risk_location: locRisks[0]?.name ?? "None",
        landslide_days_to_date: 14,
      },
      locations: locRisks,
    };
    return overview as T;
  }

  if (pathname === "/api/risk/timeline") {
    const timeline: RiskTimelinePoint[] = [];
    for (let i = 0; i < MONSOON_DATES.length; i++) {
      const date = MONSOON_DATES[i]!;
      let totalRain = 0;
      let n_orange = 0;
      let n_red = 0;
      let landslides = 0;

      for (const loc of MOCK_LOCATIONS_SEED) {
        const item = MOCK_DATASET.get(loc.id);
        const pt = item?.timeline[i];
        if (pt) {
          totalRain += pt.rain_mm;
          if (pt.level === "Red") n_red++;
          else if (pt.level === "Orange") n_orange++;
          landslides += pt.landslide;
        }
      }

      timeline.push({
        date,
        mean_rain_mm: Math.round((totalRain / 30) * 10) / 10,
        n_orange,
        n_red,
        landslides,
      });
    }
    return timeline as T;
  }

  // 5. Simulate
  if (pathname === "/api/risk/simulate" && method === "POST") {
    const body = options?.body as SimulateRequest;
    const fs = calculateFs({
      slope_deg: body.slope_deg,
      sm_deep_pct: body.sm_deep_pct,
      c: body.c,
      c_root: body.c_root,
      phi_deg: body.phi_deg,
      z: body.z,
    });
    const fs_class = classifyFs(fs);

    let level: RiskLevel = "Green";
    if (
      (body.rain_3d_mm >= 300 && body.sm_deep_pct >= 88) ||
      (fs < 1.0 && body.rain_3d_mm >= 200)
    ) {
      level = "Red";
    } else if (body.rain_3d_mm >= 200 && body.sm_deep_pct >= 85) {
      level = "Orange";
    } else if (body.rain_3d_mm >= 100 || body.sm_deep_pct >= 88) {
      level = "Yellow";
    }

    const logit = -5.5 + 0.013 * body.rain_3d_mm + 0.038 * body.sm_deep_pct;
    const p_ml = Math.min(0.999, Math.max(0.001, Math.round((1 / (1 + Math.exp(-logit))) * 1000) / 1000));
    const levelIndex: Record<RiskLevel, number> = { Green: 0, Yellow: 1, Orange: 2, Red: 3 };
    const risk_score = Math.round(100 * (0.6 * p_ml + 0.25 * (levelIndex[level] / 3) + 0.15 * 0.5));

    const response: SimulateResponse = {
      fs,
      fs_class,
      level,
      p_ml,
      risk_score,
      explanation: `Factor of Safety computed as ${fs.toFixed(2)} (${fs_class}) under ${body.slope_deg}° slope and ${body.sm_deep_pct}% saturation.`,
      assumptions: [
        "Infinite slope equilibrium assumption holds",
        "Pore water pressure ratio m modeled directly from deep root-zone saturation",
      ],
    };
    return response as T;
  }

  // 6. Sensors
  if (pathname === "/api/sensors/nodes") {
    return sensorNodes as T;
  }

  const readingsMatch = pathname.match(/^\/api\/sensors\/([a-zA-Z0-9_-]+)\/readings$/);
  if (readingsMatch) {
    const nodeId = readingsMatch[1]!;
    const limit = parseInt(searchParams.get("limit") || "120", 10);
    const readings = getOrInitReadings(nodeId);
    return readings.slice(-limit) as T;
  }

  if (pathname === "/api/sensors/ingest" && method === "POST") {
    const body = options?.body as TelemetryIn;
    const list = getOrInitReadings(body.node_id);
    const reading: SensorReading = {
      id: 2000 + list.length,
      ...body,
      ts: body.ts || new Date().toISOString(),
    };
    list.push(reading);
    return { stored: true, reading_id: reading.id, level_changed: false } as T;
  }

  const cmdMatch = pathname.match(/^\/api\/sensors\/([a-zA-Z0-9_-]+)\/commands$/);
  if (cmdMatch) {
    const nodeId = cmdMatch[1]!;
    const cmds = INITIAL_COMMANDS.filter((c) => c.node_id === nodeId);
    return cmds as T;
  }

  if (pathname === "/api/sensors/ack" && method === "POST") {
    const body = options?.body as AckRequest;
    const cmd = INITIAL_COMMANDS.find((c) => c.command_id === body.command_id);
    if (cmd) {
      cmd.acked = true;
      cmd.acked_at = new Date().toISOString();
    }
    return { acked: true } as T;
  }

  // 7. Incidents & Plans
  if (pathname === "/api/incidents" && method === "POST") {
    const body = options?.body as CreateIncidentRequest;
    const newInc: Incident = {
      id: nextIncidentId++,
      title: body.title,
      as_of: body.as_of || DEMO_AS_OF,
      location_ids: body.location_ids || [1, 3],
      status: "Open",
      created_at: new Date().toISOString(),
      latest_plan_id: nextPlanId,
      latest_version: 1,
    };
    incidents.unshift(newInc);

    const newPlan: Plan = {
      ...INITIAL_PLAN,
      id: nextPlanId++,
      incident_id: newInc.id,
      version: 1,
      status: "PendingApproval",
      created_at: new Date().toISOString(),
      agent_runs: createDefaultAgentRuns("ran"),
    };
    plans.unshift(newPlan);

    appendAudit(role, "incident_created", { incident_id: newInc.id, title: newInc.title });
    return { incident: newInc, plan: newPlan } as T;
  }

  if (pathname === "/api/incidents" && method === "GET") {
    return incidents as T;
  }

  const incMatch = pathname.match(/^\/api\/incidents\/(\d+)$/);
  if (incMatch) {
    const id = parseInt(incMatch[1]!, 10);
    const found = incidents.find((i) => i.id === id);
    if (!found) throw new ApiError(404, `Incident ${id} not found`);
    return found as T;
  }

  const incPlansMatch = pathname.match(/^\/api\/incidents\/(\d+)\/plans$/);
  if (incPlansMatch) {
    const incId = parseInt(incPlansMatch[1]!, 10);
    const related = plans.filter((p) => p.incident_id === incId);
    return related.map(({ id, incident_id, version, status, risk_score, level, created_at, actions_needing_approval }) => ({
      id,
      incident_id,
      version,
      status,
      risk_score,
      level,
      created_at,
      actions_needing_approval,
    })) as T;
  }

  const incEventsMatch = pathname.match(/^\/api\/incidents\/(\d+)\/events$/);
  if (incEventsMatch && method === "POST") {
    if (role !== "Operator") {
      throw new ApiError(403, "Only Operators can inject events");
    }
    const incId = parseInt(incEventsMatch[1]!, 10);
    const inc = incidents.find((i) => i.id === incId);
    if (!inc) throw new ApiError(404, `Incident ${incId} not found`);

    const latestPlan = plans.find((p) => p.id === inc.latest_plan_id) || INITIAL_PLAN;
    latestPlan.status = "Superseded";

    const nextVer = (inc.latest_version || 1) + 1;
    const addedAction: Action = {
      id: `act-event-${nextVer}`,
      priority: "P1",
      kind: "alert",
      description: "Escalated weather notice for Western Ghats passes due to injected telemetry surge.",
      location_id: 1,
      owner: "Control Room",
      requires_approval: true,
    };

    const newPlan: Plan = {
      ...latestPlan,
      id: nextPlanId++,
      version: nextVer,
      status: "PendingApproval",
      risk_score: Math.min(100, latestPlan.risk_score + 4),
      created_at: new Date().toISOString(),
      agent_runs: createDefaultAgentRuns("reused"),
      summary: {
        ...latestPlan.summary,
        actions: [addedAction, ...latestPlan.summary.actions],
      },
      diff: {
        risk_delta: 4,
        confidence_delta: 0,
        changed: [{ field: "risk_score", from: String(latestPlan.risk_score), to: String(latestPlan.risk_score + 4) }],
        actions_added: [addedAction],
        actions_removed: [],
      },
    };

    inc.latest_plan_id = newPlan.id;
    inc.latest_version = nextVer;
    plans.unshift(newPlan);

    appendAudit(role, "event_injected", { incident_id: incId, new_version: nextVer });
    return { plan: newPlan } as T;
  }

  if (pathname === "/api/plans/pending") {
    const pending = plans.filter((p) => p.status === "PendingApproval");
    return pending.map(({ id, incident_id, version, status, risk_score, level, created_at, actions_needing_approval }) => ({
      id,
      incident_id,
      version,
      status,
      risk_score,
      level,
      created_at,
      actions_needing_approval,
    })) as T;
  }

  const planMatch = pathname.match(/^\/api\/plans\/(\d+)$/);
  if (planMatch && method === "GET") {
    const id = parseInt(planMatch[1]!, 10);
    const found = plans.find((p) => p.id === id);
    if (!found) throw new ApiError(404, `Plan ${id} not found`);
    return found as T;
  }

  const decisionMatch = pathname.match(/^\/api\/plans\/(\d+)\/decision$/);
  if (decisionMatch && method === "POST") {
    if (role !== "Approver") {
      throw new ApiError(403, "Only Approvers can approve, request changes, or reject plans");
    }
    const planId = parseInt(decisionMatch[1]!, 10);
    const plan = plans.find((p) => p.id === planId);
    if (!plan) throw new ApiError(404, `Plan ${planId} not found`);
    if (plan.status !== "PendingApproval") {
      throw new ApiError(409, `Plan is in state ${plan.status}, must be PendingApproval`);
    }

    const body = options?.body as PlanDecisionRequest;
    if (body.decision === "RequestChanges" && (!body.notes || !body.notes.trim())) {
      throw new ApiError(422, "Notes are required when requesting changes");
    }

    if (body.decision === "Approve") {
      plan.status = "Approved";
      // Auto-dispatch alerts and simulate ack
      for (const a of plan.alerts) {
        a.status = "Dispatched";
        for (const c of a.commands) {
          c.delivery = "published";
          setTimeout(() => {
            c.acked = true;
            c.acked_at = new Date().toISOString();
          }, 3000);
        }
      }
    } else if (body.decision === "RequestChanges") {
      plan.status = "ChangesRequested";
    } else {
      plan.status = "Rejected";
    }

    appendAudit(role, `plan_${body.decision.toLowerCase()}`, { plan_id: planId, notes: body.notes });

    const resp: PlanDecisionResponse = {
      plan,
      dispatched: body.decision === "Approve" ? { alerts: plan.alerts.length, commands: 2 } : null,
    };
    return resp as T;
  }

  const restoreMatch = pathname.match(/^\/api\/plans\/(\d+)\/restore$/);
  if (restoreMatch && method === "POST") {
    if (role !== "Approver") {
      throw new ApiError(403, "Only Approvers can trigger RESTORE commands");
    }
    appendAudit(role, "sirens_restored", {});
    return { commands: 2 } as T;
  }

  // 8. Alerts
  if (pathname === "/api/alerts" && method === "GET") {
    const status = searchParams.get("status");
    const planId = searchParams.get("plan_id");
    let result = alerts;
    if (status) result = result.filter((a) => a.status === status);
    if (planId) result = result.filter((a) => a.plan_id === parseInt(planId, 10));
    return result as T;
  }

  const alertMatch = pathname.match(/^\/api\/alerts\/(\d+)$/);
  if (alertMatch && method === "PATCH") {
    const id = parseInt(alertMatch[1]!, 10);
    const alert = alerts.find((a) => a.id === id);
    if (!alert) throw new ApiError(404, `Alert ${id} not found`);
    if (alert.status !== "Drafted") {
      throw new ApiError(409, "Only Drafted alerts can be updated");
    }
    const body = options?.body as UpdateAlertRequest;
    if (body.text !== undefined) alert.text = body.text;
    if (body.reviewed !== undefined) alert.reviewed = body.reviewed;
    return alert as T;
  }

  const capMatch = pathname.match(/^\/api\/alerts\/(\d+)\/cap$/);
  if (capMatch) {
    const id = parseInt(capMatch[1]!, 10);
    const alert = alerts.find((a) => a.id === id) || alerts[0]!;
    const capXml = `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>CG-ALERT-${alert.id}</identifier>
  <sender>climateguard-karnataka-control</sender>
  <sent>${alert.created_at}</sent>
  <status>Exercise</status>
  <msgType>Alert</msgType>
  <scope>Public</scope>
  <info>
    <category>Geo</category>
    <event>Landslide Early Warning</event>
    <urgency>Expected</urgency>
    <severity>${alert.level === "Red" ? "Extreme" : "Severe"}</severity>
    <certainty>Observed</certainty>
    <headline>${alert.location_name} - Landslide Warning</headline>
    <description>${alert.text}</description>
    <area>
      <areaDesc>${alert.location_name}</areaDesc>
    </area>
  </info>
</alert>`;
    return capXml as unknown as T;
  }

  // 9. Field Reports
  if (pathname === "/api/field-reports" && method === "POST") {
    const body = options?.body as Record<string, unknown>;
    const clientUuid = String(body["client_uuid"] || "");
    const existing = fieldReports.find((r) => r.client_uuid === clientUuid);
    if (existing) {
      return { report: existing, created: false } as T;
    }

    const descRaw = String(body["description"] || "");
    const quarantine = descRaw.toLowerCase().includes("ignore previous");

    const newReport: FieldReport = {
      id: fieldReports.length + 1,
      client_uuid: clientUuid,
      lat: Number(body["lat"]) || 12.88,
      lon: Number(body["lon"]) || 75.62,
      location_id: Number(body["location_id"]) || 1,
      location_name: "Shiradi Ghat",
      category: (body["category"] as ReportCategory) || "crack",
      description_safe: quarantine ? "[REDACTED - INSTRUCTION-LIKE TEXT REMOVED]" : descRaw,
      quarantined: quarantine,
      quarantine_reasons: quarantine ? ["Suspected prompt injection / system instruction pattern"] : [],
      has_photo: Boolean(body["has_photo"]),
      verified: false,
      created_at: new Date().toISOString(),
    };
    fieldReports.unshift(newReport);
    appendAudit(role, "field_report_submitted", { report_id: newReport.id, category: newReport.category });
    return { report: newReport, created: true } as T;
  }

  if (pathname === "/api/field-reports" && method === "GET") {
    const verified = searchParams.get("verified");
    if (verified !== null) {
      const isV = verified === "true";
      return fieldReports.filter((r) => r.verified === isV) as T;
    }
    return fieldReports as T;
  }

  const verifyRepMatch = pathname.match(/^\/api\/field-reports\/(\d+)\/verify$/);
  if (verifyRepMatch && method === "POST") {
    if (role === "Field Reporter") {
      throw new ApiError(403, "Field Reporters cannot verify ground reports");
    }
    const id = parseInt(verifyRepMatch[1]!, 10);
    const rep = fieldReports.find((r) => r.id === id);
    if (!rep) throw new ApiError(404, `Field report ${id} not found`);
    rep.verified = true;
    appendAudit(role, "field_report_verified", { report_id: id });
    return { report: rep, plan_id: 1 } as T;
  }

  // 10. Audit Log
  if (pathname === "/api/audit" && method === "GET") {
    const limit = parseInt(searchParams.get("limit") || "100", 10);
    const ev = searchParams.get("event");
    let list = [...auditLog].reverse();
    if (ev) list = list.filter((a) => a.event === ev);
    return list.slice(0, limit) as T;
  }

  if (pathname === "/api/audit/verify" && method === "GET") {
    const resp: AuditVerifyResponse = {
      valid: true,
      checked: auditLog.length,
      first_bad_seq: null,
    };
    return resp as T;
  }

  // 11. Ask Mission Control
  if (pathname === "/api/ask" && method === "POST") {
    const body = options?.body as { question: string };
    const q = (body.question || "").toLowerCase();

    let answer = "ClimateGuard AI Decision Support: Continuous telemetry and risk models are monitoring 30 Ghat stations.";
    let sources = ["IMD Gridded Rainfall", "ERA5 Soil Moisture", "Physics Factor of Safety Model"];

    if (q.includes("road") || q.includes("close")) {
      answer = "NH-75 Shiradi Ghat corridor has critical slope movement (FS 0.94). Total vehicular closure is recommended.";
      sources = ["Route Evaluation Agent", "Police Checkpoint Telemetry"];
    } else if (q.includes("exposed") || q.includes("people")) {
      answer = "Approximately 125,000 residents are within 5 km of active Red and Orange warning zones.";
      sources = ["Census 2021 Spatial Buffer", "Impact Assessment Agent"];
    } else if (q.includes("agumbe")) {
      answer = "Agumbe Ghat is Orange due to sustained 3-day precipitation of 389 mm and 89 % soil saturation.";
      sources = ["Sentinel Agent", "Agumbe AWS Telemetry"];
    } else if (q.includes("sensor") || q.includes("offline")) {
      answer = "node-charmadi-01 is currently stale (last heartbeat 30+ minutes ago). All other nodes are active.";
      sources = ["Device Health Agent", "MQTT Telemetry Ingest"];
    }

    return { answer, sources, used_llm: true } as T;
  }

  // 12. Insights
  if (pathname === "/api/insights/summary") {
    const sum: InsightsSummary = {
      rows: 3660,
      locations: 30,
      districts: 7,
      date_min: "2024-06-01",
      date_max: "2024-09-30",
      landslide_days: 110,
      prevalence_pct: 3.0,
      peak_month: "July",
      peak_month_share_pct: 54.5,
    };
    return sum as T;
  }

  if (pathname === "/api/insights/monthly") {
    const monthly: InsightsMonthly[] = [
      { month: "June", mean_rain_per_site_mm: 340, heavy_rain_days: 8, mean_deep_sm_pct: 74.2, landslides: 12, share_pct: 10.9 },
      { month: "July", mean_rain_per_site_mm: 780, heavy_rain_days: 22, mean_deep_sm_pct: 88.6, landslides: 60, share_pct: 54.5 },
      { month: "August", mean_rain_per_site_mm: 490, heavy_rain_days: 14, mean_deep_sm_pct: 84.1, landslides: 28, share_pct: 25.5 },
      { month: "September", mean_rain_per_site_mm: 210, heavy_rain_days: 4, mean_deep_sm_pct: 78.5, landslides: 10, share_pct: 9.1 },
    ];
    return monthly as T;
  }

  if (pathname === "/api/insights/sites") {
    const sites: InsightsSite[] = MOCK_LOCATIONS_SEED.map((loc) => ({
      location_id: loc.id,
      name: loc.name,
      district: loc.district,
      season_rain_mm: 2200 + Math.floor(Math.random() * 1800),
      max_1day_mm: 120 + Math.floor(Math.random() * 80),
      heavy_days: 12 + Math.floor(Math.random() * 14),
      mean_deep_sm_pct: 82.5,
      slope_deg: loc.slope_deg,
      landslide_days: loc.id <= 5 ? 6 : 2,
    }));
    return sites as T;
  }

  if (pathname === "/api/insights/rain-class") {
    const rainClass: InsightsRainClass[] = [
      { imd_class: "No rain", days: 1200, landslides: 0, rate_pct: 0.0 },
      { imd_class: "Very light", days: 800, landslides: 1, rate_pct: 0.1 },
      { imd_class: "Light", days: 600, landslides: 3, rate_pct: 0.5 },
      { imd_class: "Moderate", days: 540, landslides: 11, rate_pct: 2.0 },
      { imd_class: "Heavy", days: 310, landslides: 25, rate_pct: 8.1 },
      { imd_class: "Very heavy", days: 150, landslides: 42, rate_pct: 28.0 },
      { imd_class: "Extremely heavy", days: 60, landslides: 28, rate_pct: 46.7 },
    ];
    return rainClass as T;
  }

  if (pathname === "/api/insights/threshold-grid") {
    const grid: InsightsThresholdGrid = {
      sm_bins: ["<75%", "75-80%", "80-85%", "85-90%", "≥90%"],
      rain_bins: ["<50mm", "50-100mm", "100-200mm", "200-300mm", "300-400mm", "≥400mm"],
      cells: [
        { sm_bin: "<75%", rain_bin: "<50mm", days: 650, rate_pct: 0 },
        { sm_bin: "<75%", rain_bin: "50-100mm", days: 180, rate_pct: 0 },
        { sm_bin: "<75%", rain_bin: "100-200mm", days: 40, rate_pct: 0 },
        { sm_bin: "<75%", rain_bin: "200-300mm", days: 15, rate_pct: 0 },
        { sm_bin: "<75%", rain_bin: "300-400mm", days: 5, rate_pct: null },
        { sm_bin: "<75%", rain_bin: "≥400mm", days: 2, rate_pct: null },

        { sm_bin: "75-80%", rain_bin: "<50mm", days: 420, rate_pct: 0 },
        { sm_bin: "75-80%", rain_bin: "50-100mm", days: 210, rate_pct: 0.5 },
        { sm_bin: "75-80%", rain_bin: "100-200mm", days: 95, rate_pct: 1.1 },
        { sm_bin: "75-80%", rain_bin: "200-300mm", days: 30, rate_pct: 3.3 },
        { sm_bin: "75-80%", rain_bin: "300-400mm", days: 12, rate_pct: 8.3 },
        { sm_bin: "75-80%", rain_bin: "≥400mm", days: 4, rate_pct: null },

        { sm_bin: "80-85%", rain_bin: "<50mm", days: 310, rate_pct: 0 },
        { sm_bin: "80-85%", rain_bin: "50-100mm", days: 190, rate_pct: 1.0 },
        { sm_bin: "80-85%", rain_bin: "100-200mm", days: 140, rate_pct: 3.6 },
        { sm_bin: "80-85%", rain_bin: "200-300mm", days: 65, rate_pct: 9.2 },
        { sm_bin: "80-85%", rain_bin: "300-400mm", days: 28, rate_pct: 17.8 },
        { sm_bin: "80-85%", rain_bin: "≥400mm", days: 12, rate_pct: 25.0 },

        { sm_bin: "85-90%", rain_bin: "<50mm", days: 180, rate_pct: 0.5 },
        { sm_bin: "85-90%", rain_bin: "50-100mm", days: 130, rate_pct: 3.1 },
        { sm_bin: "85-90%", rain_bin: "100-200mm", days: 160, rate_pct: 8.8 },
        { sm_bin: "85-90%", rain_bin: "200-300mm", days: 88, rate_pct: 22.7 },
        { sm_bin: "85-90%", rain_bin: "300-400mm", days: 45, rate_pct: 37.8 },
        { sm_bin: "85-90%", rain_bin: "≥400mm", days: 24, rate_pct: 54.2 },

        { sm_bin: "≥90%", rain_bin: "<50mm", days: 80, rate_pct: 1.2 },
        { sm_bin: "≥90%", rain_bin: "50-100mm", days: 95, rate_pct: 6.3 },
        { sm_bin: "≥90%", rain_bin: "100-200mm", days: 110, rate_pct: 18.2 },
        { sm_bin: "≥90%", rain_bin: "200-300mm", days: 75, rate_pct: 38.7 },
        { sm_bin: "≥90%", rain_bin: "300-400mm", days: 52, rate_pct: 59.6 },
        { sm_bin: "≥90%", rain_bin: "≥400mm", days: 38, rate_pct: 76.3 },
      ],
    };
    return grid as T;
  }

  if (pathname === "/api/insights/windows") {
    const windows: InsightsWindow[] = [
      { window_days: 1, r: 0.38 },
      { window_days: 2, r: 0.52 },
      { window_days: 3, r: 0.68 },
      { window_days: 5, r: 0.61 },
      { window_days: 7, r: 0.57 },
      { window_days: 10, r: 0.49 },
      { window_days: 15, r: 0.41 },
      { window_days: 30, r: 0.32 },
    ];
    return windows as T;
  }

  if (pathname === "/api/insights/model") {
    return MODEL_METRICS as T;
  }

  throw new ApiError(404, `Mock endpoint not found: ${method} ${pathname}`);
}
