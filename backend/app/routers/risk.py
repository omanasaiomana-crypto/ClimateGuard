"""Risk endpoints: overview, timeline, and simulation."""
from functools import lru_cache
import logging
import time
from typing import Any, Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import validate_as_of
from app.models import Location, Observation
from app.schemas import (
    LocationRiskSchema,
    RiskOverviewKPIs,
    RiskOverviewResponse,
    RiskTimelinePoint,
    SimulateRequest,
    SimulateResponse,
)
from app.services.features import MODEL_FEATURES, features_for_all
from app.services.fs import factor_of_safety, fs_class
from app.services.model_store import predict_proba
from app.services.risk import location_risk, risk_score, warning_level

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/risk", tags=["risk"])

# In-memory overview cache keyed by as_of date string
_overview_cache: Dict[str, RiskOverviewResponse] = {}


def clear_risk_cache():
    """Clear in-memory caches for risk overview and timeline."""
    _overview_cache.clear()
    get_risk_timeline_cached.cache_clear()


@router.get("/overview", response_model=RiskOverviewResponse)
def get_risk_overview(
    as_of: str = Depends(validate_as_of),
    db: Session = Depends(get_db),
) -> RiskOverviewResponse:
    """Get regional risk overview with KPIs and locations sorted by risk score descending."""
    t0 = time.perf_counter()

    if as_of in _overview_cache:
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        logger.debug(f"/api/risk/overview [cache hit] as_of={as_of} in {elapsed_ms:.2f} ms")
        return _overview_cache[as_of]

    locations = db.scalars(select(Location).order_by(Location.id.asc())).all()

    # Compute risk for all locations
    loc_risks = [location_risk(db, loc.id, as_of) for loc in locations]

    # Sort descending by risk_score
    loc_risks.sort(key=lambda r: r["risk_score"], reverse=True)

    # Calculate KPIs
    red_count = sum(1 for r in loc_risks if r["level"] == "Red")
    orange_count = sum(1 for r in loc_risks if r["level"] == "Orange")
    yellow_count = sum(1 for r in loc_risks if r["level"] == "Yellow")
    green_count = sum(1 for r in loc_risks if r["level"] == "Green")

    max_score = loc_risks[0]["risk_score"] if loc_risks else 0
    max_location = loc_risks[0]["name"] if loc_risks else ""

    # Cumulative landslide days to date across all locations
    landslides_to_date = db.scalar(
        select(func.sum(Observation.landslide)).where(Observation.date <= as_of)
    ) or 0

    kpis = RiskOverviewKPIs(
        locations=len(loc_risks),
        red=red_count,
        orange=orange_count,
        yellow=yellow_count,
        green=green_count,
        max_risk_score=max_score,
        max_risk_location=max_location,
        landslide_days_to_date=int(landslides_to_date),
    )

    response = RiskOverviewResponse(
        as_of=as_of,
        kpis=kpis,
        locations=[LocationRiskSchema(**r) for r in loc_risks],
    )

    _overview_cache[as_of] = response
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    logger.debug(f"/api/risk/overview [computed & cached] as_of={as_of} in {elapsed_ms:.2f} ms")

    return response


@lru_cache(maxsize=1)
def get_risk_timeline_cached() -> List[Dict[str, Any]]:
    """Compute and cache regional risk timeline across all 122 dates."""
    from app.db import SessionLocal
    with SessionLocal() as db:
        locations = db.scalars(select(Location).order_by(Location.id.asc())).all()
        loc_slope_map = {loc.id: loc.slope_deg for loc in locations}
        all_feats = features_for_all(db)

    first_df = next(iter(all_feats.values()))
    dates = sorted(first_df["date"].tolist())

    timeline: List[Dict[str, Any]] = []
    for d in dates:
        rains: List[float] = []
        daily_landslides = 0
        n_orange = 0
        n_red = 0

        for loc_id, df in all_feats.items():
            row = df[df["date"] == d].iloc[0]
            rain = float(row["rain_mm"])
            rains.append(rain)
            daily_landslides += int(row["landslide"])

            slope = loc_slope_map[loc_id]
            fs_val = factor_of_safety(slope, float(row["sm_deep_pct"]))
            lvl, _ = warning_level(float(row["rain_3d_mm"]), float(row["sm_deep_pct"]), fs_val)

            if lvl == "Red":
                n_red += 1
            elif lvl == "Orange":
                n_orange += 1

        timeline.append({
            "date": d,
            "mean_rain_mm": round(sum(rains) / len(rains), 1) if rains else 0.0,
            "n_orange": n_orange,
            "n_red": n_red,
            "landslides": daily_landslides,
        })

    return timeline


@router.get("/timeline", response_model=List[RiskTimelinePoint])
def get_risk_timeline() -> List[RiskTimelinePoint]:
    """Get regional daily aggregated risk timeline for all 122 days."""
    raw_points = get_risk_timeline_cached()
    return [RiskTimelinePoint(**p) for p in raw_points]


@router.post("/simulate", response_model=SimulateResponse)
def simulate_risk(req: SimulateRequest) -> SimulateResponse:
    """Simulate risk and physics factor of safety for hypothetical parameter conditions."""
    # Build simulated feature vector
    rain_mm = req.rain_3d_mm / 3.0
    rain_5d_mm = req.rain_3d_mm * 1.4
    rain_7d_mm = req.rain_3d_mm * 1.8
    api_mm = req.rain_3d_mm * 1.6
    wet_spell_days = 3 if req.rain_3d_mm >= 30.0 else 0
    heavy_rain = 1 if rain_mm >= 64.5 else 0
    humidity_pct = req.humidity_pct if req.humidity_pct is not None else 92.0
    slope_x_saturation = req.slope_deg * (req.sm_deep_pct / 100.0)
    exposure = 0.5  # regional average

    sim_features = {
        "rain_mm": rain_mm,
        "rain_3d_mm": req.rain_3d_mm,
        "rain_5d_mm": rain_5d_mm,
        "rain_7d_mm": rain_7d_mm,
        "api_mm": api_mm,
        "wet_spell_days": wet_spell_days,
        "heavy_rain": heavy_rain,
        "humidity_pct": humidity_pct,
        "sm_deep_pct": req.sm_deep_pct,
        "slope_x_saturation": slope_x_saturation,
    }

    # Physics Factor of Safety
    fs_val = factor_of_safety(
        slope_deg=req.slope_deg,
        sm_deep_pct=req.sm_deep_pct,
        c=req.c if req.c is not None else 5.0,
        c_root=req.c_root if req.c_root is not None else 3.0,
        phi_deg=req.phi_deg if req.phi_deg is not None else 32.0,
        z=req.z if req.z is not None else 1.5,
    )
    classified_fs = fs_class(fs_val)

    # Warning Level
    level, rule_text = warning_level(req.rain_3d_mm, req.sm_deep_pct, fs_val)

    # ML Probability
    p_ml = predict_proba(sim_features)

    # Risk Score
    score = risk_score(p_ml, level, exposure)

    explanation = f"Slope is classified as {classified_fs} (FS = {fs_val:.2f}) with {rule_text}."

    assumptions = [
        f"Daily rainfall estimated as one-third of 3-day rainfall: {rain_mm:.1f} mm.",
        f"5-day rainfall estimated as 1.4 × 3-day rainfall: {rain_5d_mm:.1f} mm.",
        f"7-day rainfall estimated as 1.8 × 3-day rainfall: {rain_7d_mm:.1f} mm.",
        f"Antecedent Precipitation Index estimated as 1.6 × 3-day rainfall: {api_mm:.1f} mm.",
        f"Wet spell duration assumed to be {wet_spell_days} days based on 3-day rainfall volume.",
        f"Heavy rain flag set to {heavy_rain} based on estimated daily rainfall.",
        f"Relative humidity assumed to be {humidity_pct:.1f}%.",
        f"Slope-saturation interaction computed as slope ({req.slope_deg}°) × soil saturation ({req.sm_deep_pct}%): {slope_x_saturation:.1f}.",
        "Population exposure normalized index assumed to be 0.5 (regional average).",
        f"Soil parameters: cohesion c={req.c} kPa, root cohesion c_root={req.c_root} kPa, friction angle φ={req.phi_deg}°, soil depth z={req.z} m.",
    ]

    return SimulateResponse(
        fs=round(fs_val, 2),
        fs_class=classified_fs,
        level=level,
        p_ml=round(p_ml, 3),
        risk_score=score,
        explanation=explanation,
        assumptions=assumptions,
    )
