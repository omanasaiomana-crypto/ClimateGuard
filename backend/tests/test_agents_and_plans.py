"""Tests for BE-06: 18 Agents, Incidents, Plan Versioning, Ask Mission Control."""
import json
import pytest
from fastapi.testclient import TestClient

from app.models import Incident, Plan, SensorNode, SensorReading
from app.services import llm


def test_create_incident_v1_and_18_agents(client: TestClient):
    """POST /api/incidents creates incident and Plan V1 with all 18 agent runs."""
    payload = {
        "title": "Monsoon spell 31 Jul",
        "as_of": "2024-07-31",
    }
    response = client.post("/api/incidents", json=payload, headers={"X-Role": "Operator"})
    assert response.status_code == 201, response.text
    data = response.json()

    # Assert contract keys on incident
    assert "incident" in data
    assert "plan" in data

    incident = data["incident"]
    assert incident["title"] == "Monsoon spell 31 Jul"
    assert incident["status"] == "Open"
    assert incident["as_of"] == "2024-07-31"
    assert len(incident["location_ids"]) > 0
    assert incident["latest_plan_id"] is not None
    assert incident["latest_version"] == 1

    # Assert plan structure
    plan = data["plan"]
    assert plan["version"] == 1
    assert plan["status"] == "PendingApproval"
    assert plan["level"] in ("Green", "Yellow", "Orange", "Red")
    assert 0 <= plan["risk_score"] <= 100
    assert plan["diff"] is None  # V1 diff must be null per contract

    # Check 18 agent runs
    agent_runs = plan["agent_runs"]
    assert len(agent_runs) == 18, f"Expected 18 agent runs, got {len(agent_runs)}"
    agent_names = {ar["agent"] for ar in agent_runs}
    expected_agents = {
        "sentinel", "data_fusion", "terrain", "device_health", "field_intel",
        "simulation", "hazard_interaction", "risk_analyst", "impact", "route",
        "resource", "verifier", "planner", "dispatcher", "learner",
        "climate_advisor", "ask_mission_control", "orchestrator",
    }
    assert agent_names == expected_agents

    for ar in agent_runs:
        assert ar["status"] in ("ran", "reused", "skipped")
        assert ar["latency_ms"] >= 0
        assert 0.0 <= ar["confidence"] <= 1.0
        assert ar["started_at"].endswith("Z")

    # Check drafted alerts
    assert len(plan["alerts"]) > 0
    for alert in plan["alerts"]:
        assert alert["status"] == "Drafted"
        assert alert["language"] in ("en", "kn", "hi")
        assert alert["reviewed"] is False


def test_event_injection_creates_v2_with_diff_and_supersedes_v1(client: TestClient):
    """POST /api/incidents/{id}/events creates V2, supersedes V1, and computes diff."""
    # Create incident
    resp1 = client.post(
        "/api/incidents",
        json={"title": "Test Event Incident", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )
    assert resp1.status_code == 201
    inc_id = resp1.json()["incident"]["id"]
    loc_id = resp1.json()["incident"]["location_ids"][0]
    v1_id = resp1.json()["plan"]["id"]

    # Inject event as Operator
    event_payload = {
        "type": "escalate_rain",
        "location_id": loc_id,
        "value": 120.0,
    }
    resp2 = client.post(
        f"/api/incidents/{inc_id}/events",
        json=event_payload,
        headers={"X-Role": "Operator"},
    )
    assert resp2.status_code == 200, resp2.text
    plan_v2 = resp2.json()["plan"]

    assert plan_v2["version"] == 2
    assert plan_v2["status"] == "PendingApproval"

    # Verify diff is populated
    diff = plan_v2["diff"]
    assert diff is not None
    assert "risk_delta" in diff
    assert "confidence_delta" in diff
    assert "changed" in diff
    assert "actions_added" in diff
    assert "actions_removed" in diff

    # Verify V1 status is now Superseded
    resp_v1 = client.get(f"/api/plans/{v1_id}", headers={"X-Role": "Operator"})
    assert resp_v1.status_code == 200
    assert resp_v1.json()["status"] == "Superseded"

    # Verify incident plans endpoint
    resp_plans = client.get(f"/api/incidents/{inc_id}/plans", headers={"X-Role": "Operator"})
    assert resp_plans.status_code == 200
    plans_list = resp_plans.json()
    assert len(plans_list) == 2
    assert plans_list[0]["version"] == 1
    assert plans_list[0]["status"] == "Superseded"
    assert plans_list[1]["version"] == 2
    assert plans_list[1]["status"] == "PendingApproval"


def test_operator_only_role_on_event_injection(client: TestClient):
    """POST /api/incidents/{id}/events returns 403 for non-Operator roles."""
    resp1 = client.post(
        "/api/incidents",
        json={"title": "Role Test Incident", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )
    inc_id = resp1.json()["incident"]["id"]

    event_payload = {"type": "restore"}

    # Approver role -> 403
    resp_app = client.post(
        f"/api/incidents/{inc_id}/events",
        json=event_payload,
        headers={"X-Role": "Approver"},
    )
    assert resp_app.status_code == 403

    # Field Reporter role -> 403
    resp_fr = client.post(
        f"/api/incidents/{inc_id}/events",
        json=event_payload,
        headers={"X-Role": "Field Reporter"},
    )
    assert resp_fr.status_code == 403


def test_ask_mission_control_keyword_routing(client: TestClient):
    """POST /api/ask routes keywords over the active plan and provides citations."""
    # Ensure at least one plan exists
    client.post(
        "/api/incidents",
        json={"title": "Ask Test Incident", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )

    # 1. Closed roads
    resp_road = client.post(
        "/api/ask",
        json={"question": "Which roads are closed or at risk?"},
        headers={"X-Role": "Operator"},
    )
    assert resp_road.status_code == 200
    data_road = resp_road.json()
    assert "road" in data_road["answer"].lower() or "ghat" in data_road["answer"].lower()
    assert "route_agent" in data_road["sources"]

    # 2. Highest risk
    resp_risk = client.post(
        "/api/ask",
        json={"question": "What is the highest risk corridor?"},
        headers={"X-Role": "Operator"},
    )
    assert resp_risk.status_code == 200
    data_risk = resp_risk.json()
    assert "risk_analyst_agent" in data_risk["sources"]

    # 3. Population exposed
    resp_pop = client.post(
        "/api/ask",
        json={"question": "How many residents or population are exposed?"},
        headers={"X-Role": "Operator"},
    )
    assert resp_pop.status_code == 200
    data_pop = resp_pop.json()
    assert "impact_agent" in data_pop["sources"]


def test_sensor_warning_ingest_triggers_replan(client: TestClient, db):
    """Sensor reading with Warning level triggers automatic incident creation / replan."""
    from app.models import Incident

    # Close any existing open incidents to test creation of a fresh 'Sensor alert' incident
    open_incs = db.query(Incident).filter(Incident.status == "Open").all()
    for inc in open_incs:
        inc.status = "Closed"
    db.commit()

    # First ensure node is at Normal level so transition to Warning triggers level_changed
    client.post(
        "/api/sensors/ingest",
        json={
            "node_id": "node-charmadi-01",
            "rain_pct": 10.0,
            "soil_shallow_pct": 20.0,
            "soil_deep_pct": 25.0,
            "crack_mm": 0.0,
            "tilt_x": 0.0,
            "tilt_y": 0.0,
            "vibration": 0.1,
            "temp_c": 22.0,
            "humidity_pct": 60.0,
            "level": "Normal",
        },
        headers={"X-Role": "Operator"},
    )

    # Ingest Warning level reading
    reading_payload = {
        "node_id": "node-charmadi-01",
        "rain_pct": 90.0,
        "soil_shallow_pct": 92.0,
        "soil_deep_pct": 94.0,
        "crack_mm": 14.5,
        "tilt_x": 1.2,
        "tilt_y": 0.8,
        "vibration": 5.0,
        "temp_c": 23.0,
        "humidity_pct": 98.0,
        "level": "Warning",
    }

    resp = client.post("/api/sensors/ingest", json=reading_payload, headers={"X-Role": "Operator"})
    assert resp.status_code == 200
    assert resp.json()["stored"] is True

    # Check incidents list to confirm a sensor incident exists
    resp_inc = client.get("/api/incidents", headers={"X-Role": "Operator"})
    assert resp_inc.status_code == 200
    incidents = resp_inc.json()
    sensor_incidents = [i for i in incidents if "Sensor alert" in i["title"] or "charmadi" in i["title"].lower()]
    assert len(sensor_incidents) > 0
    assert sensor_incidents[0]["latest_version"] >= 1


def test_deterministic_numbers_with_and_without_llm(client: TestClient, monkeypatch):
    """Plan risk score and numbers are identical whether LLM is enabled or falls back to template."""
    # 1. Run without LLM (call_llm returns None)
    monkeypatch.setattr(llm, "call_llm", lambda prompt, max_tokens=500: None)

    resp_no_llm = client.post(
        "/api/incidents",
        json={"title": "No LLM Incident", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )
    assert resp_no_llm.status_code == 201
    plan1 = resp_no_llm.json()["plan"]
    assert plan1["summary"]["narrative_source"] == "template"

    # 2. Run with simulated LLM returning a custom narrative
    monkeypatch.setattr(llm, "call_llm", lambda prompt, max_tokens=500: "Synthetic AI narrative analysis.")

    resp_with_llm = client.post(
        "/api/incidents",
        json={"title": "With LLM Incident", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )
    assert resp_with_llm.status_code == 201
    plan2 = resp_with_llm.json()["plan"]
    assert plan2["summary"]["narrative_source"] == "llm"
    assert plan2["summary"]["narrative"] == "Synthetic AI narrative analysis."

    # All numbers must match exactly
    assert plan1["risk_score"] == plan2["risk_score"]
    assert plan1["level"] == plan2["level"]
    assert plan1["confidence"]["value"] == plan2["confidence"]["value"]
    assert plan1["summary"]["population_exposed"] == plan2["summary"]["population_exposed"]
    assert len(plan1["summary"]["actions"]) == len(plan2["summary"]["actions"])
