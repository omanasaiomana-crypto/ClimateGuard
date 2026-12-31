"""Ask Mission Control agent (Context §11, BE-06).

Provides read-only deterministic keyword-driven answers to operational questions.
Optionally rephrased by LLM if configured, without altering numbers or facts.
"""
import json
from typing import Any, Dict, List, Optional
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Incident, Plan, SensorNode
from app.services.llm import call_llm


def answer_question(
    question: str,
    plan: Optional[Plan] = None,
    db: Optional[Any] = None,
) -> Dict[str, Any]:
    """Generate deterministic answer and source citations for a question."""
    q_lower = question.lower()
    sources: List[str] = []
    used_llm = False

    summary: Dict[str, Any] = {}
    if plan and plan.summary_json:
        try:
            summary = json.loads(plan.summary_json)
        except Exception:
            summary = {}

    affected = summary.get("affected", [])

    # 1. Closed roads
    if "road" in q_lower or "closed" in q_lower:
        sources.append("plan.summary.affected")
        sources.append("route_agent")
        closed_roads = [
            f"{a.get('road_name') or 'Corridor'} at {a.get('name')} ({a.get('road_status')})"
            for a in affected
            if a.get("road_status") in ("Closed (recommended)", "At risk")
        ]
        if closed_roads:
            raw_answer = f"The following roads are restricted or recommended for closure: {'; '.join(closed_roads)}."
        else:
            raw_answer = "All monitored ghat corridor roads are currently reported as Open."

    # 2. Risk score / Highest risk
    elif "highest" in q_lower or "max" in q_lower or "worst" in q_lower or "score" in q_lower:
        sources.append("plan.risk_score")
        sources.append("risk_analyst_agent")
        if affected:
            worst = max(affected, key=lambda a: a.get("risk_score", 0))
            raw_answer = (
                f"The highest risk corridor is {worst.get('name')} with risk level {worst.get('level')} "
                f"and risk score {worst.get('risk_score')}/100. Overall incident risk score is {plan.risk_score if plan else 0}/100."
            )
        else:
            raw_answer = f"Current incident risk score is {plan.risk_score if plan else 0}/100."

    # 3. Population exposed
    elif "population" in q_lower or "exposed" in q_lower or "people" in q_lower or "resident" in q_lower:
        sources.append("plan.summary.population_exposed")
        sources.append("impact_agent")
        pop = summary.get("population_exposed", 0)
        raw_answer = f"An estimated {pop:,} residents within 5 km of active Orange and Red warning zones are exposed."

    # 4. Shelters / Hospitals / Facilities
    elif "shelter" in q_lower or "hospital" in q_lower or "facility" in q_lower:
        sources.append("plan.summary.affected")
        sources.append("resource_agent")
        fac_lines = [
            f"{a.get('name')}: Shelter '{a.get('shelter')}', Hospital '{a.get('hospital')}'"
            for a in affected[:4]
            if a.get("shelter") or a.get("hospital")
        ]
        if fac_lines:
            raw_answer = f"Designated emergency facilities include: {'; '.join(fac_lines)}."
        else:
            raw_answer = "Emergency relief shelters and district hospitals have been assigned across all pilot districts."

    # 5. Sensor nodes / Device health
    elif "node" in q_lower or "sensor" in q_lower or "device" in q_lower:
        sources.append("device_health_agent")
        sources.append("sensor_nodes")
        if db:
            nodes = db.scalars(select(SensorNode)).all()
            node_desc = [f"{n.node_id} ({n.status})" for n in nodes]
            raw_answer = f"Sensor network status: {', '.join(node_desc)}."
        else:
            raw_answer = "Field sensor nodes are being polled; telemetry stream is active on WebSocket."

    # 6. Why warning level
    elif "why" in q_lower or "level" in q_lower or "reason" in q_lower:
        sources.append("sentinel_agent")
        sources.append("risk_analyst_agent")
        incident_level = summary.get("level", "Green")
        situation = summary.get("situation", "")
        raw_answer = f"The incident warning level is {incident_level}. {situation}"

    # 7. Fallback
    else:
        sources.append("plan.summary.situation")
        sources.append("planner_agent")
        situation = summary.get("situation", "Monitoring landslide hazard conditions across Karnataka Western Ghats.")
        intent = summary.get("intent", "Ensuring public safety through continuous early warning.")
        raw_answer = f"{situation} {intent}"

    # Optional rephrase with LLM
    prompt = f"Rephrase this operational disaster management answer clearly while preserving all numbers and facts:\n{raw_answer}"
    llm_rephrase = call_llm(prompt)
    if llm_rephrase:
        return {
            "answer": llm_rephrase.strip(),
            "sources": sources,
            "used_llm": True,
        }

    return {
        "answer": raw_answer,
        "sources": sources,
        "used_llm": False,
    }


class AskMissionControlAgent(Agent):
    name = "ask_mission_control"
    label = "Ask Mission Control"
    uses_llm = False
    depends_on = ["planner"]

    def run(self, ctx: RunContext) -> AgentResult:
        return AgentResult(
            output={"status": "ready", "capabilities": ["roads", "risk", "population", "shelters", "sensors"]},
            confidence=1.0,
            assumptions=[],
        )
