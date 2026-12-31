/**
 * Offline LoRa CSS (Chirp Spread Spectrum) Link-Budget & Packet Telemetry Engine
 * Implements Semtech SX1278 / SX1276 Time-on-Air, FSPL, Fresnel clearance,
 * monsoon rain attenuation, SNR/RSSI estimation, and raw hex LoRa frame encoding.
 * Runs 100% client-side with zero internet or cellular network dependency.
 */

export type LoraBandMhz = 433 | 868 | 915
export type SpreadingFactor = 7 | 8 | 9 | 10 | 11 | 12
export type BandwidthKhz = 125 | 250 | 500

export interface LoraRadioConfig {
  bandMhz: LoraBandMhz
  sf: SpreadingFactor
  bwKhz: BandwidthKhz
  txPowerDbm: number // 2..20 dBm
  distanceKm: number // 0.5..25 km
  hillElevationM: number // 600..1800 m
  rainIntensityPct: number // 0..100 %
  networkBlackout: boolean // True = Cellular/Wi-Fi/Internet completely offline
}

export interface LoraSensorPayload {
  soilPct: number
  rainPct: number
  crackMm: number
  tiltDeg: number
  vibration: number
  tempC: number
  humidityPct: number
  batteryV: number
  sirenActive: boolean
}

export interface LoraLinkMetrics {
  fsplDb: number
  rainLossDb: number
  terrainDiffractionDb: number
  antennaGainDb: number
  rssiDbm: number
  snrDb: number
  sensitivityDbm: number
  linkMarginDb: number
  timeOnAirMs: number
  fresnelRadiusM: number
  packetSuccessPct: number
  linkStatus: 'STRONG' | 'MARGINAL' | 'WEAK' | 'LOST'
}

export interface LoraPacketFrame {
  seq: number
  ts: string
  hop: 'NODE -> HILL_RELAY -> MONITOR'
  freqMhz: number
  sf: SpreadingFactor
  bwKhz: BandwidthKhz
  rssiDbm: number
  snrDb: number
  toaMs: number
  crcOk: boolean
  payloadBytes: number
  hexFrame: string
  decoded: LoraSensorPayload
  offlineMode: boolean
}

const SF_SENSITIVITY_125K: Record<SpreadingFactor, number> = {
  7: -123,
  8: -126,
  9: -129,
  10: -132,
  11: -134.5,
  12: -137,
}

/**
 * Compute Semtech SX1278 LoRa Time-on-Air (ms) for an N-byte payload.
 */
export function computeLoraTimeOnAirMs(
  payloadBytes: number,
  sf: SpreadingFactor,
  bwKhz: BandwidthKhz,
  codingRate = 1, // 4/5 -> 1
  preambleSymbols = 8
): number {
  const bwHz = bwKhz * 1000
  const tSymMs = (Math.pow(2, sf) / bwHz) * 1000
  const lowDataRateOpt = tSymMs > 16 ? 1 : 0
  const tPreamble = (preambleSymbols + 4.25) * tSymMs

  const num = 8 * payloadBytes - 4 * sf + 28 + 16
  const den = 4 * (sf - 2 * lowDataRateOpt)
  const payloadSymbNb = 8 + Math.max(Math.ceil(num / den) * (codingRate + 4), 0)
  return Math.round((tPreamble + payloadSymbNb * tSymMs) * 10) / 10
}

/**
 * Compute realistic LoRa RF link budget between Field Sensor -> Hill Station Relay -> Valley Monitor.
 */
export function computeLoraLinkMetrics(
  cfg: LoraRadioConfig,
  jitterDb = 0
): LoraLinkMetrics {
  const dKm = Math.max(0.2, cfg.distanceKm)
  const fMhz = cfg.bandMhz

  // Free-Space Path Loss: FSPL(dB) = 32.44 + 20*log10(d_km) + 20*log10(f_MHz)
  const fsplDb = 32.44 + 20 * Math.log10(dKm) + 20 * Math.log10(fMhz)

  // Sub-GHz rain/foliage attenuation is low (~0.02 - 0.8 dB/km depending on monsoon intensity)
  const rainLossDb = (cfg.rainIntensityPct / 100) * (fMhz > 800 ? 0.45 : 0.18) * dKm + (cfg.rainIntensityPct / 100) * 1.8

  // Hill station elevation improves line-of-sight clearance; lower hills add minor knife-edge diffraction loss
  const losBonus = Math.max(-4, (cfg.hillElevationM - 1050) * 0.008)
  const terrainDiffractionDb = Math.max(1.5, 8.5 - losBonus)

  // Field 3 dBi rubber-duck + Hill station 5.8 dBi colinear omni antenna gain (minus cable loss)
  const antennaGainDb = 3.0 + 5.8 - 1.2

  const rssiRaw = cfg.txPowerDbm + antennaGainDb - fsplDb - rainLossDb - terrainDiffractionDb + jitterDb
  const rssiDbm = Math.round(rssiRaw * 10) / 10

  // Bandwidth noise penalty vs 125 kHz reference
  const bwPenalty = cfg.bwKhz === 500 ? 6.0 : cfg.bwKhz === 250 ? 3.0 : 0.0
  const sensitivityDbm = Math.round((SF_SENSITIVITY_125K[cfg.sf] + bwPenalty) * 10) / 10

  // Thermal noise floor ~ -174 + 10*log10(BW) + NF(6 dB)
  const noiseFloorDbm = -174 + 10 * Math.log10(cfg.bwKhz * 1000) + 6.0
  const snrDb = Math.round((rssiDbm - noiseFloorDbm) * 10) / 10
  const linkMarginDb = Math.round((rssiDbm - sensitivityDbm) * 10) / 10

  // First Fresnel Zone radius at midpoint (m)
  const wavelengthM = 300 / fMhz
  const fresnelRadiusM = Math.round(0.5 * Math.sqrt(wavelengthM * dKm * 1000) * 10) / 10

  const timeOnAirMs = computeLoraTimeOnAirMs(22, cfg.sf, cfg.bwKhz)

  let packetSuccessPct = 100
  if (linkMarginDb < 0) packetSuccessPct = 0
  else if (linkMarginDb < 6) packetSuccessPct = Math.round(55 + (linkMarginDb / 6) * 40)
  else if (linkMarginDb < 12) packetSuccessPct = Math.round(95 + ((linkMarginDb - 6) / 6) * 5)

  let linkStatus: LoraLinkMetrics['linkStatus'] = 'STRONG'
  if (linkMarginDb <= 0) linkStatus = 'LOST'
  else if (linkMarginDb < 6) linkStatus = 'WEAK'
  else if (linkMarginDb < 14) linkStatus = 'MARGINAL'

  return {
    fsplDb: Math.round(fsplDb * 10) / 10,
    rainLossDb: Math.round(rainLossDb * 10) / 10,
    terrainDiffractionDb: Math.round(terrainDiffractionDb * 10) / 10,
    antennaGainDb: Math.round(antennaGainDb * 10) / 10,
    rssiDbm,
    snrDb,
    sensitivityDbm,
    linkMarginDb,
    timeOnAirMs,
    fresnelRadiusM,
    packetSuccessPct,
    linkStatus,
  }
}

/**
 * Encode compact 22-byte binary LoRa telemetry packet into uppercase hex string.
 */
export function encodeLoraHexFrame(seq: number, p: LoraSensorPayload): string {
  const bytes = new Uint8Array(22)
  bytes[0] = 0xaa // Sync preamble magic
  bytes[1] = 0x52 // 'R' RESQ/ClimateGuard protocol v1
  bytes[2] = (seq >> 8) & 0xff
  bytes[3] = seq & 0xff
  bytes[4] = Math.min(100, Math.max(0, Math.round(p.soilPct)))
  bytes[5] = Math.min(100, Math.max(0, Math.round(p.rainPct)))
  const crackTenths = Math.min(65535, Math.max(0, Math.round(p.crackMm * 10)))
  bytes[6] = (crackTenths >> 8) & 0xff
  bytes[7] = crackTenths & 0xff
  const tiltTenths = Math.min(900, Math.max(0, Math.round(p.tiltDeg * 10)))
  bytes[8] = (tiltTenths >> 8) & 0xff
  bytes[9] = tiltTenths & 0xff
  bytes[10] = Math.min(255, Math.max(0, Math.round(p.vibration)))
  bytes[11] = Math.min(80, Math.max(0, Math.round(p.tempC + 20)))
  bytes[12] = Math.min(100, Math.max(0, Math.round(p.humidityPct)))
  bytes[13] = Math.min(255, Math.max(0, Math.round(p.batteryV * 50)))
  bytes[14] = p.sirenActive ? 0x01 : 0x00
  // Checksum over bytes 0..19
  let crc = 0xffff
  for (let i = 0; i < 20; i++) {
    crc ^= bytes[i]! << 8
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  bytes[20] = (crc >> 8) & 0xff
  bytes[21] = crc & 0xff

  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ')
}
