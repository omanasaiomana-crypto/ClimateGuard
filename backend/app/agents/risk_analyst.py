"""Risk Analyst agent (Context §11, BE-06).

Computes comprehensive landslide risk, warning levels, and driver contributions.
"""
from typing import Any, Dict
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Location
from app.services.features import features_as_of
from app.services.risk import (
    compute_confidence,
    level_index,
    location_risk,
    risk_score as compute_risk_score,
    warning_level,
)

LEVEL_RANKS = {"Green": 0, "Yellow": 1, "Orange": 2, "Red": 3}


class RiskAnalystAgent(Agent):
    name = "risk_analyst"
    label = "Risk Analyst"
    uses_llm = False
    depends_on = ["simulation", "device_health", "hazard_interaction"]

    def run(self, ctx: RunContext) -> AgentResult:
        risks_by_loc: Dict[int, Dict[str, Any]] = {}
        assumptions = []

        worst_level = "Green"
        max_score = 0

        # Exposure max for normalisation
        locs = ctx.db.scalars(select(Location)).all()
        max_pop = max((l.population_5km for l in locs), default=1)

        for loc_id in ctx.location_ids:
            loc = ctx.db.scalar(select(Location).where(Location.id == loc_id))
            if not loc:
                continue

            # Check if rain override applies to this location
            rain_override = float(ctx.overrides.get(f"rain_override_{loc_id}", 0.0))

            if rain_override > 0:
                # Elevate features manually
                feats = features_as_of(loc_id, ctx.as_of, db=ctx.db).copy()
                feats["rain_3d_mm"] += rain_override
                feats["rain_5d_mm"] += rain_override
                feats["rain_7d_mm"] += rain_override
                fs = ctx.outputs.get("simulation", {}).get("fs_by_loc", {}).get(loc_id, 1.0)
                level, rule = warning_level(float(feats["rain_3d_mm"]), float(feats["sm_deep_pct"]), fs)
                from app.services.model_store import predict_proba
                p_ml = predict_proba(feats)
                exposure = loc.population_5km / max_pop if max_pop > 0 else 0.0
                r_score = compute_risk_score(p_ml, level, exposure)
                from app.models import SensorNode
                node = ctx.db.scalar(select(SensorNode).where(SensorNode.location_id == loc_id))
                node_status = node.status if node else None
                conf = compute_confidence(node_status=node_status, obs_date=ctx.as_of, as_of=ctx.as_of)

                risks_by_loc[loc_id] = {
                    "level": level,
                    "risk_score": r_score,
                    "fs": fs,
                    "p_ml": p_ml,
                    "confidence": conf,
                    "rule_fired": rule,
                }
            else:
                l_risk = location_risk(ctx.db, loc_id, ctx.as_of)
                risks_by_loc[loc_id] = {
                    "level": l_risk["level"],
                    "risk_score": l_risk["risk_score"],
                    "fs": l_risk["fs"],
                    "p_ml": l_risk["p_ml"],
                    "confidence": l_risk["confidence"],
                    "rule_fired": l_risk["rule_fired"],
                }

            loc_level = risks_by_loc[loc_id]["level"]
            loc_score = risks_by_loc[loc_id]["risk_score"]

            if LEVEL_RANKS.get(loc_level, 0) > LEVEL_RANKS.get(worst_level, 0):
                worst_level = loc_level
            if loc_score > max_score:
                max_score = loc_score

            assumptions.append({
                "key": f"risk.{loc_id}.level",
                "value": loc_level,
                "source": "risk_engine_rules",
                "valid": True,
            })

        # Calculate incident confidence
        all_conf_vals = [
            r["confidence"].value if hasattr(r["confidence"], "value") else r["confidence"]["value"]
            for r in risks_by_loc.values()
        ]
        mean_conf = round(sum(all_conf_vals) / max(len(all_conf_vals), 1), 2)

        penalties = []
        for r in risks_by_loc.values():
            r_penalties = (
                r["confidence"].penalties
                if hasattr(r["confidence"], "penalties")
                else r["confidence"]["penalties"]
            )
            for p in r_penalties:
                p_dict = p if isinstance(p, dict) else {"reason": p.reason, "delta": p.delta}
                if p_dict not in penalties:
                    penalties.append(p_dict)

        return AgentResult(
            output={
                "risks_by_loc": risks_by_loc,
                "incident_level": worst_level,
                "incident_risk_score": max_score,
                "confidence": {
                    "value": mean_conf,
                    "penalties": penalties,
                },
            },
            confidence=mean_conf,
            assumptions=assumptions,
        )
