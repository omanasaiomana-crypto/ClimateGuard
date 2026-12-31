"""Simulation agent (Context §11, BE-06).

Computes Factor of Safety (FS) for each location using physics infinite-slope model.
A live sensor reading < 60s old overrides deep soil moisture with assumption source 'sensor'.
"""
from datetime import datetime, timezone
from typing import Dict
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Location, Observation, SensorNode, SensorReading
from app.services.fs import factor_of_safety, fs_class


class SimulationAgent(Agent):
    name = "simulation"
    label = "Physics Simulation (FS)"
    uses_llm = False
    depends_on = ["terrain"]

    def run(self, ctx: RunContext) -> AgentResult:
        fs_by_loc: Dict[int, float] = {}
        fs_class_by_loc: Dict[int, str] = {}
        assumptions = []

        now_utc = datetime.now(timezone.utc)

        for loc_id in ctx.location_ids:
            loc = ctx.db.scalar(select(Location).where(Location.id == loc_id))
            if not loc:
                continue

            obs = ctx.db.scalar(
                select(Observation).where(
                    Observation.location_id == loc_id,
                    Observation.date == ctx.as_of,
                )
            )

            sm_deep = obs.sm_deep_pct if obs else 80.0
            sm_source = "daily_observations"

            # Check if live sensor reading < 60s old overrides sm_deep
            node = ctx.db.scalar(
                select(SensorNode).where(SensorNode.location_id == loc_id)
            )
            if node and node.status == "online":
                latest_reading = ctx.db.scalar(
                    select(SensorReading)
                    .where(SensorReading.node_id == node.node_id)
                    .order_by(SensorReading.ts.desc())
                    .limit(1)
                )
                if latest_reading and latest_reading.ts:
                    ts_utc = (
                        latest_reading.ts.astimezone(timezone.utc)
                        if latest_reading.ts.tzinfo
                        else latest_reading.ts.replace(tzinfo=timezone.utc)
                    )
                    age_seconds = (now_utc - ts_utc).total_seconds()
                    if age_seconds < 60.0:
                        sm_deep = latest_reading.soil_deep_pct
                        sm_source = "sensor"

            # Check for escalate_rain or other overrides
            rain_override = ctx.overrides.get(f"rain_override_{loc_id}", 0.0)
            if rain_override > 0:
                # Elevate saturation slightly with heavy rain surge
                sm_deep = min(100.0, sm_deep + (rain_override / 10.0))

            computed_fs = factor_of_safety(slope_deg=loc.slope_deg, sm_deep_pct=sm_deep)
            computed_class = fs_class(computed_fs)

            fs_by_loc[loc_id] = computed_fs
            fs_class_by_loc[loc_id] = computed_class

            assumptions.append({
                "key": f"simulation.sm_deep.{loc_id}",
                "value": f"{sm_deep:.1f}%",
                "source": sm_source,
                "valid": True,
            })
            assumptions.append({
                "key": f"simulation.fs.{loc_id}",
                "value": str(computed_fs),
                "source": "infinite_slope_c5_cr3_phi32",
                "valid": True,
            })

        return AgentResult(
            output={
                "fs_by_loc": fs_by_loc,
                "fs_class_by_loc": fs_class_by_loc,
            },
            confidence=0.96,
            assumptions=assumptions,
        )
