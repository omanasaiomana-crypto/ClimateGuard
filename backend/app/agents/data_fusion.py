"""Data Fusion agent (Context §11, BE-06).

Evaluates data quality score 0–1 per location: checks stale nodes, missing as_of observation, capped shallow SM.
"""
from typing import Dict
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Observation, SensorNode


class DataFusionAgent(Agent):
    name = "data_fusion"
    label = "Data Fusion Quality"
    uses_llm = False
    depends_on = []

    def run(self, ctx: RunContext) -> AgentResult:
        quality_scores: Dict[int, float] = {}
        assumptions = []

        for loc_id in ctx.location_ids:
            score = 1.0

            # Check observation at as_of
            obs = ctx.db.scalar(
                select(Observation).where(
                    Observation.location_id == loc_id,
                    Observation.date == ctx.as_of,
                )
            )
            if obs is None:
                score -= 0.15
            elif obs.sm_shallow_pct >= 99.0:
                score -= 0.05

            # Check sensor node status if linked
            node = ctx.db.scalar(
                select(SensorNode).where(SensorNode.location_id == loc_id)
            )
            if node and node.status in ("stale", "offline"):
                score -= 0.15

            final_score = round(max(0.2, score), 2)
            quality_scores[loc_id] = final_score
            assumptions.append({
                "key": f"data_fusion.quality.{loc_id}",
                "value": str(final_score),
                "source": "data_fusion",
                "valid": True,
            })

        mean_quality = round(sum(quality_scores.values()) / max(len(quality_scores), 1), 2)

        return AgentResult(
            output={
                "quality_scores": quality_scores,
                "mean_quality": mean_quality,
            },
            confidence=mean_quality,
            assumptions=assumptions,
        )
