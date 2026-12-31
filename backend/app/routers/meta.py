"""Meta status endpoint."""
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Location, Observation
from app.schemas import MetaResponse
from app.services.model_store import get_model_metrics
from app.services.mqtt_bridge import mqtt_bridge

router = APIRouter(tags=["meta"])


@router.get("/meta", response_model=MetaResponse)
def get_meta(db: Session = Depends(get_db)) -> MetaResponse:
    """Return system and dataset metadata."""
    settings = get_settings()

    loc_count = db.scalar(select(func.count(Location.id))) or 0
    obs_count = db.scalar(select(func.count(Observation.id))) or 0
    landslide_days = db.scalar(select(func.sum(Observation.landslide))) or 0
    date_min = db.scalar(select(func.min(Observation.date))) or "2024-06-01"
    date_max = db.scalar(select(func.max(Observation.date))) or "2024-09-30"

    return MetaResponse(
        as_of=settings.DEMO_AS_OF,
        date_min=date_min,
        date_max=date_max,
        locations=loc_count,
        observations=obs_count,
        landslide_days=int(landslide_days),
        mqtt_enabled=settings.MQTT_ENABLED,
        mqtt_connected=mqtt_bridge.is_connected(),
        llm_enabled=bool(settings.ANTHROPIC_API_KEY or settings.SARVAM_API_KEY),
        model=get_model_metrics(),
    )
