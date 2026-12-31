"""Audit log and verification endpoints."""
import json
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AuditLog
from app.schemas import AuditEntrySchema, AuditVerifyResponse
from app.services.audit import format_iso_utc, verify_chain

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("", response_model=List[AuditEntrySchema])
def list_audit(
    limit: int = Query(100, ge=1, le=1000),
    event: Optional[str] = Query(None, description="Filter by event name"),
    db: Session = Depends(get_db),
) -> List[AuditEntrySchema]:
    """Get audit log entries, newest first."""
    stmt = select(AuditLog)
    if event:
        stmt = stmt.where(AuditLog.event == event)
    stmt = stmt.order_by(AuditLog.seq.desc()).limit(limit)

    entries = db.scalars(stmt).all()
    result = []
    for entry in entries:
        try:
            payload = json.loads(entry.payload_json)
        except Exception:
            payload = {}

        result.append(
            AuditEntrySchema(
                seq=entry.seq,
                ts=format_iso_utc(entry.ts),
                actor_role=entry.actor_role,
                event=entry.event,
                payload=payload,
                prev_hash=entry.prev_hash,
                hash=entry.hash,
            )
        )
    return result


@router.get("/verify", response_model=AuditVerifyResponse)
def verify_audit_chain(db: Session = Depends(get_db)) -> AuditVerifyResponse:
    """Verify cryptographic integrity of the audit hash chain."""
    res = verify_chain(db)
    return AuditVerifyResponse(
        valid=res["valid"],
        checked=res["checked"],
        first_bad_seq=res["first_bad_seq"],
    )
