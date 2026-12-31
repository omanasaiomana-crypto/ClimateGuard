"""Hazard Interaction agent (Context §11, BE-06).

Compound hazard detection: rain_3d >= 200 AND sm_deep >= 85 AND FS < 1.1.
"""
from typing import Dict
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Observation


class HazardInteractionAgent(Agent):
    name = "hazard_interaction"
    label = "Hazard Interaction"
    uses_llm = False
    depends_on = ["simulation"]

    def run(self, ctx: RunContext) -> AgentResult:
        compound_flags: Dict[int, bool] = {}
        fs_by_loc = ctx.outputs.get("simulation", {}).get("fs_by_loc", {})
        assumptions = []

        for loc_id in ctx.location_ids:
            obs = ctx.db.scalar(
                select(Observation).where(
                    Observation.location_id == loc_id,
                    Observation.date == ctx.as_of,
                )
            )

            # Get 3-day rain
            obs_3d = ctx.db.scalars(
                select(Observation.rain_mm)
                .where(Observation.location_id == loc_id, Observation.date <= ctx.as_of)
                .order_by(Observation.date.desc())
                .limit(3)
            ).all()

            rain_3d = sum(obs_3d) + float(ctx.overrides.get(f"rain_override_{loc_id}", 0.0))
            sm_deep = obs.sm_deep_pct if obs else 80.0
            fs = fs_by_loc.get(loc_id, 1.2)

            is_compound = bool(rain_3d >= 200.0 and sm_deep >= 85.0 and fs < 1.1)
            compound_flags[loc_id] = is_compound

            if is_compound:
                assumptions.append({
                    "key": f"hazard.compound.{loc_id}",
                    "value": f"rain_3d={rain_3d:.0f}mm, sm={sm_deep:.0f}%, fs={fs:.2f}",
                    "source": "compound_hazard_rule",
                    "valid": True,
                })

        return AgentResult(
            output={"compound_flags": compound_flags},
            confidence=0.97,
            assumptions=assumptions,
        )
