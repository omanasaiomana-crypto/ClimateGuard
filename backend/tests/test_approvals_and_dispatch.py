"""Guard tests for BE-07: Human Approval Gate, CAP XML, Signatures, and Device Commands."""
import xml.etree.ElementTree as ET
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Alert, Approval, Location, Plan
from app.services.audit import verify_chain
from app.services.cap import generate_cap_xml
from app.services.dispatch import execute_dispatch
from app.services.signer import sign_command, verify_signature


def create_sample_plan(client: TestClient) -> int:
    """Helper to create an incident and return the initial plan ID."""
    resp = client.post(
        "/api/incidents",
        json={"title": "Monsoon Safety Gate Test", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["plan"]["id"]


def test_operator_cannot_approve_403(client: TestClient):
    """Operator role is rejected with 403 when attempting plan decision."""
    plan_id = create_sample_plan(client)

    payload = {"decision": "Approve", "notes": "Operator attempting approval"}
    resp = client.post(
        f"/api/plans/{plan_id}/decision",
        json=payload,
        headers={"X-Role": "Operator"},
    )
    assert resp.status_code == 403
    assert "Approver role" in resp.json()["detail"]


def test_cannot_decide_superseded_409(client: TestClient):
    """Attempting a decision on a plan not in PendingApproval status returns 409."""
    # Create incident with Plan V1
    resp1 = client.post(
        "/api/incidents",
        json={"title": "Superseded Decision Test", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )
    inc_id = resp1.json()["incident"]["id"]
    loc_id = resp1.json()["incident"]["location_ids"][0]
    v1_id = resp1.json()["plan"]["id"]

    # Inject event to create V2 and supersede V1
    client.post(
        f"/api/incidents/{inc_id}/events",
        json={"type": "escalate_rain", "location_id": loc_id, "value": 50.0},
        headers={"X-Role": "Operator"},
    )

    # Attempt to decide on superseded V1
    resp_decide = client.post(
        f"/api/plans/{v1_id}/decision",
        json={"decision": "Approve", "notes": "Late approval on superseded plan"},
        headers={"X-Role": "Approver"},
    )
    assert resp_decide.status_code == 409
    assert "PendingApproval" in resp_decide.json()["detail"]


def test_request_changes_needs_notes_422(client: TestClient):
    """Decision 'RequestChanges' without notes returns 422 validation error."""
    plan_id = create_sample_plan(client)

    payload = {"decision": "RequestChanges", "notes": "   "}
    resp = client.post(
        f"/api/plans/{plan_id}/decision",
        json=payload,
        headers={"X-Role": "Approver"},
    )
    assert resp.status_code == 422
    assert "Notes are required" in resp.json()["detail"]


def test_no_dispatch_without_approval(db: Session, client: TestClient):
    """Calling execute_dispatch directly without human approval strictly raises PermissionError."""
    plan_id = create_sample_plan(client)
    plan = db.get(Plan, plan_id)
    assert plan is not None

    with pytest.raises(PermissionError) as exc_info:
        execute_dispatch(plan, db)

    assert "Safety violation" in str(exc_info.value)
    assert "explicit human Approval record" in str(exc_info.value)


def test_signature_tamper_detected():
    """Modifying command parameters or signature fails verification."""
    secret = "test-secret-key"
    cmd_id = "101"
    node_id = "node-shiradi-01"
    action = "ALERT_CRITICAL"
    plan_id = 5
    plan_version = 1

    valid_sig = sign_command(cmd_id, node_id, action, plan_id, plan_version, secret)
    assert verify_signature(valid_sig, cmd_id, node_id, action, plan_id, plan_version, secret) is True

    # Tamper action: CRITICAL -> RESTORE
    assert verify_signature(valid_sig, cmd_id, node_id, "RESTORE", plan_id, plan_version, secret) is False

    # Tamper node ID
    assert verify_signature(valid_sig, cmd_id, "node-charmadi-01", action, plan_id, plan_version, secret) is False

    # Tamper plan version
    assert verify_signature(valid_sig, cmd_id, node_id, action, plan_id, 2, secret) is False

    # Tamper signature characters
    tampered_sig = ("0" if valid_sig[0] != "0" else "1") + valid_sig[1:]
    assert verify_signature(tampered_sig, cmd_id, node_id, action, plan_id, plan_version, secret) is False


def test_cap_structure_and_exercise_status(client: TestClient):
    """CAP 1.2 XML output contains valid structure and status Exercise."""
    plan_id = create_sample_plan(client)

    # Approve plan to trigger alert generation / retrieval
    client.post(
        f"/api/plans/{plan_id}/decision",
        json={"decision": "Approve", "notes": "Approved for testing CAP"},
        headers={"X-Role": "Approver"},
    )

    # Get drafted/dispatched alerts
    resp_alerts = client.get(f"/api/alerts?plan_id={plan_id}", headers={"X-Role": "Operator"})
    assert resp_alerts.status_code == 200
    alerts = resp_alerts.json()
    assert len(alerts) > 0
    first_alert = alerts[0]

    # Fetch CAP XML
    resp_cap = client.get(f"/api/alerts/{first_alert['id']}/cap")
    assert resp_cap.status_code == 200
    assert "application/xml" in resp_cap.headers["content-type"]

    xml_text = resp_cap.text
    root = ET.fromstring(xml_text)

    ns = "{urn:oasis:names:tc:emergency:cap:1.2}"
    status_elem = root.find(f"{ns}status")
    assert status_elem is not None
    assert status_elem.text == "Exercise"  # Prototype safety rule

    msg_type = root.find(f"{ns}msgType")
    assert msg_type is not None
    assert msg_type.text == "Alert"

    scope = root.find(f"{ns}scope")
    assert scope is not None
    assert scope.text == "Public"

    info = root.find(f"{ns}info")
    assert info is not None
    assert info.find(f"{ns}headline") is not None
    assert info.find(f"{ns}description") is not None
    assert info.find(f"{ns}area") is not None


def test_full_flow_approve_dispatch_ack_audit_valid(client: TestClient, db: Session):
    """End-to-end flow: Create plan -> Approve -> Dispatched -> Poll & Ack -> Acknowledged -> Audit valid."""
    # 1. Create plan
    resp_create = client.post(
        "/api/incidents",
        json={"title": "End-to-End Safety Flow", "as_of": "2024-07-31"},
        headers={"X-Role": "Operator"},
    )
    plan_id = resp_create.json()["plan"]["id"]

    # 2. Approve plan
    resp_appr = client.post(
        f"/api/plans/{plan_id}/decision",
        json={"decision": "Approve", "notes": "All actions approved by District Collector"},
        headers={"X-Role": "Approver"},
    )
    assert resp_appr.status_code == 200
    dispatched = resp_appr.json()["dispatched"]
    assert dispatched is not None
    assert dispatched["alerts"] > 0
    assert dispatched["commands"] > 0

    # 3. Check alerts are Dispatched
    resp_alerts = client.get(f"/api/alerts?plan_id={plan_id}&status=Dispatched", headers={"X-Role": "Operator"})
    assert resp_alerts.status_code == 200
    dispatched_alerts = resp_alerts.json()
    assert len(dispatched_alerts) > 0

    # 4. Check device commands are queued
    resp_cmds = client.get("/api/sensors/node-shiradi-01/commands?pending=true", headers={"X-Role": "Operator"})
    assert resp_cmds.status_code == 200
    all_cmds = resp_cmds.json()
    shiradi_cmds = [c for c in all_cmds if c["plan_id"] == plan_id]
    assert len(shiradi_cmds) > 0
    target_cmd = shiradi_cmds[0]
    assert target_cmd["delivery"] == "queued"
    assert target_cmd["acked"] is False

    # 5. Acknowledge command
    resp_ack = client.post(
        "/api/sensors/ack",
        json={"command_id": str(target_cmd["id"]), "status": "ok"},
        headers={"X-Role": "Operator"},
    )
    assert resp_ack.status_code == 200
    assert resp_ack.json()["acked"] is True

    # 6. Check matching alert for Shiradi Ghat became Acknowledged
    resp_acked_alerts = client.get(f"/api/alerts?plan_id={plan_id}&status=Acknowledged", headers={"X-Role": "Operator"})
    assert resp_acked_alerts.status_code == 200
    acked_alerts = resp_acked_alerts.json()
    assert len(acked_alerts) > 0

    # 7. Verify cryptographic audit chain integrity
    resp_audit = client.get("/api/audit/verify", headers={"X-Role": "Operator"})
    assert resp_audit.status_code == 200
    audit_data = resp_audit.json()
    assert audit_data["valid"] is True
    assert audit_data["first_bad_seq"] is None


def test_alert_edit_only_when_drafted(client: TestClient):
    """Alerts can only be modified while in 'Drafted' state; editing once dispatched returns 409."""
    plan_id = create_sample_plan(client)

    # Get drafted alerts
    resp_alerts = client.get(f"/api/alerts?plan_id={plan_id}&status=Drafted", headers={"X-Role": "Operator"})
    alerts = resp_alerts.json()
    assert len(alerts) > 0
    target_alert = alerts[0]

    # Edit while Drafted -> 200
    resp_edit = client.patch(
        f"/api/alerts/{target_alert['id']}",
        json={"text": "Custom human-reviewed emergency notice text."},
        headers={"X-Role": "Operator"},
    )
    assert resp_edit.status_code == 200
    assert resp_edit.json()["text"] == "Custom human-reviewed emergency notice text."
    assert resp_edit.json()["reviewed"] is True

    # Approve plan to transition alerts to Dispatched
    client.post(
        f"/api/plans/{plan_id}/decision",
        json={"decision": "Approve", "notes": "Approved"},
        headers={"X-Role": "Approver"},
    )

    # Attempt to edit once Dispatched -> 409
    resp_edit_dispatched = client.patch(
        f"/api/alerts/{target_alert['id']}",
        json={"text": "Attempting edit after dispatch"},
        headers={"X-Role": "Operator"},
    )
    assert resp_edit_dispatched.status_code == 409
    assert "must be Drafted" in resp_edit_dispatched.json()["detail"]
