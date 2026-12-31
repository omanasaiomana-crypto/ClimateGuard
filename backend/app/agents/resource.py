"""Resource agent (Context §11, BE-06).

Allocates response teams and facilities based on warning levels:
Red -> 2 teams
Orange -> 1 team
Green/Yellow -> 0 teams
"""
from typing import Dict

from app.agents.base import Agent, AgentResult, RunContext


class ResourceAgent(Agent):
    name = "resource"
    label = "Resource Dispatch"
    uses_llm = False
    depends_on = ["risk_analyst", "impact"]

    def run(self, ctx: RunContext) -> AgentResult:
        risks_by_loc = ctx.outputs.get("risk_analyst", {}).get("risks_by_loc", {})
        affected_facilities = ctx.outputs.get("impact", {}).get("affected_facilities", {})
        resources_by_loc: Dict[int, Dict] = {}
        assumptions = []

        total_teams = 0

        for loc_id in ctx.location_ids:
            level = risks_by_loc.get(loc_id, {}).get("level", "Green")
            fac = affected_facilities.get(loc_id, {})

            if level == "Red":
                teams = 2
            elif level == "Orange":
                teams = 1
            else:
                teams = 0

            total_teams += teams
            resources_by_loc[loc_id] = {
                "shelter": fac.get("shelter"),
                "hospital": fac.get("hospital"),
                "teams": teams,
            }

            assumptions.append({
                "key": f"resource.teams.{loc_id}",
                "value": f"{teams} teams allocated",
                "source": "sdrf_dispatch_matrix",
                "valid": True,
            })

        return AgentResult(
            output={
                "resources_by_loc": resources_by_loc,
                "total_teams": total_teams,
            },
            confidence=0.96,
            assumptions=assumptions,
        )
