"""Base classes and data structures for ClimateGuard AI agents (Context §11)."""
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.models import Incident, Plan


@dataclass
class RunContext:
    """Shared execution context passed across the agent DAG."""

    db: Session
    incident: Incident
    as_of: str
    location_ids: List[int]
    role: str = "Operator"
    events: List[Dict[str, Any]] = field(default_factory=list)
    previous_plan: Optional[Plan] = None
    overrides: Dict[str, Any] = field(default_factory=dict)
    outputs: Dict[str, Any] = field(default_factory=dict)


@dataclass
class AgentResult:
    """Standardized output produced by each agent."""

    output: Dict[str, Any]
    confidence: float = 1.0
    assumptions: List[Dict[str, Any]] = field(default_factory=list)


class Agent:
    """Abstract base class for all 18 ClimateGuard agents."""

    name: str = ""
    label: str = ""
    uses_llm: bool = False
    depends_on: List[str] = []

    def run(self, ctx: RunContext) -> AgentResult:
        """Execute agent business logic using the provided RunContext."""
        raise NotImplementedError
