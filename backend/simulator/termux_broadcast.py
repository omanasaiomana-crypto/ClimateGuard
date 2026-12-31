"""Offline Phone Emergency Broadcast Receiver for Termux (Zero internet required).

Run inside Termux on an Android phone connected to the same local Wi-Fi / hotspot
as Laptop 1 (the Command Center running `lora_server.py` on port 9001).

When Laptop 2's LoRa buzzer rings and sends its ACK, this script receives the
dispatched emergency broadcast over local Wi-Fi, shows a bold alert banner, and
speaks the message aloud offline using `termux-tts-speak` or `espeak`.
"""
from __future__ import annotations

import argparse
import json
import shutil
import signal
import subprocess
import sys
import time
from typing import Any, Dict, Optional
from urllib.error import URLError
from urllib.request import urlopen


def fetch_broadcast(server_url: str, timeout: float = 4.0) -> Dict[str, Any]:
    """Fetch latest broadcast state from Laptop 1's LoRa gateway server."""
    with urlopen(f"{server_url}/broadcast", timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else {}


def detect_tts_engine() -> str:
    """Detect available offline TTS command in Termux."""
    if shutil.which("termux-tts-speak"):
        return "termux-tts-speak"
    if shutil.which("espeak-ng"):
        return "espeak-ng"
    if shutil.which("espeak"):
        return "espeak"
    return "none"


def speak_offline(text: str, engine: str) -> None:
    """Speak emergency broadcast text aloud offline on Android/Termux."""
    if engine == "termux-tts-speak":
        subprocess.run(["termux-tts-speak", "-r", "0.95", text], check=False)
        return
    if engine in ("espeak-ng", "espeak"):
        subprocess.run([engine, "-s", "145", text], check=False)
        return
    print("\a", end="", flush=True)


def notify_device(title: str, message: str) -> None:
    """Trigger optional Android vibration and notification via Termux:API."""
    if shutil.which("termux-vibrate"):
        subprocess.run(["termux-vibrate", "-d", "700"], check=False)
    if shutil.which("termux-notification"):
        subprocess.run(
            ["termux-notification", "--title", title, "--content", message],
            check=False,
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="ClimateGuard Offline Termux Broadcast Receiver")
    parser.add_argument(
        "--server",
        required=True,
        help="Laptop 1 LoRa Server URL (e.g. http://10.201.62.25:9001)",
    )
    parser.add_argument("--interval", type=float, default=1.0, help="Poll interval in seconds")
    parser.add_argument(
        "--repeat",
        type=int,
        default=1,
        help="How many times to read each new emergency broadcast aloud",
    )
    args = parser.parse_args()

    server_url = args.server.rstrip("/")
    tts_engine = detect_tts_engine()
    last_seq = 0
    running = True

    def stop_handler(_sig: Any, _frame: Any) -> None:
        nonlocal running
        running = False

    signal.signal(signal.SIGINT, stop_handler)
    signal.signal(signal.SIGTERM, stop_handler)

    print("=" * 56)
    print("  CLIMATEGUARD OFFLINE PHONE BROADCASTER (TERMUX)")
    print(f"  LoRa Server : {server_url}")
    print(f"  Offline TTS : {tts_engine}")
    if tts_engine == "none":
        print("  Tip: install 'pkg install espeak' or 'termux-api' for voice.")
    print("  Waiting for Laptop 2 buzzer trigger... (Ctrl+C to stop)")
    print("=" * 56)

    while running:
        try:
            data = fetch_broadcast(server_url)
            seq = int(data.get("seq") or 0)
            active = bool(data.get("active"))
            if active and seq > last_seq:
                last_seq = seq
                loc = str(data.get("location") or "Western Ghats Corridor")
                msg = str(data.get("message") or "Emergency landslide evacuation alert.")
                action = str(data.get("action") or "ALERT")
                ts = str(data.get("triggered_at") or "")
                spoken_text = f"Emergency broadcast for {loc}. {msg}"

                print("\n" + "!" * 56)
                print(f"  [BROADCAST #{seq}] {action} | {loc} ({ts})")
                print(f"  {msg}")
                print("!" * 56 + "\n")

                notify_device(f"ClimateGuard {action}: {loc}", msg)
                for _ in range(max(1, args.repeat)):
                    if not running:
                        break
                    speak_offline(spoken_text, tts_engine)
                    time.sleep(0.4)
        except URLError as exc:
            print(f"[OFFLINE WAIT] Cannot reach {server_url}: {exc.reason}")
        except Exception as exc:
            print(f"[WARN] {exc}")

        time.sleep(args.interval)

    print("Termux Broadcaster stopped.")


if __name__ == "__main__":
    main()
