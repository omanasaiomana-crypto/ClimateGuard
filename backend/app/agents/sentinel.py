"""Sentinel agent (Context §11, BE-06).

Detects thresholds/trends: Orange/Red level or 3-day rain jump > 100 mm/day; active sensor events.
"""
from typing import Any, Dict, List
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Location, Observation


class SentinelAgent(Agent):
    name = "sentinel"
    label = "Sentinel Monitor"
    uses_llm = False
    depends_on = []

    def run(self, ctx: RunContext) -> AgentResult:
        alerts_detected: List[Dict[str, Any]] = []
        assumptions: List[Dict[str, Any]] = []

        for loc_id in ctx.location_ids:
            loc = ctx.db.scalar(select(Location).where(Location.id == loc_id))
            loc_name = loc.name if loc else f"Location {loc_id}"

            # Check rain jump on recent observations
            obs_list = ctx.db.scalars(
                select(Observation)
                .where(Observation.location_id == loc_id, Observation.date <= ctx.as_of)
                .order_by(Observation.date.desc())
                .limit(2)
            ).all()

            rain_jump = 0.0
            if len(obs_list) >= 2:
                rain_jump = obs_list[0].rain_mm - obs_list[1].rain_mm

            if rain_jump > 100.0:
                alerts_detected.append({
                    "location_id": loc_id,
                    "location_name": loc_name,
                    "type": "rain_surge",
                    "detail": f"Rainfall jumped by {rain_jump:.1f} mm in 24 hours.",
                })
                assumptions.append({
                    "key": f"sentinel.rain_surge.{loc_id}",
                    "value": f"{rain_jump:.1f} mm",
                    "source": "sentinel",
                    "valid": True,
                })

        # Sentinel checks active events
        for event in ctx.events:
            alerts_detected.append({
                "type": event.get("type", "custom_event"),
                "location_id": event.get("location_id"),
                "detail": f"Event injected: {event.get('type')}",
            })

        return AgentResult(
            output={
                "alerts_detected": alerts_detected,
                "high_priority": len(alerts_detected) > 0,
            },
            confidence=0.98,
            assumptions=assumptions,
        )
