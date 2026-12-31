"""Route agent (Context §11, BE-06).

Determines road corridor status based on landslide risk levels:
Red -> 'Closed (recommended)'
Orange -> 'At risk'
Green/Yellow -> 'Open'
"""
from typing import Dict

from app.agents.base import Agent, AgentResult, RunContext


class RouteAgent(Agent):
    name = "route"
    label = "Route & Corridors"
    uses_llm = False
    depends_on = ["risk_analyst", "terrain"]

    def run(self, ctx: RunContext) -> AgentResult:
        risks_by_loc = ctx.outputs.get("risk_analyst", {}).get("risks_by_loc", {})
        terrain_data = ctx.outputs.get("terrain", {}).get("terrain_data", {})
        road_statuses: Dict[int, str] = {}
        assumptions = []

        for loc_id in ctx.location_ids:
            level = risks_by_loc.get(loc_id, {}).get("level", "Green")
            road_name = terrain_data.get(loc_id, {}).get("road_name") or f"Ghat Road {loc_id}"

            if level == "Red":
                status = "Closed (recommended)"
            elif level == "Orange":
                status = "At risk"
            else:
                status = "Open"

            road_statuses[loc_id] = status
            assumptions.append({
                "key": f"route.road_status.{loc_id}",
                "value": f"{road_name}: {status}",
                "source": "route_safety_matrix",
                "valid": True,
            })

        return AgentResult(
            output={"road_statuses": road_statuses},
            confidence=0.98,
            assumptions=assumptions,
        )
