"""Device Health agent (Context §11, BE-06).

Monitors node statuses and computes confidence penalties.
"""
from typing import Dict, List
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import SensorNode


class DeviceHealthAgent(Agent):
    name = "device_health"
    label = "Device Health Monitor"
    uses_llm = False
    depends_on = []

    def run(self, ctx: RunContext) -> AgentResult:
        node_statuses: Dict[str, str] = {}
        penalties: List[Dict[str, Any]] = []
        assumptions = []

        for loc_id in ctx.location_ids:
            # Check for node_offline override event
            offline_override = any(
                e.get("type") == "node_offline" and e.get("location_id") == loc_id
                for e in ctx.events
            )

            node = ctx.db.scalar(
                select(SensorNode).where(SensorNode.location_id == loc_id)
            )
            if node:
                status = "offline" if offline_override else node.status
                node_statuses[node.node_id] = status
                if status in ("stale", "offline"):
                    penalties.append({
                        "reason": f"Sensor node {node.node_id} is {status}",
                        "delta": -0.15,
                    })
                assumptions.append({
                    "key": f"device.{node.node_id}.status",
                    "value": status,
                    "source": "heartbeat_monitor",
                    "valid": status == "online",
                })

        return AgentResult(
            output={
                "node_statuses": node_statuses,
                "penalties": penalties,
            },
            confidence=0.90 if penalties else 0.98,
            assumptions=assumptions,
        )
