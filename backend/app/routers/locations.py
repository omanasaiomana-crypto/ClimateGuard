"""Locations and observations endpoints."""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import validate_as_of
from app.models import Location, Observation
from app.schemas import LocationRiskSchema, LocationSummary, ObservationSchema, TimelinePoint
from app.services.features import features_for_all
from app.services.fs import factor_of_safety
from app.services.risk import location_risk, warning_level

router = APIRouter(prefix="/locations", tags=["locations"])


@router.get("", response_model=List[LocationSummary])
def list_locations(
    as_of: str = Depends(validate_as_of),
    db: Session = Depends(get_db),
) -> List[LocationSummary]:
    """List all locations with real computed risk metrics for as_of."""
    locations = db.scalars(select(Location).order_by(Location.id.asc())).all()
    summaries = []
    for loc in locations:
        risk = location_risk(db, loc.id, as_of)
        summaries.append(
            LocationSummary(
                id=loc.id,
                name=loc.name,
                district=loc.district,
                lat=loc.lat,
                lon=loc.lon,
                elevation_m=loc.elevation_m,
                slope_deg=loc.slope_deg,
                population_5km=loc.population_5km,
                road_name=loc.road_name,
                level=risk["level"],
                risk_score=risk["risk_score"],
                fs=risk["fs"],
            )
        )
    return summaries


@router.get("/{id}", response_model=LocationSummary)
def get_location(
    id: int,
    as_of: str = Depends(validate_as_of),
    db: Session = Depends(get_db),
) -> LocationSummary:
    """Get location details and real computed risk summary by ID."""
    loc = db.scalar(select(Location).where(Location.id == id))
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location with id {id} not found")

    risk = location_risk(db, loc.id, as_of)
    return LocationSummary(
        id=loc.id,
        name=loc.name,
        district=loc.district,
        lat=loc.lat,
        lon=loc.lon,
        elevation_m=loc.elevation_m,
        slope_deg=loc.slope_deg,
        population_5km=loc.population_5km,
        road_name=loc.road_name,
        level=risk["level"],
        risk_score=risk["risk_score"],
        fs=risk["fs"],
    )


@router.get("/{id}/features", response_model=LocationRiskSchema)
def get_location_features(
    id: int,
    as_of: str = Depends(validate_as_of),
    db: Session = Depends(get_db),
) -> LocationRiskSchema:
    """Get full risk assessment and feature vector for a location as of a date."""
    loc = db.scalar(select(Location).where(Location.id == id))
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location with id {id} not found")

    risk_data = location_risk(db, id, as_of)
    return LocationRiskSchema(**risk_data)


@router.get("/{id}/timeline", response_model=List[TimelinePoint])
def get_location_timeline(
    id: int,
    db: Session = Depends(get_db),
) -> List[TimelinePoint]:
    """Get historical daily timeline points for all 122 days for a location."""
    loc = db.scalar(select(Location).where(Location.id == id))
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location with id {id} not found")

    all_features = features_for_all(db)
    df = all_features.get(id)
    if df is None:
        raise HTTPException(status_code=404, detail=f"No observations found for location {id}")

    timeline_points = []
    for _, row in df.iterrows():
        fs_val = factor_of_safety(loc.slope_deg, float(row["sm_deep_pct"]))
        lvl, _ = warning_level(float(row["rain_3d_mm"]), float(row["sm_deep_pct"]), fs_val)
        timeline_points.append(
            TimelinePoint(
                date=str(row["date"]),
                rain_mm=round(float(row["rain_mm"]), 1),
                rain_3d_mm=round(float(row["rain_3d_mm"]), 1),
                sm_shallow_pct=round(float(row["sm_shallow_pct"]), 1),
                sm_deep_pct=round(float(row["sm_deep_pct"]), 1),
                fs=round(fs_val, 2),
                level=lvl,
                landslide=int(row["landslide"]),  # type: ignore[arg-type]
            )
        )
    return timeline_points


@router.get("/{id}/observations", response_model=List[ObservationSchema])
def get_location_observations(
    id: int,
    start: Optional[str] = Query(None, description="Start date YYYY-MM-DD"),
    end: Optional[str] = Query(None, description="End date YYYY-MM-DD"),
    db: Session = Depends(get_db),
) -> List[ObservationSchema]:
    """Get historical daily observations for a location, sorted date ascending."""
    loc = db.scalar(select(Location).where(Location.id == id))
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location with id {id} not found")

    stmt = select(Observation).where(Observation.location_id == id)
    if start:
        stmt = stmt.where(Observation.date >= start)
    if end:
        stmt = stmt.where(Observation.date <= end)
    stmt = stmt.order_by(Observation.date.asc())

    observations = db.scalars(stmt).all()
    return [
        ObservationSchema(
            date=obs.date,
            rain_mm=obs.rain_mm,
            tmax_c=obs.tmax_c,
            tmin_c=obs.tmin_c,
            humidity_pct=obs.humidity_pct,
            sm_shallow_pct=obs.sm_shallow_pct,
            sm_deep_pct=obs.sm_deep_pct,
            landslide=obs.landslide,  # type: ignore[arg-type]
        )
        for obs in observations
    ]
