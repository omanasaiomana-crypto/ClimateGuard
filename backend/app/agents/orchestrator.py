"""Orchestrator agent and execution DAG coordinator (Context §11, BE-06).

Coordinates all 18 deterministic agents in topological order, times execution,
manages plan versioning, assumption ledgers, audit logging, and WebSocket dispatch.
"""
from datetime import datetime, timezone
import json
import logging
import time
from typing import Any, Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.ask_mission_control import AskMissionControlAgent
from app.agents.base import Agent, RunContext
from app.agents.climate_advisor import ClimateAdvisorAgent
from app.agents.data_fusion import DataFusionAgent
from app.agents.device_health import DeviceHealthAgent
from app.agents.dispatcher import DispatcherAgent
from app.agents.field_intel import FieldIntelAgent
from app.agents.hazard_interaction import HazardInteractionAgent
from app.agents.impact import ImpactAgent
from app.agents.learner import LearnerAgent
from app.agents.planner import PlannerAgent
from app.agents.resource import ResourceAgent
from app.agents.risk_analyst import RiskAnalystAgent
from app.agents.route import RouteAgent
from app.agents.sentinel import SentinelAgent
from app.agents.simulation import SimulationAgent
from app.agents.terrain import TerrainAgent
from app.agents.verifier import VerifierAgent
from app.models import AgentRun, Alert, Assumption, Incident, Plan
from app.services.audit import append_audit
from app.services.ws import manager

logger = logging.getLogger(__name__)


class OrchestratorAgent(Agent):
    name = "orchestrator"
    label = "System Orchestrator"
    uses_llm = False
    depends_on = ["sentinel", "planner", "dispatcher"]

    def run(self, ctx: RunContext):
        pass


ALL_AGENTS: List[Agent] = [
    SentinelAgent(),
    DataFusionAgent(),
    TerrainAgent(),
    DeviceHealthAgent(),
    FieldIntelAgent(),
    SimulationAgent(),
    HazardInteractionAgent(),
    RiskAnalystAgent(),
    ImpactAgent(),
    RouteAgent(),
    ResourceAgent(),
    VerifierAgent(),
    PlannerAgent(),
    DispatcherAgent(),
    LearnerAgent(),
    ClimateAdvisorAgent(),
    AskMissionControlAgent(),
]


def execute_plan(
    db: Session,
    incident: Incident,
    as_of: str,
    location_ids: List[int],
    role: str = "Operator",
    events: Optional[List[Dict[str, Any]]] = None,
    overrides: Optional[Dict[str, Any]] = None,
    reason: str = "Initial plan creation",
) -> Plan:
    """Execute complete 18-agent DAG, create new plan version, and broadcast update."""
    t0_orchestrator = time.perf_counter()
    events = events or []
    overrides = overrides or []
    if isinstance(overrides, list):
        overrides_dict = {}
        for item in overrides:
            if isinstance(item, dict):
                overrides_dict.update(item)
        overrides = overrides_dict

    # Find previous open plan for this incident
    previous_plan = db.scalar(
        select(Plan)
        .where(Plan.incident_id == incident.id)
        .order_by(Plan.version.desc())
        .limit(1)
    )

    # Next version
    version = (previous_plan.version + 1) if previous_plan else 1

    # Supersede all previous open plans for this incident so stale drafts don't accumulate
    open_plans = db.scalars(
        select(Plan).where(
            Plan.incident_id == incident.id,
            Plan.status.in_(("Draft", "PendingApproval")),
        )
    ).all()
    if open_plans:
        for old_p in open_plans:
            old_p.status = "Superseded"
        db.commit()

    ctx = RunContext(
        db=db,
        incident=incident,
        as_of=as_of,
        location_ids=location_ids,
        role=role,
        events=events,
        previous_plan=previous_plan,
        overrides=overrides,
        outputs={},
    )

    agent_run_records: List[Dict[str, Any]] = []
    all_assumptions: List[Dict[str, Any]] = []

    # Run the 17 upstream agents
    for agent in ALL_AGENTS:
        t0 = time.perf_counter()
        started_at = datetime.now(timezone.utc)
        result = agent.run(ctx)
        latency_ms = int((time.perf_counter() - t0) * 1000)

        ctx.outputs[agent.name] = result.output
        all_assumptions.extend(result.assumptions)

        agent_run_records.append({
            "agent": agent.name,
            "label": agent.label,
            "uses_llm": agent.uses_llm,
            "status": "ran",
            "latency_ms": max(latency_ms, 1),
            "confidence": result.confidence,
            "started_at": started_at,
            "output_json": json.dumps({
                "label": agent.label,
                "uses_llm": agent.uses_llm,
                "status": "ran",
            }),
        })

    # Record orchestrator's own run (18th agent)
    orch_latency_ms = int((time.perf_counter() - t0_orchestrator) * 1000)
    agent_run_records.append({
        "agent": "orchestrator",
        "label": "System Orchestrator",
        "uses_llm": False,
        "status": "ran",
        "latency_ms": max(orch_latency_ms, 1),
        "confidence": 1.0,
        "started_at": datetime.now(timezone.utc),
        "output_json": json.dumps({
            "label": "System Orchestrator",
            "uses_llm": False,
            "status": "ran",
        }),
    })

    planner_output = ctx.outputs.get("planner", {})
    summary_data = planner_output.get("summary", {})
    diff_data = planner_output.get("diff")

    # Create new Plan record with status PendingApproval
    new_plan = Plan(
        version=version,
        incident_id=incident.id,
        status="PendingApproval",
        risk_score=planner_output.get("risk_score", 0),
        confidence=planner_output.get("confidence", {}).get("value", 0.95),
        summary_json=json.dumps(summary_data),
        diff_json=json.dumps(diff_data) if diff_data else None,
        created_at=datetime.now(timezone.utc),
    )
    db.add(new_plan)
    db.commit()
    db.refresh(new_plan)

    # Save assumptions
    for asm in all_assumptions:
        db.add(Assumption(
            plan_id=new_plan.id,
            key=asm.get("key", ""),
            value=str(asm.get("value", "")),
            source=asm.get("source", "agent"),
            valid=asm.get("valid", True),
        ))

    # Save agent runs
    for run in agent_run_records:
        db.add(AgentRun(
            plan_id=new_plan.id,
            agent=run["agent"],
            started_at=run["started_at"],
            latency_ms=run["latency_ms"],
            confidence=run["confidence"],
            output_json=run["output_json"],
        ))

    # Save drafted alerts
    dispatcher_alerts = ctx.outputs.get("dispatcher", {}).get("alerts", [])
    for d_alert in dispatcher_alerts:
        db.add(Alert(
            plan_id=new_plan.id,
            location_id=d_alert.get("location_id"),
            location_name=d_alert.get("location_name", ""),
            level=d_alert.get("level", "Red"),
            language=d_alert.get("language", "en"),
            text=d_alert.get("text", ""),
            reviewed=False,
            machine_translated=d_alert.get("machine_translated", False),
            status="Drafted",
            created_at=datetime.now(timezone.utc),
        ))

    db.commit()
    db.refresh(new_plan)

    # Record tamper-evident audit entry
    append_audit(
        db=db,
        actor_role=role,
        event="plan_created",
        payload={
            "incident_id": incident.id,
            "plan_id": new_plan.id,
            "version": new_plan.version,
            "level": new_plan.level,
            "risk_score": new_plan.risk_score,
            "reason": reason,
        },
    )

    # Broadcast WebSocket update per Contract §4
    manager.broadcast_threadsafe({
        "type": "plan",
        "data": {
            "incident_id": incident.id,
            "plan_id": new_plan.id,
            "version": new_plan.version,
            "status": new_plan.status,
            "reason": reason,
        },
    })

    return new_plan
