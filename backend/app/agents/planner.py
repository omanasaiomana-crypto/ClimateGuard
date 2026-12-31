"""Planner agent (Context §11, BE-06).

Synthesizes response plan: situation, intent, actions, affected locations,
narrative (via Anthropic LLM or deterministic template fallback), and plan diff.
"""
import json
from typing import Any, Dict, List, Optional
from sqlalchemy import select

from app.agents.base import Agent, AgentResult, RunContext
from app.models import Location
from app.services import llm


class PlannerAgent(Agent):
    name = "planner"
    label = "Strategic Planner"
    uses_llm = True
    depends_on = ["risk_analyst", "impact", "route", "resource", "verifier"]

    def run(self, ctx: RunContext) -> AgentResult:
        risks_by_loc = ctx.outputs.get("risk_analyst", {}).get("risks_by_loc", {})
        incident_level = ctx.outputs.get("risk_analyst", {}).get("incident_level", "Green")
        incident_risk_score = ctx.outputs.get("risk_analyst", {}).get("incident_risk_score", 0)
        confidence_data = ctx.outputs.get("risk_analyst", {}).get("confidence", {"value": 0.95, "penalties": []})
        pop_exposed = ctx.outputs.get("impact", {}).get("population_exposed", 0)
        affected_facs = ctx.outputs.get("impact", {}).get("affected_facilities", {})
        road_statuses = ctx.outputs.get("route", {}).get("road_statuses", {})
        resources_by_loc = ctx.outputs.get("resource", {}).get("resources_by_loc", {})
        terrain_data = ctx.outputs.get("terrain", {}).get("terrain_data", {})

        # Assemble AffectedLocation items
        affected: List[Dict[str, Any]] = []
        for loc_id in ctx.location_ids:
            loc = ctx.db.scalar(select(Location).where(Location.id == loc_id))
            if not loc:
                continue

            r_info = risks_by_loc.get(loc_id, {})
            level = r_info.get("level", "Green")
            r_score = r_info.get("risk_score", 0)
            road_name = terrain_data.get(loc_id, {}).get("road_name") or loc.road_name
            r_status = road_statuses.get(loc_id, "Open")
            res_info = resources_by_loc.get(loc_id, {})
            fac_info = affected_facs.get(loc_id, {})

            affected.append({
                "location_id": loc_id,
                "name": loc.name,
                "level": level,
                "risk_score": r_score,
                "road_name": road_name,
                "road_status": r_status,
                "shelter": fac_info.get("shelter"),
                "hospital": fac_info.get("hospital"),
                "teams": res_info.get("teams", 0),
            })

        # Generate Action items with ids "A1", "A2", ...
        actions: List[Dict[str, Any]] = []
        action_counter = 1

        for aff in affected:
            loc_id = aff["location_id"]
            loc_name = aff["name"]
            level = aff["level"]
            road_name = aff["road_name"] or "Corridor"
            shelter = aff["shelter"] or "Relief Shelter"

            if level == "Red":
                actions.append({
                    "id": f"A{action_counter}",
                    "priority": "P1",
                    "kind": "alert",
                    "description": f"Issue public emergency landslide warning for {loc_name}",
                    "location_id": loc_id,
                    "owner": "District Emergency Operations Centre",
                    "requires_approval": True,
                })
                action_counter += 1

                actions.append({
                    "id": f"A{action_counter}",
                    "priority": "P1",
                    "kind": "road_closure",
                    "description": f"Close {road_name} at {loc_name} to non-essential traffic",
                    "location_id": loc_id,
                    "owner": "State Highway Police / Traffic Division",
                    "requires_approval": True,
                })
                action_counter += 1

                actions.append({
                    "id": f"A{action_counter}",
                    "priority": "P1",
                    "kind": "evacuation",
                    "description": f"Evacuate high-hazard settlements within 500m of slope in {loc_name} to {shelter}",
                    "location_id": loc_id,
                    "owner": "Revenue Dept / SDRF",
                    "requires_approval": True,
                })
                action_counter += 1

                actions.append({
                    "id": f"A{action_counter}",
                    "priority": "P1",
                    "kind": "siren",
                    "description": f"Sound warning siren at {loc_name} sensor node",
                    "location_id": loc_id,
                    "owner": "District Disaster Management Authority",
                    "requires_approval": True,
                })
                action_counter += 1

            elif level == "Orange":
                actions.append({
                    "id": f"A{action_counter}",
                    "priority": "P2",
                    "kind": "alert",
                    "description": f"Broadcast high landslide alert and advisory for {loc_name}",
                    "location_id": loc_id,
                    "owner": "District Information Centre",
                    "requires_approval": True,
                })
                action_counter += 1

                actions.append({
                    "id": f"A{action_counter}",
                    "priority": "P2",
                    "kind": "road_closure",
                    "description": f"Restrict night travel and heavy goods vehicles on {road_name} at {loc_name}",
                    "location_id": loc_id,
                    "owner": "Regional Transport Office",
                    "requires_approval": True,
                })
                action_counter += 1

        # General non-approval actions
        actions.append({
            "id": f"A{action_counter}",
            "priority": "P3",
            "kind": "monitor",
            "description": "Maintain continuous telemetry polling and field sentinel surveillance across corridors",
            "location_id": None,
            "owner": "Control Room Operator",
            "requires_approval": False,
        })
        action_counter += 1

        if pop_exposed > 0:
            actions.append({
                "id": f"A{action_counter}",
                "priority": "P2",
                "kind": "resource",
                "description": f"Pre-position relief food packs and medical supplies for {pop_exposed} exposed residents",
                "location_id": None,
                "owner": "Civil Supplies & Health Dept",
                "requires_approval": False,
            })
            action_counter += 1

        # Situation and Intent
        situation = (
            f"{incident_level} landslide risk identified across {len(affected)} ghat corridors. "
            f"Estimated {pop_exposed:,} population exposed within 5 km hazard zones."
        )
        intent = (
            "Prevent casualties and corridor blockages through early notification, "
            "targeted road restrictions, and pre-emptive resource staging."
        )

        # Narrative generation (LLM with deterministic template fallback)
        template_narrative = (
            f"ClimateGuard automated response plan for {ctx.incident.title} (As of {ctx.as_of}). "
            f"The overall threat posture is {incident_level} with composite risk score {incident_risk_score}/100. "
            f"Field analysis indicates {len([a for a in affected if a['level'] in ('Red', 'Orange')])} high-risk sectors "
            f"requiring decisive civil protection intervention. {len(actions)} specific counter-measures drafted."
        )

        prompt = (
            f"Summarize this emergency landslide plan in two concise professional sentences:\n"
            f"Incident: {ctx.incident.title}\nLevel: {incident_level}\nScore: {incident_risk_score}\n"
            f"Population exposed: {pop_exposed}\nAffected corridors: {', '.join(a['name'] for a in affected)}"
        )

        llm_text = llm.call_llm(prompt)
        if llm_text:
            narrative = llm_text.strip()
            narrative_source = "llm"
        else:
            narrative = template_narrative
            narrative_source = "template"

        # Compute PlanDiff if previous version exists
        diff: Optional[Dict[str, Any]] = None
        if ctx.previous_plan:
            prev_summary = json.loads(ctx.previous_plan.summary_json or "{}")
            prev_risk = ctx.previous_plan.risk_score
            prev_conf = ctx.previous_plan.confidence
            curr_conf = confidence_data["value"]

            changed: List[Dict[str, str]] = []
            if prev_risk != incident_risk_score:
                changed.append({
                    "field": "risk_score",
                    "from": str(prev_risk),
                    "to": str(incident_risk_score),
                })
            prev_level = prev_summary.get("level", "Green")
            if prev_level != incident_level:
                changed.append({
                    "field": "level",
                    "from": str(prev_level),
                    "to": str(incident_level),
                })

            prev_actions = prev_summary.get("actions", [])
            prev_action_descs = {a["description"]: a for a in prev_actions}
            curr_action_descs = {a["description"]: a for a in actions}

            actions_added = [
                a for desc, a in curr_action_descs.items() if desc not in prev_action_descs
            ]
            actions_removed = [
                a for desc, a in prev_action_descs.items() if desc not in curr_action_descs
            ]

            diff = {
                "risk_delta": incident_risk_score - prev_risk,
                "confidence_delta": round(curr_conf - prev_conf, 2),
                "changed": changed,
                "actions_added": actions_added,
                "actions_removed": actions_removed,
            }

        summary_payload = {
            "level": incident_level,
            "situation": situation,
            "intent": intent,
            "narrative": narrative,
            "narrative_source": narrative_source,
            "actions": actions,
            "affected": affected,
            "population_exposed": pop_exposed,
            "confidence_penalties": confidence_data["penalties"],
        }

        return AgentResult(
            output={
                "summary": summary_payload,
                "diff": diff,
                "level": incident_level,
                "risk_score": incident_risk_score,
                "confidence": confidence_data,
            },
            confidence=confidence_data["value"],
            assumptions=[],
        )
