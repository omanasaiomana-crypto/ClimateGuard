"""Dispatcher agent (Context §11, BE-06).

Drafts public emergency alerts in en, kn, hi from alert_templates.json.
Status is strictly 'Drafted' in this phase (human approval required).
"""
import json
from pathlib import Path
from typing import Any, Dict, List

from app.agents.base import Agent, AgentResult, RunContext
from app.services.llm import translate_with_sarvam


class DispatcherAgent(Agent):
    name = "dispatcher"
    label = "Alert Dispatcher"
    uses_llm = False
    depends_on = ["planner"]

    def run(self, ctx: RunContext) -> AgentResult:
        planner_summary = ctx.outputs.get("planner", {}).get("summary", {})
        affected = planner_summary.get("affected", [])

        # Load alert templates
        templates_path = Path(__file__).resolve().parent.parent / "static" / "alert_templates.json"
        templates: Dict[str, Dict[str, str]] = {}
        if templates_path.exists():
            with open(templates_path, "r", encoding="utf-8") as f:
                templates = json.load(f)

        drafted_alerts: List[Dict[str, Any]] = []

        for aff in affected:
            loc_id = aff["location_id"]
            loc_name = aff["name"]
            level = aff["level"]
            road_name = aff.get("road_name") or "Ghat Corridor"

            level_templates = templates.get(level, templates.get("Green", {}))

            en_tmpl = level_templates.get("en", f"Landslide alert for {loc_name}")
            en_text = en_tmpl.format(location_name=loc_name, road_name=road_name)

            for lang in ("en", "kn", "hi"):
                tmpl = level_templates.get(lang, f"Landslide alert for {loc_name}")
                text = tmpl.format(location_name=loc_name, road_name=road_name)
                if lang in ("kn", "hi"):
                    sarvam_text = translate_with_sarvam(en_text, lang, "en")
                    if sarvam_text:
                        text = sarvam_text

                drafted_alerts.append({
                    "location_id": loc_id,
                    "location_name": loc_name,
                    "level": level,
                    "language": lang,
                    "text": text,
                    "reviewed": False,
                    "machine_translated": lang in ("kn", "hi"),
                    "status": "Drafted",
                })

        return AgentResult(
            output={"alerts": drafted_alerts},
            confidence=1.0,
            assumptions=[],
        )
