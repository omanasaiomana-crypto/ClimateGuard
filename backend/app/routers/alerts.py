"""Alerts and CAP 1.2 XML endpoints router (Contract §2, §3, BE-07)."""
import json
import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import get_role
from app.models import Alert, Location, Plan
from app.schemas import AlertPatchRequest, AlertSchema, AlertStatus
from app.services.audit import append_audit
from app.services.cap import generate_cap_xml
from app.services.llm import translate_with_sarvam, tts_with_sarvam
from app.services.plan_helpers import to_alert_schema

logger = logging.getLogger(__name__)

router = APIRouter(tags=["alerts"])


@router.get("/alerts", response_model=List[AlertSchema])
def list_alerts(
    status: Optional[AlertStatus] = None,
    plan_id: Optional[int] = None,
    db: Session = Depends(get_db),
) -> List[AlertSchema]:
    """List alerts, newest first, with optional status and plan_id filters (Contract §3)."""
    stmt = select(Alert).order_by(Alert.id.desc())
    if status is not None:
        stmt = stmt.where(Alert.status == status)
    if plan_id is not None:
        stmt = stmt.where(Alert.plan_id == plan_id)

    alerts = db.scalars(stmt).all()
    return [to_alert_schema(al) for al in alerts]


@router.patch("/alerts/{id}", response_model=AlertSchema)
def patch_alert(
    id: int,
    payload: AlertPatchRequest,
    db: Session = Depends(get_db),
    role: str = Depends(get_role),
) -> AlertSchema:
    """Edit alert text or reviewed flag while Drafted (Contract §3)."""
    if role not in ("Operator", "Approver"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operator or Approver role required to edit alerts",
        )

    alert = db.scalar(select(Alert).where(Alert.id == id))
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    if alert.status != "Drafted":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot edit alert with status '{alert.status}' (must be Drafted)",
        )

    old_text = alert.text
    if payload.text is not None:
        alert.text = payload.text
        alert.reviewed = True

    if payload.reviewed is not None:
        alert.reviewed = payload.reviewed

    db.commit()
    db.refresh(alert)

    append_audit(
        db=db,
        actor_role=role,
        event="alert_edited",
        payload={
            "alert_id": alert.id,
            "plan_id": alert.plan_id,
            "old_text": old_text,
            "new_text": alert.text,
            "reviewed": alert.reviewed,
        },
    )

    return to_alert_schema(alert)


@router.get("/alerts/{id}/cap")
def get_alert_cap_xml(id: int, db: Session = Depends(get_db)) -> Response:
    """Get CAP 1.2 XML for an alert with Exercise status (Contract §3)."""
    alert = db.scalar(select(Alert).where(Alert.id == id))
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    xml_content = alert.cap_xml
    if not xml_content:
        loc = db.scalar(select(Location).where(Location.id == alert.location_id))
        if not loc:
            loc = db.scalar(select(Location).limit(1))
        plan = db.scalar(select(Plan).where(Plan.id == alert.plan_id))
        plan_version = plan.version if plan else 1

        summary_data = json.loads(plan.summary_json or "{}") if plan else {}
        actions = summary_data.get("actions", [])
        instruction = actions[0]["description"] if actions else "Follow DDMA emergency guidelines."

        xml_content = generate_cap_xml(
            alert=alert,
            location=loc,
            plan_version=plan_version,
            instruction=instruction,
        )
        alert.cap_xml = xml_content
        db.commit()

    return Response(content=xml_content, media_type="application/xml")


class TranslateAlertRequest(BaseModel):
    """Request body for live Sarvam AI alert translation."""

    text: str
    target_lang: str = "kn"
    source_lang: str = "en"


class SpeakAlertRequest(BaseModel):
    """Request body for live Sarvam AI voice broadcast TTS."""

    text: str
    lang: str = "kn"


@router.post("/alerts/translate")
def translate_alert_endpoint(payload: TranslateAlertRequest) -> dict:
    """Translate alert message into Indian language using Sarvam AI Mayura."""
    translated = translate_with_sarvam(payload.text, payload.target_lang, payload.source_lang)
    return {
        "translated_text": translated or payload.text,
        "provider": "sarvam-mayura-v1" if translated else "fallback",
        "target_lang": payload.target_lang,
    }


@router.post("/alerts/speak")
def speak_alert_endpoint(payload: SpeakAlertRequest) -> dict:
    """Synthesize spoken emergency alert WAV audio via Sarvam AI Bulbul v3."""
    audio_b64 = tts_with_sarvam(payload.text, payload.lang)
    if not audio_b64:
        raise HTTPException(
            status_code=503,
            detail="Sarvam TTS unavailable for this language or key unconfigured",
        )
    return {
        "audio_base64": audio_b64,
        "mime": "audio/wav",
        "provider": "sarvam-bulbul-v3",
        "lang": payload.lang,
    }
