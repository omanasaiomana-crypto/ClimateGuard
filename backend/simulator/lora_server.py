"""Software LoRa Gateway Server for 2-Laptop ClimateGuard Demonstration.

Runs on the Command Center laptop (Laptop 2) alongside the ClimateGuard backend (:8000).
Receives 22-byte hex LoRa frames from remote software stations (Laptop 1) over local Wi-Fi,
models CSS RF link physics (FSPL, rain fade, RSSI/SNR, Time-on-Air, CRC pass/drop),
forwards decoded telemetry to `/api/sensors/lora/rx`, and relays HMAC-SHA256 signed
siren commands back to the remote station.
"""
from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import random
import socket
import sys
import time
from typing import Any, Dict, List
from urllib.parse import urlparse

import httpx

SIMULATOR_DIR = Path(__file__).resolve().parent
if str(SIMULATOR_DIR) not in sys.path:
    sys.path.insert(0, str(SIMULATOR_DIR))

from lora_codec import compute_lora_link_metrics, decode_lora_frame  # noqa: E402


def get_lan_ips() -> List[str]:
    """Return non-loopback IPv4 addresses on this machine for easy 2-laptop pairing."""
    ips: List[str] = []
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = str(info[4][0])
            if not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    return ips


class LoRaGatewayState:
    """Shared gateway configuration and HTTP client."""

    def __init__(self, backend_url: str, simulate_air_delay: bool = True) -> None:
        self.backend_url = backend_url.rstrip("/")
        self.simulate_air_delay = simulate_air_delay
        self.rx_total = 0
        self.rx_ok = 0
        self.rx_dropped = 0
        self.broadcast_seq = 0
        self.relayed_commands: Dict[str, Dict[str, Any]] = {}
        self.latest_broadcast: Dict[str, Any] = {
            "seq": 0,
            "active": False,
            "command_id": None,
            "node_id": None,
            "action": None,
            "location": None,
            "message": "",
            "triggered_at": None,
        }
        self.client = httpx.Client(timeout=15.0)


def _fetch_dispatched_alert_message(
    client: httpx.Client,
    backend_url: str,
    plan_id: Any = None,
) -> Dict[str, str]:
    """Fetch the latest dispatched alert text from ClimateGuard backend."""
    try:
        resp = client.get(f"{backend_url}/api/alerts?status=Dispatched")
        if resp.status_code == 200:
            alerts = resp.json()
            if isinstance(alerts, list) and alerts:
                chosen = None
                if plan_id is not None:
                    for al in alerts:
                        if al.get("plan_id") == plan_id:
                            chosen = al
                            break
                if chosen is None:
                    chosen = alerts[0]
                loc = str(chosen.get("location_name") or "Western Ghats Corridor")
                msg = str(chosen.get("message") or "").strip()
                if msg:
                    return {"location": loc, "message": msg}
    except Exception:
        pass
    return {
        "location": "Shiradi Ghat Corridor",
        "message": (
            "Emergency landslide warning approved for Shiradi Ghat. "
            "Siren activated. Evacuate steep slope zones immediately and follow traffic diversion."
        ),
    }


def create_handler(state: LoRaGatewayState):
    """Build HTTP request handler bound to LoRaGatewayState."""

    class LoRaGatewayHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_json(self, status_code: int, payload: Any) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> Dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw = self.rfile.read(length) if length > 0 else b"{}"
            return json.loads(raw.decode("utf-8"))

        def do_OPTIONS(self) -> None:  # noqa: N802
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path == "/status":
                self._send_json(
                    200,
                    {
                        "status": "ok",
                        "service": "climateguard-lora-gateway",
                        "backend_url": state.backend_url,
                        "rx_total": state.rx_total,
                        "rx_ok": state.rx_ok,
                        "rx_dropped": state.rx_dropped,
                        "broadcast_seq": state.broadcast_seq,
                    },
                )
                return

            if parsed.path == "/broadcast":
                self._send_json(200, state.latest_broadcast)
                return

            if parsed.path == "/termux_broadcast.py":
                script_file = SIMULATOR_DIR / "termux_broadcast.py"
                if script_file.exists():
                    raw = script_file.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "text/x-python; charset=utf-8")
                    self.send_header("Content-Length", str(len(raw)))
                    self.end_headers()
                    self.wfile.write(raw)
                else:
                    self._send_json(404, {"detail": "termux_broadcast.py not found"})
                return

            # Relay pending signed commands from backend: /commands/<node_id>
            if parsed.path.startswith("/commands/"):
                node_id = parsed.path[len("/commands/") :].strip("/")
                if not node_id:
                    self._send_json(400, {"detail": "Missing node_id"})
                    return
                try:
                    resp = state.client.get(
                        f"{state.backend_url}/api/sensors/{node_id}/commands?pending=true"
                    )
                    if resp.status_code == 200:
                        cmds = resp.json()
                        if isinstance(cmds, list):
                            for c in cmds:
                                cid = str(c.get("id") or c.get("command_id") or "")
                                if cid:
                                    state.relayed_commands[cid] = c
                        self._send_json(200, cmds)
                    else:
                        self._send_json(resp.status_code, {"detail": resp.text})
                except Exception as exc:
                    self._send_json(502, {"detail": f"Backend unreachable: {exc}"})
                return

            self._send_json(404, {"detail": "Not found"})

        def do_POST(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path == "/tx":
                try:
                    pkt = self._read_json()
                    node_id = str(pkt.get("node_id") or "node-shiradi-01")
                    hex_frame = str(pkt.get("hex_frame") or "")
                    band_mhz = int(pkt.get("band_mhz") or 433)
                    sf = int(pkt.get("sf") or 10)
                    bw_khz = int(pkt.get("bw_khz") or 125)
                    tx_power_dbm = float(pkt.get("tx_power_dbm") or 20.0)
                    distance_km = float(pkt.get("distance_km") or 6.4)
                    hill_elevation_m = float(pkt.get("hill_elevation_m") or 1180.0)
                    rain_intensity_pct = float(pkt.get("rain_intensity_pct") or 35.0)
                    offline_mode = bool(pkt.get("offline_mode", True))
                    tilt_x = pkt.get("tilt_x")
                    tilt_y = pkt.get("tilt_y")
                    soil_shallow_pct = pkt.get("soil_shallow_pct")
                    level_hint = pkt.get("level")
                except Exception as exc:
                    self._send_json(400, {"detail": f"Invalid LoRa TX packet: {exc}"})
                    return

                try:
                    frame_crc_ok, decoded = decode_lora_frame(hex_frame)
                except Exception as exc:
                    self._send_json(400, {"detail": f"Malformed 22-byte LoRa frame: {exc}"})
                    return

                jitter = random.uniform(-0.7, 0.7)
                metrics = compute_lora_link_metrics(
                    band_mhz=band_mhz,
                    sf=sf,
                    bw_khz=bw_khz,
                    tx_power_dbm=tx_power_dbm,
                    distance_km=distance_km,
                    hill_elevation_m=hill_elevation_m,
                    rain_intensity_pct=rain_intensity_pct,
                    jitter_db=jitter,
                )

                if state.simulate_air_delay:
                    time.sleep(min(0.6, metrics["time_on_air_ms"] / 1000.0))

                rf_ok = (
                    metrics["link_status"] != "LOST"
                    and random.uniform(0, 100) <= metrics["packet_success_pct"]
                )
                crc_ok = bool(frame_crc_ok and rf_ok)

                state.rx_total += 1
                if crc_ok:
                    state.rx_ok += 1
                else:
                    state.rx_dropped += 1

                gateway_payload = {
                    "node_id": node_id,
                    "seq": decoded["seq"],
                    "hop": "NODE -> HILL_RELAY -> LORA_SERVER",
                    "freq_mhz": band_mhz,
                    "sf": sf,
                    "bw_khz": bw_khz,
                    "distance_km": distance_km,
                    "rssi_dbm": metrics["rssi_dbm"],
                    "snr_db": metrics["snr_db"],
                    "toa_ms": metrics["time_on_air_ms"],
                    "crc_ok": crc_ok,
                    "payload_bytes": 22,
                    "hex_frame": hex_frame,
                    "decoded": decoded,
                    "offline_mode": offline_mode,
                    "tilt_x": tilt_x,
                    "tilt_y": tilt_y,
                    "soil_shallow_pct": soil_shallow_pct,
                    "level": level_hint,
                }

                status_tag = "CRC OK" if crc_ok else "DROPPED"
                print(
                    f"[LORA-GW RX] node={node_id} seq=#{decoded['seq']} "
                    f"{band_mhz}MHz SF{sf} BW{bw_khz}k dist={distance_km:.1f}km "
                    f"RSSI={metrics['rssi_dbm']}dBm SNR={metrics['snr_db']}dB "
                    f"ToA={metrics['time_on_air_ms']}ms [{status_tag}]"
                )

                backend_res: Dict[str, Any] = {}
                try:
                    resp = state.client.post(
                        f"{state.backend_url}/api/sensors/lora/rx",
                        json=gateway_payload,
                    )
                    if resp.status_code == 200:
                        backend_res = resp.json()
                    else:
                        print(f"[LORA-GW WARN] Backend returned HTTP {resp.status_code}: {resp.text}")
                except Exception as exc:
                    print(f"[LORA-GW WARN] Could not forward to backend: {exc}")

                self._send_json(
                    200,
                    {
                        "received": True,
                        "crc_ok": crc_ok,
                        "metrics": metrics,
                        "decoded": decoded,
                        "backend": backend_res,
                    },
                )
                return

            if parsed.path == "/ack":
                try:
                    ack_body = self._read_json()
                    resp = state.client.post(f"{state.backend_url}/api/sensors/ack", json=ack_body)
                    if resp.status_code == 200:
                        cmd_id = str(ack_body.get("command_id") or "")
                        cmd_meta = state.relayed_commands.get(cmd_id, {})
                        action = str(cmd_meta.get("action") or "ALERT_CRITICAL")
                        node_id = str(cmd_meta.get("node_id") or "node-shiradi-01")
                        plan_id = cmd_meta.get("plan_id")

                        if action == "RESTORE":
                            state.latest_broadcast = {
                                **state.latest_broadcast,
                                "active": False,
                                "action": "RESTORE",
                            }
                        else:
                            alert_info = _fetch_dispatched_alert_message(
                                state.client, state.backend_url, plan_id=plan_id
                            )
                            state.broadcast_seq += 1
                            state.latest_broadcast = {
                                "seq": state.broadcast_seq,
                                "active": True,
                                "command_id": cmd_id,
                                "node_id": node_id,
                                "action": action,
                                "location": alert_info["location"],
                                "message": alert_info["message"],
                                "triggered_at": time.strftime("%H:%M:%S"),
                            }
                            print(
                                f"[LORA-GW BROADCAST #{state.broadcast_seq}] "
                                f"Triggered for {alert_info['location']}"
                            )
                        print(f"[LORA-GW ACK] Command {cmd_id} acknowledged by node.")
                        self._send_json(200, resp.json())
                    else:
                        self._send_json(resp.status_code, {"detail": resp.text})
                except Exception as exc:
                    self._send_json(502, {"detail": f"ACK relay failed: {exc}"})
                return

            if parsed.path == "/broadcast/test":
                try:
                    body = self._read_json()
                except Exception:
                    body = {}
                location = str(body.get("location") or "Shiradi Ghat NH-75")
                message = str(
                    body.get("message")
                    or (
                        "Emergency landslide alert for Shiradi Ghat. "
                        "Slope threshold exceeded. Evacuate hazard zones immediately."
                    )
                )
                state.broadcast_seq += 1
                state.latest_broadcast = {
                    "seq": state.broadcast_seq,
                    "active": True,
                    "command_id": "test",
                    "node_id": "node-shiradi-01",
                    "action": "ALERT_CRITICAL",
                    "location": location,
                    "message": message,
                    "triggered_at": time.strftime("%H:%M:%S"),
                }
                print(f"[LORA-GW BROADCAST TEST #{state.broadcast_seq}] {location}")
                self._send_json(200, state.latest_broadcast)
                return

            self._send_json(404, {"detail": "Not found"})

    return LoRaGatewayHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="ClimateGuard Software LoRa Gateway Server")
    parser.add_argument("--host", default="0.0.0.0", help="Listen host (default 0.0.0.0 for LAN)")
    parser.add_argument("--port", type=int, default=9001, help="Listen port (default 9001)")
    parser.add_argument("--backend", default="http://localhost:8000", help="ClimateGuard backend URL")
    parser.add_argument(
        "--no-air-delay",
        action="store_true",
        help="Skip simulated LoRa Time-on-Air sleep",
    )
    args = parser.parse_args()

    state = LoRaGatewayState(args.backend, simulate_air_delay=not args.no_air_delay)
    server = ThreadingHTTPServer((args.host, args.port), create_handler(state))

    lan_ips = get_lan_ips()
    print("=" * 68)
    print("ClimateGuard Software LoRa Gateway Server")
    print(f"  Listening : http://{args.host}:{args.port}")
    print(f"  Backend   : {args.backend}")
    if lan_ips:
        for ip in lan_ips:
            print(f"  Laptop-1 Command : python simulator\\lora_node.py --server http://{ip}:{args.port} --mode slip")
            print(f"  Laptop-1 Browser : http://{ip}:5176/lora-portal")
    print("=" * 68)
    print("Waiting for 22-byte LoRa frames... (Press Ctrl+C to stop)")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping LoRa Gateway Server...")
    finally:
        server.server_close()
        state.client.close()


if __name__ == "__main__":
    main()
