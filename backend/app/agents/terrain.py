"""Terrain agent (Context §11, BE-06).

Extracts slope, elevation, and road attributes for incident locations.
"""
from typing import Dict
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Location


class TerrainAgent(Agent):
    name = "terrain"
    label = "Terrain & Topography"
    uses_llm = False
    depends_on = []

    def run(self, ctx: RunContext) -> AgentResult:
        terrain_data: Dict[int, Dict] = {}
        assumptions = []

        for loc_id in ctx.location_ids:
            loc = ctx.db.scalar(select(Location).where(Location.id == loc_id))
            if loc:
                terrain_data[loc_id] = {
                    "name": loc.name,
                    "district": loc.district,
                    "slope_deg": loc.slope_deg,
                    "elevation_m": loc.elevation_m,
                    "road_name": loc.road_name,
                    "population_5km": loc.population_5km,
                }
                assumptions.append({
                    "key": f"terrain.slope.{loc_id}",
                    "value": f"{loc.slope_deg}°",
                    "source": "dem_srtm_30m",
                    "valid": True,
                })

        return AgentResult(
            output={"terrain_data": terrain_data},
            confidence=0.99,
            assumptions=assumptions,
        )
