"""Tests for BE-04 Sensors, WebSocket, Device Health and Simulator endpoints."""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Set

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AuditLog, SensorNode, SensorReading
from app.services.device_health import check_device_health

SENSOR_READING_KEYS: Set[str] = {
    "id",
    "node_id",
    "ts",
    "rain_pct",
    "soil_shallow_pct",
    "soil_deep_pct",
    "crack_mm",
    "tilt_x",
    "tilt_y",
    "vibration",
    "temp_c",
    "humidity_pct",
    "level",
}

SENSOR_NODE_KEYS: Set[str] = {
    "node_id",
    "location_id",
    "location_name",
    "status",
    "last_seen",
    "level",
    "latest",
}

INGEST_RESPONSE_KEYS: Set[str] = {
    "stored",
    "reading_id",
    "level_changed",
}


def assert_keys(obj: Dict[str, Any], expected_keys: Set[str]):
    """Assert dictionary keys exactly match the expected contract key set."""
    actual_keys = set(obj.keys())
    assert actual_keys == expected_keys, (
        f"Key mismatch! Extra: {actual_keys - expected_keys}, Missing: {expected_keys - actual_keys}"
    )


def test_telemetry_ingest_and_clamping(client: TestClient, db: Session):
    """Ingest creates reading, clamps out-of-range percentages, updates node to online."""
    payload = {
        "node_id": "node-shiradi-01",
        "rain_pct": 150.0,  # Should clamp to 100.0
        "soil_shallow_pct": -20.0,  # Should clamp to 0.0
        "soil_deep_pct": 85.5,
        "crack_mm": 1.2,
        "tilt_x": 0.3,
        "tilt_y": 0.1,
        "vibration": 0.4,
        "temp_c": 25.0,
        "humidity_pct": 120.0,  # Should clamp to 100.0
        "level": "Watch",
    }

    res = client.post("/api/sensors/ingest", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert_keys(data, INGEST_RESPONSE_KEYS)
    assert data["stored"] is True

    # Verify database record
    reading = db.scalar(select(SensorReading).where(SensorReading.id == data["reading_id"]))
    assert reading is not None
    assert reading.rain_pct == 100.0
    assert reading.soil_shallow_pct == 0.0
    assert reading.humidity_pct == 100.0
    assert reading.soil_deep_pct == 85.5

    # Verify node status updated to online
    node = db.scalar(select(SensorNode).where(SensorNode.node_id == "node-shiradi-01"))
    assert node.status == "online"
    assert node.last_seen is not None


def test_ingest_unknown_node_404(client: TestClient):
    """Ingesting telemetry for an unknown node returns 404."""
    payload = {
        "node_id": "nonexistent-node-999",
        "rain_pct": 10.0,
        "soil_shallow_pct": 20.0,
        "soil_deep_pct": 30.0,
        "crack_mm": 0.5,
        "tilt_x": 0.1,
        "tilt_y": 0.1,
        "vibration": 0.1,
        "level": "Normal",
    }
    res = client.post("/api/sensors/ingest", json=payload)
    assert res.status_code == 404


def test_warning_transition_writes_sensor_event_audit(client: TestClient, db: Session):
    """Transitioning to Warning level writes audit log entry 'sensor_event'."""
    # First ensure a Normal baseline
    client.post("/api/sensors/ingest", json={
        "node_id": "node-charmadi-01",
        "rain_pct": 10.0,
        "soil_shallow_pct": 30.0,
        "soil_deep_pct": 40.0,
        "crack_mm": 0.5,
        "tilt_x": 0.1,
        "tilt_y": 0.1,
        "vibration": 0.2,
        "level": "Normal",
    })

    # Transition to Warning
    res = client.post("/api/sensors/ingest", json={
        "node_id": "node-charmadi-01",
        "rain_pct": 80.0,
        "soil_shallow_pct": 85.0,
        "soil_deep_pct": 90.0,
        "crack_mm": 3.5,
        "tilt_x": 1.5,
        "tilt_y": 0.8,
        "vibration": 1.2,
        "level": "Warning",
    })
    assert res.status_code == 200
    assert res.json()["level_changed"] is True

    # Check audit log entry
    audit_entry = db.scalar(
        select(AuditLog)
        .where(AuditLog.event == "sensor_event")
        .order_by(AuditLog.seq.desc())
        .limit(1)
    )
    assert audit_entry is not None
    assert audit_entry.actor_role == "system"
    assert "node-charmadi-01" in audit_entry.payload_json
    assert "Warning" in audit_entry.payload_json


def test_device_health_stale_and_offline_transitions(db: Session):
    """Device health monitor transitions nodes to stale (>30s) and offline (>90s) with injectable clock."""
    base_time = datetime(2024, 7, 31, 12, 0, 0, tzinfo=timezone.utc)
    node = db.scalar(select(SensorNode).where(SensorNode.node_id == "node-agumbe-01"))

    # 1. Active: last seen 10s ago -> online
    node.last_seen = base_time - timedelta(seconds=10)
    node.status = "stale"
    db.commit()
    check_device_health(db, now_fn=lambda: base_time)
    assert node.status == "online"

    # 2. Stale: last seen 45s ago (> 30s) -> stale
    node.last_seen = base_time - timedelta(seconds=45)
    db.commit()
    check_device_health(db, now_fn=lambda: base_time)
    assert node.status == "stale"

    # 3. Offline: last seen 120s ago (> 90s) -> offline
    node.last_seen = base_time - timedelta(seconds=120)
    db.commit()
    check_device_health(db, now_fn=lambda: base_time)
    assert node.status == "offline"


def test_sensor_nodes_endpoint_keys(client: TestClient):
    """GET /api/sensors/nodes matches SensorNode contract keys."""
    res = client.get("/api/sensors/nodes")
    assert res.status_code == 200
    nodes = res.json()
    assert len(nodes) == 3
    for node in nodes:
        assert_keys(node, SENSOR_NODE_KEYS)
        if node["latest"]:
            assert_keys(node["latest"], SENSOR_READING_KEYS)


def test_sensor_readings_endpoint_keys_and_ordering(client: TestClient):
    """GET /api/sensors/{node_id}/readings returns readings in oldest-first order."""
    # Insert multiple readings with distinct timestamps
    for i in range(3):
        client.post("/api/sensors/ingest", json={
            "node_id": "node-shiradi-01",
            "ts": f"2024-07-31T10:0{i}:00Z",
            "rain_pct": 20.0 + i,
            "soil_shallow_pct": 40.0,
            "soil_deep_pct": 50.0,
            "crack_mm": 0.5,
            "tilt_x": 0.1,
            "tilt_y": 0.1,
            "vibration": 0.1,
            "level": "Normal",
        })

    res = client.get("/api/sensors/node-shiradi-01/readings?limit=10")
    assert res.status_code == 200
    readings = res.json()
    assert len(readings) >= 3
    for r in readings:
        assert_keys(r, SENSOR_READING_KEYS)

    # Verify oldest first (ascending timestamps)
    ts_list = [r["ts"] for r in readings]
    assert ts_list == sorted(ts_list)


def test_websocket_ping_pong_and_telemetry(client: TestClient):
    """WebSocket handles ping/pong and receives live telemetry upon ingest."""
    with client.websocket_connect("/ws/live") as ws:
        # Ping / pong test
        ws.send_json({"type": "ping"})
        pong_msg = ws.receive_json()
        assert pong_msg == {"type": "pong", "data": {}}

        # Ingest reading via HTTP
        res = client.post("/api/sensors/ingest", json={
            "node_id": "node-shiradi-01",
            "rain_pct": 45.0,
            "soil_shallow_pct": 55.0,
            "soil_deep_pct": 65.0,
            "crack_mm": 0.8,
            "tilt_x": 0.2,
            "tilt_y": 0.1,
            "vibration": 0.3,
            "level": "Watch",
        })
        assert res.status_code == 200

        # Receive telemetry push
        telemetry_event = ws.receive_json()
        assert telemetry_event["type"] in ("telemetry", "node_status")
        if telemetry_event["type"] == "telemetry":
            assert telemetry_event["data"]["reading"]["node_id"] == "node-shiradi-01"
            assert_keys(telemetry_event["data"]["reading"], SENSOR_READING_KEYS)
