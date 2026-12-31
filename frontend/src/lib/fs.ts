import type { FsClass } from "./types";

export interface FsParams {
  slope_deg: number;
  sm_deep_pct: number;
  c?: number; // default 5 kPa
  c_root?: number; // default 3 kPa
  phi_deg?: number; // default 32 deg
  z?: number; // default 1.5 m
  gamma?: number; // default 19 kN/m3
  gamma_w?: number; // default 9.81 kN/m3
}

/**
 * Infinite slope Factor of Safety (FS):
 * FS = (c + c_root + (gamma - m*gamma_w) * z * cos²β * tanφ) / (gamma * z * sinβ * cosβ)
 * Defaults: c=5, c_root=3, gamma=19, gamma_w=9.81, z=1.5, φ=32°
 * m = sm_deep_pct / 100 clipped 0 to 1
 */
export function calculateFs({
  slope_deg,
  sm_deep_pct,
  c = 5,
  c_root = 3,
  phi_deg = 32,
  z = 1.5,
  gamma = 19,
  gamma_w = 9.81,
}: FsParams): number {
  const betaRad = (slope_deg * Math.PI) / 180;
  const phiRad = (phi_deg * Math.PI) / 180;

  const m = Math.max(0, Math.min(1, sm_deep_pct / 100));

  const cosBeta = Math.cos(betaRad);
  const sinBeta = Math.sin(betaRad);
  const tanPhi = Math.tan(phiRad);

  const cos2Beta = cosBeta * cosBeta;

  const numerator =
    c + c_root + (gamma - m * gamma_w) * z * cos2Beta * tanPhi;
  const denominator = gamma * z * sinBeta * cosBeta;

  if (denominator <= 0) return 9.99;

  const fs = numerator / denominator;
  return Math.round(fs * 100) / 100;
}

export function classifyFs(fs: number): FsClass {
  if (fs < 1.0) return "Failed";
  if (fs <= 1.1) return "Marginal";
  return "Stable";
}
