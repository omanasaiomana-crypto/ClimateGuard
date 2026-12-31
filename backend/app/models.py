"""SQLAlchemy models for ClimateGuard AI (Context §7)."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utc_now() -> datetime:
    """Return timezone-aware current UTC datetime."""
    return datetime.now(timezone.utc)


class Location(Base):
    __tablename__ = "locations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    district: Mapped[str] = mapped_column(String(100), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    elevation_m: Mapped[float] = mapped_column(Float, nullable=False)
    slope_deg: Mapped[float] = mapped_column(Float, nullable=False)
    population_5km: Mapped[int] = mapped_column(Integer, nullable=False)
    road_name: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)

    observations: Mapped[list["Observation"]] = relationship("Observation", back_populates="location")
    sensor_nodes: Mapped[list["SensorNode"]] = relationship("SensorNode", back_populates="location")


class Observation(Base):
    __tablename__ = "observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    location_id: Mapped[int] = mapped_column(Integer, ForeignKey("locations.id"), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)  # YYYY-MM-DD
    rain_mm: Mapped[float] = mapped_column(Float, nullable=False)
    tmax_c: Mapped[float] = mapped_column(Float, nullable=False)
    tmin_c: Mapped[float] = mapped_column(Float, nullable=False)
    humidity_pct: Mapped[float] = mapped_column(Float, nullable=False)
    sm_shallow_pct: Mapped[float] = mapped_column(Float, nullable=False)
    sm_deep_pct: Mapped[float] = mapped_column(Float, nullable=False)
    landslide: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    location: Mapped["Location"] = relationship("Location", back_populates="observations")

    __table_args__ = (
        UniqueConstraint("location_id", "date", name="uq_observations_location_date"),
        Index("ix_observations_location_date", "location_id", "date"),
    )


class SensorNode(Base):
    __tablename__ = "sensor_nodes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    node_id: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    location_id: Mapped[int] = mapped_column(Integer, ForeignKey("locations.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="offline")  # online|stale|offline
    last_seen: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    location: Mapped["Location"] = relationship("Location", back_populates="sensor_nodes")


class SensorReading(Base):
    __tablename__ = "sensor_readings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    node_id: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    rain_pct: Mapped[float] = mapped_column(Float, nullable=False)
    soil_shallow_pct: Mapped[float] = mapped_column(Float, nullable=False)
    soil_deep_pct: Mapped[float] = mapped_column(Float, nullable=False)
    crack_mm: Mapped[float] = mapped_column(Float, nullable=False)
    tilt_x: Mapped[float] = mapped_column(Float, nullable=False)
    tilt_y: Mapped[float] = mapped_column(Float, nullable=False)
    vibration: Mapped[float] = mapped_column(Float, nullable=False)
    temp_c: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    humidity_pct: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    level: Mapped[str] = mapped_column(String(20), nullable=False, default="Normal")  # Normal|Watch|Warning|Critical

    __table_args__ = (
        Index("ix_sensor_readings_node_ts", "node_id", "ts"),
    )


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    location_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    as_of: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Open")  # Open|Closed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    plans: Mapped[list["Plan"]] = relationship("Plan", back_populates="incident", order_by="Plan.version")

    @property
    def location_ids(self) -> list[int]:
        try:
            import json
            return json.loads(self.location_ids_json or "[]")
        except Exception:
            return []

    @property
    def latest_plan_id(self) -> Optional[int]:
        if self.plans:
            return self.plans[-1].id
        return None

    @property
    def latest_version(self) -> Optional[int]:
        if self.plans:
            return self.plans[-1].version
        return None


class Plan(Base):
    __tablename__ = "plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    incident_id: Mapped[int] = mapped_column(Integer, ForeignKey("incidents.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Draft")
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.95)
    summary_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    diff_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    incident: Mapped["Incident"] = relationship("Incident", back_populates="plans")
    assumptions: Mapped[list["Assumption"]] = relationship("Assumption", back_populates="plan")
    agent_runs: Mapped[list["AgentRun"]] = relationship("AgentRun", back_populates="plan")
    approvals: Mapped[list["Approval"]] = relationship("Approval", back_populates="plan")
    alerts: Mapped[list["Alert"]] = relationship("Alert", back_populates="plan")
    commands: Mapped[list["DeviceCommand"]] = relationship("DeviceCommand", back_populates="plan")

    @property
    def level(self) -> str:
        try:
            import json
            data = json.loads(self.summary_json or "{}")
            return data.get("level", "Green")
        except Exception:
            return "Green"

    @property
    def actions_needing_approval(self) -> int:
        try:
            import json
            data = json.loads(self.summary_json or "{}")
            actions = data.get("actions", [])
            return sum(1 for a in actions if a.get("requires_approval", False))
        except Exception:
            return 0


class Assumption(Base):
    __tablename__ = "assumptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_id: Mapped[int] = mapped_column(Integer, ForeignKey("plans.id"), nullable=False)
    key: Mapped[str] = mapped_column(String(100), nullable=False)
    value: Mapped[str] = mapped_column(String(200), nullable=False)
    source: Mapped[str] = mapped_column(String(100), nullable=False)
    valid: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    plan: Mapped["Plan"] = relationship("Plan", back_populates="assumptions")


class AgentRun(Base):
    __tablename__ = "agent_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_id: Mapped[int] = mapped_column(Integer, ForeignKey("plans.id"), nullable=False)
    agent: Mapped[str] = mapped_column(String(100), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    output_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")

    plan: Mapped["Plan"] = relationship("Plan", back_populates="agent_runs")

    @property
    def label(self) -> str:
        try:
            import json
            data = json.loads(self.output_json or "{}")
            return data.get("label", self.agent.replace("_", " ").title())
        except Exception:
            return self.agent.replace("_", " ").title()

    @property
    def uses_llm(self) -> bool:
        try:
            import json
            data = json.loads(self.output_json or "{}")
            return data.get("uses_llm", False)
        except Exception:
            return False

    @property
    def status(self) -> str:
        try:
            import json
            data = json.loads(self.output_json or "{}")
            return data.get("status", "ran")
        except Exception:
            return "ran"


class Approval(Base):
    __tablename__ = "approvals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_id: Mapped[int] = mapped_column(Integer, ForeignKey("plans.id"), nullable=False)
    decision: Mapped[str] = mapped_column(String(30), nullable=False)  # Approve|RequestChanges|Reject
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    approver_role: Mapped[str] = mapped_column(String(50), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    plan: Mapped["Plan"] = relationship("Plan", back_populates="approvals")


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_id: Mapped[int] = mapped_column(Integer, ForeignKey("plans.id"), nullable=False)
    location_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("locations.id"), nullable=True)
    location_name: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    level: Mapped[str] = mapped_column(String(20), nullable=False, default="Red")
    language: Mapped[str] = mapped_column(String(10), nullable=False, default="en")  # en|kn|hi
    text: Mapped[str] = mapped_column(Text, nullable=False)
    reviewed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    machine_translated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Drafted")  # Drafted|Approved|Dispatched|Acknowledged
    cap_xml: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    plan: Mapped["Plan"] = relationship("Plan", back_populates="alerts")
    location: Mapped[Optional["Location"]] = relationship("Location")

    @property
    def plan_version(self) -> int:
        return self.plan.version if self.plan else 1

    @property
    def commands(self) -> list:
        if self.plan and self.plan.commands:
            return [cmd for cmd in self.plan.commands if getattr(cmd, "node_id", None)]
        return []


class DeviceCommand(Base):
    __tablename__ = "device_commands"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    node_id: Mapped[str] = mapped_column(String(50), nullable=False)
    action: Mapped[str] = mapped_column(String(30), nullable=False)  # ALERT_HIGH|ALERT_CRITICAL|RESTORE
    plan_id: Mapped[int] = mapped_column(Integer, ForeignKey("plans.id"), nullable=False)
    plan_version: Mapped[int] = mapped_column(Integer, nullable=False)
    signature: Mapped[str] = mapped_column(String(128), nullable=False)
    delivery: Mapped[str] = mapped_column(String(20), nullable=False, default="queued")  # published|queued
    acked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    acked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    plan: Mapped["Plan"] = relationship("Plan", back_populates="commands")


class FieldReport(Base):
    __tablename__ = "field_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    client_uuid: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    location_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("locations.id"), nullable=True)
    category: Mapped[str] = mapped_column(String(50), nullable=False)  # crack|blockage|waterlogging|rockfall|other
    description_raw: Mapped[str] = mapped_column(Text, nullable=False)
    description_safe: Mapped[str] = mapped_column(Text, nullable=False)
    quarantined: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    quarantine_reasons_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    photo_path: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    location: Mapped[Optional["Location"]] = relationship("Location")

    @property
    def location_name(self) -> Optional[str]:
        return self.location.name if self.location else None

    @property
    def has_photo(self) -> bool:
        return bool(self.photo_path)

    @property
    def quarantine_reasons(self) -> list[str]:
        try:
            import json
            return json.loads(self.quarantine_reasons_json or "[]")
        except Exception:
            return []


class AuditLog(Base):
    __tablename__ = "audit_log"

    seq: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    actor_role: Mapped[str] = mapped_column(String(50), nullable=False)
    event: Mapped[str] = mapped_column(String(100), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    hash: Mapped[str] = mapped_column(String(64), nullable=False)
