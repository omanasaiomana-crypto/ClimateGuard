"""Insights and EDA data analysis endpoints router (Contract §2, §3, BE-08)."""
from functools import lru_cache
import json
import logging
from pathlib import Path
from typing import Any, Dict, List
from fastapi import APIRouter, Depends
import numpy as np
import pandas as pd
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Location, Observation
from app.schemas import (
    InsightsSummaryResponse,
    ModelMetricsSchema,
    MonthlyInsightItem,
    RainClassInsightItem,
    SiteInsightItem,
    ThresholdGridCell,
    ThresholdGridResponse,
    WindowInsightItem,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/insights", tags=["insights"])

METRICS_PATH = Path(__file__).resolve().parent.parent.parent / "models" / "metrics.json"


def _get_observations_df(db: Session) -> pd.DataFrame:
    """Load observations merged with locations into DataFrame."""
    obs_rows = db.execute(
        select(
            Observation.location_id,
            Observation.date,
            Observation.rain_mm,
            Observation.sm_deep_pct,
            Observation.landslide,
            Location.name,
            Location.district,
            Location.slope_deg,
        ).join(Location, Observation.location_id == Location.id)
    ).all()

    df = pd.DataFrame(
        obs_rows,
        columns=[
            "location_id",
            "date",
            "rain_mm",
            "sm_deep_pct",
            "landslide",
            "name",
            "district",
            "slope_deg",
        ],
    )
    df["date"] = pd.to_datetime(df["date"])
    return df


@router.get("/summary", response_model=InsightsSummaryResponse)
def get_insights_summary(db: Session = Depends(get_db)) -> InsightsSummaryResponse:
    """Overall dataset summary statistics (Contract §3)."""
    df = _get_observations_df(db)

    total_rows = len(df)
    total_locations = df["location_id"].nunique()
    total_districts = df["district"].nunique()
    date_min = df["date"].min().strftime("%Y-%m-%d")
    date_max = df["date"].max().strftime("%Y-%m-%d")
    landslide_days = int(df["landslide"].sum())
    prevalence_pct = round(100.0 * landslide_days / total_rows, 1) if total_rows > 0 else 0.0

    df["month_name"] = df["date"].dt.strftime("%B")
    month_counts = df[df["landslide"] == 1]["month_name"].value_counts()
    peak_month = month_counts.index[0] if not month_counts.empty else "July"
    peak_month_share_pct = (
        round(100.0 * month_counts.iloc[0] / landslide_days, 1)
        if landslide_days > 0 and not month_counts.empty
        else 0.0
    )

    return InsightsSummaryResponse(
        rows=total_rows,
        locations=total_locations,
        districts=total_districts,
        date_min=date_min,
        date_max=date_max,
        landslide_days=landslide_days,
        prevalence_pct=prevalence_pct,
        peak_month=peak_month,
        peak_month_share_pct=peak_month_share_pct,
    )


@router.get("/monthly", response_model=List[MonthlyInsightItem])
def get_monthly_insights(db: Session = Depends(get_db)) -> List[MonthlyInsightItem]:
    """Monthly rainfall, moisture and landslide breakdown (June-September, Contract §3)."""
    df = _get_observations_df(db)
    df["month"] = df["date"].dt.strftime("%B")
    total_landslides = int(df["landslide"].sum()) or 1

    months_order = ["June", "July", "August", "September"]
    result = []

    for m in months_order:
        sub = df[df["month"] == m]
        if sub.empty:
            continue

        mean_rain = round(float(sub.groupby("location_id")["rain_mm"].sum().mean()), 1)
        heavy_days = int((sub["rain_mm"] >= 64.5).sum())
        mean_sm = round(float(sub["sm_deep_pct"].mean()), 1)
        l_count = int(sub["landslide"].sum())
        share_pct = round(100.0 * l_count / total_landslides, 1)

        result.append(
            MonthlyInsightItem(
                month=m,
                mean_rain_per_site_mm=mean_rain,
                heavy_rain_days=heavy_days,
                mean_deep_sm_pct=mean_sm,
                landslides=l_count,
                share_pct=share_pct,
            )
        )

    return result


@router.get("/sites", response_model=List[SiteInsightItem])
def get_site_insights(db: Session = Depends(get_db)) -> List[SiteInsightItem]:
    """Per-location seasonal summaries across all 30 monitoring sites (Contract §3)."""
    df = _get_observations_df(db)
    result = []

    for loc_id, group in df.groupby("location_id"):
        name = group["name"].iloc[0]
        district = group["district"].iloc[0]
        slope = round(float(group["slope_deg"].iloc[0]), 1)
        season_rain = round(float(group["rain_mm"].sum()), 1)
        max_1day = round(float(group["rain_mm"].max()), 1)
        heavy_days = int((group["rain_mm"] >= 64.5).sum())
        mean_sm = round(float(group["sm_deep_pct"].mean()), 1)
        l_days = int(group["landslide"].sum())

        result.append(
            SiteInsightItem(
                location_id=int(loc_id),
                name=name,
                district=district,
                season_rain_mm=season_rain,
                max_1day_mm=max_1day,
                heavy_days=heavy_days,
                mean_deep_sm_pct=mean_sm,
                slope_deg=slope,
                landslide_days=l_days,
            )
        )

    return sorted(result, key=lambda x: x.location_id)


@router.get("/rain-class", response_model=List[RainClassInsightItem])
def get_rain_class_insights(db: Session = Depends(get_db)) -> List[RainClassInsightItem]:
    """Landslide occurrence rate by official IMD rainfall intensity classification (Contract §3)."""
    df = _get_observations_df(db)

    classes = [
        ("No rain", lambda r: r == 0.0),
        ("Very light", lambda r: (r > 0.0) & (r < 2.5)),
        ("Light", lambda r: (r >= 2.5) & (r <= 15.5)),
        ("Moderate", lambda r: (r > 15.5) & (r <= 64.4)),
        ("Heavy", lambda r: (r > 64.4) & (r <= 115.5)),
        ("Very heavy", lambda r: (r > 115.5) & (r <= 204.4)),
        ("Extremely heavy", lambda r: r > 204.4),
    ]

    result = []
    for label, cond in classes:
        mask = cond(df["rain_mm"])
        days = int(mask.sum())
        l_count = int(df.loc[mask, "landslide"].sum())
        rate = round(100.0 * l_count / days, 2) if days > 0 else 0.0

        result.append(
            RainClassInsightItem(
                imd_class=label,
                days=days,
                landslides=l_count,
                rate_pct=rate,
            )
        )

    return result


@router.get("/threshold-grid", response_model=ThresholdGridResponse)
def get_threshold_grid_insights(db: Session = Depends(get_db)) -> ThresholdGridResponse:
    """Bivariate threshold grid of soil moisture vs 3-day rainfall (Contract §3)."""
    df = _get_observations_df(db)

    # Compute 3-day rolling rain per location
    df["rain_3d_mm"] = (
        df.sort_values("date")
        .groupby("location_id")["rain_mm"]
        .transform(lambda s: s.rolling(3, min_periods=1).sum())
    )

    sm_bins = ["<80%", "80-85%", "85-88%", "88-91%", ">=91%"]
    rain_bins = ["<50mm", "50-100mm", "100-200mm", "200-300mm", "300-400mm", ">=400mm"]

    def sm_cat(val):
        if val < 80.0:
            return "<80%"
        if val < 85.0:
            return "80-85%"
        if val < 88.0:
            return "85-88%"
        if val < 91.0:
            return "88-91%"
        return ">=91%"

    def rain_cat(val):
        if val < 50.0:
            return "<50mm"
        if val < 100.0:
            return "50-100mm"
        if val < 200.0:
            return "100-200mm"
        if val < 300.0:
            return "200-300mm"
        if val < 400.0:
            return "300-400mm"
        return ">=400mm"

    df["sm_bin"] = df["sm_deep_pct"].apply(sm_cat)
    df["rain_bin"] = df["rain_3d_mm"].apply(rain_cat)

    cells = []
    for sb in sm_bins:
        for rb in rain_bins:
            sub = df[(df["sm_bin"] == sb) & (df["rain_bin"] == rb)]
            days = len(sub)
            if days >= 10:
                rate = round(100.0 * float(sub["landslide"].sum()) / days, 1)
            else:
                rate = None

            cells.append(
                ThresholdGridCell(
                    sm_bin=sb,
                    rain_bin=rb,
                    days=days,
                    rate_pct=rate,
                )
            )

    return ThresholdGridResponse(
        sm_bins=sm_bins,
        rain_bins=rain_bins,
        cells=cells,
    )


@router.get("/windows", response_model=List[WindowInsightItem])
def get_windows_insights(db: Session = Depends(get_db)) -> List[WindowInsightItem]:
    """Correlation between cumulative rainfall windows and landslide occurrence (Contract §3)."""
    df = _get_observations_df(db)

    windows = [1, 2, 3, 5, 7, 10, 15, 30]
    result = []

    # Sort chronologically per location
    df_sorted = df.sort_values(["location_id", "date"]).copy()

    for w in windows:
        roll_series = df_sorted.groupby("location_id")["rain_mm"].transform(
            lambda s: s.rolling(w, min_periods=1).sum()
        )
        corr = float(np.corrcoef(roll_series, df_sorted["landslide"])[0, 1])
        result.append(
            WindowInsightItem(
                window_days=w,
                r=round(corr, 3),
            )
        )

    return result


@router.get("/model", response_model=ModelMetricsSchema)
def get_model_metrics() -> ModelMetricsSchema:
    """Trained ML landslide risk model performance metrics (Contract §3)."""
    if not METRICS_PATH.exists():
        from app.ml.train import train

        train()

    with open(METRICS_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    return ModelMetricsSchema(**data)
