"""Serialization helpers for Plan and Incident schemas (Contract §2, BE-06)."""
from datetime import datetime, timezone
import json
from typing import Optional

from app.models import Alert, Incident, Plan
from app.schemas import (
    AgentRunSchema,
    AlertSchema,
    AssumptionSchema,
    DeviceCommandSchema,
    IncidentSchema,
    PlanDiffChangedItem,
    PlanDiffSchema,
    PlanSchema,
    PlanSummarySchema,
)


def format_iso_utc(dt: Optional[datetime]) -> str:
    """Format datetime as UTC ISO-8601 string ending with 'Z'."""
    if dt is None:
        return ""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def to_incident_schema(incident: Incident) -> IncidentSchema:
    """Serialize SQLAlchemy Incident to IncidentSchema."""
    return IncidentSchema(
        id=incident.id,
        title=incident.title,
        as_of=incident.as_of,
        location_ids=incident.location_ids,
        status=incident.status,
        created_at=format_iso_utc(incident.created_at),
        latest_plan_id=incident.latest_plan_id,
        latest_version=incident.latest_version,
    )


def to_plan_summary_schema(plan: Plan) -> PlanSummarySchema:
    """Serialize SQLAlchemy Plan to PlanSummarySchema."""
    return PlanSummarySchema(
        id=plan.id,
        incident_id=plan.incident_id,
        version=plan.version,
        status=plan.status,
        risk_score=plan.risk_score,
        level=plan.level,
        created_at=format_iso_utc(plan.created_at),
        actions_needing_approval=plan.actions_needing_approval,
    )


def to_alert_schema(al: Alert) -> AlertSchema:
    """Serialize SQLAlchemy Alert to AlertSchema."""
    return AlertSchema(
        id=al.id,
        plan_id=al.plan_id,
        plan_version=al.plan_version,
        location_id=al.location_id or 1,
        location_name=al.location_name,
        level=al.level,
        language=al.language,
        text=al.text,
        reviewed=al.reviewed,
        machine_translated=al.machine_translated,
        status=al.status,
        created_at=format_iso_utc(al.created_at),
        commands=[
            DeviceCommandSchema(
                id=cmd.id,
                command_id=str(cmd.id),
                node_id=cmd.node_id,
                action=cmd.action,
                plan_id=cmd.plan_id,
                plan_version=cmd.plan_version,
                signature=cmd.signature,
                delivery="published",
                acked=cmd.acked,
                created_at=format_iso_utc(cmd.created_at),
                acked_at=format_iso_utc(cmd.acked_at) if cmd.acked_at else None,
            )
            for cmd in al.commands
        ],
    )


def to_plan_schema(plan: Plan) -> PlanSchema:
    """Serialize SQLAlchemy Plan to full PlanSchema."""
    summary_data = json.loads(plan.summary_json or "{}")

    diff_schema = None
    if plan.diff_json:
        try:
            raw_diff = json.loads(plan.diff_json)
            changed_items = [
                PlanDiffChangedItem(**item) for item in raw_diff.get("changed", [])
            ]
            diff_schema = PlanDiffSchema(
                risk_delta=raw_diff.get("risk_delta", 0),
                confidence_delta=raw_diff.get("confidence_delta", 0.0),
                changed=changed_items,
                actions_added=raw_diff.get("actions_added", []),
                actions_removed=raw_diff.get("actions_removed", []),
            )
        except Exception:
            pass

    confidence_data = {
        "value": plan.confidence,
        "penalties": summary_data.get("confidence_penalties", []),
    }

    assumptions_list = [
        AssumptionSchema(
            key=a.key,
            value=a.value,
            source=a.source,
            valid=a.valid,
        )
        for a in plan.assumptions
    ]

    agent_runs_list = [
        AgentRunSchema(
            agent=ar.agent,
            label=ar.label,
            uses_llm=ar.uses_llm,
            status=ar.status,
            latency_ms=ar.latency_ms,
            confidence=ar.confidence,
            started_at=format_iso_utc(ar.started_at),
        )
        for ar in plan.agent_runs
    ]

    alerts_list = [to_alert_schema(al) for al in plan.alerts]

    return PlanSchema(
        id=plan.id,
        incident_id=plan.incident_id,
        version=plan.version,
        status=plan.status,
        risk_score=plan.risk_score,
        level=plan.level,
        created_at=format_iso_utc(plan.created_at),
        actions_needing_approval=plan.actions_needing_approval,
        confidence=confidence_data,
        summary=summary_data,
        diff=diff_schema,
        assumptions=assumptions_list,
        agent_runs=agent_runs_list,
        alerts=alerts_list,
    )
