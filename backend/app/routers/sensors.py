"""Sensor network endpoints matching api-contract.md."""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.models import Alert, DeviceCommand, Location, SensorNode, SensorReading
from app.schemas import (
    CommandAckRequest,
    CommandAckResponse,
    DeviceCommandSchema,
    IngestResponse,
    SensorNodeSchema,
    SensorReadingSchema,
    TelemetryIn,
)
from app.services.audit import append_audit
from app.services.sensors import format_iso_utc, ingest_reading
from app.services.ws import manager

router = APIRouter(prefix="/sensors", tags=["sensors"])

_LORA_PACKETS: List[Dict[str, Any]] = []


class LoRaRxPacketIn(BaseModel):
    """Software LoRa gateway RX frame forwarded by lora_server.py."""

    node_id: str = "node-shiradi-01"
    seq: int
    hop: str = "NODE -> HILL_RELAY -> LORA_SERVER"
    freq_mhz: int = 433
    sf: int = 10
    bw_khz: int = 125
    distance_km: float = 6.4
    rssi_dbm: float
    snr_db: float
    toa_ms: float
    crc_ok: bool
    payload_bytes: int = 22
    hex_frame: str
    decoded: Dict[str, Any]
    offline_mode: bool = True
    tilt_x: Optional[float] = None
    tilt_y: Optional[float] = None
    soil_shallow_pct: Optional[float] = None
    level: Optional[str] = None


@router.get("/nodes", response_model=List[SensorNodeSchema])
def list_sensor_nodes(db: Session = Depends(get_db)) -> List[SensorNodeSchema]:
    """List all deployed sensor nodes with latest telemetry reading and status."""
    stmt = select(SensorNode).options(joinedload(SensorNode.location)).order_by(SensorNode.id.asc())
    nodes = db.scalars(stmt).all()

    result = []
    for node in nodes:
        # Get latest reading for node
        latest_reading = db.scalar(
            select(SensorReading)
            .where(SensorReading.node_id == node.node_id)
            .order_by(SensorReading.ts.desc())
            .limit(1)
        )

        latest_schema = None
        current_level = None
        if latest_reading:
            current_level = latest_reading.level
            latest_schema = SensorReadingSchema(
                id=latest_reading.id,
                node_id=latest_reading.node_id,
                ts=format_iso_utc(latest_reading.ts),
                rain_pct=latest_reading.rain_pct,
                soil_shallow_pct=latest_reading.soil_shallow_pct,
                soil_deep_pct=latest_reading.soil_deep_pct,
                crack_mm=latest_reading.crack_mm,
                tilt_x=latest_reading.tilt_x,
                tilt_y=latest_reading.tilt_y,
                vibration=latest_reading.vibration,
                temp_c=latest_reading.temp_c,
                humidity_pct=latest_reading.humidity_pct,
                level=latest_reading.level,
            )

        result.append(
            SensorNodeSchema(
                node_id=node.node_id,
                location_id=node.location_id,
                location_name=node.location.name if node.location else "",
                status=node.status,
                last_seen=format_iso_utc(node.last_seen) if node.last_seen else None,
                level=current_level,
                latest=latest_schema,
            )
        )
    return result


@router.get("/{node_id}/readings", response_model=List[SensorReadingSchema])
def get_node_readings(
    node_id: str,
    limit: int = Query(120, ge=1, le=1000, description="Max readings to return (oldest first)"),
    db: Session = Depends(get_db),
) -> List[SensorReadingSchema]:
    """Get sensor readings for a node, oldest first."""
    node = db.scalar(select(SensorNode).where(SensorNode.node_id == node_id))
    if not node:
        raise HTTPException(status_code=404, detail=f"Sensor node '{node_id}' not found")

    # Fetch newest first up to limit, then reverse so returned array is oldest first
    stmt = (
        select(SensorReading)
        .where(SensorReading.node_id == node_id)
        .order_by(SensorReading.ts.desc())
        .limit(limit)
    )
    readings = db.scalars(stmt).all()
    readings_chronological = list(reversed(readings))

    return [
        SensorReadingSchema(
            id=r.id,
            node_id=r.node_id,
            ts=format_iso_utc(r.ts),
            rain_pct=r.rain_pct,
            soil_shallow_pct=r.soil_shallow_pct,
            soil_deep_pct=r.soil_deep_pct,
            crack_mm=r.crack_mm,
            tilt_x=r.tilt_x,
            tilt_y=r.tilt_y,
            vibration=r.vibration,
            temp_c=r.temp_c,
            humidity_pct=r.humidity_pct,
            level=r.level,
        )
        for r in readings_chronological
    ]


@router.post("/ingest", response_model=IngestResponse)
def ingest_sensor_telemetry(
    telemetry: TelemetryIn,
    db: Session = Depends(get_db),
) -> IngestResponse:
    """Ingest live sensor telemetry from HTTP or simulator."""
    res = ingest_reading(db, telemetry)
    return IngestResponse(**res)


@router.get("/{node_id}/commands", response_model=List[DeviceCommandSchema])
def get_node_commands(
    node_id: str,
    pending: bool = Query(True, description="Filter for pending/unacked commands"),
    db: Session = Depends(get_db),
) -> List[DeviceCommandSchema]:
    """Get pending device commands for node (stub for BE-07)."""
    node = db.scalar(select(SensorNode).where(SensorNode.node_id == node_id))
    if not node:
        raise HTTPException(status_code=404, detail=f"Sensor node '{node_id}' not found")

    stmt = select(DeviceCommand).where(DeviceCommand.node_id == node_id)
    if pending:
        stmt = stmt.where(DeviceCommand.acked == False)  # noqa: E712
    stmt = stmt.order_by(DeviceCommand.created_at.asc())
    commands = db.scalars(stmt).all()

    return [
        DeviceCommandSchema(
            id=c.id,
            command_id=str(c.id),
            node_id=c.node_id,
            action=c.action,
            plan_id=c.plan_id,
            plan_version=c.plan_version,
            signature=c.signature,
            delivery=c.delivery,
            acked=c.acked,
            created_at=format_iso_utc(c.created_at),
            acked_at=format_iso_utc(c.acked_at) if c.acked_at else None,
        )
        for c in commands
    ]


@router.post("/ack", response_model=CommandAckResponse)
def acknowledge_command(
    ack: CommandAckRequest,
    db: Session = Depends(get_db),
) -> CommandAckResponse:
    """Acknowledge executed device command, update matching alerts to Acknowledged, and audit (Contract §3)."""
    try:
        cmd_id = int(ack.command_id)
        cmd = db.scalar(select(DeviceCommand).where(DeviceCommand.id == cmd_id))
    except ValueError:
        cmd = None

    if not cmd:
        raise HTTPException(status_code=404, detail=f"Device command '{ack.command_id}' not found")

    cmd.acked = True
    cmd.acked_at = datetime.now(timezone.utc)

    # Find node to resolve location
    node = db.scalar(select(SensorNode).where(SensorNode.node_id == cmd.node_id))
    if node and node.location_id:
        # Update matching alerts for that location to Acknowledged
        matching_alerts = db.scalars(
            select(Alert).where(
                Alert.plan_id == cmd.plan_id,
                Alert.location_id == node.location_id,
            )
        ).all()
        for al in matching_alerts:
            al.status = "Acknowledged"

    db.commit()

    # Tamper-evident audit log
    append_audit(
        db=db,
        actor_role="system",
        event="command_acked",
        payload={
            "command_id": ack.command_id,
            "node_id": cmd.node_id,
            "plan_id": cmd.plan_id,
            "action": cmd.action,
        },
    )

    # Broadcast WebSocket alert event per Contract §4
    manager.broadcast_threadsafe({
        "type": "alert",
        "data": {
            "event": "acked",
            "command_id": ack.command_id,
            "node_id": cmd.node_id,
        },
    })

    return CommandAckResponse(acked=True)


@router.get("/lora/packets")
def list_lora_packets(limit: int = Query(40, ge=1, le=100)) -> List[Dict[str, Any]]:
    """Return recent software LoRa gateway RX packets (newest first)."""
    return _LORA_PACKETS[:limit]


@router.post("/lora/rx")
def ingest_lora_rx_packet(
    pkt: LoRaRxPacketIn,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Receive a LoRa frame from the software LoRa gateway, broadcast over WS, and ingest valid readings."""
    ts_str = datetime.now(timezone.utc).strftime("%H:%M:%S")
    entry: Dict[str, Any] = {
        "node_id": pkt.node_id,
        "seq": pkt.seq,
        "ts": ts_str,
        "hop": pkt.hop,
        "freqMhz": pkt.freq_mhz,
        "sf": pkt.sf,
        "bwKhz": pkt.bw_khz,
        "rssiDbm": pkt.rssi_dbm,
        "snrDb": pkt.snr_db,
        "toaMs": pkt.toa_ms,
        "crcOk": pkt.crc_ok,
        "payloadBytes": pkt.payload_bytes,
        "hexFrame": pkt.hex_frame,
        "decoded": pkt.decoded,
        "offlineMode": pkt.offline_mode,
    }
    _LORA_PACKETS.insert(0, entry)
    if len(_LORA_PACKETS) > 50:
        del _LORA_PACKETS[50:]

    manager.broadcast_threadsafe({"type": "lora_packet", "data": entry})

    ingested = False
    if pkt.crc_ok:
        d = pkt.decoded
        soil_deep = float(d.get("soilPct", 40.0))
        soil_shallow = float(pkt.soil_shallow_pct if pkt.soil_shallow_pct is not None else soil_deep)
        tilt_deg = float(d.get("tiltDeg", 0.0))
        telemetry = TelemetryIn(
            node_id=pkt.node_id,
            ts=format_iso_utc(datetime.now(timezone.utc)),
            rain_pct=float(d.get("rainPct", 0.0)),
            soil_shallow_pct=soil_shallow,
            soil_deep_pct=soil_deep,
            crack_mm=float(d.get("crackMm", 0.0)),
            tilt_x=float(pkt.tilt_x if pkt.tilt_x is not None else tilt_deg),
            tilt_y=float(pkt.tilt_y if pkt.tilt_y is not None else 0.0),
            vibration=float(d.get("vibration", 0.0)),
            temp_c=float(d["tempC"]) if d.get("tempC") is not None else None,
            humidity_pct=float(d["humidityPct"]) if d.get("humidityPct") is not None else None,
            level=pkt.level if pkt.level in ("Normal", "Watch", "Warning", "Critical") else None,
        )
        ingest_reading(db, telemetry)
        ingested = True

    return {"accepted": True, "crc_ok": pkt.crc_ok, "ingested": ingested, "packet": entry}
