"""Climate Advisor agent (Context §11, BE-06).

Provides actionable climate preparedness advice and tips based on warning level.
"""
from typing import Dict, List

from app.agents.base import Agent, AgentResult, RunContext

PREPAREDNESS_TIPS: Dict[str, List[str]] = {
    "Red": [
        "Immediately evacuate all habitations situated within 200m of steep drainage lines and old scarps.",
        "Suspend all commercial and private transit through ghat corridors until safety verification is completed.",
        "Ensure emergency distress kits and vital identity documents are waterproofed and portable.",
    ],
    "Orange": [
        "Avoid unnecessary hillside travel, especially during night hours and high-intensity rain spells.",
        "Inspect property boundaries, retaining walls, and surface culverts for sudden tension cracking or muddy outflows.",
        "Maintain active communication with local ward disaster committees and keep mobile power banks charged.",
    ],
    "Yellow": [
        "Clear stormwater drains, roof catchment channels, and roadside culverts of monsoon debris and silt.",
        "Review community evacuation routes and verify designated local relief shelter locations.",
        "Monitor official district disaster management advisories and automated rain gauge alerts.",
    ],
    "Green": [
        "Practice routine rainwater harvesting maintenance and soil moisture monitoring.",
        "Ensure local slope stability vegetation is preserved and avoid undocumented slope cutting.",
        "Keep standard emergency contact directories accessible.",
    ],
}


class ClimateAdvisorAgent(Agent):
    name = "climate_advisor"
    label = "Climate Resilience Advisor"
    uses_llm = False
    depends_on = ["risk_analyst"]

    def run(self, ctx: RunContext) -> AgentResult:
        incident_level = ctx.outputs.get("risk_analyst", {}).get("incident_level", "Green")
        tips = PREPAREDNESS_TIPS.get(incident_level, PREPAREDNESS_TIPS["Green"])

        return AgentResult(
            output={
                "tips": tips,
                "level": incident_level,
            },
            confidence=0.99,
            assumptions=[],
        )
