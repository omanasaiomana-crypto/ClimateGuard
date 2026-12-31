"""Software LoRa CSS (Chirp Spread Spectrum) 22-byte frame codec and RF link-budget model.

Matches the frontend TypeScript engine in `frontend/src/lib/loraRadioEngine.ts` so both
the Python LoRa Gateway Server / Node client and the 3D LoRa Portal share identical
22-byte hex packet framing, CRC-16 CCITT validation, and RF link-budget metrics.
"""
from __future__ import annotations

import math
from typing import Any, Dict, Tuple

SF_SENSITIVITY_125K: Dict[int, float] = {
    7: -123.0,
    8: -126.0,
    9: -129.0,
    10: -132.0,
    11: -134.5,
    12: -137.0,
}


def crc16_ccitt(data: bytes) -> int:
    """Compute CRC-16 CCITT (init=0xFFFF, poly=0x1021) over data bytes."""
    crc = 0xFFFF
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return crc


def compute_lora_time_on_air_ms(
    payload_bytes: int,
    sf: int,
    bw_khz: int,
    coding_rate: int = 1,
    preamble_symbols: int = 8,
) -> float:
    """Compute Semtech SX1278 LoRa Time-on-Air (ms) for an N-byte payload."""
    bw_hz = bw_khz * 1000.0
    t_sym_ms = (math.pow(2, sf) / bw_hz) * 1000.0
    low_data_rate_opt = 1 if t_sym_ms > 16.0 else 0
    t_preamble = (preamble_symbols + 4.25) * t_sym_ms

    num = 8 * payload_bytes - 4 * sf + 28 + 16
    den = 4 * (sf - 2 * low_data_rate_opt)
    payload_symb_nb = 8 + max(math.ceil(num / den) * (coding_rate + 4), 0)
    return round(t_preamble + payload_symb_nb * t_sym_ms, 1)


def compute_lora_link_metrics(
    band_mhz: int = 433,
    sf: int = 10,
    bw_khz: int = 125,
    tx_power_dbm: float = 20.0,
    distance_km: float = 6.4,
    hill_elevation_m: float = 1180.0,
    rain_intensity_pct: float = 35.0,
    jitter_db: float = 0.0,
) -> Dict[str, Any]:
    """Compute LoRa RF link budget between Field Sensor -> Hill Relay -> Monitor."""
    d_km = max(0.2, float(distance_km))
    f_mhz = float(band_mhz)

    fspl_db = 32.44 + 20.0 * math.log10(d_km) + 20.0 * math.log10(f_mhz)
    rain_loss_db = (rain_intensity_pct / 100.0) * (0.45 if f_mhz > 800 else 0.18) * d_km + (
        rain_intensity_pct / 100.0
    ) * 1.8
    los_bonus = max(-4.0, (hill_elevation_m - 1050.0) * 0.008)
    terrain_diffraction_db = max(1.5, 8.5 - los_bonus)
    antenna_gain_db = 3.0 + 5.8 - 1.2

    rssi_raw = tx_power_dbm + antenna_gain_db - fspl_db - rain_loss_db - terrain_diffraction_db + jitter_db
    rssi_dbm = round(rssi_raw, 1)

    bw_penalty = 6.0 if bw_khz == 500 else (3.0 if bw_khz == 250 else 0.0)
    base_sens = SF_SENSITIVITY_125K.get(int(sf), -132.0)
    sensitivity_dbm = round(base_sens + bw_penalty, 1)

    noise_floor_dbm = -174.0 + 10.0 * math.log10(bw_khz * 1000.0) + 6.0
    snr_db = round(rssi_dbm - noise_floor_dbm, 1)
    link_margin_db = round(rssi_dbm - sensitivity_dbm, 1)

    wavelength_m = 300.0 / f_mhz
    fresnel_radius_m = round(0.5 * math.sqrt(wavelength_m * d_km * 1000.0), 1)
    time_on_air_ms = compute_lora_time_on_air_ms(22, int(sf), int(bw_khz))

    packet_success_pct = 100
    if link_margin_db < 0:
        packet_success_pct = 0
    elif link_margin_db < 6:
        packet_success_pct = round(55 + (link_margin_db / 6.0) * 40)
    elif link_margin_db < 12:
        packet_success_pct = round(95 + ((link_margin_db - 6.0) / 6.0) * 5)

    if link_margin_db <= 0:
        link_status = "LOST"
    elif link_margin_db < 6:
        link_status = "WEAK"
    elif link_margin_db < 14:
        link_status = "MARGINAL"
    else:
        link_status = "STRONG"

    return {
        "fspl_db": round(fspl_db, 1),
        "rain_loss_db": round(rain_loss_db, 1),
        "terrain_diffraction_db": round(terrain_diffraction_db, 1),
        "antenna_gain_db": round(antenna_gain_db, 1),
        "rssi_dbm": rssi_dbm,
        "snr_db": snr_db,
        "sensitivity_dbm": sensitivity_dbm,
        "link_margin_db": link_margin_db,
        "time_on_air_ms": time_on_air_ms,
        "fresnel_radius_m": fresnel_radius_m,
        "packet_success_pct": int(packet_success_pct),
        "link_status": link_status,
    }


def encode_lora_frame(
    seq: int,
    soil_pct: float,
    rain_pct: float,
    crack_mm: float,
    tilt_deg: float,
    vibration: float,
    temp_c: float = 24.5,
    humidity_pct: float = 90.0,
    battery_v: float = 3.92,
    siren_active: bool = False,
) -> str:
    """Encode sensor telemetry into a 22-byte uppercase hex LoRa frame with CRC-16 CCITT."""
    buf = bytearray(22)
    buf[0] = 0xAA  # Sync preamble
    buf[1] = 0x52  # 'R' ClimateGuard protocol v1
    seq_val = int(seq) & 0xFFFF
    buf[2] = (seq_val >> 8) & 0xFF
    buf[3] = seq_val & 0xFF
    buf[4] = min(100, max(0, round(soil_pct)))
    buf[5] = min(100, max(0, round(rain_pct)))

    crack_tenths = min(65535, max(0, round(crack_mm * 10)))
    buf[6] = (crack_tenths >> 8) & 0xFF
    buf[7] = crack_tenths & 0xFF

    tilt_tenths = min(900, max(0, round(tilt_deg * 10)))
    buf[8] = (tilt_tenths >> 8) & 0xFF
    buf[9] = tilt_tenths & 0xFF

    buf[10] = min(255, max(0, round(vibration)))
    buf[11] = min(80, max(0, round(temp_c + 20)))
    buf[12] = min(100, max(0, round(humidity_pct)))
    buf[13] = min(255, max(0, round(battery_v * 50)))
    buf[14] = 0x01 if siren_active else 0x00

    crc = crc16_ccitt(bytes(buf[:20]))
    buf[20] = (crc >> 8) & 0xFF
    buf[21] = crc & 0xFF

    return " ".join(f"{b:02X}" for b in buf)


def decode_lora_frame(hex_frame: str) -> Tuple[bool, Dict[str, Any]]:
    """Decode a 22-byte hex LoRa frame and verify sync header and CRC-16 CCITT."""
    cleaned = hex_frame.replace(" ", "").strip()
    raw = bytes.fromhex(cleaned)
    if len(raw) != 22:
        raise ValueError(f"Expected 22-byte LoRa frame, got {len(raw)} bytes")
    if raw[0] != 0xAA or raw[1] != 0x52:
        raise ValueError("Invalid LoRa sync preamble")

    expected_crc = crc16_ccitt(raw[:20])
    actual_crc = (raw[20] << 8) | raw[21]
    crc_ok = expected_crc == actual_crc

    seq = (raw[2] << 8) | raw[3]
    soil_pct = float(raw[4])
    rain_pct = float(raw[5])
    crack_mm = round(((raw[6] << 8) | raw[7]) / 10.0, 1)
    tilt_deg = round(((raw[8] << 8) | raw[9]) / 10.0, 1)
    vibration = float(raw[10])
    temp_c = round(float(raw[11]) - 20.0, 1)
    humidity_pct = float(raw[12])
    battery_v = round(float(raw[13]) / 50.0, 2)
    siren_active = bool(raw[14] & 0x01)

    return crc_ok, {
        "seq": seq,
        "soilPct": soil_pct,
        "rainPct": rain_pct,
        "crackMm": crack_mm,
        "tiltDeg": tilt_deg,
        "vibration": vibration,
        "tempC": temp_c,
        "humidityPct": humidity_pct,
        "batteryV": battery_v,
        "sirenActive": siren_active,
    }
