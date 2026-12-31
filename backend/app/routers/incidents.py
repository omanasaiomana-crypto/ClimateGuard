"""Incidents and event injection router (Context §2, §3, BE-06)."""
from datetime import datetime, timezone
import json
import logging
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.orchestrator import execute_plan
from app.config import get_settings
from app.db import get_db
from app.dependencies import get_role, validate_as_of
from app.models import Incident, Location, Plan, SensorNode, SensorReading
from app.schemas import (
    IncidentCreateRequest,
    IncidentCreateResponse,
    IncidentEventRequest,
    IncidentEventResponse,
    IncidentSchema,
    PlanSummarySchema,
)
from app.services.plan_helpers import (
    to_incident_schema,
    to_plan_schema,
    to_plan_summary_schema,
)
from app.services.risk import location_risk

logger = logging.getLogger(__name__)
settings = get_settings()

router = APIRouter(tags=["incidents"])


@router.post(
    "/incidents",
    response_model=IncidentCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_incident(
    payload: IncidentCreateRequest,
    db: Session = Depends(get_db),
    role: str = Depends(get_role),
) -> IncidentCreateResponse:
    """Create a new Incident and trigger initial Plan V1 creation (Contract §3)."""
    as_of = payload.as_of or settings.DEMO_AS_OF
    validate_as_of(as_of)

    location_ids = payload.location_ids
    if not location_ids:
        # Default: all Orange/Red at as_of; if none, top 3 by risk score
        all_locs = db.scalars(select(Location)).all()
        risk_list = []
        for l in all_locs:
            r = location_risk(db, l.id, as_of)
            risk_list.append((l.id, r["level"], r["risk_score"]))

        high_risk = [item[0] for item in risk_list if item[1] in ("Orange", "Red")]
        if high_risk:
            location_ids = high_risk
        else:
            sorted_by_score = sorted(risk_list, key=lambda x: x[2], reverse=True)
            location_ids = [item[0] for item in sorted_by_score[:3]]

    incident = Incident(
        title=payload.title,
        as_of=as_of,
        location_ids_json=json.dumps(location_ids),
        status="Open",
        created_at=datetime.now(timezone.utc),
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)

    plan = execute_plan(
        db=db,
        incident=incident,
        as_of=as_of,
        location_ids=location_ids,
        role=role,
        reason=f"Incident '{payload.title}' created",
    )

    return IncidentCreateResponse(
        incident=to_incident_schema(incident),
        plan=to_plan_schema(plan),
    )


@router.get("/incidents", response_model=List[IncidentSchema])
def list_incidents(db: Session = Depends(get_db)) -> List[IncidentSchema]:
    """List all incidents, newest first (Contract §3)."""
    incidents = db.scalars(
        select(Incident).order_by(Incident.created_at.desc())
    ).all()
    return [to_incident_schema(i) for i in incidents]


@router.get("/incidents/{id}", response_model=IncidentSchema)
def get_incident(id: int, db: Session = Depends(get_db)) -> IncidentSchema:
    """Get single incident by ID (Contract §3)."""
    incident = db.scalar(select(Incident).where(Incident.id == id))
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return to_incident_schema(incident)


@router.post("/incidents/{id}/events", response_model=IncidentEventResponse)
def inject_incident_event(
    id: int,
    payload: IncidentEventRequest,
    db: Session = Depends(get_db),
    role: str = Depends(get_role),
) -> IncidentEventResponse:
    """Inject scenario event into an incident (Operator only, Contract §3)."""
    if role != "Operator":
        raise HTTPException(
            status_code=403,
            detail="Only Operator can inject incident events",
        )

    incident = db.scalar(select(Incident).where(Incident.id == id))
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    if incident.status != "Open":
        raise HTTPException(
            status_code=409,
            detail=f"Cannot inject events into {incident.status} incident",
        )

    location_ids = incident.location_ids
    if payload.location_id and payload.location_id not in location_ids:
        location_ids.append(payload.location_id)
        incident.location_ids_json = json.dumps(location_ids)
        db.commit()

    overrides = {}
    event_dict = {
        "type": payload.type,
        "location_id": payload.location_id,
        "value": payload.value,
    }

    if payload.type == "escalate_rain":
        if payload.location_id and payload.value is not None:
            overrides[f"rain_override_{payload.location_id}"] = float(payload.value)

    elif payload.type == "sensor_anomaly":
        if payload.location_id:
            node = db.scalar(select(SensorNode).where(SensorNode.location_id == payload.location_id))
            if node:
                reading = SensorReading(
                    node_id=node.node_id,
                    ts=datetime.now(timezone.utc),
                    rain_pct=85.0,
                    soil_shallow_pct=90.0,
                    soil_deep_pct=92.0,
                    crack_mm=12.0,
                    tilt_x=1.5,
                    tilt_y=0.8,
                    vibration=4.0,
                    temp_c=24.5,
                    humidity_pct=95.0,
                    level="Warning",
                )
                db.add(reading)
                db.commit()

    elif payload.type == "node_offline":
        if payload.location_id:
            node = db.scalar(select(SensorNode).where(SensorNode.location_id == payload.location_id))
            if node:
                node.status = "offline"
                db.commit()

    elif payload.type == "restore":
        overrides.clear()

    new_plan = execute_plan(
        db=db,
        incident=incident,
        as_of=incident.as_of,
        location_ids=location_ids,
        role=role,
        events=[event_dict],
        overrides=overrides,
        reason=f"Event injected: {payload.type}",
    )

    return IncidentEventResponse(plan=to_plan_schema(new_plan))


@router.get("/incidents/{id}/plans", response_model=List[PlanSummarySchema])
def list_incident_plans(
    id: int, db: Session = Depends(get_db)
) -> List[PlanSummarySchema]:
    """List all plans for an incident, version ascending (Contract §3)."""
    incident = db.scalar(select(Incident).where(Incident.id == id))
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    plans = db.scalars(
        select(Plan).where(Plan.incident_id == id).order_by(Plan.version.asc())
    ).all()
    return [to_plan_summary_schema(p) for p in plans]
