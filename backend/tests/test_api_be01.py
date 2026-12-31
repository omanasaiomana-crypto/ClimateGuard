"""Tests for BE-01 API endpoints matching api-contract.md."""
from typing import Any, Dict, Set
from fastapi.testclient import TestClient

LOCATION_SUMMARY_KEYS: Set[str] = {
    "id",
    "name",
    "district",
    "lat",
    "lon",
    "elevation_m",
    "slope_deg",
    "population_5km",
    "road_name",
    "level",
    "risk_score",
    "fs",
}

OBSERVATION_KEYS: Set[str] = {
    "date",
    "rain_mm",
    "tmax_c",
    "tmin_c",
    "humidity_pct",
    "sm_shallow_pct",
    "sm_deep_pct",
    "landslide",
}

AUDIT_ENTRY_KEYS: Set[str] = {
    "seq",
    "ts",
    "actor_role",
    "event",
    "payload",
    "prev_hash",
    "hash",
}

META_KEYS: Set[str] = {
    "as_of",
    "date_min",
    "date_max",
    "locations",
    "observations",
    "landslide_days",
    "mqtt_enabled",
    "mqtt_connected",
    "llm_enabled",
    "model",
}

AUDIT_VERIFY_KEYS: Set[str] = {
    "valid",
    "checked",
    "first_bad_seq",
}


def assert_keys(obj: Dict[str, Any], expected_keys: Set[str]):
    """Assert dictionary keys exactly match the expected contract key set."""
    actual_keys = set(obj.keys())
    assert actual_keys == expected_keys, (
        f"Key mismatch! Extra: {actual_keys - expected_keys}, Missing: {expected_keys - actual_keys}"
    )


def test_meta_endpoint(client: TestClient):
    """GET /api/meta returns status 200 and matches the contract shape exactly."""
    res = client.get("/api/meta")
    assert res.status_code == 200
    data = res.json()
    assert_keys(data, META_KEYS)
    assert data["locations"] == 30
    assert data["observations"] == 3660
    assert data["landslide_days"] == 102
    assert data["date_min"] == "2024-06-01"
    assert data["date_max"] == "2024-09-30"


def test_locations_list_endpoint(client: TestClient):
    """GET /api/locations returns 30 items with contract-matching keys."""
    res = client.get("/api/locations")
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 30
    for item in items:
        assert_keys(item, LOCATION_SUMMARY_KEYS)
        assert item["level"] in {"Green", "Yellow", "Orange", "Red"}
        assert isinstance(item["risk_score"], int)
        assert isinstance(item["fs"], (int, float))


def test_location_by_id_endpoint(client: TestClient):
    """GET /api/locations/{id} returns single location or 404."""
    res = client.get("/api/locations/1")
    assert res.status_code == 200
    assert_keys(res.json(), LOCATION_SUMMARY_KEYS)

    res_404 = client.get("/api/locations/999")
    assert res_404.status_code == 404
    assert "detail" in res_404.json()


def test_location_observations_endpoint(client: TestClient):
    """GET /api/locations/{id}/observations returns 122 observations sorted date ascending."""
    res = client.get("/api/locations/1/observations")
    assert res.status_code == 200
    obs_list = res.json()
    assert len(obs_list) == 122
    for obs in obs_list:
        assert_keys(obs, OBSERVATION_KEYS)

    # Verify ascending order
    dates = [obs["date"] for obs in obs_list]
    assert dates == sorted(dates)

    # Test date filtering
    res_filtered = client.get("/api/locations/1/observations?start=2024-07-01&end=2024-07-31")
    assert res_filtered.status_code == 200
    filtered_list = res_filtered.json()
    assert len(filtered_list) == 31
    assert all("2024-07-01" <= obs["date"] <= "2024-07-31" for obs in filtered_list)

    # 404 for unknown location
    res_404 = client.get("/api/locations/999/observations")
    assert res_404.status_code == 404


def test_as_of_validation(client: TestClient):
    """Verify as_of validation: 400 outside 2024-06-01 .. 2024-09-30 or invalid format."""
    # Valid as_of
    assert client.get("/api/locations?as_of=2024-06-01").status_code == 200
    assert client.get("/api/locations?as_of=2024-09-30").status_code == 200

    # Invalid: before range
    res_before = client.get("/api/locations?as_of=2024-05-31")
    assert res_before.status_code == 400
    assert "detail" in res_before.json()

    # Invalid: after range
    res_after = client.get("/api/locations?as_of=2024-10-01")
    assert res_after.status_code == 400

    # Invalid: bad date string
    res_bad = client.get("/api/locations?as_of=invalid-date")
    assert res_bad.status_code == 400


def test_audit_endpoints(client: TestClient):
    """Test audit list and verify endpoints."""
    res_list = client.get("/api/audit?limit=10")
    assert res_list.status_code == 200
    entries = res_list.json()
    assert len(entries) >= 1
    for entry in entries:
        assert_keys(entry, AUDIT_ENTRY_KEYS)
        assert entry["ts"].endswith("Z")

    res_verify = client.get("/api/audit/verify")
    assert res_verify.status_code == 200
    data = res_verify.json()
    assert_keys(data, AUDIT_VERIFY_KEYS)
    assert data["valid"] is True
    assert data["checked"] >= 1
    assert data["first_bad_seq"] is None


def test_role_header_validation(client: TestClient):
    """Test X-Role header handling: default Operator, allow Approver/Field Reporter, 400 for unknown."""
    # Default without header -> 200
    assert client.get("/api/health").status_code == 200

    # Valid roles
    assert client.get("/api/health", headers={"X-Role": "Operator"}).status_code == 200
    assert client.get("/api/health", headers={"X-Role": "Approver"}).status_code == 200
    assert client.get("/api/health", headers={"X-Role": "Field Reporter"}).status_code == 200

    # Invalid role -> 400
    res_bad = client.get("/api/health", headers={"X-Role": "SuperAdmin"})
    assert res_bad.status_code == 400
    assert "detail" in res_bad.json()

