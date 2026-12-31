"""Pydantic schemas matching shared/api-contract.md exactly."""
from datetime import date, datetime, timezone
from typing import Annotated, Any, Dict, List, Literal, Optional, Union

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, model_serializer

# Shared enums (Contract §1)
RiskLevel = Literal["Green", "Yellow", "Orange", "Red"]
FsClass = Literal["Stable", "Marginal", "Failed"]
NodeLevel = Literal["Normal", "Watch", "Warning", "Critical"]
NodeStatus = Literal["online", "stale", "offline"]
Role = Literal["Operator", "Approver", "Field Reporter"]


def serialize_dt_to_utc_z(dt: datetime) -> str:
    """Serialize datetime as ISO 8601 UTC ending with Z (second precision)."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def serialize_date_to_iso(d: date) -> str:
    """Serialize date as YYYY-MM-DD."""
    return d.strftime("%Y-%m-%d")


UtcDatetime = Annotated[datetime, PlainSerializer(serialize_dt_to_utc_z, return_type=str, when_used="always")]
IsoDate = Annotated[date, PlainSerializer(serialize_date_to_iso, return_type=str, when_used="always")]


def format_nested_dates_and_times(val: Any) -> Any:
    """Format any nested datetime or date values."""
    if isinstance(val, datetime):
        return serialize_dt_to_utc_z(val)
    if isinstance(val, date):
        return serialize_date_to_iso(val)
    if isinstance(val, dict):
        return {k: format_nested_dates_and_times(v) for k, v in val.items()}
    if isinstance(val, list):
        return [format_nested_dates_and_times(v) for v in val]
    return val


class ClimateGuardBaseModel(BaseModel):
    """Shared base model serializing datetimes to ISO 8601 UTC ending with Z and dates as YYYY-MM-DD."""

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    @model_serializer(mode="wrap")
    def _serialize_dates(self, handler):
        dumped = handler(self)
        return format_nested_dates_and_times(dumped)


class LocationSummary(ClimateGuardBaseModel):
    """Location summary per Contract §2."""

    id: int
    name: str
    district: str
    lat: float
    lon: float
    elevation_m: float
    slope_deg: float
    population_5km: int
    road_name: Optional[str] = None
    level: RiskLevel
    risk_score: int
    fs: float


class ObservationSchema(ClimateGuardBaseModel):
    """Daily weather and landslide observation per Contract §2."""

    date: str
    rain_mm: float
    tmax_c: float
    tmin_c: float
    humidity_pct: float
    sm_shallow_pct: float
    sm_deep_pct: float
    landslide: Literal[0, 1]


class TimelinePoint(ClimateGuardBaseModel):
    """Historical timeline point per Contract §2."""

    date: str
    rain_mm: float
    rain_3d_mm: float
    sm_shallow_pct: float
    sm_deep_pct: float
    fs: float
    level: RiskLevel
    landslide: Literal[0, 1]


class FeaturesSchema(ClimateGuardBaseModel):
    """Features object per Contract §2."""

    rain_mm: float
    rain_3d_mm: float
    rain_5d_mm: float
    rain_7d_mm: float
    api_mm: float
    wet_spell_days: int
    heavy_rain: Literal[0, 1]
    humidity_pct: float
    sm_deep_pct: float
    slope_x_saturation: float


class ConfidencePenalty(ClimateGuardBaseModel):
    """Penalty breakdown item per Contract §2."""

    reason: str
    delta: float


class ConfidenceSchema(ClimateGuardBaseModel):
    """Confidence score per Contract §2."""

    value: float
    penalties: List[ConfidencePenalty]


class DriverSchema(ClimateGuardBaseModel):
    """Top driver item per Contract §2."""

    feature: str
    label: str
    contribution: float


class LocationRiskSchema(ClimateGuardBaseModel):
    """Comprehensive location risk assessment per Contract §2."""

    location_id: int
    name: str
    district: str
    as_of: str
    features: FeaturesSchema
    fs: float
    fs_class: FsClass
    level: RiskLevel
    p_ml: float
    risk_score: int
    confidence: ConfidenceSchema
    top_drivers: List[DriverSchema]
    rule_fired: str
    landslides_to_date: int


class RiskOverviewKPIs(ClimateGuardBaseModel):
    """Risk overview KPIs per Contract §3."""

    locations: int
    red: int
    orange: int
    yellow: int
    green: int
    max_risk_score: int
    max_risk_location: str
    landslide_days_to_date: int


class RiskOverviewResponse(ClimateGuardBaseModel):
    """Risk overview response per Contract §3."""

    as_of: str
    kpis: RiskOverviewKPIs
    locations: List[LocationRiskSchema]


class RiskTimelinePoint(ClimateGuardBaseModel):
    """Regional risk timeline point per Contract §3."""

    date: str
    mean_rain_mm: float
    n_orange: int
    n_red: int
    landslides: int


class SimulateRequest(BaseModel):
    """Simulation request body per Contract §3."""

    slope_deg: float = Field(..., ge=0.0, le=60.0, description="Slope in degrees (0–60)")
    sm_deep_pct: float = Field(..., ge=0.0, le=100.0, description="Deep soil moisture percentage (0–100)")
    rain_3d_mm: float = Field(..., ge=0.0, le=1000.0, description="3-day cumulative rainfall in mm (0–1000)")
    c: Optional[float] = Field(5.0, ge=0.0, description="Soil cohesion in kPa")
    c_root: Optional[float] = Field(3.0, ge=0.0, description="Root cohesion in kPa")
    phi_deg: Optional[float] = Field(32.0, ge=0.0, le=90.0, description="Friction angle in degrees")
    z: Optional[float] = Field(1.5, gt=0.0, description="Soil depth in meters")
    humidity_pct: Optional[float] = Field(92.0, ge=0.0, le=100.0, description="Relative humidity percentage")


class SimulateResponse(ClimateGuardBaseModel):
    """Simulation result per Contract §3."""

    fs: float
    fs_class: FsClass
    level: RiskLevel
    p_ml: float
    risk_score: int
    explanation: str
    assumptions: List[str]


class AuditEntrySchema(ClimateGuardBaseModel):
    """Audit log entry per Contract §2."""

    seq: int
    ts: str
    actor_role: str
    event: str
    payload: Dict[str, Any]
    prev_hash: str
    hash: str


class AuditVerifyResponse(ClimateGuardBaseModel):
    """Audit chain verification result per Contract §3."""

    valid: bool
    checked: int
    first_bad_seq: Optional[int] = None


class MetaResponse(ClimateGuardBaseModel):
    """Meta endpoint response per Contract §3."""

    as_of: str
    date_min: str
    date_max: str
    locations: int
    observations: int
    landslide_days: int
    mqtt_enabled: bool
    mqtt_connected: bool
    llm_enabled: bool
    model: Optional[Dict[str, Any]] = None


class SensorReadingSchema(ClimateGuardBaseModel):
    """Sensor reading object per Contract §2."""

    id: int
    node_id: str
    ts: str
    rain_pct: float
    soil_shallow_pct: float
    soil_deep_pct: float
    crack_mm: float
    tilt_x: float
    tilt_y: float
    vibration: float
    temp_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    level: NodeLevel


class TelemetryIn(BaseModel):
    """Incoming sensor telemetry reading."""

    node_id: str
    ts: Optional[Union[datetime, str]] = None
    rain_pct: float
    soil_shallow_pct: float
    soil_deep_pct: float
    crack_mm: float
    tilt_x: float
    tilt_y: float
    vibration: float
    temp_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    level: NodeLevel = "Normal"


class SensorNodeSchema(ClimateGuardBaseModel):
    """Sensor node object per Contract §2."""

    node_id: str
    location_id: int
    location_name: str
    status: NodeStatus
    last_seen: Optional[str] = None
    level: Optional[NodeLevel] = None
    latest: Optional[SensorReadingSchema] = None


class IngestResponse(ClimateGuardBaseModel):
    """Ingest endpoint response per Contract §3."""

    stored: bool
    reading_id: int
    level_changed: bool


class DeviceCommandSchema(ClimateGuardBaseModel):
    """Device command object per Contract §2."""

    id: int
    command_id: str
    node_id: str
    action: Literal["ALERT_HIGH", "ALERT_CRITICAL", "RESTORE"]
    plan_id: int
    plan_version: int
    signature: str
    delivery: Literal["published", "queued"]
    acked: bool
    created_at: str
    acked_at: Optional[str] = None


class CommandAckRequest(BaseModel):
    """Command acknowledgment payload per Contract §3."""

    command_id: str
    status: str = "ok"


class CommandAckResponse(BaseModel):
    """Command acknowledgment response per Contract §3."""

    acked: bool


# --- BE-06 Incidents, Plans & Agents Schemas (Contract §1 & §2) ---

PlanStatus = Literal[
    "Draft",
    "PendingApproval",
    "ChangesRequested",
    "Approved",
    "Rejected",
    "Dispatched",
    "Superseded",
]

Language = Literal["en", "kn", "hi"]

AlertStatus = Literal["Drafted", "Approved", "Dispatched", "Acknowledged"]

EventType = Literal[
    "escalate_rain",
    "crack_report",
    "sensor_anomaly",
    "node_offline",
    "restore",
]

ActionPriority = Literal["P1", "P2", "P3"]

ActionKind = Literal[
    "alert",
    "road_closure",
    "evacuation",
    "siren",
    "resource",
    "monitor",
]


class ActionSchema(ClimateGuardBaseModel):
    """Action item per Contract §2."""

    id: str
    priority: ActionPriority
    kind: ActionKind
    description: str
    location_id: Optional[int] = None
    owner: str
    requires_approval: bool


class AffectedLocationSchema(ClimateGuardBaseModel):
    """Affected location summary in plan per Contract §2."""

    location_id: int
    name: str
    level: RiskLevel
    risk_score: int
    road_name: Optional[str] = None
    road_status: Literal["Open", "At risk", "Closed (recommended)"]
    shelter: Optional[str] = None
    hospital: Optional[str] = None
    teams: int


class AssumptionSchema(ClimateGuardBaseModel):
    """Assumption item per Contract §2."""

    key: str
    value: str
    source: str
    valid: bool


class AgentRunSchema(ClimateGuardBaseModel):
    """Agent run audit record per Contract §2."""

    agent: str
    label: str
    uses_llm: bool
    status: Literal["ran", "reused", "skipped"]
    latency_ms: int
    confidence: float
    started_at: str


class PlanDiffChangedItem(BaseModel):
    """Changed field item in PlanDiff per Contract §2."""

    model_config = ConfigDict(populate_by_name=True)

    field: str
    from_: str = Field(alias="from")
    to: str


class PlanDiffSchema(ClimateGuardBaseModel):
    """Plan difference structure per Contract §2."""

    risk_delta: int
    confidence_delta: float
    changed: List[PlanDiffChangedItem]
    actions_added: List[ActionSchema]
    actions_removed: List[ActionSchema]


class AlertSchema(ClimateGuardBaseModel):
    """Alert object per Contract §2."""

    id: int
    plan_id: int
    plan_version: int
    location_id: int
    location_name: str
    level: RiskLevel
    language: Language
    text: str
    reviewed: bool
    machine_translated: bool
    status: AlertStatus
    created_at: str
    commands: List[DeviceCommandSchema] = Field(default_factory=list)


class PlanSummarySummary(ClimateGuardBaseModel):
    """Summary section of Plan object per Contract §2."""

    situation: str
    intent: str
    narrative: str
    narrative_source: Literal["llm", "template"]
    actions: List[ActionSchema]
    affected: List[AffectedLocationSchema]
    population_exposed: int


class PlanSummarySchema(ClimateGuardBaseModel):
    """Plan summary item for list endpoints per Contract §2."""

    id: int
    incident_id: int
    version: int
    status: PlanStatus
    risk_score: int
    level: RiskLevel
    created_at: str
    actions_needing_approval: int


class PlanSchema(PlanSummarySchema):
    """Full Plan object per Contract §2."""

    confidence: ConfidenceSchema
    summary: PlanSummarySummary
    diff: Optional[PlanDiffSchema] = None
    assumptions: List[AssumptionSchema]
    agent_runs: List[AgentRunSchema]
    alerts: List[AlertSchema]


class IncidentSchema(ClimateGuardBaseModel):
    """Incident object per Contract §2."""

    id: int
    title: str
    as_of: str
    location_ids: List[int]
    status: Literal["Open", "Closed"]
    created_at: str
    latest_plan_id: Optional[int] = None
    latest_version: Optional[int] = None


class IncidentCreateRequest(BaseModel):
    """Request payload to create a new Incident per Contract §3."""

    title: str
    as_of: Optional[str] = None
    location_ids: Optional[List[int]] = None


class IncidentCreateResponse(ClimateGuardBaseModel):
    """Response payload on incident creation per Contract §3."""

    incident: IncidentSchema
    plan: PlanSchema


class IncidentEventRequest(BaseModel):
    """Request payload to inject an incident event per Contract §3."""

    type: EventType
    location_id: Optional[int] = None
    value: Optional[float] = None


class IncidentEventResponse(ClimateGuardBaseModel):
    """Response payload on event injection per Contract §3."""

    plan: PlanSchema


class AskRequest(BaseModel):
    """Question request payload per Contract §3."""

    question: str
    incident_id: Optional[int] = None


class AskResponse(ClimateGuardBaseModel):
    """Answer response payload per Contract §3."""

    answer: str
    sources: List[str]
    used_llm: bool


# --- BE-07 Decision, Alerts & Commands Schemas (Contract §1 & §3) ---

Decision = Literal["Approve", "RequestChanges", "Reject"]


class PlanDecisionRequest(BaseModel):
    """Payload to decide on a plan per Contract §3."""

    decision: Decision
    notes: str = ""


class DispatchedSummary(ClimateGuardBaseModel):
    """Dispatched alerts and commands count per Contract §3."""

    alerts: int
    commands: int


class PlanDecisionResponse(ClimateGuardBaseModel):
    """Decision endpoint response per Contract §3."""

    plan: PlanSchema
    dispatched: Optional[DispatchedSummary] = None


class PlanRestoreResponse(ClimateGuardBaseModel):
    """Restore endpoint response per Contract §3."""

    commands: int


class AlertPatchRequest(BaseModel):
    """Alert review/edit payload per Contract §3."""

    text: Optional[str] = None
    reviewed: Optional[bool] = None


# --- BE-08 Field Reports & Insights Schemas (Contract §1, §2 & §3) ---

ReportCategory = Literal["crack", "blockage", "waterlogging", "rockfall", "other"]

ImdClass = Literal[
    "No rain",
    "Very light",
    "Light",
    "Moderate",
    "Heavy",
    "Very heavy",
    "Extremely heavy",
]


class FieldReportSchema(ClimateGuardBaseModel):
    """Field report structure per Contract §2."""

    id: int
    client_uuid: str
    lat: float
    lon: float
    location_id: Optional[int] = None
    location_name: Optional[str] = None
    category: ReportCategory
    description_safe: str
    quarantined: bool
    quarantine_reasons: List[str]
    has_photo: bool
    verified: bool
    created_at: str


class FieldReportCreateResponse(ClimateGuardBaseModel):
    """Field report creation response per Contract §3."""

    report: FieldReportSchema
    created: bool


class FieldReportVerifyResponse(ClimateGuardBaseModel):
    """Field report verification response per Contract §3."""

    report: FieldReportSchema
    plan_id: Optional[int] = None


class InsightsSummaryResponse(ClimateGuardBaseModel):
    """Insights summary response per Contract §3."""

    rows: int
    locations: int
    districts: int
    date_min: str
    date_max: str
    landslide_days: int
    prevalence_pct: float
    peak_month: str
    peak_month_share_pct: float


class MonthlyInsightItem(ClimateGuardBaseModel):
    """Monthly summary insight item per Contract §3."""

    month: str
    mean_rain_per_site_mm: float
    heavy_rain_days: int
    mean_deep_sm_pct: float
    landslides: int
    share_pct: float


class SiteInsightItem(ClimateGuardBaseModel):
    """Per-site summary insight item per Contract §3."""

    location_id: int
    name: str
    district: str
    season_rain_mm: float
    max_1day_mm: float
    heavy_days: int
    mean_deep_sm_pct: float
    slope_deg: float
    landslide_days: int


class RainClassInsightItem(ClimateGuardBaseModel):
    """IMD rainfall class rate item per Contract §3."""

    imd_class: ImdClass
    days: int
    landslides: int
    rate_pct: float


class ThresholdGridCell(ClimateGuardBaseModel):
    """Cell in the soil moisture vs rainfall threshold grid per Contract §3."""

    sm_bin: str
    rain_bin: str
    days: int
    rate_pct: Optional[float] = None


class ThresholdGridResponse(ClimateGuardBaseModel):
    """Threshold grid response per Contract §3."""

    sm_bins: List[str]
    rain_bins: List[str]
    cells: List[ThresholdGridCell]


class WindowInsightItem(ClimateGuardBaseModel):
    """Rainfall accumulation window correlation item per Contract §3."""

    window_days: int
    r: float


class ModelMetricsSchema(ClimateGuardBaseModel):
    """Model evaluation metrics object per Contract §3."""

    trained_at: str
    n_train: int
    n_test: int
    positives_train: int
    positives_test: int
    pr_auc: float
    roc_auc: float
    precision_at_05: float
    recall_at_05: float
    features: List[str]
    coefficients: Dict[str, float]
    note: str

