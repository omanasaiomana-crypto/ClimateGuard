"""Risk analysis and warning levels service (Context §8)."""
from datetime import datetime
from functools import lru_cache
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Location, Observation, SensorNode
from app.schemas import FsClass, RiskLevel
from app.services.features import MODEL_FEATURES, features_as_of
from app.services.fs import factor_of_safety, fs_class
from app.services.model_store import get_top_drivers, predict_proba


def warning_level(rain_3d_mm: float, sm_deep_pct: float, fs: float) -> Tuple[RiskLevel, str]:
    """Evaluate warning level (Red, Orange, Yellow, Green) and return (level, rule_fired_text).

    Red: rain_3d >= 300 AND sm_deep >= 88, OR (FS < 1 AND rain_3d >= 200)
    Orange: rain_3d >= 200 AND sm_deep >= 85
    Yellow: rain_3d >= 100 OR sm_deep >= 88
    Green: otherwise
    """
    if rain_3d_mm >= 300.0 and sm_deep_pct >= 88.0:
        return "Red", "Red: 3-day rain ≥ 300 mm and deep soil ≥ 88 %"
    if fs < 1.0 and rain_3d_mm >= 200.0:
        return "Red", "Red: Factor of Safety < 1.0 and 3-day rain ≥ 200 mm"

    if rain_3d_mm >= 200.0 and sm_deep_pct >= 85.0:
        return "Orange", "Orange: 3-day rain ≥ 200 mm and deep soil ≥ 85 %"

    if rain_3d_mm >= 100.0 and sm_deep_pct >= 88.0:
        return "Yellow", "Yellow: 3-day rain ≥ 100 mm and deep soil ≥ 88 %"
    if rain_3d_mm >= 100.0:
        return "Yellow", "Yellow: 3-day rain ≥ 100 mm"
    if sm_deep_pct >= 88.0:
        return "Yellow", "Yellow: deep soil ≥ 88 %"

    return "Green", "Green: conditions within normal thresholds"


def level_index(level: RiskLevel) -> int:
    """Return numeric level index (Green: 0, Yellow: 1, Orange: 2, Red: 3)."""
    mapping = {"Green": 0, "Yellow": 1, "Orange": 2, "Red": 3}
    return mapping.get(level, 0)


def risk_score(p_ml: float, level: RiskLevel, exposure: float) -> int:
    """Compute risk score integer 0–100.

    round(100 × (0.6 × p_ml + 0.25 × level_index/3 + 0.15 × exposure))
    """
    idx = level_index(level)
    raw = 100.0 * (0.6 * p_ml + 0.25 * (idx / 3.0) + 0.15 * exposure)
    score = int(round(raw))
    return int(np.clip(score, 0, 100))


def compute_confidence(
    node_status: Optional[str] = None,
    obs_date: Optional[str] = None,
    as_of: Optional[str] = None,
    unverified_reports: int = 0,
) -> Dict[str, Any]:
    """Compute confidence score (0–1, floor 0.3) with penalty breakdown."""
    base_val = 0.95
    penalties: List[Dict[str, Any]] = []

    if node_status in ("offline", "stale"):
        penalties.append({
            "reason": f"Linked sensor node is {node_status}",
            "delta": -0.15,
        })

    if obs_date and as_of:
        try:
            d_obs = datetime.strptime(obs_date, "%Y-%m-%d")
            d_as_of = datetime.strptime(as_of, "%Y-%m-%d")
            diff_days = (d_as_of - d_obs).days
            if diff_days > 1:
                penalties.append({
                    "reason": "Latest observation older than 1 day",
                    "delta": -0.10,
                })
        except Exception:
            pass

    if unverified_reports > 0:
        delta = -min(0.15, round(unverified_reports * 0.05, 2))
        penalties.append({
            "reason": f"{unverified_reports} unverified field report(s)",
            "delta": delta,
        })

    total_val = base_val + sum(p["delta"] for p in penalties)
    final_val = max(0.3, round(total_val, 2))

    return {
        "value": final_val,
        "penalties": penalties,
    }


@lru_cache(maxsize=1)
def get_population_bounds(db_session: Optional[Session] = None) -> Tuple[int, int]:
    """Get min and max population across all locations."""
    from app.db import SessionLocal
    sess = db_session if db_session is not None else SessionLocal()
    try:
        min_pop = sess.scalar(select(func.min(Location.population_5km))) or 0
        max_pop = sess.scalar(select(func.max(Location.population_5km))) or 1
        return min_pop, max_pop
    finally:
        if db_session is None:
            sess.close()


def clear_population_bounds_cache():
    """Clear cached population bounds."""
    get_population_bounds.cache_clear()


def location_risk(db: Session, location_id: int, as_of: str) -> Dict[str, Any]:
    """Compute comprehensive landslide risk metrics for a location as of a date.

    Matches Contract §2 LocationRisk.
    """
    loc = db.scalar(select(Location).where(Location.id == location_id))
    if not loc:
        raise ValueError(f"Location {location_id} not found")

    feat_row = features_as_of(location_id, as_of, db=db)

    # 1. Physics Factor of Safety
    fs_val = factor_of_safety(
        slope_deg=loc.slope_deg,
        sm_deep_pct=float(feat_row["sm_deep_pct"]),
    )
    classified_fs = fs_class(fs_val)

    # 2. Warning level & rule fired
    rain_3d = float(feat_row["rain_3d_mm"])
    sm_deep = float(feat_row["sm_deep_pct"])
    level, rule_text = warning_level(rain_3d, sm_deep, fs_val)

    # 3. ML Probability
    p_ml = predict_proba(feat_row)

    # 4. Exposure & Risk Score
    min_pop, max_pop = get_population_bounds(db)
    exposure = (loc.population_5km - min_pop) / (max_pop - min_pop) if max_pop > min_pop else 0.0
    score = risk_score(p_ml, level, exposure)

    # 5. Linked node & Confidence
    linked_node = db.scalar(select(SensorNode).where(SensorNode.location_id == location_id))
    node_status = linked_node.status if linked_node else None
    conf = compute_confidence(
        node_status=node_status,
        obs_date=str(feat_row["date"]),
        as_of=as_of,
    )

    # 6. Top drivers (3 items)
    top_drivers = get_top_drivers(feat_row, top_n=3)

    # 7. Landslides to date
    landslides_to_date = db.scalar(
        select(func.sum(Observation.landslide)).where(
            Observation.location_id == location_id,
            Observation.date <= as_of,
        )
    ) or 0

    features_dict = {
        "rain_mm": round(float(feat_row["rain_mm"]), 1),
        "rain_3d_mm": round(float(feat_row["rain_3d_mm"]), 1),
        "rain_5d_mm": round(float(feat_row["rain_5d_mm"]), 1),
        "rain_7d_mm": round(float(feat_row["rain_7d_mm"]), 1),
        "api_mm": round(float(feat_row["api_mm"]), 1),
        "wet_spell_days": int(feat_row["wet_spell_days"]),
        "heavy_rain": int(feat_row["heavy_rain"]),
        "humidity_pct": round(float(feat_row["humidity_pct"]), 1),
        "sm_deep_pct": round(float(feat_row["sm_deep_pct"]), 1),
        "slope_x_saturation": round(float(feat_row["slope_x_saturation"]), 1),
    }

    return {
        "location_id": loc.id,
        "name": loc.name,
        "district": loc.district,
        "as_of": as_of,
        "features": features_dict,
        "fs": round(fs_val, 2),
        "fs_class": classified_fs,
        "level": level,
        "p_ml": round(p_ml, 3),
        "risk_score": score,
        "confidence": conf,
        "top_drivers": top_drivers,
        "rule_fired": rule_text,
        "landslides_to_date": int(landslides_to_date),
    }
