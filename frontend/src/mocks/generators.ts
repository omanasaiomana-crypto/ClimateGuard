import { calculateFs, classifyFs } from "../lib/fs";
import type {
  Features,
  LocationRisk,
  LocationSummary,
  Observation,
  RiskLevel,
  TimelinePoint,
} from "../lib/types";
import { MOCK_LOCATIONS_SEED, mulberry32, type MockLocationMeta } from "./seed";

const random = mulberry32(42);

// Generate all dates from 2024-06-01 to 2024-09-30 (122 days)
export function generateDates(): string[] {
  const dates: string[] = [];
  const start = new Date("2024-06-01T00:00:00Z");
  const end = new Date("2024-09-30T00:00:00Z");

  const cur = new Date(start);
  while (cur <= end) {
    dates.push(cur.toISOString().split("T")[0]!);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

export const MONSOON_DATES = generateDates(); // 122 dates

// Site wetness multiplier (Agumbe, Kudremukh, Hulikal, Kollur wettest; Kushalnagar driest)
function getSiteRainFactor(name: string): number {
  if (name.includes("Agumbe")) return 1.6;
  if (name.includes("Hulikal")) return 1.5;
  if (name.includes("Kudremukh")) return 1.45;
  if (name.includes("Kollur")) return 1.4;
  if (name.includes("Charmadi")) return 1.35;
  if (name.includes("Shiradi")) return 1.3;
  if (name.includes("Bhagamandala")) return 1.35;
  if (name.includes("Kemmangundi")) return 1.25;
  if (name.includes("Kushalnagar")) return 0.55;
  if (name.includes("Khanapur")) return 0.7;
  return 1.0;
}

// Seasonal rain baseline curve
function getDayMonsoonBase(dayIndex: number): number {
  // dayIndex 0 to 121 (June: 0-29, July: 30-60, Aug: 61-91, Sept: 92-121)
  // Extreme spell around July 28 - Aug 1 (days 57 - 62)
  if (dayIndex >= 57 && dayIndex <= 62) {
    return 110 + random() * 80;
  }
  if (dayIndex >= 30 && dayIndex <= 60) {
    // Peak July
    return 35 + random() * 45;
  }
  if (dayIndex >= 61 && dayIndex <= 91) {
    // August
    return 25 + random() * 35;
  }
  if (dayIndex < 30) {
    // June onset
    return 15 + random() * 25;
  }
  // September retreat
  return 5 + random() * 20;
}

export interface LocationSeriesData {
  meta: MockLocationMeta;
  observations: Observation[];
  timeline: TimelinePoint[];
}

export function generateAllData(): Map<number, LocationSeriesData> {
  const dataset = new Map<number, LocationSeriesData>();

  for (const loc of MOCK_LOCATIONS_SEED) {
    const siteFactor = getSiteRainFactor(loc.name);
    const observations: Observation[] = [];
    const timeline: TimelinePoint[] = [];

    let api_mm = 0;
    const rainHistory: number[] = [];

    for (let i = 0; i < MONSOON_DATES.length; i++) {
      const date = MONSOON_DATES[i]!;
      const baseRain = getDayMonsoonBase(i);
      const rain_mm = Math.round(baseRain * siteFactor * (0.8 + random() * 0.4) * 10) / 10;
      rainHistory.push(rain_mm);

      api_mm = Math.round((0.9 * api_mm + rain_mm) * 10) / 10;

      // Rolling 3d rain
      const rain_3d_mm =
        Math.round(
          rainHistory.slice(Math.max(0, i - 2), i + 1).reduce((a, b) => a + b, 0) * 10
        ) / 10;

      // Soil moisture shallow & deep
      const sm_shallow_pct = Math.min(
        98,
        Math.round((60 + (api_mm / 300) * 35 + (rain_3d_mm / 400) * 10) * 10) / 10
      );
      const sm_deep_pct = Math.min(
        96,
        Math.max(68, Math.round((68 + (api_mm / 400) * 26 + (rain_3d_mm / 500) * 8) * 10) / 10)
      );

      // Factor of Safety
      const fs = calculateFs({
        slope_deg: loc.slope_deg,
        sm_deep_pct,
      });

      // Warning level
      let level: RiskLevel = "Green";
      if (
        (rain_3d_mm >= 300 && sm_deep_pct >= 88) ||
        (fs < 1.0 && rain_3d_mm >= 200)
      ) {
        level = "Red";
      } else if (rain_3d_mm >= 200 && sm_deep_pct >= 85) {
        level = "Orange";
      } else if (rain_3d_mm >= 100 || sm_deep_pct >= 88) {
        level = "Yellow";
      }

      // Landslide flag (rare, ~3%)
      let landslide: 0 | 1 = 0;
      if (level === "Red" && random() < 0.28) {
        landslide = 1;
      } else if (level === "Orange" && random() < 0.08) {
        landslide = 1;
      }

      const obs: Observation = {
        date,
        rain_mm,
        tmax_c: Math.round((24 + random() * 5) * 10) / 10,
        tmin_c: Math.round((19 + random() * 4) * 10) / 10,
        humidity_pct: Math.round(80 + random() * 18),
        sm_shallow_pct,
        sm_deep_pct,
        landslide,
      };
      observations.push(obs);

      timeline.push({
        date,
        rain_mm,
        rain_3d_mm,
        sm_shallow_pct,
        sm_deep_pct,
        fs,
        level,
        landslide,
      });
    }

    dataset.set(loc.id, {
      meta: loc,
      observations,
      timeline,
    });
  }

  return dataset;
}

export const MOCK_DATASET = generateAllData();

// Compute LocationRisk for a given location as of a date
export function computeLocationRisk(
  locationId: number,
  asOf = "2024-07-31"
): LocationRisk {
  const item = MOCK_DATASET.get(locationId);
  if (!item) {
    throw new Error(`Location ${locationId} not found`);
  }

  const { meta, observations, timeline } = item;
  const filteredObs = observations.filter((o) => o.date <= asOf);
  const targetTimelinePoint =
    timeline.find((t) => t.date === asOf) || timeline[timeline.length - 1]!;

  const rainHistory = filteredObs.map((o) => o.rain_mm);
  const len = rainHistory.length;

  const rain_mm = targetTimelinePoint.rain_mm;
  const rain_3d_mm = targetTimelinePoint.rain_3d_mm;
  const rain_5d_mm =
    Math.round(
      rainHistory.slice(Math.max(0, len - 5), len).reduce((a, b) => a + b, 0) * 10
    ) / 10;
  const rain_7d_mm =
    Math.round(
      rainHistory.slice(Math.max(0, len - 7), len).reduce((a, b) => a + b, 0) * 10
    ) / 10;

  let api_mm = 0;
  let wet_spell_days = 0;
  for (const r of rainHistory) {
    api_mm = 0.9 * api_mm + r;
    if (r >= 2.5) wet_spell_days++;
    else wet_spell_days = 0;
  }
  api_mm = Math.round(api_mm * 10) / 10;

  const sm_deep_pct = targetTimelinePoint.sm_deep_pct;
  const slope_x_saturation =
    Math.round(((meta.slope_deg * sm_deep_pct) / 100) * 10) / 10;

  const features: Features = {
    rain_mm,
    rain_3d_mm,
    rain_5d_mm,
    rain_7d_mm,
    api_mm,
    wet_spell_days,
    heavy_rain: rain_mm >= 64.5 ? 1 : 0,
    humidity_pct: 88,
    sm_deep_pct,
    slope_x_saturation,
  };

  const fs = targetTimelinePoint.fs;
  const fs_class = classifyFs(fs);
  const level = targetTimelinePoint.level;

  // ML probability logistic model
  const logit = -5.5 + 0.013 * rain_3d_mm + 0.038 * sm_deep_pct;
  const p_ml = Math.min(0.999, Math.max(0.001, Math.round((1 / (1 + Math.exp(-logit))) * 1000) / 1000));

  const levelIndex: Record<RiskLevel, number> = {
    Green: 0,
    Yellow: 1,
    Orange: 2,
    Red: 3,
  };
  const exposure = (meta.population_5km - 5000) / (90000 - 5000);
  const risk_score = Math.min(
    100,
    Math.max(
      0,
      Math.round(100 * (0.6 * p_ml + 0.25 * (levelIndex[level] / 3) + 0.15 * exposure))
    )
  );

  let rule_fired = "Green: Baseline precipitation";
  if (level === "Red") {
    rule_fired = "Red: 3-day rain ≥ 300 mm and deep soil ≥ 88 %, or FS < 1.0 and 3-day rain ≥ 200 mm";
  } else if (level === "Orange") {
    rule_fired = "Orange: 3-day rain ≥ 200 mm and deep soil ≥ 85 %";
  } else if (level === "Yellow") {
    rule_fired = "Yellow: 3-day rain ≥ 100 mm or deep soil ≥ 88 %";
  }

  const landslides_to_date = filteredObs.reduce(
    (acc, curr) => acc + curr.landslide,
    0
  );

  return {
    location_id: meta.id,
    name: meta.name,
    district: meta.district,
    as_of: asOf,
    features,
    fs,
    fs_class,
    level,
    p_ml,
    risk_score,
    confidence: {
      value: 0.95,
      penalties: [],
    },
    top_drivers: [
      {
        feature: "rain_3d_mm",
        label: `3-day rain ${rain_3d_mm} mm`,
        contribution: 0.45,
      },
      {
        feature: "sm_deep_pct",
        label: `Deep soil moisture ${sm_deep_pct} %`,
        contribution: 0.35,
      },
      {
        feature: "slope_x_saturation",
        label: `Slope saturation index ${slope_x_saturation}`,
        contribution: 0.2,
      },
    ],
    rule_fired,
    landslides_to_date,
  };
}

export function computeLocationSummaries(asOf = "2024-07-31"): LocationSummary[] {
  const summaries: LocationSummary[] = [];
  for (const loc of MOCK_LOCATIONS_SEED) {
    const risk = computeLocationRisk(loc.id, asOf);
    summaries.push({
      id: loc.id,
      name: loc.name,
      district: loc.district,
      lat: loc.lat,
      lon: loc.lon,
      elevation_m: loc.elevation_m,
      slope_deg: loc.slope_deg,
      population_5km: loc.population_5km,
      road_name: loc.road_name,
      level: risk.level,
      risk_score: risk.risk_score,
      fs: risk.fs,
    });
  }
  return summaries;
}
