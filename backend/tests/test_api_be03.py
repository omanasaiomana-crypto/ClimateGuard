"""Tests for BE-03 Risk, Location and Simulation APIs matching api-contract.md."""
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

LOCATION_RISK_KEYS: Set[str] = {
    "location_id",
    "name",
    "district",
    "as_of",
    "features",
    "fs",
    "fs_class",
    "level",
    "p_ml",
    "risk_score",
    "confidence",
    "top_drivers",
    "rule_fired",
    "landslides_to_date",
}

TIMELINE_POINT_KEYS: Set[str] = {
    "date",
    "rain_mm",
    "rain_3d_mm",
    "sm_shallow_pct",
    "sm_deep_pct",
    "fs",
    "level",
    "landslide",
}

RISK_OVERVIEW_KEYS: Set[str] = {
    "as_of",
    "kpis",
    "locations",
}

RISK_OVERVIEW_KPIS_KEYS: Set[str] = {
    "locations",
    "red",
    "orange",
    "yellow",
    "green",
    "max_risk_score",
    "max_risk_location",
    "landslide_days_to_date",
}

RISK_TIMELINE_POINT_KEYS: Set[str] = {
    "date",
    "mean_rain_mm",
    "n_orange",
    "n_red",
    "landslides",
}

SIMULATE_RESPONSE_KEYS: Set[str] = {
    "fs",
    "fs_class",
    "level",
    "p_ml",
    "risk_score",
    "explanation",
    "assumptions",
}


def assert_keys(obj: Dict[str, Any], expected_keys: Set[str]):
    """Assert dictionary keys exactly match the expected contract key set."""
    actual_keys = set(obj.keys())
    assert actual_keys == expected_keys, (
        f"Key mismatch! Extra: {actual_keys - expected_keys}, Missing: {expected_keys - actual_keys}"
    )


def test_locations_with_real_metrics(client: TestClient):
    """GET /api/locations returns real computed risk_score, level and fs for as_of."""
    res = client.get("/api/locations?as_of=2024-07-31")
    assert res.status_code == 200
    locations = res.json()
    assert len(locations) == 30
    for loc in locations:
        assert_keys(loc, LOCATION_SUMMARY_KEYS)
        assert loc["level"] in {"Green", "Yellow", "Orange", "Red"}
        assert isinstance(loc["risk_score"], int)
        assert 0 <= loc["risk_score"] <= 100
        assert isinstance(loc["fs"], (int, float))

    # Single location
    res_single = client.get("/api/locations/1?as_of=2024-07-31")
    assert res_single.status_code == 200
    data = res_single.json()
    assert_keys(data, LOCATION_SUMMARY_KEYS)
    assert data["name"] == "Shiradi Ghat"


def test_location_features_endpoint(client: TestClient):
    """GET /api/locations/{id}/features?as_of returns LocationRisk contract shape."""
    res = client.get("/api/locations/1/features?as_of=2024-07-31")
    assert res.status_code == 200
    data = res.json()
    assert_keys(data, LOCATION_RISK_KEYS)
    assert data["location_id"] == 1
    assert data["name"] == "Shiradi Ghat"

    # 404 for nonexistent location
    assert client.get("/api/locations/999/features").status_code == 404


def test_location_timeline_endpoint(client: TestClient):
    """GET /api/locations/{id}/timeline returns 122 TimelinePoint items."""
    res = client.get("/api/locations/1/timeline")
    assert res.status_code == 200
    points = res.json()
    assert len(points) == 122
    for p in points:
        assert_keys(p, TIMELINE_POINT_KEYS)
        assert p["level"] in {"Green", "Yellow", "Orange", "Red"}
        assert p["landslide"] in {0, 1}

    # Verify chronological ordering
    dates = [p["date"] for p in points]
    assert dates == sorted(dates)
    assert dates[0] == "2024-06-01"
    assert dates[-1] == "2024-09-30"


def test_risk_overview_endpoint(client: TestClient):
    """GET /api/risk/overview returns KPIs and sorted locations."""
    res = client.get("/api/risk/overview?as_of=2024-07-31")
    assert res.status_code == 200
    data = res.json()
    assert_keys(data, RISK_OVERVIEW_KEYS)
    assert_keys(data["kpis"], RISK_OVERVIEW_KPIS_KEYS)

    kpis = data["kpis"]
    assert kpis["locations"] == 30
    # KPI counts sum to 30
    assert kpis["red"] + kpis["orange"] + kpis["yellow"] + kpis["green"] == 30
    assert kpis["landslide_days_to_date"] >= 1

    locations = data["locations"]
    assert len(locations) == 30
    for loc in locations:
        assert_keys(loc, LOCATION_RISK_KEYS)

    # Sorted descending by risk_score
    scores = [loc["risk_score"] for loc in locations]
    assert scores == sorted(scores, reverse=True)


def test_risk_timeline_endpoint(client: TestClient):
    """GET /api/risk/timeline returns 122 aggregated regional points."""
    res = client.get("/api/risk/timeline")
    assert res.status_code == 200
    points = res.json()
    assert len(points) == 122
    for p in points:
        assert_keys(p, RISK_TIMELINE_POINT_KEYS)

    total_landslides = sum(p["landslides"] for p in points)
    assert total_landslides == 102


def test_risk_simulate_endpoint(client: TestClient):
    """POST /api/risk/simulate with handcrafted cases and validation."""
    # Case 1: Heavy rain on steep, wet slope -> Red
    payload_red = {
        "slope_deg": 34.0,
        "sm_deep_pct": 90.0,
        "rain_3d_mm": 350.0,
    }
    res_red = client.post("/api/risk/simulate", json=payload_red)
    assert res_red.status_code == 200
    data_red = res_red.json()
    assert_keys(data_red, SIMULATE_RESPONSE_KEYS)
    assert data_red["level"] == "Red"
    assert data_red["risk_score"] >= 70
    assert len(data_red["assumptions"]) >= 8

    # Case 2: Gentle slope with mild rain -> Green
    payload_green = {
        "slope_deg": 25.0,
        "sm_deep_pct": 60.0,
        "rain_3d_mm": 20.0,
    }
    res_green = client.post("/api/risk/simulate", json=payload_green)
    assert res_green.status_code == 200
    data_green = res_green.json()
    assert data_green["level"] == "Green"

    # Out-of-range inputs -> 422 Unprocessable Entity
    assert client.post("/api/risk/simulate", json={"slope_deg": 65.0, "sm_deep_pct": 50.0, "rain_3d_mm": 100.0}).status_code == 422
    assert client.post("/api/risk/simulate", json={"slope_deg": 30.0, "sm_deep_pct": 110.0, "rain_3d_mm": 100.0}).status_code == 422
    assert client.post("/api/risk/simulate", json={"slope_deg": 30.0, "sm_deep_pct": 50.0, "rain_3d_mm": -10.0}).status_code == 422


def test_as_of_out_of_range(client: TestClient):
    """Verify as_of outside valid season returns 400."""
    res = client.get("/api/risk/overview?as_of=2024-10-15")
    assert res.status_code == 400


def test_overview_temporal_progression(client: TestClient):
    """Verify early monsoon (2024-06-05) has fewer Orange+Red than peak monsoon (2024-07-31)."""
    res_early = client.get("/api/risk/overview?as_of=2024-06-05")
    res_peak = client.get("/api/risk/overview?as_of=2024-07-31")

    kpis_early = res_early.json()["kpis"]
    kpis_peak = res_peak.json()["kpis"]

    severe_early = kpis_early["red"] + kpis_early["orange"]
    severe_peak = kpis_peak["red"] + kpis_peak["orange"]

    assert severe_early < severe_peak, f"Expected {severe_early} < {severe_peak}"
