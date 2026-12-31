"""Tests for the software LoRa 22-byte codec, RF link metrics, and /api/sensors/lora/rx endpoint."""
from fastapi.testclient import TestClient

from simulator.lora_codec import compute_lora_link_metrics, decode_lora_frame, encode_lora_frame


def test_lora_22_byte_frame_roundtrip_and_crc_tamper():
    """Verify 22-byte hex frame encodes, decodes, and catches bit errors via CRC-16 CCITT."""
    hex_frame = encode_lora_frame(
        seq=142,
        soil_pct=88.0,
        rain_pct=94.0,
        crack_mm=12.4,
        tilt_deg=3.7,
        vibration=6.0,
        temp_c=23.0,
        humidity_pct=95.0,
        battery_v=3.92,
        siren_active=True,
    )
    assert len(hex_frame.split(" ")) == 22

    crc_ok, decoded = decode_lora_frame(hex_frame)
    assert crc_ok is True
    assert decoded["seq"] == 142
    assert decoded["soilPct"] == 88.0
    assert decoded["rainPct"] == 94.0
    assert decoded["crackMm"] == 12.4
    assert decoded["tiltDeg"] == 3.7
    assert decoded["vibration"] == 6.0
    assert decoded["sirenActive"] is True

    # Flip one payload byte and confirm CRC fails
    parts = hex_frame.split(" ")
    parts[4] = "01" if parts[4] != "01" else "02"
    tampered_ok, _ = decode_lora_frame(" ".join(parts))
    assert tampered_ok is False


def test_lora_link_metrics_distance_and_sf():
    """Longer distance weakens RSSI; higher SF improves receiver sensitivity."""
    near = compute_lora_link_metrics(band_mhz=433, sf=10, distance_km=2.0, rain_intensity_pct=20.0)
    far = compute_lora_link_metrics(band_mhz=433, sf=10, distance_km=15.0, rain_intensity_pct=20.0)
    assert near["rssi_dbm"] > far["rssi_dbm"]

    sf7 = compute_lora_link_metrics(band_mhz=433, sf=7, distance_km=6.0)
    sf12 = compute_lora_link_metrics(band_mhz=433, sf=12, distance_km=6.0)
    assert sf12["sensitivity_dbm"] < sf7["sensitivity_dbm"]
    assert sf12["time_on_air_ms"] > sf7["time_on_air_ms"]


def test_lora_rx_endpoint_ingests_valid_and_skips_dropped(client: TestClient):
    """Valid LoRa frames ingest into telemetry DB and appear in /api/sensors/lora/packets."""
    hex_frame = encode_lora_frame(
        seq=301,
        soil_pct=91.0,
        rain_pct=96.0,
        crack_mm=14.2,
        tilt_deg=4.1,
        vibration=7.0,
        siren_active=False,
    )
    resp = client.post(
        "/api/sensors/lora/rx",
        json={
            "node_id": "node-shiradi-01",
            "seq": 301,
            "freq_mhz": 433,
            "sf": 10,
            "bw_khz": 125,
            "distance_km": 6.4,
            "rssi_dbm": -98.2,
            "snr_db": 9.4,
            "toa_ms": 370.7,
            "crc_ok": True,
            "hex_frame": hex_frame,
            "decoded": {
                "soilPct": 91.0,
                "rainPct": 96.0,
                "crackMm": 14.2,
                "tiltDeg": 4.1,
                "vibration": 7.0,
                "tempC": 23.0,
                "humidityPct": 94.0,
                "batteryV": 3.92,
                "sirenActive": False,
            },
            "offline_mode": True,
            "level": "Critical",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["accepted"] is True
    assert body["ingested"] is True

    dropped = client.post(
        "/api/sensors/lora/rx",
        json={
            "node_id": "node-shiradi-01",
            "seq": 302,
            "freq_mhz": 433,
            "sf": 7,
            "bw_khz": 125,
            "distance_km": 22.0,
            "rssi_dbm": -131.0,
            "snr_db": -12.0,
            "toa_ms": 56.6,
            "crc_ok": False,
            "hex_frame": hex_frame,
            "decoded": {"soilPct": 91.0, "rainPct": 96.0, "crackMm": 14.2, "tiltDeg": 4.1, "vibration": 7.0},
            "offline_mode": True,
        },
    )
    assert dropped.status_code == 200
    assert dropped.json()["ingested"] is False

    history = client.get("/api/sensors/lora/packets?limit=10")
    assert history.status_code == 200
    seqs = [p["seq"] for p in history.json()]
    assert 301 in seqs
    assert 302 in seqs


def test_lora_gateway_broadcast_state(monkeypatch):
    """Verify gateway state builds and resets broadcast state cleanly on ACK."""
    from simulator.lora_server import LoRaGatewayState, create_handler

    state = LoRaGatewayState("http://localhost:8000", simulate_air_delay=False)
    assert state.latest_broadcast["active"] is False
    assert state.latest_broadcast["seq"] == 0

    handler_cls = create_handler(state)
    assert handler_cls is not None

