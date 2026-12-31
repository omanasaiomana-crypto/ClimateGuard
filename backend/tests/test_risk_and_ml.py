"""Tests for Factor of Safety, feature builder, risk engine, and ML model (BE-02)."""
import json
import math
from pathlib import Path
import pandas as pd
import pytest
from sqlalchemy.orm import Session

from app.ml.train import train_and_save
from app.services.features import (
    MODEL_FEATURES,
    build_features,
    clear_cache,
    features_as_of,
    features_for_all,
)
from app.services.fs import factor_of_safety, fs_class
from app.services.model_store import clear_model_cache, get_model_metrics, load_model
from app.services.risk import (
    compute_confidence,
    location_risk,
    risk_score,
    warning_level,
)

LOCATION_RISK_KEYS = {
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

FEATURES_KEYS = {
    "rain_mm",
    "rain_3d_mm",
    "rain_5d_mm",
    "rain_7d_mm",
    "api_mm",
    "wet_spell_days",
    "heavy_rain",
    "humidity_pct",
    "sm_deep_pct",
    "slope_x_saturation",
}

MODEL_METRICS_KEYS = {
    "trained_at",
    "n_train",
    "n_test",
    "positives_train",
    "positives_test",
    "pr_auc",
    "roc_auc",
    "precision_at_05",
    "recall_at_05",
    "features",
    "coefficients",
    "note",
}


def test_fs_known_value():
    """FS known value test: slope 34 deg, sm_deep 72.9% -> 1.18 +- 0.02."""
    val = factor_of_safety(slope_deg=34.0, sm_deep_pct=72.9)
    assert 1.16 <= val <= 1.20, f"Expected 1.18 +- 0.02, got {val:.4f}"


def test_fs_monotonicity():
    """FS decreases as moisture or slope increases; slope <= 0.5 returns 10.0."""
    # Near horizontal slope
    assert factor_of_safety(slope_deg=0.3, sm_deep_pct=80.0) == 10.0

    # Moisture monotonicity (higher moisture -> lower FS)
    fs_dry = factor_of_safety(slope_deg=30.0, sm_deep_pct=30.0)
    fs_wet = factor_of_safety(slope_deg=30.0, sm_deep_pct=90.0)
    assert fs_dry > fs_wet

    # Slope monotonicity (steeper slope -> lower FS)
    fs_gentle = factor_of_safety(slope_deg=20.0, sm_deep_pct=70.0)
    fs_steep = factor_of_safety(slope_deg=40.0, sm_deep_pct=70.0)
    assert fs_gentle > fs_steep


def test_fs_class_boundaries():
    """FS classification: <1 Failed, 1..1.1 Marginal, >1.1 Stable."""
    assert fs_class(0.99) == "Failed"
    assert fs_class(1.00) == "Marginal"
    assert fs_class(1.05) == "Marginal"
    assert fs_class(1.10) == "Marginal"
    assert fs_class(1.11) == "Stable"


def test_build_features_handcrafted():
    """Test build_features on handcrafted 5-day series (rain_3d, api, wet_spell reset)."""
    df_raw = pd.DataFrame({
        "date": ["2024-06-01", "2024-06-02", "2024-06-03", "2024-06-04", "2024-06-05"],
        "rain_mm": [10.0, 5.0, 0.0, 70.0, 3.0],
        "tmax_c": [28.0, 27.5, 29.0, 26.0, 27.0],
        "tmin_c": [20.0, 20.0, 21.0, 19.5, 20.0],
        "humidity_pct": [80.0, 85.0, 78.0, 95.0, 88.0],
        "sm_shallow_pct": [60.0, 65.0, 58.0, 85.0, 80.0],
        "sm_deep_pct": [50.0, 60.0, 55.0, 80.0, 75.0],
        "landslide": [0, 0, 0, 1, 0],
    })

    res = build_features(df_raw, slope_deg=30.0)

    # 1. Rolling 3-day rain
    # Day 0: 10
    # Day 1: 15
    # Day 2: 15 (10+5+0)
    # Day 3: 75 (5+0+70)
    # Day 4: 73 (0+70+3)
    assert res.loc[0, "rain_3d_mm"] == 10.0
    assert res.loc[1, "rain_3d_mm"] == 15.0
    assert res.loc[2, "rain_3d_mm"] == 15.0
    assert res.loc[3, "rain_3d_mm"] == 75.0
    assert res.loc[4, "rain_3d_mm"] == 73.0

    # 2. API_t = 0.9 * API_{t-1} + P_t
    # Day 0: 10
    # Day 1: 0.9*10 + 5 = 14
    # Day 2: 0.9*14 + 0 = 12.6
    # Day 3: 0.9*12.6 + 70 = 81.34
    assert math.isclose(res.loc[0, "api_mm"], 10.0)
    assert math.isclose(res.loc[1, "api_mm"], 14.0)
    assert math.isclose(res.loc[2, "api_mm"], 12.6)
    assert math.isclose(res.loc[3, "api_mm"], 81.34)

    # 3. Wet spell (>= 2.5 mm resets on dry day < 2.5)
    # Day 0: 10 >= 2.5 -> 1
    # Day 1: 5 >= 2.5 -> 2
    # Day 2: 0 < 2.5 -> 0 (reset!)
    # Day 3: 70 >= 2.5 -> 1
    # Day 4: 3 >= 2.5 -> 2
    assert list(res["wet_spell_days"]) == [1, 2, 0, 1, 2]

    # 4. Heavy rain flag (>= 64.5 mm)
    assert list(res["heavy_rain"]) == [0, 0, 0, 1, 0]

    # 5. Slope x saturation
    # Day 0: 30 * 0.50 = 15.0
    # Day 3: 30 * 0.80 = 24.0
    assert math.isclose(res.loc[0, "slope_x_saturation"], 15.0)
    assert math.isclose(res.loc[3, "slope_x_saturation"], 24.0)


def test_features_as_of_ignores_future_rows(db: Session):
    """features_as_of ignores future observations beyond as_of."""
    clear_cache()
    july_row = features_as_of(1, "2024-07-31", db=db)
    assert july_row["date"] == "2024-07-31"

    june_row = features_as_of(1, "2024-06-15", db=db)
    assert june_row["date"] == "2024-06-15"

    with pytest.raises(ValueError):
        features_as_of(1, "2024-05-01", db=db)


def test_warning_level_rule_order():
    """Verify warning level hierarchy: Red, Orange, Yellow, Green with 4 crafted cases."""
    # Case 1: Red (rain_3d >= 300, sm_deep >= 88)
    lvl, rule = warning_level(rain_3d_mm=320.0, sm_deep_pct=90.0, fs=1.2)
    assert lvl == "Red"
    assert "deep soil ≥ 88 %" in rule

    # Case 2: Red via physics trigger (fs < 1.0 and rain_3d >= 200)
    lvl, rule = warning_level(rain_3d_mm=210.0, sm_deep_pct=80.0, fs=0.95)
    assert lvl == "Red"
    assert "Factor of Safety < 1.0" in rule

    # Case 3: Orange (rain_3d >= 200, sm_deep >= 85)
    lvl, rule = warning_level(rain_3d_mm=220.0, sm_deep_pct=86.0, fs=1.2)
    assert lvl == "Orange"
    assert "Orange: 3-day rain ≥ 200 mm and deep soil ≥ 85 %" in rule

    # Case 4: Yellow (rain_3d >= 100)
    lvl, rule = warning_level(rain_3d_mm=120.0, sm_deep_pct=70.0, fs=1.3)
    assert lvl == "Yellow"

    # Case 5: Green (normal)
    lvl, rule = warning_level(rain_3d_mm=40.0, sm_deep_pct=60.0, fs=1.4)
    assert lvl == "Green"


def test_risk_score_bounds():
    """Verify risk_score is integer bounded within 0..100."""
    score_low = risk_score(p_ml=0.0, level="Green", exposure=0.0)
    assert score_low == 0

    score_high = risk_score(p_ml=1.0, level="Red", exposure=1.0)
    assert score_high == 100

    score_mid = risk_score(p_ml=0.4, level="Yellow", exposure=0.5)
    assert 0 <= score_mid <= 100


def test_train_model_and_metrics(tmp_path: Path):
    """Test model training writes metrics with all ModelMetrics keys and pr_auc > 0.1."""
    model_file = tmp_path / "landslide_model.joblib"
    metrics_file = tmp_path / "metrics.json"

    metrics = train_and_save(model_path=model_file, metrics_path=metrics_file)

    assert model_file.exists()
    assert metrics_file.exists()

    assert set(metrics.keys()) == MODEL_METRICS_KEYS
    assert metrics["pr_auc"] > 0.1, f"PR-AUC too low: {metrics['pr_auc']}"
    assert metrics["roc_auc"] > 0.8
    assert metrics["note"] == "Trained on simulated data"
    assert len(metrics["features"]) == len(MODEL_FEATURES)


def test_location_risk_contract_keys(db: Session):
    """location_risk returns dictionary matching the LocationRisk contract keys exactly."""
    risk_data = location_risk(db, location_id=1, as_of="2024-07-31")

    assert set(risk_data.keys()) == LOCATION_RISK_KEYS
    assert set(risk_data["features"].keys()) == FEATURES_KEYS
    assert len(risk_data["top_drivers"]) == 3
    for td in risk_data["top_drivers"]:
        assert {"feature", "label", "contribution"} == set(td.keys())
    assert risk_data["fs_class"] in {"Stable", "Marginal", "Failed"}
    assert risk_data["level"] in {"Green", "Yellow", "Orange", "Red"}
    assert isinstance(risk_data["risk_score"], int)
    assert 0 <= risk_data["risk_score"] <= 100
    assert 0.0 <= risk_data["p_ml"] <= 1.0
