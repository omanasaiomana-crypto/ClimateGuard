"""Ask Mission Control question endpoint (Contract §3, BE-06)."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.ask_mission_control import answer_question
from app.db import get_db
from app.models import Plan
from app.schemas import AskRequest, AskResponse

router = APIRouter(tags=["ask"])


@router.post("/ask", response_model=AskResponse)
def ask_question_endpoint(
    payload: AskRequest,
    db: Session = Depends(get_db),
) -> AskResponse:
    """Ask Mission Control question over latest plan and operational context (Contract §3)."""
    target_plan = None

    if payload.incident_id:
        target_plan = db.scalar(
            select(Plan)
            .where(Plan.incident_id == payload.incident_id)
            .order_by(Plan.version.desc())
            .limit(1)
        )

    if not target_plan:
        target_plan = db.scalar(
            select(Plan).order_by(Plan.created_at.desc()).limit(1)
        )

    result = answer_question(
        question=payload.question,
        plan=target_plan,
        db=db,
    )

    return AskResponse(
        answer=result["answer"],
        sources=result["sources"],
        used_llm=result["used_llm"],
    )
