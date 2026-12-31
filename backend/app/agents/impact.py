"""Impact agent (Context §11, BE-06).

Computes population exposed (sum of population_5km for Orange/Red locations)
and attaches district emergency facilities from facilities.json.
"""
import json
from pathlib import Path
from typing import Dict, List
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Location


class ImpactAgent(Agent):
    name = "impact"
    label = "Impact & Exposure"
    uses_llm = False
    depends_on = ["risk_analyst", "terrain"]

    def run(self, ctx: RunContext) -> AgentResult:
        risks_by_loc = ctx.outputs.get("risk_analyst", {}).get("risks_by_loc", {})
        population_exposed = 0
        assumptions = []

        # Load facilities
        facilities_path = Path(__file__).resolve().parent.parent / "static" / "facilities.json"
        facilities: List[Dict] = []
        if facilities_path.exists():
            with open(facilities_path, "r", encoding="utf-8") as f:
                facilities = json.load(f)

        affected_facilities: Dict[int, Dict[str, str]] = {}

        for loc_id in ctx.location_ids:
            loc = ctx.db.scalar(select(Location).where(Location.id == loc_id))
            if not loc:
                continue

            level = risks_by_loc.get(loc_id, {}).get("level", "Green")
            if level in ("Orange", "Red"):
                population_exposed += loc.population_5km

            # Find matching district hospital and shelter
            hosp = next((f["name"] for f in facilities if f["district"] == loc.district and f["kind"] == "hospital"), f"District Hospital, {loc.district}")
            shelt = next((f["name"] for f in facilities if f["district"] == loc.district and f["kind"] == "shelter"), f"Relief Shelter, {loc.district}")

            affected_facilities[loc_id] = {
                "hospital": hosp,
                "shelter": shelt,
            }

        assumptions.append({
            "key": "impact.population_exposed",
            "value": str(population_exposed),
            "source": "census_5km_buffer_orange_red",
            "valid": True,
        })

        return AgentResult(
            output={
                "population_exposed": population_exposed,
                "affected_facilities": affected_facilities,
            },
            confidence=0.95,
            assumptions=assumptions,
        )
