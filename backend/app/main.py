"""Main FastAPI application for ClimateGuard AI."""
import asyncio
from contextlib import asynccontextmanager
import json
import logging

from fastapi import APIRouter, Depends, FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.config import get_settings
from app.db import Base, engine, ensure_db_schema
from app.dependencies import get_role
from app.routers import (
    alerts,
    ask,
    audit,
    field_reports,
    incidents,
    insights,
    locations,
    meta,
    plans,
    risk,
    sensors,
)
from app.services.device_health import device_health_loop
from app.services.mqtt_bridge import mqtt_bridge
from app.services.ws import manager

logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan context: database, event loop, MQTT bridge, device health monitor."""
    Base.metadata.create_all(bind=engine)
    ensure_db_schema(engine)

    # Store event loop for WebSocket broadcasts
    loop = asyncio.get_running_loop()
    manager.set_loop(loop)

    # Start MQTT client if enabled
    mqtt_bridge.start()

    # Start background device health check loop
    health_task = asyncio.create_task(device_health_loop(interval_seconds=10))

    yield

    # Teardown
    health_task.cancel()
    try:
        await health_task
    except asyncio.CancelledError:
        pass
    mqtt_bridge.stop()


app = FastAPI(
    title="ClimateGuard AI API",
    version="1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router = APIRouter(prefix="/api", dependencies=[Depends(get_role)])


@api_router.get("/health")
def health_check() -> dict:
    """Service health check endpoint."""
    return {"status": "ok", "service": "climateguard-api"}


api_router.include_router(meta.router)
api_router.include_router(locations.router)
api_router.include_router(audit.router)
api_router.include_router(risk.router)
api_router.include_router(sensors.router)
api_router.include_router(incidents.router)
api_router.include_router(plans.router)
api_router.include_router(alerts.router)
api_router.include_router(field_reports.router)
api_router.include_router(insights.router)
api_router.include_router(ask.router)

app.include_router(api_router)


@app.get("/", include_in_schema=False)
def root_redirect():
    """Redirect root path to interactive Swagger documentation."""
    return RedirectResponse(url="/docs")


@app.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    """WebSocket endpoint for real-time live events (Contract §4)."""
    await manager.connect(websocket)
    try:
        while True:
            text = await websocket.receive_text()
            try:
                msg = json.loads(text)
                if isinstance(msg, dict) and msg.get("type") == "ping":
                    await websocket.send_json({"type": "pong", "data": {}})
            except Exception as e:
                logger.warning(f"Error handling WebSocket client message: {e}")
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.warning(f"WebSocket client error: {e}")
        manager.disconnect(websocket)
