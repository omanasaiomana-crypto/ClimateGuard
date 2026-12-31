"""End-to-End full lifecycle test for ClimateGuard AI (BE-09).

Executes the complete operational scenario:
Seed -> Train -> Incident Creation -> Event Injection -> Approver Approval
-> Command Signing & Dispatch -> Sensor Device ACK -> Field Report Submission
-> Field Report Verification -> Audit Log Hash Chain Verification.
"""
import io
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Location, Observation
from app.ml.train import train_and_save


def test_full_lifecycle_e2e(client: TestClient, db: Session):
    """Test full operational lifecycle end to end."""
    # Step 1: Verify Seed
    loc_count = db.query(Location).count()
    obs_count = db.query(Observation).count()
    assert loc_count == 30, f"Expected 30 locations, got {loc_count}"
    assert obs_count == 3660, f"Expected 3,660 observations, got {obs_count}"

    # Step 2: Verify ML training
    metrics = train_and_save()
    assert metrics["roc_auc"] > 0.80

    # Step 3: Create Incident as Operator
    resp_inc = client.post(
        "/api/incidents",
        json={
            "title": "E2E Monsoonal Warning Scenario",
            "as_of": "2024-07-31",
            "location_ids": [1, 2, 3],
        },
        headers={"X-Role": "Operator"},
    )
    assert resp_inc.status_code == 201
    inc_data = resp_inc.json()
    incident_id = inc_data["incident"]["id"]
    plan_v1_id = inc_data["plan"]["id"]
    assert inc_data["plan"]["version"] == 1
    assert inc_data["plan"]["status"] == "PendingApproval"

    # Step 4: Operator Injects Event (Escalate Rain)
    resp_event = client.post(
        f"/api/incidents/{incident_id}/events",
        json={
            "type": "escalate_rain",
            "location_id": 1,
            "value": 45.0,
        },
        headers={"X-Role": "Operator"},
    )
    assert resp_event.status_code == 200
    plan_v2 = resp_event.json()["plan"]
    plan_v2_id = plan_v2["id"]
    assert plan_v2["version"] == 2
    assert plan_v2["status"] == "PendingApproval"
    assert plan_v2["diff"] is not None

    # Step 5: Approver Approves Plan v2
    resp_dec = client.post(
        f"/api/plans/{plan_v2_id}/decision",
        json={
            "decision": "Approve",
            "notes": "Approved by District Collector for emergency alert dispatch.",
        },
        headers={"X-Role": "Approver"},
    )
    assert resp_dec.status_code == 200
    decision_result = resp_dec.json()
    assert decision_result["plan"]["status"] in ("Approved", "Dispatched")
    assert decision_result["dispatched"] is not None

    # Step 6: Verify Device Commands generated and signed
    resp_cmds = client.get("/api/sensors/node-shiradi-01/commands?pending=false")
    assert resp_cmds.status_code == 200
    all_cmds = resp_cmds.json()
    target_cmds = [c for c in all_cmds if c["plan_id"] == plan_v2_id]
    assert len(target_cmds) > 0, "Expected at least 1 signed device command for Shiradi node"
    target_cmd = target_cmds[0]
    assert len(target_cmd["signature"]) == 64  # HMAC-SHA256 hex string

    # Step 7: Sensor Node Acknowledges Command via HTTP
    resp_ack = client.post(
        "/api/sensors/ack",
        json={
            "command_id": str(target_cmd["id"]),
            "status": "ok",
        },
    )
    assert resp_ack.status_code == 200
    assert resp_ack.json()["acked"] is True

    # Step 8: Field Reporter Submits Geo-tagged Report with photo
    fake_photo = io.BytesIO(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82")
    resp_fr = client.post(
        "/api/field-reports",
        data={
            "client_uuid": "e2e-reporter-uuid-001",
            "lat": 12.88,
            "lon": 75.62,
            "category": "crack",
            "description": "50mm tension crack along embankment of NH75.",
        },
        files={"photo": ("crack.png", fake_photo, "image/png")},
        headers={"X-Role": "Field Reporter"},
    )
    assert resp_fr.status_code in (200, 201)
    fr_data = resp_fr.json()
    report_id = fr_data["report"]["id"]
    assert fr_data["report"]["quarantined"] is False
    assert fr_data["report"]["verified"] is False
    assert fr_data["report"]["has_photo"] is True

    # Step 9: Operator Verifies Field Report
    resp_verify_fr = client.post(
        f"/api/field-reports/{report_id}/verify",
        headers={"X-Role": "Operator"},
    )
    assert resp_verify_fr.status_code == 200
    verified_fr = resp_verify_fr.json()
    assert verified_fr["report"]["verified"] is True
    assert verified_fr["plan_id"] is not None

    # Step 10: Verify Cryptographic Audit Chain Integrity
    resp_audit = client.get("/api/audit/verify")
    assert resp_audit.status_code == 200
    audit_data = resp_audit.json()
    assert audit_data["valid"] is True
    assert audit_data["checked"] >= 5
    assert audit_data["first_bad_seq"] is None
