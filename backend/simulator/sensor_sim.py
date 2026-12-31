"""Software Sensor Node Simulator (Context §8, BE-04, BE-07)."""
import argparse
from datetime import datetime, timezone
import hashlib
import hmac
import json
from pathlib import Path
import random
import signal
import socket
import sys
import time
from typing import Dict, List, Optional

import httpx
import paho.mqtt.client as mqtt

DEFAULT_NODES = ["node-shiradi-01", "node-charmadi-01", "node-agumbe-01"]


def get_default_secret() -> str:
    """Read COMMAND_HMAC_SECRET from ../.env or default to change-me."""
    for p in (Path(".env"), Path("../.env")):
        if p.exists():
            try:
                for line in p.read_text(encoding="utf-8").splitlines():
                    if line.startswith("COMMAND_HMAC_SECRET="):
                        val = line.split("=", 1)[1].strip().strip('"').strip("'")
                        if val:
                            return val
            except Exception:
                pass
    return "change-me"


def test_mqtt_connection(host: str, port: int = 1883) -> bool:
    """Test if MQTT broker is reachable within 2 seconds."""
    try:
        sock = socket.create_connection((host, port), timeout=2.0)
        sock.close()
        return True
    except Exception:
        return False


def verify_cmd_signature(cmd: Dict, secret: str) -> bool:
    """Verify HMAC-SHA256 signature of incoming device command."""
    cmd_id = str(cmd.get("id") or cmd.get("command_id"))
    node_id = cmd.get("node_id")
    action = cmd.get("action")
    plan_id = cmd.get("plan_id")
    plan_version = cmd.get("plan_version")
    signature = cmd.get("signature")

    msg = f"{cmd_id}|{node_id}|{action}|{plan_id}|{plan_version}"
    expected = hmac.new(
        secret.encode("utf-8"),
        msg.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(signature or "", expected)


class NodeSimulator:
    """Simulates realistic telemetry streams from deployed sensor nodes."""

    def __init__(self, node_id: str, mode: str):
        self.node_id = node_id
        self.mode = mode
        self.baseline_tilt_x = 0.1
        self.baseline_crack_mm = 0.5
        self.warning_start_time: float | None = None
        self.start_time = time.time()
        self.siren_active = False

    def generate_reading(self) -> Dict:
        """Generate telemetry reading according to simulation mode and time elapsed."""
        elapsed = time.time() - self.start_time

        if self.mode == "normal":
            rain_pct = max(0.0, min(100.0, 10.0 + random.uniform(-2, 2)))
            soil_shallow_pct = max(0.0, min(100.0, 35.0 + random.uniform(-1, 1)))
            soil_deep_pct = max(0.0, min(100.0, 40.0 + random.uniform(-1, 1)))
            crack_mm = max(0.0, 0.5 + random.uniform(-0.02, 0.02))
            tilt_x = 0.1 + random.uniform(-0.02, 0.02)
            tilt_y = 0.05 + random.uniform(-0.02, 0.02)
            vibration = max(0.0, 0.1 + random.uniform(0, 0.1))

        elif self.mode == "rain":
            progress = min(1.0, elapsed / 120.0)
            rain_pct = min(100.0, 80.0 + random.uniform(-5, 5))
            soil_shallow_pct = min(100.0, 50.0 + progress * 45.0 + random.uniform(-1, 1))
            soil_deep_pct = min(100.0, 45.0 + progress * 50.0 + random.uniform(-1, 1))
            crack_mm = 0.6 + random.uniform(-0.02, 0.02)
            tilt_x = 0.15 + random.uniform(-0.02, 0.02)
            tilt_y = 0.08 + random.uniform(-0.02, 0.02)
            vibration = max(0.0, 0.2 + random.uniform(0, 0.2))

        elif self.mode == "slip":
            if elapsed < 30.0:
                rain_pct = 75.0 + random.uniform(-5, 5)
                soil_shallow_pct = 60.0 + (elapsed / 30.0) * 25.0
                soil_deep_pct = 55.0 + (elapsed / 30.0) * 30.0
                crack_mm = 0.5
                tilt_x = 0.1
                tilt_y = 0.05
                vibration = 0.2
            else:
                if self.warning_start_time is None:
                    self.warning_start_time = time.time()
                slip_elapsed = time.time() - self.warning_start_time

                rain_pct = min(100.0, 95.0 + random.uniform(-3, 3))
                soil_shallow_pct = min(100.0, 90.0 + random.uniform(0, 5))
                soil_deep_pct = min(100.0, 92.0 + random.uniform(0, 5))
                crack_mm = min(50.0, 0.5 + 2.5 * (slip_elapsed / 20.0))
                tilt_x = min(15.0, 0.1 + 0.8 * (slip_elapsed / 20.0))
                tilt_y = min(10.0, 0.05 + 0.4 * (slip_elapsed / 20.0))
                vibration = 5.5 + random.uniform(0, 3)

        # Classify node level
        level = "Normal"
        if soil_deep_pct >= 50.0 or rain_pct >= 60.0:
            level = "Watch"
        if (tilt_x - self.baseline_tilt_x) > 0.5 or (crack_mm - self.baseline_crack_mm) > 2.0:
            level = "Warning"
        if level == "Warning" and self.warning_start_time:
            warning_duration = time.time() - self.warning_start_time
            if warning_duration > 30.0 or vibration >= 5.0:
                level = "Critical"

        return {
            "node_id": self.node_id,
            "ts": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "rain_pct": round(rain_pct, 1),
            "soil_shallow_pct": round(soil_shallow_pct, 1),
            "soil_deep_pct": round(soil_deep_pct, 1),
            "crack_mm": round(crack_mm, 2),
            "tilt_x": round(tilt_x, 2),
            "tilt_y": round(tilt_y, 2),
            "vibration": round(vibration, 2),
            "temp_c": round(24.5 + random.uniform(-0.5, 0.5), 1),
            "humidity_pct": round(90.0 + random.uniform(-2, 2), 1),
            "level": level,
        }


def poll_and_execute_commands(
    http_client: httpx.Client,
    api_url: str,
    node_id: str,
    secret: str,
):
    """Poll for pending commands over HTTP, verify signature, print siren state, and acknowledge."""
    try:
        url = f"{api_url}/api/sensors/{node_id}/commands?pending=true"
        resp = http_client.get(url)
        if resp.status_code == 200:
            commands = resp.json()
            for cmd in commands:
                cmd_id = cmd.get("id") or cmd.get("command_id")
                action = cmd.get("action")
                valid = verify_cmd_signature(cmd, secret)

                if valid:
                    if action in ("ALERT_CRITICAL", "ALERT_HIGH"):
                        print(f"[{node_id}] SIREN ON (Action: {action}, Plan {cmd.get('plan_id')}v{cmd.get('plan_version')})")
                    elif action == "RESTORE":
                        print(f"[{node_id}] SIREN OFF (RESTORE action received)")

                    # Send ACK
                    ack_url = f"{api_url}/api/sensors/ack"
                    ack_resp = http_client.post(ack_url, json={"command_id": str(cmd_id), "status": "ok"})
                    if ack_resp.status_code == 200:
                        print(f"[{node_id}] Command {cmd_id} acknowledged successfully.")
                else:
                    print(f"[{node_id}] ERROR: Command {cmd_id} signature verification failed! Tamper detected.")
    except Exception as e:
        print(f"[{node_id}] Error polling commands: {e}")


def main():
    parser = argparse.ArgumentParser(description="ClimateGuard Software Node Simulator")
    parser.add_argument("--nodes", default=",".join(DEFAULT_NODES), help="Comma-separated node IDs")
    parser.add_argument("--interval", type=int, default=5, help="Publish interval in seconds")
    parser.add_argument("--mode", choices=["normal", "rain", "slip"], default="normal", help="Simulation mode")
    parser.add_argument("--transport", choices=["auto", "mqtt", "http"], default="auto", help="Delivery transport")
    parser.add_argument("--api", default="http://localhost:8000", help="Backend API base URL")
    parser.add_argument("--secret", default=get_default_secret(), help="HMAC secret for command verification")
    parser.add_argument("--mqtt-host", default="localhost", help="MQTT broker hostname")
    parser.add_argument("--mqtt-port", type=int, default=1883, help="MQTT broker port")
    args = parser.parse_args()

    node_ids = [n.strip() for n in args.nodes.split(",") if n.strip()]

    # Transport selection
    transport = args.transport
    if transport == "auto":
        print(f"Testing MQTT broker at {args.mqtt_host}:{args.mqtt_port}...")
        if test_mqtt_connection(args.mqtt_host, args.mqtt_port):
            transport = "mqtt"
            print("MQTT broker reachable. Using MQTT transport.")
        else:
            transport = "http"
            print(f"MQTT broker not reachable within 2s. Falling back to HTTP transport ({args.api}).")

    mqtt_client = None
    if transport == "mqtt":
        try:
            mqtt_client = mqtt.Client(
                mqtt.CallbackAPIVersion.VERSION2,
                client_id="climateguard-simulator",
            )

            def on_mqtt_message(client, userdata, msg):
                try:
                    payload = json.loads(msg.payload.decode("utf-8"))
                    topic_parts = msg.topic.split("/")
                    nid = topic_parts[2] if len(topic_parts) >= 4 else payload.get("node_id")
                    cmd_id = payload.get("command_id") or payload.get("id")
                    action = payload.get("action")

                    if verify_cmd_signature(payload, args.secret):
                        if action in ("ALERT_CRITICAL", "ALERT_HIGH"):
                            print(f"[{nid}] SIREN ON (Action: {action}, Plan {payload.get('plan_id')}v{payload.get('plan_version')})")
                        elif action == "RESTORE":
                            print(f"[{nid}] SIREN OFF (RESTORE action received)")

                        # Send MQTT ACK
                        ack_topic = f"resq/node/{nid}/ack"
                        client.publish(ack_topic, json.dumps({"command_id": str(cmd_id), "status": "ok"}))
                    else:
                        print(f"[{nid}] ERROR: Invalid command signature on MQTT!")
                except Exception as e:
                    print(f"Error handling MQTT command: {e}")

            mqtt_client.on_message = on_mqtt_message
            mqtt_client.connect(args.mqtt_host, args.mqtt_port, 60)
            mqtt_client.subscribe("resq/node/+/cmd")
            mqtt_client.loop_start()
            print(f"Connected to MQTT broker at {args.mqtt_host}:{args.mqtt_port}")
        except Exception as e:
            print(f"Failed to connect to MQTT: {e}. Switching to HTTP.")
            transport = "http"

    http_client = httpx.Client(timeout=4.0)
    simulators = [NodeSimulator(nid, args.mode) for nid in node_ids]

    running = True

    def handle_signal(sig, frame):
        nonlocal running
        print("\nStopping simulator cleanly...")
        running = False

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    print(f"Starting simulation for {len(simulators)} nodes (mode={args.mode}, interval={args.interval}s, transport={transport})")
    print("Press Ctrl+C to stop.\n")

    try:
        while running:
            for sim in simulators:
                if not running:
                    break
                reading = sim.generate_reading()
                nid = reading["node_id"]
                rain = reading["rain_pct"]
                deep = reading["soil_deep_pct"]
                crack = reading["crack_mm"]
                tilt = reading["tilt_x"]
                lvl = reading["level"]

                if transport == "mqtt" and mqtt_client:
                    topic = f"resq/node/{nid}/telemetry"
                    mqtt_client.publish(topic, json.dumps(reading))
                    print(f"[{nid}] rain={rain:.1f}% soil_deep={deep:.1f}% crack={crack:.2f}mm tilt={tilt:.2f}° level={lvl:8s} (MQTT published)")
                else:
                    try:
                        url = f"{args.api}/api/sensors/ingest"
                        resp = http_client.post(url, json=reading)
                        status_str = f"HTTP {resp.status_code}"
                    except Exception as e:
                        status_str = f"HTTP Error: {e}"
                    print(f"[{nid}] rain={rain:.1f}% soil_deep={deep:.1f}% crack={crack:.2f}mm tilt={tilt:.2f}° level={lvl:8s} ({status_str})")

                # Poll for pending commands if HTTP transport
                if transport == "http":
                    poll_and_execute_commands(http_client, args.api, nid, args.secret)

            # Sleep in 0.5s chunks for responsive Ctrl+C exit
            for _ in range(int(args.interval * 2)):
                if not running:
                    break
                time.sleep(0.5)

    finally:
        if mqtt_client:
            mqtt_client.loop_stop()
            mqtt_client.disconnect()
        http_client.close()
        print("Simulator stopped.")


if __name__ == "__main__":
    main()
