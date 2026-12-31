"""Sensor telemetry ingest and device state management (Contract §2, §3, §4)."""
from datetime import datetime, timezone
import logging
from typing import Any, Dict

from fastapi import HTTPException
import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SensorNode, SensorReading
from app.schemas import TelemetryIn
from app.services.events import on_sensor_event
from app.services.ws import manager

logger = logging.getLogger(__name__)


def format_iso_utc(dt: datetime) -> str:
    """Format datetime as ISO 8601 UTC ending with Z."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_ts(ts_val: Any) -> datetime:
    """Parse timestamp into UTC datetime."""
    if ts_val is None:
        return datetime.now(timezone.utc)
    if isinstance(ts_val, datetime):
        if ts_val.tzinfo is None:
            return ts_val.replace(tzinfo=timezone.utc)
        return ts_val.astimezone(timezone.utc)
    if isinstance(ts_val, str):
        # Normalize trailing Z for fromisoformat if needed
        clean = ts_val.replace("Z", "+00:00")
        try:
            parsed = datetime.fromisoformat(clean)
            if parsed.tzinfo is None:
                return parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc)
        except Exception:
            return datetime.now(timezone.utc)
    return datetime.now(timezone.utc)


def ingest_reading(db: Session, telemetry_in: TelemetryIn) -> Dict[str, Any]:
    """Ingest sensor reading: clamp values, detect level transition, broadcast WebSocket, update node."""
    node = db.scalar(select(SensorNode).where(SensorNode.node_id == telemetry_in.node_id))
    if not node:
        raise HTTPException(status_code=404, detail=f"Sensor node '{telemetry_in.node_id}' not found")

    ts = parse_ts(telemetry_in.ts)

    # Clamp percentages 0..100
    rain_pct = float(np.clip(telemetry_in.rain_pct, 0.0, 100.0))
    soil_shallow_pct = float(np.clip(telemetry_in.soil_shallow_pct, 0.0, 100.0))
    soil_deep_pct = float(np.clip(telemetry_in.soil_deep_pct, 0.0, 100.0))
    humidity_pct = (
        float(np.clip(telemetry_in.humidity_pct, 0.0, 100.0))
        if telemetry_in.humidity_pct is not None
        else None
    )

    # Detect level transition vs previous reading for this node
    prev_reading = db.scalar(
        select(SensorReading)
        .where(SensorReading.node_id == telemetry_in.node_id)
        .order_by(SensorReading.ts.desc())
        .limit(1)
    )
    prev_level = prev_reading.level if prev_reading else None
    level_changed = (prev_level != telemetry_in.level)

    # Update node status & last seen
    node.status = "online"
    node.last_seen = ts

    # Create and persist reading
    reading = SensorReading(
        node_id=telemetry_in.node_id,
        ts=ts,
        rain_pct=rain_pct,
        soil_shallow_pct=soil_shallow_pct,
        soil_deep_pct=soil_deep_pct,
        crack_mm=float(telemetry_in.crack_mm),
        tilt_x=float(telemetry_in.tilt_x),
        tilt_y=float(telemetry_in.tilt_y),
        vibration=float(telemetry_in.vibration),
        temp_c=float(telemetry_in.temp_c) if telemetry_in.temp_c is not None else None,
        humidity_pct=humidity_pct,
        level=telemetry_in.level,
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)

    reading_dict = {
        "id": reading.id,
        "node_id": reading.node_id,
        "ts": format_iso_utc(reading.ts),
        "rain_pct": reading.rain_pct,
        "soil_shallow_pct": reading.soil_shallow_pct,
        "soil_deep_pct": reading.soil_deep_pct,
        "crack_mm": reading.crack_mm,
        "tilt_x": reading.tilt_x,
        "tilt_y": reading.tilt_y,
        "vibration": reading.vibration,
        "temp_c": reading.temp_c,
        "humidity_pct": reading.humidity_pct,
        "level": reading.level,
    }

    # Level transition handling
    if level_changed:
        manager.broadcast_threadsafe({
            "type": "node_status",
            "data": {
                "node_id": node.node_id,
                "status": "online",
                "level": reading.level,
            },
        })
        if reading.level in ("Warning", "Critical"):
            on_sensor_event(db, node.node_id, reading)

    # Always broadcast telemetry reading
    manager.broadcast_threadsafe({
        "type": "telemetry",
        "data": {
            "reading": reading_dict,
        },
    })

    return {
        "stored": True,
        "reading_id": reading.id,
        "level_changed": level_changed,
    }
