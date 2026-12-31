"""Dispatcher execution service with human approval safety gate (Context §2, §3, BE-07)."""
from datetime import datetime, timezone
import json
import logging
from typing import Any, Dict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Alert, Approval, DeviceCommand, Location, Plan, SensorNode
from app.services.audit import append_audit
from app.services.cap import generate_cap_xml
from app.services.signer import sign_command
from app.services.ws import manager

logger = logging.getLogger(__name__)


def execute_dispatch(plan: Plan, db: Session) -> Dict[str, int]:
    """Execute plan dispatch (alerts and device commands).

    SAFETY CRITICAL: Strictly refuses execution unless an Approval record
    with decision='Approve' exists for this exact plan ID.
    """
    # 1. Human gate assertion
    approval = db.scalar(
        select(Approval).where(
            Approval.plan_id == plan.id,
            Approval.decision == "Approve",
        )
    )
    if not approval:
        raise PermissionError(
            f"Safety violation: Cannot dispatch Plan {plan.id} without an explicit human Approval record."
        )

    summary_data = json.loads(plan.summary_json or "{}")
    actions = summary_data.get("actions", [])
    top_instruction = (
        actions[0]["description"] if actions else "Follow DDMA emergency guidelines."
    )

    # 2. Update alerts: Drafted -> Approved -> Dispatched
    dispatched_alerts_count = 0
    for alert in plan.alerts:
        alert.status = "Dispatched"
        alert.reviewed = True

        # Generate CAP XML if not present
        if not alert.cap_xml:
            loc = db.scalar(select(Location).where(Location.id == alert.location_id))
            if not loc:
                loc = db.scalar(select(Location).limit(1))
            alert.cap_xml = generate_cap_xml(
                alert=alert,
                location=loc,
                plan_version=plan.version,
                instruction=top_instruction,
            )

        dispatched_alerts_count += 1
        logger.info(
            f"SIMULATED DISPATCH: Alert {alert.id} ({alert.language}) dispatched for {alert.location_name}"
        )

    append_audit(
        db=db,
        actor_role="system",
        event="alerts_dispatched",
        payload={
            "plan_id": plan.id,
            "version": plan.version,
            "alerts_count": dispatched_alerts_count,
        },
    )

    # 3. Create device commands for linked sensor nodes at Red or Orange locations
    affected = summary_data.get("affected", [])
    dispatched_commands_count = 0

    for aff in affected:
        loc_id = aff["location_id"]
        loc_level = aff["level"]

        if loc_level not in ("Red", "Orange"):
            continue

        action = "ALERT_CRITICAL" if loc_level == "Red" else "ALERT_HIGH"

        node = db.scalar(
            select(SensorNode).where(SensorNode.location_id == loc_id)
        )
        if not node:
            continue

        cmd = DeviceCommand(
            node_id=node.node_id,
            action=action,
            plan_id=plan.id,
            plan_version=plan.version,
            signature="",  # Temporary, populated after flush provides ID
            delivery="queued",  # Time limit constraint: HTTP polling delivery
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
        dispatched_commands_count += 1

    # Plan status becomes Dispatched
    plan.status = "Dispatched"
    db.commit()

    append_audit(
        db=db,
        actor_role="system",
        event="commands_dispatched",
        payload={
            "plan_id": plan.id,
            "version": plan.version,
            "commands_count": dispatched_commands_count,
        },
    )

    # Broadcast WS alert dispatched event per Contract §4
    manager.broadcast_threadsafe({
        "type": "alert",
        "data": {"event": "dispatched"},
    })

    return {
        "alerts": dispatched_alerts_count,
        "commands": dispatched_commands_count,
    }
