"""Tamper-evident audit chain service (Context §8)."""
from datetime import datetime, timezone
import hashlib
import json
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AuditLog


GENESIS_PREV_HASH = "0" * 64


def canonical_json(data: Any) -> str:
    """Produce deterministic canonical JSON string."""
    return json.dumps(data, sort_keys=True, separators=(",", ":"), default=str)


def format_iso_utc(dt: datetime) -> str:
    """Format datetime as ISO 8601 UTC string ending with Z."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def compute_audit_hash(prev_hash: str, ts_str: str, actor_role: str, event: str, payload_json: str) -> str:
    """Compute SHA-256 hash of an audit entry."""
    data = f"{prev_hash}{ts_str}{actor_role}{event}{payload_json}".encode("utf-8")
    return hashlib.sha256(data).hexdigest()


def append_audit(
    db: Session,
    actor_role: str,
    event: str,
    payload: Dict[str, Any],
    ts: Optional[datetime] = None,
) -> AuditLog:
    """Append a new tamper-evident audit entry to the database."""
    if ts is None:
        ts = datetime.now(timezone.utc)

    # Get latest entry to determine prev_hash
    stmt = select(AuditLog).order_by(AuditLog.seq.desc()).limit(1)
    last_entry = db.scalars(stmt).first()

    prev_hash = last_entry.hash if last_entry else GENESIS_PREV_HASH
    payload_json = canonical_json(payload)
    ts_str = format_iso_utc(ts)
    entry_hash = compute_audit_hash(prev_hash, ts_str, actor_role, event, payload_json)

    entry = AuditLog(
        ts=ts,
        actor_role=actor_role,
        event=event,
        payload_json=payload_json,
        prev_hash=prev_hash,
        hash=entry_hash,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def verify_chain(db: Session) -> Dict[str, Any]:
    """Verify integrity of the audit hash chain."""
    stmt = select(AuditLog).order_by(AuditLog.seq.asc())
    entries = list(db.scalars(stmt).all())

    if not entries:
        return {"valid": True, "checked": 0, "first_bad_seq": None}

    prev_hash = GENESIS_PREV_HASH
    checked_count = 0

    for entry in entries:
        if entry.prev_hash != prev_hash:
            return {"valid": False, "checked": checked_count, "first_bad_seq": entry.seq}

        try:
            payload_data = json.loads(entry.payload_json)
            payload_json = canonical_json(payload_data)
        except Exception:
            return {"valid": False, "checked": checked_count, "first_bad_seq": entry.seq}

        ts_str = format_iso_utc(entry.ts)
        expected_hash = compute_audit_hash(entry.prev_hash, ts_str, entry.actor_role, entry.event, payload_json)

        if entry.hash != expected_hash:
            return {"valid": False, "checked": checked_count, "first_bad_seq": entry.seq}

        prev_hash = entry.hash
        checked_count += 1

    return {"valid": True, "checked": len(entries), "first_bad_seq": None}
