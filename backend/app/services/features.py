"""Landslide risk feature engineering service (Context §8)."""
from functools import lru_cache
from typing import Dict, List, Optional

import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Location, Observation

MODEL_FEATURES: List[str] = [
    "rain_3d_mm",
    "rain_5d_mm",
    "humidity_pct",
    "rain_7d_mm",
    "wet_spell_days",
    "rain_mm",
    "api_mm",
    "slope_x_saturation",
    "sm_deep_pct",
    "heavy_rain",
]

FEATURE_LABELS: Dict[str, str] = {
    "rain_mm": "Daily rain {v:.1f} mm",
    "rain_3d_mm": "3-day rain {v:.0f} mm",
    "rain_5d_mm": "5-day rain {v:.0f} mm",
    "rain_7d_mm": "7-day rain {v:.0f} mm",
    "api_mm": "Antecedent rain index {v:.1f} mm",
    "wet_spell_days": "Wet spell {v:.0f} days",
    "heavy_rain": "Heavy rain flag ({v:.0f})",
    "humidity_pct": "Humidity {v:.1f}%",
    "sm_deep_pct": "Deep soil moisture {v:.1f}%",
    "slope_x_saturation": "Slope × saturation {v:.1f}",
}


def build_features(df_obs: pd.DataFrame, slope_deg: float) -> pd.DataFrame:
    """Build the 10 domain and ML features for a single location sorted by date."""
    df = df_obs.sort_values("date").reset_index(drop=True).copy()

    # Rolling rainfall sums with min_periods=1
    df["rain_3d_mm"] = df["rain_mm"].rolling(window=3, min_periods=1).sum()
    df["rain_5d_mm"] = df["rain_mm"].rolling(window=5, min_periods=1).sum()
    df["rain_7d_mm"] = df["rain_mm"].rolling(window=7, min_periods=1).sum()

    # Antecedent Precipitation Index (API_t = 0.9 * API_{t-1} + P_t)
    rain_vals = df["rain_mm"].values
    n = len(rain_vals)
    api = np.zeros(n, dtype=float)
    cur_api = 0.0
    for i in range(n):
        cur_api = 0.9 * cur_api + float(rain_vals[i])
        api[i] = cur_api
    df["api_mm"] = api

    # Wet spell days: consecutive days with rain >= 2.5 mm; resets to 0 on dry day
    wet_spells = np.zeros(n, dtype=int)
    cur_spell = 0
    for i in range(n):
        if float(rain_vals[i]) >= 2.5:
            cur_spell += 1
        else:
            cur_spell = 0
        wet_spells[i] = cur_spell
    df["wet_spell_days"] = wet_spells

    # Heavy rain flag (rain >= 64.5 mm per IMD definition)
    df["heavy_rain"] = (df["rain_mm"] >= 64.5).astype(int)

    # Slope x Saturation (slope_deg * sm_deep_pct / 100)
    df["slope_x_saturation"] = slope_deg * (df["sm_deep_pct"] / 100.0)

    return df


@lru_cache(maxsize=1)
def _load_all_features_cached() -> Dict[int, pd.DataFrame]:
    """Internal cached loader querying DB once and building features per location."""
    with SessionLocal() as db:
        locations = db.scalars(select(Location).order_by(Location.id.asc())).all()
        loc_map = {loc.id: loc.slope_deg for loc in locations}

        stmt = select(
            Observation.location_id,
            Observation.date,
            Observation.rain_mm,
            Observation.tmax_c,
            Observation.tmin_c,
            Observation.humidity_pct,
            Observation.sm_shallow_pct,
            Observation.sm_deep_pct,
            Observation.landslide,
        ).order_by(Observation.location_id.asc(), Observation.date.asc())

        records = db.execute(stmt).all()
        if not records:
            return {}

        df_all = pd.DataFrame(records, columns=[
            "location_id",
            "date",
            "rain_mm",
            "tmax_c",
            "tmin_c",
            "humidity_pct",
            "sm_shallow_pct",
            "sm_deep_pct",
            "landslide",
        ])

        result: Dict[int, pd.DataFrame] = {}
        for loc_id, group in df_all.groupby("location_id"):
            slope = loc_map.get(int(loc_id), 0.0)
            result[int(loc_id)] = build_features(group, slope)

        return result


def features_for_all(db: Optional[Session] = None) -> Dict[int, pd.DataFrame]:
    """Return dictionary of {location_id: DataFrame} computed once and cached."""
    return _load_all_features_cached()


def clear_cache():
    """Clear cached feature data (useful for test isolation or after seeding)."""
    _load_all_features_cached.cache_clear()


def features_as_of(location_id: int, as_of: str, db: Optional[Session] = None) -> pd.Series:
    """Return feature row for a location as of the specified date (no future leakage)."""
    all_features = features_for_all(db)
    df = all_features.get(location_id)
    if df is None:
        raise ValueError(f"No observations found for location_id {location_id}")

    # Use only past and present rows (date <= as_of)
    past_df = df[df["date"] <= as_of]
    if past_df.empty:
        raise ValueError(f"No observation data for location_id {location_id} on or before {as_of}")

    return past_df.iloc[-1]
