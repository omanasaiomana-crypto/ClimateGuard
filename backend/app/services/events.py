"""System event handlers and event dispatching (Context §8, BE-04/BE-06)."""
from datetime import datetime, timezone
import json
import logging
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Incident, Location, SensorNode, SensorReading
from app.services.audit import append_audit
from app.services.ws import manager

logger = logging.getLogger(__name__)
settings = get_settings()


def on_sensor_event(db: Session, node_id: str, reading: SensorReading):
    """Handle critical or warning sensor event:

    - Log to tamper-evident audit log
    - Broadcast WS audit event
    - Trigger incident re-planning or create new sensor alert incident (BE-06).
    """
    payload = {
        "node_id": node_id,
        "reading_id": reading.id,
        "level": reading.level,
        "tilt_x": reading.tilt_x,
        "tilt_y": reading.tilt_y,
        "crack_mm": reading.crack_mm,
        "vibration": reading.vibration,
    }

    audit_entry = append_audit(
        db=db,
        actor_role="system",
        event="sensor_event",
        payload=payload,
    )

    logger.warning(
        f"Sensor anomaly event logged for {node_id}: level={reading.level} (audit seq={audit_entry.seq})"
    )

    # Broadcast audit update to connected clients
    manager.broadcast_threadsafe({
        "type": "audit",
        "data": {
            "seq": audit_entry.seq,
            "event": audit_entry.event,
        },
    })

    # BE-06: Sensor alert triggers incident re-planning
    if reading.level in ("Warning", "Critical"):
        try:
            from app.agents.orchestrator import execute_plan

            node = db.scalar(select(SensorNode).where(SensorNode.node_id == node_id))
            if not node:
                return

            loc_id = node.location_id

            # Find newest Open incident containing that node's location
            open_incidents = db.scalars(
                select(Incident).where(Incident.status == "Open").order_by(Incident.created_at.desc())
            ).all()

            target_incident = None
            for inc in open_incidents:
                if loc_id in inc.location_ids:
                    target_incident = inc
                    break

            # Create new incident if none exists
            if not target_incident:
                loc = db.scalar(select(Location).where(Location.id == loc_id))
                loc_name = loc.name if loc else f"Location {loc_id}"
                target_incident = Incident(
                    title=f"Sensor alert – {loc_name}",
                    as_of=settings.DEMO_AS_OF,
                    location_ids_json=json.dumps([loc_id]),
                    status="Open",
                    created_at=datetime.now(timezone.utc),
                )
                db.add(target_incident)
                db.commit()
                db.refresh(target_incident)

            # Re-plan with sensor anomaly event
            execute_plan(
                db=db,
                incident=target_incident,
                as_of=target_incident.as_of,
                location_ids=target_incident.location_ids,
                role="system",
                events=[{
                    "type": "sensor_anomaly",
                    "location_id": loc_id,
                    "value": reading.level,
                }],
                reason=f"Sensor alert from node {node_id} ({reading.level})",
            )
            logger.info(f"Re-planned incident {target_incident.id} on sensor event {node_id}")
        except Exception as e:
            logger.error(f"Error re-planning incident on sensor event: {e}")
