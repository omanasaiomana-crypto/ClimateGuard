// Mulberry32 deterministic 32-bit PRNG
export function mulberry32(seed: number) {
  let s = seed >>> 0;
  return function next(): number {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MockLocationMeta {
  id: number;
  name: string;
  district: string;
  lat: number;
  lon: number;
  elevation_m: number;
  slope_deg: number;
  population_5km: number;
  road_name: string | null;
}

// 30 Western Ghats Stations (exact table from FE-02)
export const MOCK_LOCATIONS_SEED: MockLocationMeta[] = [
  { id: 1, name: "Shiradi Ghat", district: "Hassan", lat: 12.88, lon: 75.62, elevation_m: 820, slope_deg: 34, population_5km: 44000, road_name: "NH-75 (Bengaluru–Mangaluru)" },
  { id: 2, name: "Sakleshpur", district: "Hassan", lat: 12.94, lon: 75.79, elevation_m: 950, slope_deg: 28, population_5km: 46000, road_name: "NH-75" },
  { id: 3, name: "Charmadi Ghat", district: "Chikkamagaluru", lat: 13.07, lon: 75.47, elevation_m: 900, slope_deg: 36, population_5km: 42000, road_name: "NH-73 (Mangaluru–Villupuram)" },
  { id: 4, name: "Mudigere", district: "Chikkamagaluru", lat: 13.13, lon: 75.64, elevation_m: 980, slope_deg: 30, population_5km: 23000, road_name: "SH-64" },
  { id: 5, name: "Kalasa", district: "Chikkamagaluru", lat: 13.23, lon: 75.36, elevation_m: 760, slope_deg: 33, population_5km: 58000, road_name: "SH-106" },
  { id: 6, name: "Kudremukh", district: "Chikkamagaluru", lat: 13.13, lon: 75.27, elevation_m: 1050, slope_deg: 36, population_5km: 52000, road_name: "Kudremukh Road" },
  { id: 7, name: "Kemmangundi", district: "Chikkamagaluru", lat: 13.55, lon: 75.75, elevation_m: 1430, slope_deg: 31, population_5km: 15000, road_name: "Tarikere-Kemmangundi Road" },
  { id: 8, name: "Baba Budangiri", district: "Chikkamagaluru", lat: 13.43, lon: 75.75, elevation_m: 1800, slope_deg: 32, population_5km: 9000, road_name: "Bababudangiri Ghat Road" },
  { id: 9, name: "Sringeri", district: "Chikkamagaluru", lat: 13.42, lon: 75.25, elevation_m: 670, slope_deg: 34, population_5km: 26000, road_name: "SH-27" },
  { id: 10, name: "Agumbe Ghat", district: "Shivamogga", lat: 13.51, lon: 75.09, elevation_m: 640, slope_deg: 38, population_5km: 39000, road_name: "NH-169A (Thirthahalli–Malpe)" },
  { id: 11, name: "Thirthahalli", district: "Shivamogga", lat: 13.69, lon: 75.24, elevation_m: 590, slope_deg: 37, population_5km: 31000, road_name: "NH-169" },
  { id: 12, name: "Hosanagara", district: "Shivamogga", lat: 13.91, lon: 75.06, elevation_m: 600, slope_deg: 31, population_5km: 5000, road_name: "SH-52" },
  { id: 13, name: "Hulikal Ghat", district: "Shivamogga", lat: 13.73, lon: 74.99, elevation_m: 520, slope_deg: 34, population_5km: 20000, road_name: "SH-52 (Hulikal Ghat)" },
  { id: 14, name: "Sagara (Jog Falls)", district: "Shivamogga", lat: 14.23, lon: 74.81, elevation_m: 560, slope_deg: 30, population_5km: 72000, road_name: "NH-206" },
  { id: 15, name: "Kollur Ghat", district: "Udupi", lat: 13.86, lon: 74.82, elevation_m: 350, slope_deg: 33, population_5km: 53000, road_name: "SH-27" },
  { id: 16, name: "Madikeri", district: "Kodagu", lat: 12.42, lon: 75.74, elevation_m: 1150, slope_deg: 29, population_5km: 81000, road_name: "NH-275" },
  { id: 17, name: "Sampaje Ghat", district: "Kodagu", lat: 12.48, lon: 75.56, elevation_m: 560, slope_deg: 32, population_5km: 9000, road_name: "NH-275 (Mani–Mysuru)" },
  { id: 18, name: "Bhagamandala", district: "Kodagu", lat: 12.39, lon: 75.53, elevation_m: 880, slope_deg: 33, population_5km: 12000, road_name: "SH-89" },
  { id: 19, name: "Virajpet", district: "Kodagu", lat: 12.20, lon: 75.80, elevation_m: 910, slope_deg: 27, population_5km: 60000, road_name: "SH-88" },
  { id: 20, name: "Somwarpet", district: "Kodagu", lat: 12.60, lon: 75.85, elevation_m: 1080, slope_deg: 28, population_5km: 35000, road_name: "SH-8" },
  { id: 21, name: "Kushalnagar", district: "Kodagu", lat: 12.46, lon: 75.96, elevation_m: 830, slope_deg: 22, population_5km: 70000, road_name: "NH-275" },
  { id: 22, name: "Subrahmanya", district: "Dakshina Kannada", lat: 12.66, lon: 75.61, elevation_m: 110, slope_deg: 31, population_5km: 18000, road_name: "SH-114" },
  { id: 23, name: "Belthangady", district: "Dakshina Kannada", lat: 12.98, lon: 75.30, elevation_m: 90, slope_deg: 30, population_5km: 40000, road_name: "NH-73" },
  { id: 24, name: "Devimane Ghat", district: "Uttara Kannada", lat: 14.47, lon: 74.67, elevation_m: 560, slope_deg: 32, population_5km: 11000, road_name: "SH-69 (Kumta–Sirsi)" },
  { id: 25, name: "Yellapur", district: "Uttara Kannada", lat: 14.96, lon: 74.71, elevation_m: 560, slope_deg: 29, population_5km: 33000, road_name: "NH-63" },
  { id: 26, name: "Sirsi", district: "Uttara Kannada", lat: 14.62, lon: 74.84, elevation_m: 590, slope_deg: 28, population_5km: 90000, road_name: "SH-69" },
  { id: 27, name: "Anshi Ghat", district: "Uttara Kannada", lat: 14.98, lon: 74.36, elevation_m: 600, slope_deg: 28, population_5km: 7000, road_name: "SH-34 (Karwar–Dandeli)" },
  { id: 28, name: "Joida", district: "Uttara Kannada", lat: 15.17, lon: 74.49, elevation_m: 560, slope_deg: 30, population_5km: 14000, road_name: "SH-34" },
  { id: 29, name: "Dandeli", district: "Uttara Kannada", lat: 15.25, lon: 74.62, elevation_m: 470, slope_deg: 26, population_5km: 50000, road_name: "SH-46" },
  { id: 30, name: "Khanapur", district: "Belagavi", lat: 15.64, lon: 74.51, elevation_m: 700, slope_deg: 27, population_5km: 45000, road_name: "NH-4A" },
];
