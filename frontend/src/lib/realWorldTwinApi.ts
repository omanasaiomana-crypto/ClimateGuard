/**
 * Free Real-World Geospatial & Meteorological API Client (Zero API Key Required)
 * Uses Open-Meteo Forecast, Elevation (SRTM/Copernicus DEM), and Geocoding APIs.
 */

export interface RealWorldWeatherData {
  latitude: number;
  longitude: number;
  elevationM: number;
  fetchedAt: string;
  temperatureC: number;
  humidityPct: number;
  rainMmh: number;
  precipitationMmh: number;
  windSpeedKmh: number;
  cloudCoverPct: number;
  weatherCode: number;
  weatherLabel: string;
  soilMoistureSurfacePct: number; // 0-100% normalized from m3/m3 (0.0 - 0.50)
  soilMoistureDeepPct: number;    // 0-100% normalized from 3-9cm & 9-27cm m3/m3
  rain24hMm: number;
  rain72hMm: number;
  computedFs: number;
  source: string;
}

export interface GeoSearchResult {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  elevation?: number;
}

export interface DemGridData {
  size: number;
  centerElevM: number;
  minElevM: number;
  maxElevM: number;
  heights: number[][]; // [row][col] in meters
  spanDeg: number;
}

const WMO_LABELS: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Slight snow",
  80: "Rain showers (slight)",
  81: "Rain showers (moderate)",
  82: "Violent rain showers",
  95: "Thunderstorm",
  96: "Thunderstorm w/ hail",
  99: "Severe thunderstorm",
};

export function describeWmoCode(code: number): string {
  return WMO_LABELS[code] ?? `WMO Code ${code}`;
}

/**
 * Compute infinite-slope Factor of Safety for real-world telemetry.
 */
export function computeInfiniteSlopeFs(
  slopeDeg: number,
  saturationM: number,
  cohesion = 5.0,
  rootCohesion = 3.0,
  frictionAngle = 32.0,
  soilDepth = 1.5
): number {
  const beta = (Math.max(5, slopeDeg) * Math.PI) / 180;
  const phi = (frictionAngle * Math.PI) / 180;
  const gamma = 19.0;
  const gammaW = 9.81;
  const cosB = Math.cos(beta);
  const sinB = Math.sin(beta);
  const tanPhi = Math.tan(phi);
  const m = Math.max(0.05, Math.min(1.0, saturationM));
  const num = cohesion + rootCohesion + (gamma - m * gammaW) * soilDepth * cosB * cosB * tanPhi;
  const den = gamma * soilDepth * sinB * cosB;
  return Math.max(0.55, Math.min(3.5, Math.round((num / Math.max(0.01, den)) * 100) / 100));
}

/**
 * Fetch live real-world weather, rainfall, and soil moisture from Open-Meteo (free, no key).
 */
export async function fetchRealWorldWeather(
  lat: number,
  lon: number,
  slopeDeg = 32
): Promise<RealWorldWeatherData> {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
    `&current=temperature_2m,relative_humidity_2m,rain,precipitation,weather_code,wind_speed_10m,cloud_cover` +
    `&hourly=rain,soil_moisture_0_to_1cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm` +
    `&past_days=3&forecast_days=1&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Open-Meteo weather request failed (${res.status})`);
  }
  const data = await res.json();
  const cur = data.current ?? {};
  const hourly = data.hourly ?? {};

  const hourlyTimes: string[] = hourly.time ?? [];
  const hourlyRain: (number | null)[] = hourly.rain ?? [];
  const sm01: (number | null)[] = hourly.soil_moisture_0_to_1cm ?? [];
  const sm39: (number | null)[] = hourly.soil_moisture_3_to_9cm ?? [];
  const sm927: (number | null)[] = hourly.soil_moisture_9_to_27cm ?? [];

  // Locate current hour index (around past_days=3 -> index ~72)
  const curTimeStr: string = typeof cur.time === "string" ? cur.time.slice(0, 13) : "";
  let curIdx = hourlyTimes.findIndex((t) => t.startsWith(curTimeStr));
  if (curIdx < 0) curIdx = Math.min(hourlyTimes.length - 1, 72);

  // Sum 24h & 72h past rainfall up to current hour
  const start24 = Math.max(0, curIdx - 23);
  const start72 = Math.max(0, curIdx - 71);
  let rain24hMm = 0;
  let rain72hMm = 0;
  for (let i = start72; i <= curIdx; i++) {
    const val = hourlyRain[i] ?? 0;
    rain72hMm += val;
    if (i >= start24) rain24hMm += val;
  }

  // Latest valid soil moisture (m3/m3 typically 0.05..0.48 -> map 0..0.48 to 0..100%)
  const pickLatest = (arr: (number | null)[], idx: number, fallback: number) => {
    for (let i = idx; i >= 0; i--) {
      const v = arr[i];
      if (typeof v === "number" && !Number.isNaN(v)) return v;
    }
    return fallback;
  };

  const rawSurface = pickLatest(sm01, curIdx, 0.25);
  const rawMid = pickLatest(sm39, curIdx, 0.27);
  const rawDeep = pickLatest(sm927, curIdx, rawMid);

  const toSatPct = (m3: number) => Math.max(0, Math.min(100, Math.round((m3 / 0.48) * 1000) / 10));
  const soilSurfacePct = toSatPct(rawSurface);
  const soilDeepPct = toSatPct((rawMid + rawDeep) / 2);

  const weatherCode = Number(cur.weather_code ?? 0);
  const rainMmh = Number(cur.rain ?? cur.precipitation ?? 0);
  const computedFs = computeInfiniteSlopeFs(slopeDeg, soilDeepPct / 100);

  return {
    latitude: Number(data.latitude ?? lat),
    longitude: Number(data.longitude ?? lon),
    elevationM: Number(data.elevation ?? 0),
    fetchedAt: new Date().toISOString(),
    temperatureC: Number(cur.temperature_2m ?? 0),
    humidityPct: Number(cur.relative_humidity_2m ?? 0),
    rainMmh: Math.round(rainMmh * 100) / 100,
    precipitationMmh: Math.round(Number(cur.precipitation ?? 0) * 100) / 100,
    windSpeedKmh: Number(cur.wind_speed_10m ?? 0),
    cloudCoverPct: Number(cur.cloud_cover ?? 0),
    weatherCode,
    weatherLabel: describeWmoCode(weatherCode),
    soilMoistureSurfacePct: soilSurfacePct,
    soilMoistureDeepPct: soilDeepPct,
    rain24hMm: Math.round(rain24hMm * 10) / 10,
    rain72hMm: Math.round(rain72hMm * 10) / 10,
    computedFs,
    source: "Open-Meteo Live Forecast + Soil Model",
  };
}

/**
 * Fetch a 7x7 real-world SRTM/Copernicus DEM elevation grid centered on (lat, lon).
 */
export async function fetchTerrainDemGrid(
  lat: number,
  lon: number,
  spanDeg = 0.04
): Promise<DemGridData> {
  const size = 7;
  const lats: number[] = [];
  const lons: number[] = [];
  const half = spanDeg / 2;

  for (let r = 0; r < size; r++) {
    const rowLat = lat + half - (r / (size - 1)) * spanDeg;
    for (let c = 0; c < size; c++) {
      const colLon = lon - half + (c / (size - 1)) * spanDeg;
      lats.push(Number(rowLat.toFixed(5)));
      lons.push(Number(colLon.toFixed(5)));
    }
  }

  const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats.join(",")}&longitude=${lons.join(",")}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Open-Meteo elevation request failed (${res.status})`);
  }
  const data = await res.json();
  const elevs: number[] = data.elevation ?? [];
  if (elevs.length < size * size) {
    throw new Error("Incomplete DEM grid returned");
  }

  const heights: number[][] = [];
  let minElevM = Infinity;
  let maxElevM = -Infinity;
  for (let r = 0; r < size; r++) {
    const row: number[] = [];
    for (let c = 0; c < size; c++) {
      const val = Number(elevs[r * size + c] ?? 0);
      row.push(val);
      if (val < minElevM) minElevM = val;
      if (val > maxElevM) maxElevM = val;
    }
    heights.push(row);
  }

  const centerElevM = heights[Math.floor(size / 2)]?.[Math.floor(size / 2)] ?? minElevM;
  return {
    size,
    centerElevM: Math.round(centerElevM),
    minElevM: Math.round(minElevM),
    maxElevM: Math.round(maxElevM),
    heights,
    spanDeg,
  };
}

/**
 * Search real-world places globally via Open-Meteo Geocoding API (free, no key).
 */
export async function searchLocationsGeo(query: string): Promise<GeoSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results ?? []) as GeoSearchResult[];
}
