"""Periodic device health monitoring (Context §8, BE-04)."""
import asyncio
from datetime import datetime, timezone
import logging
from typing import Callable, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import SensorNode, SensorReading
from app.services.audit import append_audit
from app.services.sensors import format_iso_utc
from app.services.ws import manager

logger = logging.getLogger(__name__)


def check_device_health(
    db: Session,
    now_fn: Optional[Callable[[], datetime]] = None,
) -> int:
    """Check node last_seen timestamps and transition statuses:

    last_seen > 30 s -> stale, > 90 s -> offline.
    Returns number of status transitions.
    """
    if now_fn is None:
        now_fn = lambda: datetime.now(timezone.utc)  # noqa: E731

    current_time = now_fn()
    nodes = db.scalars(select(SensorNode)).all()
    transitions = 0

    for node in nodes:
        if node.last_seen is None:
            new_status = "offline"
        else:
            last_seen_utc = (
                node.last_seen.astimezone(timezone.utc)
                if node.last_seen.tzinfo
                else node.last_seen.replace(tzinfo=timezone.utc)
            )
            age = (current_time - last_seen_utc).total_seconds()
            if age > 90.0:
                new_status = "offline"
            elif age > 30.0:
                new_status = "stale"
            else:
                new_status = "online"

        if node.status != new_status:
            old_status = node.status
            node.status = new_status
            db.commit()
            transitions += 1

            logger.info(f"Node {node.node_id} status changed: {old_status} -> {new_status}")

            # Append tamper-evident audit entry
            append_audit(
                db=db,
                actor_role="system",
                event="node_status_changed",
                payload={
                    "node_id": node.node_id,
                    "from": old_status,
                    "to": new_status,
                    "last_seen": format_iso_utc(node.last_seen) if node.last_seen else None,
                },
            )

            # Get latest reading level for WebSocket notification
            latest_reading = db.scalar(
                select(SensorReading)
                .where(SensorReading.node_id == node.node_id)
                .order_by(SensorReading.ts.desc())
                .limit(1)
            )
            node_level = latest_reading.level if latest_reading else None

            # Broadcast node_status update via WebSocket
            manager.broadcast_threadsafe({
                "type": "node_status",
                "data": {
                    "node_id": node.node_id,
                    "status": new_status,
                    "level": node_level,
                },
            })

    return transitions


async def device_health_loop(interval_seconds: int = 10):
    """Background task loop checking device health periodically."""
    logger.info("Device health background monitor started.")
    try:
        while True:
            await asyncio.sleep(interval_seconds)
            try:
                with SessionLocal() as db:
                    check_device_health(db)
            except Exception as e:
                logger.error(f"Error in device health check loop: {e}")
    except asyncio.CancelledError:
        logger.info("Device health background monitor stopped.")
