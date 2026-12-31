"""Database seeder from Karnataka Ghats Excel model (Context §8)."""
import argparse
from pathlib import Path
from typing import Dict, Optional

import pandas as pd
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import Base, SessionLocal, engine
from app.models import Location, Observation, SensorNode
from app.services.audit import append_audit

# verify against official road data before any real use
ROAD_NAMES: Dict[str, Optional[str]] = {
    "Shiradi Ghat": "NH75",
    "Charmadi Ghat": "NH73",
    "Sampaje Ghat": "NH275",
    "Agumbe Ghat": "NH169A",
    "Devimane Ghat": "NH766E",
}

SENSOR_NODES = [
    {"node_id": "node-shiradi-01", "location_name": "Shiradi Ghat"},
    {"node_id": "node-charmadi-01", "location_name": "Charmadi Ghat"},
    {"node_id": "node-agumbe-01", "location_name": "Agumbe Ghat"},
]


def load_seed_data(data_file: Path):
    """Read and validate seed data from Excel file."""
    # Ghat Locations: skiprows=2, nrows=30, usecols="A:G"
    df_loc = pd.read_excel(
        data_file,
        sheet_name="Ghat Locations",
        header=None,
        skiprows=2,
        nrows=30,
        usecols="A:G",
    )
    df_loc.columns = ["name", "district", "lat", "lon", "elevation_m", "slope_deg", "population_5km"]
    df_loc["name"] = df_loc["name"].astype(str).str.strip()
    df_loc["district"] = df_loc["district"].astype(str).str.strip()
    assert len(df_loc) == 30, f"Expected 30 locations, got {len(df_loc)}"

    # Daily Data: only the 10 columns listed in context §8
    cols = [
        "Date",
        "Location",
        "District",
        "Rainfall (mm)",
        "Tmax (°C)",
        "Tmin (°C)",
        "Humidity (%)",
        "Soil moisture shallow (%)",
        "Soil moisture deep (%)",
        "Landslide observed (1/0)",
    ]
    df_daily = pd.read_excel(data_file, sheet_name="Daily Data", usecols=cols)
    assert len(df_daily) == 3660, f"Expected 3660 daily observations, got {len(df_daily)}"

    df_daily["Location"] = df_daily["Location"].astype(str).str.strip()
    df_daily["Date"] = pd.to_datetime(df_daily["Date"]).dt.strftime("%Y-%m-%d")

    # Verify uniqueness of (Location, Date)
    duplicates = df_daily.duplicated(subset=["Location", "Date"]).sum()
    assert duplicates == 0, f"Found {duplicates} duplicate (Location, Date) rows in Daily Data"

    # Verify landslide values in {0, 1}
    invalid_landslides = (~df_daily["Landslide observed (1/0)"].isin([0, 1])).sum()
    assert invalid_landslides == 0, f"Found {invalid_landslides} invalid landslide values"

    return df_loc, df_daily


def seed(db: Session, reset: bool = False) -> Dict[str, int]:
    """Execute seed operation. Idempotent unless reset=True."""
    settings = get_settings()
    data_file = settings.DATA_FILE
    target_engine = db.get_bind()

    if reset:
        Base.metadata.drop_all(bind=target_engine)
        Base.metadata.create_all(bind=target_engine)
    else:
        Base.metadata.create_all(bind=target_engine)

    # Check if already seeded
    loc_count = db.scalar(select(func.count(Location.id))) or 0
    obs_count = db.scalar(select(func.count(Observation.id))) or 0
    node_count = db.scalar(select(func.count(SensorNode.id))) or 0

    if not reset and loc_count == 30 and obs_count == 3660 and node_count == 3:
        landslide_days = db.scalar(select(func.sum(Observation.landslide))) or 0
        print(f"Seed summary: {loc_count} · {obs_count:,} · {landslide_days} landslide days · {node_count} nodes; second run adds nothing")
        return {
            "locations": loc_count,
            "observations": obs_count,
            "landslide_days": int(landslide_days),
            "sensor_nodes": node_count,
        }

    df_loc, df_daily = load_seed_data(data_file)

    # Insert locations
    loc_map: Dict[str, Location] = {}
    for _, row in df_loc.iterrows():
        name = row["name"]
        loc = db.scalar(select(Location).where(Location.name == name))
        if not loc:
            loc = Location(
                name=name,
                district=row["district"],
                lat=float(row["lat"]),
                lon=float(row["lon"]),
                elevation_m=float(row["elevation_m"]),
                slope_deg=float(row["slope_deg"]),
                population_5km=int(row["population_5km"]),
                road_name=ROAD_NAMES.get(name, None),
            )
            db.add(loc)
            db.flush()
        loc_map[name] = loc

    # Insert observations
    obs_to_add = []
    for _, row in df_daily.iterrows():
        loc = loc_map[row["Location"]]
        date_str = row["Date"]
        existing = db.scalar(
            select(Observation.id).where(
                Observation.location_id == loc.id,
                Observation.date == date_str,
            )
        )
        if not existing:
            obs_to_add.append(
                Observation(
                    location_id=loc.id,
                    date=date_str,
                    rain_mm=float(row["Rainfall (mm)"]),
                    tmax_c=float(row["Tmax (°C)"]),
                    tmin_c=float(row["Tmin (°C)"]),
                    humidity_pct=float(row["Humidity (%)"]),
                    sm_shallow_pct=float(row["Soil moisture shallow (%)"]),
                    sm_deep_pct=float(row["Soil moisture deep (%)"]),
                    landslide=int(row["Landslide observed (1/0)"]),
                )
            )

    if obs_to_add:
        db.add_all(obs_to_add)
        db.flush()

    # Insert sensor nodes
    for node_info in SENSOR_NODES:
        node_id = node_info["node_id"]
        loc = loc_map[node_info["location_name"]]
        existing_node = db.scalar(select(SensorNode).where(SensorNode.node_id == node_id))
        if not existing_node:
            db.add(
                SensorNode(
                    node_id=node_id,
                    location_id=loc.id,
                    status="offline",
                    last_seen=None,
                )
            )

    db.commit()

    total_locations = db.scalar(select(func.count(Location.id))) or 0
    total_obs = db.scalar(select(func.count(Observation.id))) or 0
    total_landslides = db.scalar(select(func.sum(Observation.landslide))) or 0
    total_nodes = db.scalar(select(func.count(SensorNode.id))) or 0

    counts = {
        "locations": total_locations,
        "observations": total_obs,
        "landslide_days": int(total_landslides),
        "sensor_nodes": total_nodes,
    }

    # Record tamper-evident audit entry
    append_audit(
        db=db,
        actor_role="system",
        event="seed_completed",
        payload=counts,
    )

    print(f"Seed summary: {total_locations} · {total_obs:,} · {int(total_landslides)} landslide days · {total_nodes} nodes")
    return counts


def main():
    parser = argparse.ArgumentParser(description="Seed ClimateGuard database.")
    parser.add_argument("--reset", action="store_true", help="Drop and recreate all tables before seeding")
    args = parser.parse_args()

    with SessionLocal() as db:
        seed(db, reset=args.reset)


if __name__ == "__main__":
    main()
