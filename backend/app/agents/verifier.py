"""Verifier agent (Context §11, BE-06).

Compares assumptions with previous plan version to identify invalidated assumptions.
"""
from typing import List

from app.agents.base import Agent, AgentResult, RunContext


class VerifierAgent(Agent):
    name = "verifier"
    label = "Assumption Verifier"
    uses_llm = False
    depends_on = []

    def run(self, ctx: RunContext) -> AgentResult:
        invalidated_keys: List[str] = []

        if ctx.previous_plan and ctx.previous_plan.assumptions:
            prev_assumptions = {a.key: a.value for a in ctx.previous_plan.assumptions}

            # If overrides exist, those keys are explicitly invalidated
            for ov_key in ctx.overrides:
                if ov_key in prev_assumptions:
                    invalidated_keys.append(ov_key)

            for event in ctx.events:
                loc_id = event.get("location_id")
                if loc_id:
                    matched = [k for k in prev_assumptions if str(loc_id) in k]
                    invalidated_keys.extend(matched)

        return AgentResult(
            output={
                "invalidated_keys": list(set(invalidated_keys)),
                "verified": len(invalidated_keys) == 0,
            },
            confidence=1.0,
            assumptions=[],
        )
