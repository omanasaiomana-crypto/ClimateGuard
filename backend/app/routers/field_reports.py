"""Field Reports endpoints router (Contract §2, §3, BE-08)."""
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.field_intel import haversine_km
from app.db import get_db
from app.dependencies import get_role
from app.models import FieldReport, Incident, Location
from app.schemas import (
    FieldReportCreateResponse,
    FieldReportSchema,
    FieldReportVerifyResponse,
    ReportCategory,
)
from app.services.audit import append_audit
from app.services.plan_helpers import format_iso_utc
from app.services.quarantine import sanitize
from app.services.ws import manager

logger = logging.getLogger(__name__)

router = APIRouter(tags=["field-reports"])

UPLOADS_DIR = Path(__file__).resolve().parent.parent.parent / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def to_field_report_schema(fr: FieldReport) -> FieldReportSchema:
    """Serialize FieldReport to FieldReportSchema."""
    return FieldReportSchema(
        id=fr.id,
        client_uuid=fr.client_uuid,
        lat=fr.lat,
        lon=fr.lon,
        location_id=fr.location_id,
        location_name=fr.location_name,
        category=fr.category,
        description_safe=fr.description_safe,
        quarantined=fr.quarantined,
        quarantine_reasons=fr.quarantine_reasons,
        has_photo=fr.has_photo,
        verified=fr.verified,
        created_at=format_iso_utc(fr.created_at),
    )


@router.post(
    "/field-reports",
    response_model=FieldReportCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
async def submit_field_report(
    response: Response,
    client_uuid: str = Form(...),
    lat: float = Form(...),
    lon: float = Form(...),
    category: str = Form(...),
    description: str = Form(...),
    photo: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
) -> FieldReportCreateResponse:
    """Submit geo-tagged field report with prompt-injection quarantine and photo upload (Contract §3)."""
    # 1. Check idempotency on client_uuid
    existing = db.scalar(select(FieldReport).where(FieldReport.client_uuid == client_uuid))
    if existing:
        if response is not None:
            response.status_code = status.HTTP_200_OK
        return FieldReportCreateResponse(
            report=to_field_report_schema(existing),
            created=False,
        )

    # 2. Validate photo if provided (max 5 MB)
    photo_path = None
    if photo and photo.filename:
        content = await photo.read()
        if len(content) > 5 * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Photo file size exceeds 5 MB limit",
            )
        ext = photo.filename.split(".")[-1].lower() if "." in photo.filename else "jpg"
        if ext not in ("jpg", "jpeg", "png", "webp"):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid photo format. Accepted formats: jpg, jpeg, png, webp",
            )
        file_dest = UPLOADS_DIR / f"{client_uuid}.{ext}"
        with open(file_dest, "wb") as f:
            f.write(content)
        photo_path = str(file_dest)

    # 3. Sanitize description
    safe_text, quarantined, reasons = sanitize(description)

    # 4. Resolve nearest location within 10 km
    loc_id = None
    all_locs = db.scalars(select(Location)).all()
    closest_dist = float("inf")
    closest_loc = None
    for l in all_locs:
        dist = haversine_km(lat, lon, l.lat, l.lon)
        if dist < closest_dist:
            closest_dist = dist
            closest_loc = l

    if closest_loc and closest_dist <= 10.0:
        loc_id = closest_loc.id

    # 5. Persist field report
    report = FieldReport(
        client_uuid=client_uuid,
        lat=lat,
        lon=lon,
        location_id=loc_id,
        category=category,
        description_raw=description,
        description_safe=safe_text,
        quarantined=quarantined,
        quarantine_reasons_json=json.dumps(reasons),
        photo_path=photo_path,
        verified=False,
        created_at=datetime.now(timezone.utc),
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    # 6. Tamper-evident audit (NEVER raw text)
    append_audit(
        db=db,
        actor_role="Field Reporter",
        event="field_report_received",
        payload={
            "report_id": report.id,
            "category": report.category,
            "location_id": report.location_id,
            "quarantined": report.quarantined,
            "reasons": reasons,
            "has_photo": bool(photo_path),
        },
    )

    # 7. WebSocket live broadcast
    manager.broadcast_threadsafe({
        "type": "field_report",
        "data": {
            "event": "received",
            "report_id": report.id,
        },
    })

    if response is not None:
        response.status_code = status.HTTP_201_CREATED

    return FieldReportCreateResponse(
        report=to_field_report_schema(report),
        created=True,
    )


@router.get("/field-reports", response_model=List[FieldReportSchema])
def list_field_reports(
    verified: Optional[bool] = None,
    db: Session = Depends(get_db),
) -> List[FieldReportSchema]:
    """List field reports, newest first, with optional verified filter (Contract §3)."""
    stmt = select(FieldReport).order_by(FieldReport.created_at.desc())
    if verified is not None:
        stmt = stmt.where(FieldReport.verified == verified)

    reports = db.scalars(stmt).all()
    return [to_field_report_schema(r) for r in reports]


@router.post("/field-reports/{id}/verify", response_model=FieldReportVerifyResponse)
def verify_field_report(
    id: int,
    db: Session = Depends(get_db),
    role: str = Depends(get_role),
) -> FieldReportVerifyResponse:
    """Verify field report and trigger incident re-planning (Operator/Approver only, Contract §3)."""
    if role not in ("Operator", "Approver"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operator or Approver role required to verify field reports",
        )

    report = db.scalar(select(FieldReport).where(FieldReport.id == id))
    if not report:
        raise HTTPException(status_code=404, detail="Field report not found")

    report.verified = True
    db.commit()
    db.refresh(report)

    append_audit(
        db=db,
        actor_role=role,
        event="field_report_verified",
        payload={
            "report_id": report.id,
            "category": report.category,
            "location_id": report.location_id,
        },
    )

    manager.broadcast_threadsafe({
        "type": "field_report",
        "data": {
            "event": "verified",
            "report_id": report.id,
        },
    })

    plan_id = None

    # Trigger re-planning if location is associated
    if report.location_id:
        from app.agents.orchestrator import execute_plan

        open_inc = db.scalar(
            select(Incident).where(Incident.status == "Open").order_by(Incident.created_at.desc())
        )
        if not open_inc:
            loc = db.scalar(select(Location).where(Location.id == report.location_id))
            loc_name = loc.name if loc else f"Location {report.location_id}"
            open_inc = Incident(
                title=f"Field report – {loc_name}",
                as_of="2024-07-31",
                location_ids_json=json.dumps([report.location_id]),
                status="Open",
                created_at=datetime.now(timezone.utc),
            )
            db.add(open_inc)
            db.commit()
            db.refresh(open_inc)

        new_plan = execute_plan(
            db=db,
            incident=open_inc,
            as_of=open_inc.as_of,
            location_ids=open_inc.location_ids,
            role=role,
            events=[{
                "type": "crack_report",
                "location_id": report.location_id,
                "value": None,
            }],
            reason=f"Verified field report #{report.id} ({report.category})",
        )
        plan_id = new_plan.id

    return FieldReportVerifyResponse(
        report=to_field_report_schema(report),
        plan_id=plan_id,
    )


@router.get("/field-reports/{id}/photo")
def get_field_report_photo(id: int, db: Session = Depends(get_db)):
    """Retrieve field report uploaded photo bytes (Contract §3)."""
    report = db.scalar(select(FieldReport).where(FieldReport.id == id))
    if not report or not report.photo_path or not Path(report.photo_path).exists():
        raise HTTPException(status_code=404, detail="Photo not found")

    return FileResponse(report.photo_path)
