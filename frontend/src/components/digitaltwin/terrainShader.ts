import * as THREE from 'three'
import type { DemGridData } from '@/lib/realWorldTwinApi'

/**
 * Procedural heightfield generation for Western Ghats valley corridor
 * Features steep forested slopes, a central drainage valley, and rocky ridgelines.
 */
export function getValleyElevation(x: number, z: number, slopeFactor: number = 1.0): number {
  const valleyDist = Math.abs(x) / 75.0
  let h = Math.pow(valleyDist, 1.8) * 45.0 * slopeFactor

  if (x > 0) {
    h += (x / 50.0) * 25.0 * slopeFactor
  } else {
    h += Math.sin(x * 0.04) * 12.0
  }

  h += Math.sin(x * 0.035 + 1.2) * Math.cos(z * 0.035) * 14.0
  h += Math.sin(x * 0.08 - z * 0.05) * 6.5
  h += Math.cos(x * 0.14 + z * 0.12) * 2.8

  const dx = x - 22.0
  const dz = z + 10.0
  const distScarp = Math.sqrt(dx * dx + dz * dz)
  if (distScarp < 35.0) {
    const scarpShape = Math.cos((distScarp / 35.0) * Math.PI * 0.5)
    h -= scarpShape * 11.0
  }

  return h
}

/**
 * Sample terrain height at (x, z) using real-world DEM grid (when available)
 * with smooth bilinear interpolation + micro-topographic detail, or procedural fallback.
 */
export function sampleTerrainElevation(
  x: number,
  z: number,
  demGrid?: DemGridData | null,
  gridSize: number = 180
): number {
  if (!demGrid || demGrid.heights.length === 0) {
    return getValleyElevation(x, z, 1.0)
  }

  const size = demGrid.size
  const half = gridSize * 0.5
  const u = Math.max(0, Math.min(1, (x + half) / gridSize))
  const v = Math.max(0, Math.min(1, (z + half) / gridSize))

  const gx = u * (size - 1)
  const gz = v * (size - 1)
  const x0 = Math.floor(gx)
  const z0 = Math.floor(gz)
  const x1 = Math.min(size - 1, x0 + 1)
  const z1 = Math.min(size - 1, z0 + 1)
  const tx = gx - x0
  const tz = gz - z0

  const h00 = demGrid.heights[z0]?.[x0] ?? demGrid.centerElevM
  const h10 = demGrid.heights[z0]?.[x1] ?? demGrid.centerElevM
  const h01 = demGrid.heights[z1]?.[x0] ?? demGrid.centerElevM
  const h11 = demGrid.heights[z1]?.[x1] ?? demGrid.centerElevM

  const top = h00 * (1 - tx) + h10 * tx
  const bot = h01 * (1 - tx) + h11 * tx
  const rawElev = top * (1 - tz) + bot * tz

  // Normalize vertical relief so flat plains remain gently contoured while steep ghats soar dramatically
  const relief = Math.max(20, demGrid.maxElevM - demGrid.minElevM)
  const scale = relief > 180 ? 0.16 : relief > 60 ? 0.24 : 0.38
  const baseHeight = 8.0 + (rawElev - demGrid.minElevM) * scale

  // Subtle natural micro-ridge detail so flat tiles still look organic
  const micro =
    Math.sin(x * 0.08 + 0.5) * Math.cos(z * 0.08) * 1.4 +
    Math.cos(x * 0.19 - z * 0.15) * 0.5

  return baseHeight + micro
}

/**
 * Custom Terrain Shader with Conformal Wireframe Grid, Geotechnical Heatmap,
 * and Localized Physical Hardware Sensor Replication (soil saturation plume,
 * raindrop wet splash rings, tension crack fissure, and seismic vibration ripples).
 */
export function createTerrainMaterial() {
  const uniforms = {
    uTime: { value: 0.0 },
    uSaturationM: { value: 0.85 },
    uRainMm: { value: 320.0 },
    uSlopeFactor: { value: 1.0 },
    uCohesion: { value: 5.0 },
    uRootCohesion: { value: 3.0 },
    uFrictionAngle: { value: 32.0 },
    uSoilDepth: { value: 1.5 },
    uWireframeOpacity: { value: 0.85 },
    uHeatmapOpacity: { value: 0.92 },
    uGridDensity: { value: 4.0 },
    uHotspotX: { value: 18.0 },
    uHotspotZ: { value: -5.0 },
    uHotspotRadius: { value: 36.0 },
    uRainIntensity: { value: 0.75 },
    uLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
    // Localized Hardware Sensor Replication uniforms
    uHwActive: { value: 0.0 },
    uHwPos: { value: new THREE.Vector2(0.0, 0.0) },
    uHwSoilSat: { value: 0.35 },
    uHwRainPct: { value: 0.0 },
    uHwCrackMm: { value: 0.5 },
    uHwVib: { value: 0.0 },
  }

  const vertexShader = `
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vSlopeAngle;

    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;

      vec3 worldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
      float cosSlope = clamp(dot(worldNormal, vec3(0.0, 1.0, 0.0)), 0.0, 1.0);
      vSlopeAngle = acos(cosSlope) * 57.2958;

      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `

  const fragmentShader = `
    uniform float uTime;
    uniform float uSaturationM;
    uniform float uRainMm;
    uniform float uCohesion;
    uniform float uRootCohesion;
    uniform float uFrictionAngle;
    uniform float uSoilDepth;
    uniform float uWireframeOpacity;
    uniform float uHeatmapOpacity;
    uniform float uGridDensity;
    uniform float uHotspotX;
    uniform float uHotspotZ;
    uniform float uHotspotRadius;
    uniform float uRainIntensity;
    uniform vec3 uLightDir;

    uniform float uHwActive;
    uniform vec2 uHwPos;
    uniform float uHwSoilSat;
    uniform float uHwRainPct;
    uniform float uHwCrackMm;
    uniform float uHwVib;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vSlopeAngle;

    vec3 getHeatmapColor(float risk) {
      vec3 cSafeCyan = vec3(0.08, 0.65, 0.75);
      vec3 cSafeGreen = vec3(0.18, 0.72, 0.38);
      vec3 cWarningYellow = vec3(0.96, 0.82, 0.18);
      vec3 cHighOrange = vec3(0.98, 0.48, 0.12);
      vec3 cCriticalRed = vec3(0.95, 0.15, 0.12);

      if (risk < 0.25) {
        return mix(cSafeCyan, cSafeGreen, risk / 0.25);
      } else if (risk < 0.55) {
        return mix(cSafeGreen, cWarningYellow, (risk - 0.25) / 0.30);
      } else if (risk < 0.80) {
        return mix(cWarningYellow, cHighOrange, (risk - 0.55) / 0.25);
      } else {
        return mix(cHighOrange, cCriticalRed, (risk - 0.80) / 0.20);
      }
    }

    void main() {
      vec3 normal = normalize(vNormal);
      float diffuse = clamp(dot(normal, uLightDir), 0.25, 1.0);

      vec3 rockColor = vec3(0.15, 0.17, 0.18);
      vec3 forestGreen = vec3(0.08, 0.19, 0.11);
      vec3 wetSoilColor = vec3(0.09, 0.08, 0.06);

      float rockMask = smoothstep(30.0, 55.0, vSlopeAngle);
      vec3 baseTerrain = mix(forestGreen, rockColor, rockMask);

      // Local hardware soil wetness right under the hardware probe
      float distHw = length(vWorldPos.xz - uHwPos);
      float hwSoilRadius = 10.0 + uHwSoilSat * 26.0;
      float hwSoilMask = uHwActive * clamp(1.0 - distHw / hwSoilRadius, 0.0, 1.0);
      float localWetness = clamp(max(uSaturationM * 0.45, hwSoilMask * uHwSoilSat * 0.95), 0.0, 0.85);
      baseTerrain = mix(baseTerrain, wetSoilColor, localWetness);
      baseTerrain *= (diffuse * 0.75 + 0.25);

      // Specular wet sheen from valley rain OR localized hardware raindrop plate
      float hwRainRadius = 20.0;
      float hwRainMask = uHwActive * clamp(1.0 - distHw / hwRainRadius, 0.0, 1.0);
      float effectiveSpecRain = max(uRainIntensity, hwRainMask * uHwRainPct * 1.4);

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      vec3 halfDir = normalize(uLightDir + viewDir);
      float spec = pow(max(dot(normal, halfDir), 0.0), 14.0) * 0.35 * effectiveSpecRain;
      baseTerrain += vec3(0.15, 0.25, 0.35) * spec;

      // Conformal 3D Grid Lines
      vec2 coord = vWorldPos.xz / uGridDensity;
      vec2 grid = abs(fract(coord - 0.5) - 0.5) / fwidth(coord);
      float line = min(grid.x, grid.y);
      float wireframe = 1.0 - min(line, 1.0);

      vec3 gridColor = vec3(0.15, 0.85, 0.95);
      if (grid.x < 1.2 && grid.y < 1.2) {
        gridColor = vec3(0.5, 0.98, 1.0);
      }

      // Geotechnical Stability (FS)
      vec2 dPos = vWorldPos.xz - vec2(uHotspotX, uHotspotZ);
      float distToHotspot = length(dPos);
      float hotspotInfluence = clamp(1.0 - (distToHotspot / uHotspotRadius), 0.0, 1.0);
      hotspotInfluence = pow(hotspotInfluence, 1.4);

      float effectiveSat = mix(uSaturationM, max(uSaturationM, uHwSoilSat), hwSoilMask);
      float localSaturation = clamp(effectiveSat + hotspotInfluence * 0.18 + (uRainMm / 600.0) * 0.12, 0.15, 1.0);
      float effectiveSlope = max(12.0, vSlopeAngle + hotspotInfluence * 10.0);

      float betaRad = effectiveSlope * 0.01745329;
      float phiRad = uFrictionAngle * 0.01745329;
      float cosBeta = cos(betaRad);
      float sinBeta = sin(betaRad);
      float tanPhi = tan(phiRad);
      float gamma = 19.0;
      float gamma_w = 9.81;
      float z = uSoilDepth;

      float numerator = uCohesion + uRootCohesion + (gamma - localSaturation * gamma_w) * z * cosBeta * cosBeta * tanPhi;
      float denominator = gamma * z * sinBeta * cosBeta;
      float localFS = numerator / max(0.01, denominator);

      float risk = clamp((1.35 - localFS) / 0.65, 0.0, 1.0);
      risk = max(risk, hotspotInfluence * clamp((uSaturationM - 0.5) * 2.0, 0.0, 1.0));

      // Hardware localized soil moisture directly elevates risk glow around the node
      if (uHwActive > 0.5) {
        float hwRisk = clamp((uHwSoilSat - 0.35) / 0.55, 0.0, 1.0) * hwSoilMask;
        risk = max(risk, hwRisk);
      }

      vec3 heatmapColor = getHeatmapColor(risk);

      if (risk > 0.7) {
        float pulse = 0.5 + 0.5 * sin(uTime * 3.5 - distToHotspot * 0.4);
        heatmapColor += vec3(0.2, 0.08, 0.0) * pulse;
      }

      vec3 finalColor = baseTerrain;
      float heatmapAlpha = smoothstep(0.05, 0.85, risk) * uHeatmapOpacity;
      finalColor = mix(finalColor, heatmapColor, heatmapAlpha * 0.78);
      finalColor += heatmapColor * pow(risk, 2.5) * 0.45;

      // Localized Hardware Visual Feedback directly on terrain surface:
      if (uHwActive > 0.5) {
        // 1. Expanding Blue Raindrop Ripple Rings when rain plate detects water
        if (uHwRainPct > 0.03 && distHw < 18.0) {
          float rippleWave = sin(distHw * 1.4 - uTime * 7.0);
          float ringMask = smoothstep(0.55, 0.98, rippleWave) * (1.0 - distHw / 18.0) * uHwRainPct;
          finalColor += vec3(0.22, 0.72, 1.0) * ringMask * 0.85;
        }

        // 2. Soil Moisture Saturation Perimeter Ring (glowing cyan-teal edge of wet plume)
        float edgeDist = abs(distHw - hwSoilRadius);
        if (edgeDist < 1.2 && uHwSoilSat > 0.15) {
          float ringGlow = (1.0 - edgeDist / 1.2) * (0.4 + 0.6 * uHwSoilSat);
          vec3 soilGlowCol = uHwSoilSat >= 0.85 ? vec3(1.0, 0.32, 0.25) : uHwSoilSat >= 0.5 ? vec3(0.95, 0.72, 0.2) : vec3(0.18, 0.85, 0.95);
          finalColor += soilGlowCol * ringGlow * 0.75;
        }

        // 3. Vibration Seismic Shockwave Rings when SW-420 triggers
        if (uHwVib > 0.5 && distHw < 28.0) {
          float shock = sin(distHw * 0.9 - uTime * 14.0);
          float shockMask = smoothstep(0.7, 1.0, shock) * (1.0 - distHw / 28.0) * min(1.0, uHwVib / 5.0);
          finalColor += vec3(1.0, 0.42, 0.18) * shockMask * 0.9;
        }

        // 4. Tension Crack Fissure Line glowing next to the station
        if (uHwCrackMm > 1.2) {
          vec2 rel = vWorldPos.xz - (uHwPos + vec2(3.5, 2.0));
          float crackLen = smoothstep(9.0, 0.0, abs(rel.x));
          float crackWidth = 0.25 + min(1.4, uHwCrackMm * 0.04);
          float crackMask = smoothstep(crackWidth, 0.0, abs(rel.y - sin(rel.x * 0.5) * 0.8)) * crackLen;
          finalColor = mix(finalColor, vec3(1.0, 0.25, 0.15), crackMask * 0.9);
        }
      }

      vec3 wireComposite = mix(gridColor, heatmapColor, risk * 0.7);
      finalColor = mix(finalColor, wireComposite, wireframe * uWireframeOpacity);

      float distToCam = length(cameraPosition - vWorldPos);
      float fogFactor = clamp((distToCam - 40.0) / 220.0, 0.0, 0.82);
      vec3 mistFogColor = vec3(0.18, 0.24, 0.28);
      finalColor = mix(finalColor, mistFogColor, fogFactor);

      gl_FragColor = vec4(finalColor, 1.0);
    }
  `

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    wireframe: false,
  })
}
