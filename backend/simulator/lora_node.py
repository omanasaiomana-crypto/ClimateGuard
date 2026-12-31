"""Software LoRa Station / Field Node Client for Laptop 1 (Zero extra dependencies).

Runs using only Python 3's standard library so it works cleanly on a second laptop
connected over a local Wi-Fi / mobile hotspot without installing packages.
Encodes slope telemetry into 22-byte hex LoRa frames, transmits them to `lora_server.py`
on Laptop 2, polls for HMAC-SHA256 signed siren commands, sounds an audible alarm on
Windows when approved, and sends cryptographic ACKs back through the LoRa gateway.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import hmac
import io
import json
import math
from pathlib import Path
import random
import signal
import struct
import sys
import threading
import time
from typing import Any, Dict, Optional
from urllib.error import URLError
from urllib.request import Request, urlopen
import wave

SIMULATOR_DIR = Path(__file__).resolve().parent
if str(SIMULATOR_DIR) not in sys.path:
    sys.path.insert(0, str(SIMULATOR_DIR))

from lora_codec import encode_lora_frame  # noqa: E402

try:
    import winsound
except ImportError:  # Non-Windows fallback
    winsound = None


def get_default_secret() -> str:
    """Read COMMAND_HMAC_SECRET from backend/.env or default to change-me."""
    backend_dir = Path(__file__).resolve().parent.parent
    for p in (backend_dir / ".env", Path(".env"), Path("../.env")):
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


def verify_cmd_signature(cmd: Dict[str, Any], secret: str) -> bool:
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
    return hmac.compare_digest(str(signature or ""), expected)


def http_json(method: str, url: str, body: Optional[Dict[str, Any]] = None, timeout: float = 12.0) -> Any:
    """Minimal stdlib HTTP JSON helper so Laptop 1 needs zero pip installs."""
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if body is not None else {}
    req = Request(url, data=data, headers=headers, method=method)
    with urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else {}


def _build_loud_siren_wav(duration_sec: float = 2.4, sample_rate: int = 22050) -> bytes:
    """Synthesize a full-amplitude 16-bit PCM emergency siren WAV in memory (stdlib only)."""
    total_samples = int(duration_sec * sample_rate)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        phase = 0.0
        for i in range(total_samples):
            t = i / sample_rate
            # Fast dual-tone emergency sweep between 680 Hz and 1360 Hz
            sweep = 0.5 * (1.0 - math.cos(2.0 * math.pi * 2.2 * t))
            freq = 680.0 + 680.0 * sweep
            phase += (2.0 * math.pi * freq) / sample_rate
            # Rich harmonic waveform for maximum speaker audibility
            sample = 0.72 * math.sin(phase) + 0.28 * math.sin(2.0 * phase)
            val = max(-32767, min(32767, int(sample * 32767)))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


_SIREN_WAV_BYTES = _build_loud_siren_wav()


def play_siren_tone() -> None:
    """Sound a loud emergency siren on the LoRa station speakers."""
    if winsound is not None:
        try:
            winsound.PlaySound(
                _SIREN_WAV_BYTES,
                winsound.SND_MEMORY | winsound.SND_ASYNC,
            )
            return
        except Exception:
            try:
                for freq in (880, 1320, 880, 1320):
                    winsound.Beep(freq, 260)
                return
            except Exception:
                pass
    print("\a", end="", flush=True)


def stop_siren_tone() -> None:
    """Stop any currently playing emergency siren audio."""
    if winsound is not None:
        try:
            winsound.PlaySound(None, winsound.SND_PURGE)
        except Exception:
            pass


class SoftwareLoRaStation:
    """Interactive telemetry generator + LoRa 22-byte hex frame transmitter."""

    def __init__(self, node_id: str, mode: str, distance_km: float, sf: int, band_mhz: int) -> None:
        self.node_id = node_id
        self.mode = mode
        self.distance_km = distance_km
        self.sf = sf
        self.band_mhz = band_mhz
        self.seq = 100
        self.siren_active = False
        self.start_time = time.time()
        self.slip_start: Optional[float] = None

    def set_mode(self, mode: str) -> None:
        self.mode = mode
        self.start_time = time.time()
        self.slip_start = time.time() if mode == "slip" else None
        print(f"\n[STATION] Mode switched -> {mode.upper()}")

    def next_reading(self) -> Dict[str, Any]:
        elapsed = time.time() - self.start_time
        self.seq += 1

        if self.mode == "normal":
            rain_pct = max(0.0, min(100.0, 12.0 + random.uniform(-2, 2)))
            soil_shallow = max(0.0, min(100.0, 36.0 + random.uniform(-1, 1)))
            soil_deep = max(0.0, min(100.0, 40.0 + random.uniform(-1, 1)))
            crack_mm = max(0.0, 0.5 + random.uniform(-0.02, 0.02))
            tilt_x = 0.2 + random.uniform(-0.02, 0.02)
            tilt_y = 0.1 + random.uniform(-0.02, 0.02)
            vibration = max(0.0, 0.1 + random.uniform(0, 0.2))
        elif self.mode == "rain":
            progress = min(1.0, elapsed / 60.0)
            rain_pct = min(100.0, 82.0 + random.uniform(-4, 4))
            soil_shallow = min(100.0, 58.0 + progress * 35.0)
            soil_deep = min(100.0, 54.0 + progress * 38.0)
            crack_mm = 0.9 + progress * 0.8
            tilt_x = 0.3 + progress * 0.3
            tilt_y = 0.15
            vibration = 0.6 + random.uniform(0, 0.4)
        else:  # slip
            if self.slip_start is None:
                self.slip_start = time.time()
            slip_elapsed = time.time() - self.slip_start
            ramp = min(1.0, slip_elapsed / 20.0)
            rain_pct = min(100.0, 92.0 + random.uniform(-2, 3))
            soil_shallow = min(100.0, 86.0 + ramp * 12.0)
            soil_deep = min(100.0, 88.0 + ramp * 10.0)
            crack_mm = round(2.5 + ramp * 16.0, 2)
            tilt_x = round(1.1 + ramp * 4.5, 2)
            tilt_y = round(0.4 + ramp * 1.8, 2)
            vibration = round(4.5 + ramp * 4.0 + random.uniform(0, 1.0), 2)

        tilt_deg = round((tilt_x ** 2 + tilt_y ** 2) ** 0.5, 1)
        level = "Normal"
        if soil_deep >= 50.0 or rain_pct >= 60.0:
            level = "Watch"
        if tilt_deg > 0.6 or crack_mm > 2.5:
            level = "Warning"
        if vibration >= 5.0 or crack_mm >= 8.0:
            level = "Critical"

        temp_c = round(22.8 + random.uniform(-0.4, 0.4), 1)
        humidity_pct = round(92.0 + random.uniform(-2, 2), 1)

        hex_frame = encode_lora_frame(
            seq=self.seq,
            soil_pct=soil_deep,
            rain_pct=rain_pct,
            crack_mm=crack_mm,
            tilt_deg=tilt_deg,
            vibration=vibration,
            temp_c=temp_c,
            humidity_pct=humidity_pct,
            battery_v=3.92,
            siren_active=self.siren_active,
        )

        return {
            "node_id": self.node_id,
            "ts": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "hex_frame": hex_frame,
            "band_mhz": self.band_mhz,
            "sf": self.sf,
            "bw_khz": 125,
            "tx_power_dbm": 20,
            "distance_km": self.distance_km,
            "hill_elevation_m": 1180,
            "rain_intensity_pct": round(rain_pct, 1),
            "offline_mode": True,
            "tilt_x": round(tilt_x, 2),
            "tilt_y": round(tilt_y, 2),
            "soil_shallow_pct": round(soil_shallow, 1),
            "level": level,
            "_summary": {
                "seq": self.seq,
                "rain": round(rain_pct, 1),
                "soil": round(soil_deep, 1),
                "crack": round(crack_mm, 2),
                "tilt": tilt_deg,
                "level": level,
            },
        }


def poll_commands(server_url: str, station: SoftwareLoRaStation, secret: str) -> None:
    """Poll LoRa server for pending signed commands and sound siren when valid."""
    try:
        commands = http_json("GET", f"{server_url}/commands/{station.node_id}")
        if not isinstance(commands, list):
            return
        for cmd in commands:
            cmd_id = cmd.get("id") or cmd.get("command_id")
            action = cmd.get("action")
            if verify_cmd_signature(cmd, secret):
                if action in ("ALERT_CRITICAL", "ALERT_HIGH"):
                    station.siren_active = True
                    print(
                        f"\n*** [LORA STATION SIREN ON] {station.node_id} | "
                        f"Action={action} | Plan #{cmd.get('plan_id')}v{cmd.get('plan_version')} | HMAC VERIFIED ***"
                    )
                    play_siren_tone()
                elif action == "RESTORE":
                    station.siren_active = False
                    stop_siren_tone()
                    print(f"\n[LORA STATION SIREN OFF] {station.node_id} | RESTORE verified")

                http_json(
                    "POST",
                    f"{server_url}/ack",
                    {"command_id": str(cmd_id), "status": "ok"},
                )
                print(f"[LORA STATION] ACK sent for command {cmd_id}")
            else:
                print(f"[LORA STATION ERROR] Invalid HMAC signature on command {cmd_id}!")
    except Exception:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description="ClimateGuard Software LoRa Station (Laptop 1)")
    parser.add_argument(
        "--server",
        default="http://localhost:9001",
        help="LoRa Gateway Server URL (e.g. http://192.168.43.10:9001)",
    )
    parser.add_argument("--node", default="node-shiradi-01", help="Node ID")
    parser.add_argument("--mode", choices=["normal", "rain", "slip"], default="normal", help="Initial mode")
    parser.add_argument("--interval", type=float, default=2.5, help="Transmit interval in seconds")
    parser.add_argument("--band", type=int, choices=[433, 868, 915], default=433, help="LoRa band MHz")
    parser.add_argument("--sf", type=int, choices=[7, 8, 9, 10, 11, 12], default=10, help="Spreading Factor")
    parser.add_argument("--distance", type=float, default=6.4, help="Distance to hill relay (km)")
    parser.add_argument("--secret", default=get_default_secret(), help="HMAC secret key")
    args = parser.parse_args()

    server_url = args.server.rstrip("/")
    station = SoftwareLoRaStation(args.node, args.mode, args.distance, args.sf, args.band)
    running = True

    def stop_handler(_sig: Any, _frame: Any) -> None:
        nonlocal running
        running = False

    signal.signal(signal.SIGINT, stop_handler)
    signal.signal(signal.SIGTERM, stop_handler)

    print("=" * 68)
    print("ClimateGuard Software LoRa Station (Laptop 1 · Zero-Hardware Mode)")
    print(f"  Target LoRa Server : {server_url}")
    print(f"  Node ID            : {args.node}")
    print(f"  RF Config          : {args.band} MHz | SF{args.sf} | BW 125kHz | {args.distance} km")
    print("  Live Keys (press + Enter): [n]=normal  [r]=rain  [s]=slip  [+]/[-]=dist  [q]=quit")
    print("=" * 68)

    def input_loop() -> None:
        nonlocal running
        while running:
            try:
                cmd = sys.stdin.readline()
                if not cmd:
                    break
                ch = cmd.strip().lower()
                if ch == "n":
                    station.set_mode("normal")
                elif ch == "r":
                    station.set_mode("rain")
                elif ch == "s":
                    station.set_mode("slip")
                elif ch == "+":
                    station.distance_km = min(22.0, round(station.distance_km + 2.0, 1))
                    print(f"[STATION] Distance -> {station.distance_km} km")
                elif ch == "-":
                    station.distance_km = max(0.5, round(station.distance_km - 2.0, 1))
                    print(f"[STATION] Distance -> {station.distance_km} km")
                elif ch == "q":
                    running = False
            except Exception:
                break

    if sys.stdin and sys.stdin.isatty():
        t = threading.Thread(target=input_loop, daemon=True)
        t.start()

    while running:
        pkt = station.next_reading()
        summary = pkt.pop("_summary")
        try:
            res = http_json("POST", f"{server_url}/tx", pkt)
            metrics = res.get("metrics") or {}
            crc_ok = res.get("crc_ok", True)
            tag = "OK" if crc_ok else "DROPPED"
            print(
                f"[TX #{summary['seq']}] mode={station.mode:6s} level={summary['level']:8s} "
                f"rain={summary['rain']}% soil={summary['soil']}% crack={summary['crack']}mm "
                f"| RSSI={metrics.get('rssi_dbm')}dBm SNR={metrics.get('snr_db')}dB [{tag}]"
            )
        except URLError as exc:
            print(f"[TX #{summary['seq']} ERROR] LoRa Server unreachable at {server_url}: {exc.reason}")
        except Exception as exc:
            print(f"[TX #{summary['seq']} ERROR] {exc}")

        poll_commands(server_url, station, args.secret)
        if station.siren_active:
            play_siren_tone()

        steps = max(1, int(args.interval * 4))
        for _ in range(steps):
            if not running:
                break
            time.sleep(0.25)

    print("Software LoRa Station stopped.")


if __name__ == "__main__":
    main()
