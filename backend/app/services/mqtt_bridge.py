"""MQTT broker bridge using paho-mqtt 2.x (Context §5, Contract §5)."""
import json
import logging
from typing import Any, Dict, Optional

import paho.mqtt.client as mqtt

from app.config import get_settings
from app.db import SessionLocal
from app.schemas import TelemetryIn
from app.services.sensors import ingest_reading

logger = logging.getLogger(__name__)


class MQTTBridge:
    """MQTT client managing subscription to device telemetry and command publishing."""

    def __init__(self):
        self.client: Optional[mqtt.Client] = None
        self._connected: bool = False

    def is_connected(self) -> bool:
        """Return True if connected to MQTT broker."""
        return self._connected

    def start(self):
        """Start background MQTT client thread if MQTT is enabled."""
        settings = get_settings()
        if not settings.MQTT_ENABLED:
            logger.info("MQTT disabled in settings (MQTT_ENABLED=false).")
            return

        try:
            self.client = mqtt.Client(
                mqtt.CallbackAPIVersion.VERSION2,
                client_id="climateguard-api",
            )
            self.client.on_connect = self._on_connect
            self.client.on_disconnect = self._on_disconnect
            self.client.on_message = self._on_message

            logger.info(f"Connecting to MQTT broker at {settings.MQTT_HOST}:{settings.MQTT_PORT}...")
            # Use connect_async so app doesn't hang or crash if broker is down
            self.client.connect_async(settings.MQTT_HOST, settings.MQTT_PORT, keepalive=60)
            self.client.loop_start()
        except Exception as e:
            logger.warning(f"Could not connect to MQTT broker: {e}. Running without MQTT.")
            self._connected = False

    def stop(self):
        """Disconnect and stop background MQTT loop."""
        if self.client:
            try:
                self.client.loop_stop()
                self.client.disconnect()
            except Exception:
                pass
            self._connected = False

    def _on_connect(self, client, userdata, flags, rc, properties=None):
        if rc == 0:
            self._connected = True
            logger.info("Connected to MQTT broker successfully.")
            client.subscribe("resq/node/+/telemetry")
            client.subscribe("resq/node/+/ack")
        else:
            self._connected = False
            logger.warning(f"MQTT connection failed with code {rc}")

    def _on_disconnect(self, client, userdata, flags, rc, properties=None):
        self._connected = False
        logger.info(f"MQTT disconnected (rc={rc})")

    def _on_message(self, client, userdata, msg):
        topic = msg.topic
        payload_str = msg.payload.decode("utf-8", errors="ignore")
        try:
            data = json.loads(payload_str)
        except Exception as e:
            logger.warning(f"Invalid JSON payload on {topic}: {e}")
            return

        if "/telemetry" in topic:
            parts = topic.split("/")
            node_id = parts[2] if len(parts) >= 4 else data.get("node_id")
            if not data.get("node_id") and node_id:
                data["node_id"] = node_id

            try:
                telemetry = TelemetryIn(**data)
                with SessionLocal() as db:
                    ingest_reading(db, telemetry)
            except Exception as e:
                logger.error(f"Error ingesting MQTT telemetry from {topic}: {e}")

        elif "/ack" in topic:
            logger.info(f"Received device ack on {topic}: {data}")

    def publish_command(self, node_id: str, payload: Dict[str, Any]):
        """Publish signed device command to resq/node/{node_id}/cmd topic."""
        if self.client and self._connected:
            topic = f"resq/node/{node_id}/cmd"
            payload_str = json.dumps(payload)
            self.client.publish(topic, payload_str, qos=1)
            logger.info(f"Published command to {topic}: {payload}")
        else:
            logger.warning(f"Cannot publish command: MQTT not connected (node={node_id})")


mqtt_bridge = MQTTBridge()
