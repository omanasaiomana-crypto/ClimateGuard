"""Plans router (Contract §2, §3, BE-06, BE-07)."""
from datetime import datetime, timezone
import json
import logging
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import get_role
from app.models import Approval, DeviceCommand, Plan, SensorNode
from app.schemas import (
    PlanDecisionRequest,
    PlanDecisionResponse,
    PlanRestoreResponse,
    PlanSchema,
    PlanSummarySchema,
)
from app.services.audit import append_audit
from app.services.dispatch import execute_dispatch
from app.services.plan_helpers import to_plan_schema, to_plan_summary_schema
from app.services.signer import sign_command

logger = logging.getLogger(__name__)

router = APIRouter(tags=["plans"])


@router.get("/plans/pending", response_model=List[PlanSummarySchema])
def list_pending_plans(db: Session = Depends(get_db)) -> List[PlanSummarySchema]:
    """List all plans with status PendingApproval (Contract §3)."""
    plans = db.scalars(
        select(Plan)
        .where(Plan.status == "PendingApproval")
        .order_by(Plan.created_at.desc())
    ).all()
    return [to_plan_summary_schema(p) for p in plans]


@router.get("/plans/{id}", response_model=PlanSchema)
def get_plan(id: int, db: Session = Depends(get_db)) -> PlanSchema:
    """Get full details of a specific plan by ID (Contract §3)."""
    plan = db.scalar(select(Plan).where(Plan.id == id))
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return to_plan_schema(plan)


@router.post("/plans/{id}/decision", response_model=PlanDecisionResponse)
def decide_on_plan(
    id: int,
    payload: PlanDecisionRequest,
    db: Session = Depends(get_db),
    role: str = Depends(get_role),
) -> PlanDecisionResponse:
    """Human approval gate: Approver decides (Approve, RequestChanges, Reject) on a pending plan (Contract §3)."""
    if role != "Approver":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the Approver role can decide on plans",
        )

    plan = db.scalar(select(Plan).where(Plan.id == id))
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")

    if plan.status != "PendingApproval":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot decide on plan with status '{plan.status}' (must be PendingApproval)",
        )

    if payload.decision == "RequestChanges" and not payload.notes.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Notes are required when requesting changes to a plan",
        )

    # Persist approval row
    approval = Approval(
        plan_id=plan.id,
        decision=payload.decision,
        notes=payload.notes,
        approver_role="Approver",
        created_at=datetime.now(timezone.utc),
    )
    db.add(approval)
    db.commit()

    # Tamper-evident audit entry
    audit_event_map = {
        "Approve": "plan_approved",
        "RequestChanges": "plan_changes_requested",
        "Reject": "plan_rejected",
    }
    audit_event = audit_event_map[payload.decision]
    append_audit(
        db=db,
        actor_role="Approver",
        event=audit_event,
        payload={
            "plan_id": plan.id,
            "version": plan.version,
            "decision": payload.decision,
            "notes": payload.notes,
        },
    )

    dispatched_summary = None

    if payload.decision == "Approve":
        plan.status = "Approved"
        # Supersede any older unreviewed pending plans for the same incident
        stale_pending = db.scalars(
            select(Plan).where(
                Plan.incident_id == plan.incident_id,
                Plan.id < plan.id,
                Plan.status.in_(("Draft", "PendingApproval")),
            )
        ).all()
        for sp in stale_pending:
            sp.status = "Superseded"
        db.commit()
        # Execute alert dispatch and command generation
        dispatched_counts = execute_dispatch(plan, db)
        db.refresh(plan)
        dispatched_summary = dispatched_counts
    elif payload.decision == "RequestChanges":
        plan.status = "ChangesRequested"
        db.commit()
        db.refresh(plan)
    elif payload.decision == "Reject":
        plan.status = "Rejected"
        db.commit()
        db.refresh(plan)

    return PlanDecisionResponse(
        plan=to_plan_schema(plan),
        dispatched=dispatched_summary,
    )


@router.post("/plans/{id}/restore", response_model=PlanRestoreResponse)
def restore_plan_devices(
    id: int,
    db: Session = Depends(get_db),
    role: str = Depends(get_role),
) -> PlanRestoreResponse:
    """Issue RESTORE commands for all sensor nodes associated with the plan (Approver only, Contract §3)."""
    if role != "Approver":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the Approver role can issue device restore commands",
        )

    plan = db.scalar(select(Plan).where(Plan.id == id))
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")

    summary_data = json.loads(plan.summary_json or "{}")
    affected = summary_data.get("affected", [])
    commands_issued = 0

    for aff in affected:
        loc_id = aff["location_id"]
        node = db.scalar(select(SensorNode).where(SensorNode.location_id == loc_id))
        if not node:
            continue

        cmd = DeviceCommand(
            node_id=node.node_id,
            action="RESTORE",
            plan_id=plan.id,
            plan_version=plan.version,
            signature="",
            delivery="queued",
            acked=False,
            created_at=datetime.now(timezone.utc),
        )
        db.add(cmd)
        db.flush()

        cmd.signature = sign_command(
            command_id=str(cmd.id),
            node_id=cmd.node_id,
            action=cmd.action,
            plan_id=cmd.plan_id,
            plan_version=cmd.plan_version,
        )
        commands_issued += 1

    db.commit()

    append_audit(
        db=db,
        actor_role="Approver",
        event="commands_restored",
        payload={
            "plan_id": plan.id,
            "version": plan.version,
            "commands_count": commands_issued,
        },
    )

    return PlanRestoreResponse(commands=commands_issued)
