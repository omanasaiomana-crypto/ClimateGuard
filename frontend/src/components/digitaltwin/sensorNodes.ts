import * as THREE from 'three'
import { getValleyElevation } from './terrainShader'

export interface SensorTelemetry {
  id: string
  name: string
  lat: number
  lon: number
  elevationM: number
  position: THREE.Vector3
  batteryPct: number
  status: 'nominal' | 'warning' | 'critical'
  soilMoisturePct: number
  porePressureKpa: number
  tiltAngleDeg: number
  rainfallRateMmh: number
  lastPingSecAgo: number
}

export interface LiveHardwareState {
  enabled: boolean
  nodeId: string
  lat: number
  lon: number
  x: number
  z: number
  soilPct: number
  rainPct: number
  crackMm: number
  pitchDeg: number
  rollDeg: number
  vibration: number
  tempC: number | null
  humidityPct: number | null
  gasRaw: number | null
  level: 'Normal' | 'Watch' | 'Warning' | 'Critical'
  sirenActive: boolean
}

export interface SensorNodeManager {
  group: THREE.Group
  nodes: SensorTelemetry[]
  interactiveMeshes: THREE.Object3D[]
  update: (delta: number, saturationM: number, instantFs: number, rainMm: number) => void
  updateHardwareRig: (delta: number, hw: LiveHardwareState, heightFn: (x: number, z: number) => number) => void
  reposition: (heightFn: (x: number, z: number) => number, centerLat?: number, centerLon?: number, centerElevM?: number) => void
  dispose: () => void
  findNodeByMesh: (obj: THREE.Object3D) => SensorTelemetry | null
}

/**
 * Creates in-situ 3D IoT sensor stations on the mountain terrain AND a dedicated
 * physical-replication Hardware Rig (tilting mast, subsurface soil moisture probe,
 * rain plate indicator, 3D tension crack fissure, and physical LED/siren beacon).
 */
export function createSensorNodes(scene: THREE.Scene): SensorNodeManager {
  const group = new THREE.Group()
  scene.add(group)

  const interactiveMeshes: THREE.Object3D[] = []

  const nodeConfigs: {
    id: string
    name: string
    x: number
    z: number
    latOffset: number
    lonOffset: number
    baseMoisture: number
  }[] = [
    {
      id: 'NODE-01-VANTAGE',
      name: 'Vantage Ridge Station (AWS-01)',
      x: -42.0,
      z: -18.0,
      latOffset: 0.0034,
      lonOffset: -0.0088,
      baseMoisture: 74,
    },
    {
      id: 'NODE-02-SCARP',
      name: 'Mid-Slope Slip Inclinometer (INC-02)',
      x: 14.0,
      z: -2.0,
      latOffset: 0.0048,
      lonOffset: 0.0045,
      baseMoisture: 88,
    },
    {
      id: 'NODE-03-CORRIDOR',
      name: 'Corridor Toe Monitor (TOE-03)',
      x: -5.0,
      z: 32.0,
      latOffset: -0.0042,
      lonOffset: -0.0011,
      baseMoisture: 68,
    },
  ]

  const nodes: SensorTelemetry[] = []
  const stationGroups: { cfg: typeof nodeConfigs[number]; group: THREE.Group }[] = []
  const beaconBeams: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; pulseSpeed: number }[] = []
  const ledMeshes: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; nodeId: string }[] = []

  const mastGeo = new THREE.CylinderGeometry(0.18, 0.28, 4.2, 8)
  const boxGeo = new THREE.BoxGeometry(1.0, 1.4, 0.7)
  const solarGeo = new THREE.BoxGeometry(1.6, 0.08, 1.1)
  const ledGeo = new THREE.SphereGeometry(0.28, 12, 12)
  const beaconGeo = new THREE.CylinderGeometry(0.1, 0.6, 55, 12, 1, true)
  const hitGeo = new THREE.SphereGeometry(3.5, 8, 8)

  const mastMat = new THREE.MeshStandardMaterial({ color: 0x48525b, roughness: 0.6, metalness: 0.5 })
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.3 })
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1a2e4a, roughness: 0.2, metalness: 0.8 })
  const hitMat = new THREE.MeshBasicMaterial({ visible: false })

  for (const cfg of nodeConfigs) {
    const groundY = getValleyElevation(cfg.x, cfg.z, 1.0)
    const pos = new THREE.Vector3(cfg.x, groundY, cfg.z)

    const stationGroup = new THREE.Group()
    stationGroup.position.copy(pos)

    const mast = new THREE.Mesh(mastGeo, mastMat)
    mast.position.y = 2.1
    stationGroup.add(mast)

    const box = new THREE.Mesh(boxGeo, boxMat)
    box.position.set(0.1, 2.6, 0)
    stationGroup.add(box)

    const solar = new THREE.Mesh(solarGeo, solarMat)
    solar.position.set(-0.2, 4.0, 0)
    solar.rotation.z = 0.35
    solar.rotation.y = 0.25
    stationGroup.add(solar)

    const ledMat = new THREE.MeshBasicMaterial({ color: 0x3fb46c })
    const led = new THREE.Mesh(ledGeo, ledMat)
    led.position.set(0.65, 3.2, 0)
    stationGroup.add(led)
    ledMeshes.push({ mesh: led, mat: ledMat, nodeId: cfg.id })

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x45f3ff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const beam = new THREE.Mesh(beaconGeo, beamMat)
    beam.position.y = 27.5
    stationGroup.add(beam)
    beaconBeams.push({ mesh: beam, mat: beamMat, pulseSpeed: 2.5 + Math.random() })

    const hitSphere = new THREE.Mesh(hitGeo, hitMat)
    hitSphere.position.y = 2.5
    hitSphere.userData = { sensorId: cfg.id }
    stationGroup.add(hitSphere)
    interactiveMeshes.push(hitSphere)

    group.add(stationGroup)
    stationGroups.push({ cfg, group: stationGroup })

    nodes.push({
      id: cfg.id,
      name: cfg.name,
      lat: 12.92 + cfg.latOffset,
      lon: 75.68 + cfg.lonOffset,
      elevationM: Math.round(720 + groundY * 4.5),
      position: pos,
      batteryPct: 98,
      status: 'nominal',
      soilMoisturePct: cfg.baseMoisture,
      porePressureKpa: 14.2,
      tiltAngleDeg: 0.4,
      rainfallRateMmh: 18.5,
      lastPingSecAgo: 2,
    })
  }

  // ==================== DEDICATED LIVE HARDWARE REPLICATION RIG ====================
  const hwGroup = new THREE.Group()
  hwGroup.visible = false
  group.add(hwGroup)

  // Anchored concrete/steel base pad
  const hwPadGeo = new THREE.CylinderGeometry(2.4, 2.8, 0.6, 16)
  const hwPadMat = new THREE.MeshStandardMaterial({ color: 0x26323d, roughness: 0.7, metalness: 0.3 })
  const hwPad = new THREE.Mesh(hwPadGeo, hwPadMat)
  hwPad.position.y = 0.25
  hwGroup.add(hwPad)

  // Tilting mast pivot (replicates MPU-6050 pitch & roll in real time!)
  const hwTiltPivot = new THREE.Group()
  hwTiltPivot.position.y = 0.5
  hwGroup.add(hwTiltPivot)

  const hwMastGeo = new THREE.CylinderGeometry(0.28, 0.36, 7.0, 12)
  const hwMastMat = new THREE.MeshStandardMaterial({ color: 0xd0d9e0, roughness: 0.35, metalness: 0.65 })
  const hwMast = new THREE.Mesh(hwMastGeo, hwMastMat)
  hwMast.position.y = 3.5
  hwTiltPivot.add(hwMast)

  // ESP32 Enclosure Box
  const hwBoxGeo = new THREE.BoxGeometry(1.9, 2.2, 1.3)
  const hwBoxMat = new THREE.MeshStandardMaterial({ color: 0x16242f, roughness: 0.35, metalness: 0.5 })
  const hwBox = new THREE.Mesh(hwBoxGeo, hwBoxMat)
  hwBox.position.set(0, 4.2, 0)
  hwTiltPivot.add(hwBox)

  // Raindrop Sensor Plate on top arm (glows cyan when raindrop touches hardware!)
  const rainPlateGeo = new THREE.BoxGeometry(2.2, 0.14, 1.6)
  const rainPlateMat = new THREE.MeshStandardMaterial({
    color: 0x243b4e,
    emissive: 0x000000,
    roughness: 0.2,
    metalness: 0.8,
  })
  const rainPlate = new THREE.Mesh(rainPlateGeo, rainPlateMat)
  rainPlate.position.set(-1.3, 6.2, 0)
  rainPlate.rotation.z = 0.22
  hwTiltPivot.add(rainPlate)

  // Physical Green / Yellow / Red LEDs + Siren Strobe Dome on top of mast
  const hwLedGeo = new THREE.SphereGeometry(0.36, 12, 12)
  const hwGreenMat = new THREE.MeshBasicMaterial({ color: 0x22ff66 })
  const hwYellowMat = new THREE.MeshBasicMaterial({ color: 0x443300 })
  const hwRedMat = new THREE.MeshBasicMaterial({ color: 0x440000 })

  const hwGreenLed = new THREE.Mesh(hwLedGeo, hwGreenMat)
  hwGreenLed.position.set(-0.55, 5.5, 0.65)
  const hwYellowLed = new THREE.Mesh(hwLedGeo, hwYellowMat)
  hwYellowLed.position.set(0, 5.5, 0.65)
  const hwRedLed = new THREE.Mesh(hwLedGeo, hwRedMat)
  hwRedLed.position.set(0.55, 5.5, 0.65)
  hwTiltPivot.add(hwGreenLed, hwYellowLed, hwRedLed)

  // Siren Alarm Halo Dome at tip of mast
  const sirenDomeGeo = new THREE.SphereGeometry(0.85, 16, 16)
  const sirenDomeMat = new THREE.MeshBasicMaterial({
    color: 0xff2233,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
  })
  const sirenDome = new THREE.Mesh(sirenDomeGeo, sirenDomeMat)
  sirenDome.position.set(0, 7.4, 0)
  hwTiltPivot.add(sirenDome)

  // Vertical Hardware Uplink Beacon
  const hwBeaconGeo = new THREE.CylinderGeometry(0.18, 1.2, 65, 16, 1, true)
  const hwBeaconMat = new THREE.MeshBasicMaterial({
    color: 0xc4f236,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const hwBeacon = new THREE.Mesh(hwBeaconGeo, hwBeaconMat)
  hwBeacon.position.y = 32.5
  hwGroup.add(hwBeacon)

  // Subsurface Soil Moisture Column Gauge (rises & shifts color from 0% to 100%)
  const soilTubeGeo = new THREE.CylinderGeometry(0.95, 0.95, 5.0, 16, 1, true)
  const soilTubeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const soilTube = new THREE.Mesh(soilTubeGeo, soilTubeMat)
  soilTube.position.set(2.4, 2.5, 0.5)
  hwGroup.add(soilTube)

  const soilFillGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.0, 16)
  const soilFillMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  const soilFill = new THREE.Mesh(soilFillGeo, soilFillMat)
  soilFill.position.set(2.4, 0.5, 0.5)
  hwGroup.add(soilFill)

  // Expanding Soil Moisture Saturation Ring on terrain surface around probe
  const soilDiscGeo = new THREE.RingGeometry(1.5, 10.5, 32)
  soilDiscGeo.rotateX(-Math.PI * 0.5)
  const soilDiscMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const soilDisc = new THREE.Mesh(soilDiscGeo, soilDiscMat)
  soilDisc.position.y = 0.55
  hwGroup.add(soilDisc)

  // 3D Tension Crack Fissure Pair (separates proportional to crackMm!)
  const crackHalfGeo = new THREE.BoxGeometry(6.5, 0.35, 0.9)
  const crackMat = new THREE.MeshBasicMaterial({ color: 0xff4422 })
  const crackLeft = new THREE.Mesh(crackHalfGeo, crackMat)
  crackLeft.position.set(3.5, 0.4, 2.0)
  const crackRight = new THREE.Mesh(crackHalfGeo, crackMat)
  crackRight.position.set(3.5, 0.4, 2.0)
  hwGroup.add(crackLeft, crackRight)

  let timeAccum = 0

  return {
    group,
    nodes,
    interactiveMeshes,
    findNodeByMesh: (obj: THREE.Object3D) => {
      const id = obj.userData?.sensorId
      if (!id) return null
      return nodes.find((n) => n.id === id) || null
    },
    reposition: (heightFn, centerLat = 12.92, centerLon = 75.68, centerElevM = 840) => {
      for (let i = 0; i < stationGroups.length; i++) {
        const entry = stationGroups[i]
        const node = nodes[i]
        if (!entry || !node) continue
        const y = heightFn(entry.cfg.x, entry.cfg.z)
        entry.group.position.set(entry.cfg.x, y, entry.cfg.z)
        node.position.set(entry.cfg.x, y, entry.cfg.z)
        node.lat = Number((centerLat + entry.cfg.latOffset).toFixed(4))
        node.lon = Number((centerLon + entry.cfg.lonOffset).toFixed(4))
        node.elevationM = Math.round(centerElevM + (y - 12) * 3.5)
      }
    },
    update: (delta: number, saturationM: number, instantFs: number, rainMm: number) => {
      timeAccum += delta

      for (const node of nodes) {
        if (node.id === 'NODE-02-SCARP') {
          node.soilMoisturePct = Math.min(100, Math.round(saturationM * 100))
          node.porePressureKpa = Math.round(saturationM * 9.81 * 2.2 * 1.8 * 10) / 10
          node.tiltAngleDeg =
            instantFs < 1.0 ? 3.8 + Math.sin(timeAccum * 2) * 0.4 : 0.6 + (1.1 - Math.min(1.1, instantFs)) * 2.2
          node.status = instantFs < 1.0 ? 'critical' : instantFs <= 1.12 ? 'warning' : 'nominal'
        } else if (node.id === 'NODE-01-VANTAGE') {
          node.soilMoisturePct = Math.min(94, Math.round(saturationM * 0.88 * 100))
          node.porePressureKpa = Math.round(saturationM * 9.81 * 1.2 * 10) / 10
          node.status = instantFs < 1.0 ? 'warning' : 'nominal'
        } else {
          node.soilMoisturePct = Math.min(96, Math.round(saturationM * 0.92 * 100))
          node.status = instantFs < 1.0 ? 'warning' : 'nominal'
        }
        node.rainfallRateMmh = Math.round((rainMm / 24) * 10) / 10
      }

      for (let i = 0; i < beaconBeams.length; i++) {
        const b = beaconBeams[i]
        const node = nodes[i]
        if (!b || !node) continue

        const pulse = 0.35 + 0.3 * Math.sin(timeAccum * b.pulseSpeed)
        b.mat.opacity = pulse

        if (node.status === 'critical') {
          b.mat.color.setHex(0xff3344)
        } else if (node.status === 'warning') {
          b.mat.color.setHex(0xffaa22)
        } else {
          b.mat.color.setHex(0x38e1ff)
        }
      }

      for (const l of ledMeshes) {
        const node = nodes.find((n) => n.id === l.nodeId)
        if (!node) continue
        if (node.status === 'critical') {
          l.mat.color.setHex(Math.sin(timeAccum * 8) > 0 ? 0xff2233 : 0x550011)
        } else if (node.status === 'warning') {
          l.mat.color.setHex(0xffaa22)
        } else {
          l.mat.color.setHex(0x3fb46c)
        }
      }
    },
    updateHardwareRig: (delta: number, hw: LiveHardwareState, heightFn: (x: number, z: number) => number) => {
      timeAccum += delta
      hwGroup.visible = hw.enabled
      if (!hw.enabled) return

      const groundY = heightFn(hw.x, hw.z)
      hwGroup.position.set(hw.x, groundY, hw.z)

      // 1. Replicate physical MPU-6050 tilt (pitch & roll in degrees, amplified slightly for clear visibility)
      const targetPitchRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(hw.pitchDeg, -45, 45))
      const targetRollRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(hw.rollDeg, -45, 45))
      hwTiltPivot.rotation.x = THREE.MathUtils.lerp(hwTiltPivot.rotation.x, targetPitchRad, 0.25)
      hwTiltPivot.rotation.z = THREE.MathUtils.lerp(hwTiltPivot.rotation.z, targetRollRad, 0.25)

      // 2. Replicate physical Rain Sensor Plate wetness glow
      const rain01 = Math.max(0, Math.min(1, hw.rainPct / 100))
      rainPlateMat.emissive.setHex(rain01 > 0.03 ? 0x0ea5e9 : 0x000000)
      rainPlateMat.emissiveIntensity = rain01 * 1.8

      // 3. Replicate Soil Moisture Probe Level & Saturation Disc
      const soil01 = Math.max(0.04, Math.min(1, hw.soilPct / 100))
      soilFill.scale.y = soil01 * 4.8
      soilFill.position.y = soilFill.scale.y * 0.5
      if (hw.soilPct >= 85) {
        soilFillMat.color.setHex(0xff3344)
        soilDiscMat.color.setHex(0xff3344)
      } else if (hw.soilPct >= 50) {
        soilFillMat.color.setHex(0xf2a93b)
        soilDiscMat.color.setHex(0x38bdf8)
      } else {
        soilFillMat.color.setHex(0x38bdf8)
        soilDiscMat.color.setHex(0x38bdf8)
      }
      const discScale = 0.5 + soil01 * 1.8
      soilDisc.scale.set(discScale, 1, discScale)
      soilDiscMat.opacity = 0.15 + soil01 * 0.45

      // 4. Replicate 3D Tension Crack Fissure separation
      const crackGap = Math.min(3.0, Math.max(0.0, hw.crackMm * 0.08))
      crackLeft.visible = hw.crackMm > 0.3
      crackRight.visible = hw.crackMm > 0.3
      crackLeft.position.z = 2.0 - 0.45 - crackGap * 0.5
      crackRight.position.z = 2.0 + 0.45 + crackGap * 0.5

      // 5. Software LED & Siren indicator logic
      const blinkSlow = Math.sin(timeAccum * 6.28) > 0
      const blinkFast = Math.sin(timeAccum * 24.0) > 0
      hwGreenMat.color.setHex(hw.level === 'Normal' && !hw.sirenActive ? 0x22ff66 : 0x102818)
      const yellowOn =
        !hw.sirenActive &&
        (hw.level === 'Watch' ||
          (hw.level === 'Warning' && blinkSlow) ||
          (hw.level === 'Critical' && blinkFast))
      hwYellowMat.color.setHex(yellowOn ? 0xffbb22 : 0x282008)
      hwRedMat.color.setHex(hw.sirenActive ? 0xff2233 : 0x2a0808)
      sirenDomeMat.opacity = hw.sirenActive ? (blinkSlow ? 0.85 : 0.25) : 0.0

      // Beacon color & opacity
      if (hw.sirenActive || hw.level === 'Critical') {
        hwBeaconMat.color.setHex(0xff2233)
        hwBeaconMat.opacity = 0.55 + 0.3 * Math.sin(timeAccum * 8)
      } else if (hw.level === 'Warning') {
        hwBeaconMat.color.setHex(0xff8822)
        hwBeaconMat.opacity = 0.5
      } else if (hw.level === 'Watch') {
        hwBeaconMat.color.setHex(0xf2a93b)
        hwBeaconMat.opacity = 0.45
      } else {
        hwBeaconMat.color.setHex(0xc4f236)
        hwBeaconMat.opacity = 0.38
      }
    },
    dispose: () => {
      scene.remove(group)
      mastGeo.dispose()
      boxGeo.dispose()
      solarGeo.dispose()
      ledGeo.dispose()
      beaconGeo.dispose()
      hitGeo.dispose()
      mastMat.dispose()
      boxMat.dispose()
      solarMat.dispose()
      hitMat.dispose()
      hwPadGeo.dispose()
      hwPadMat.dispose()
      hwMastGeo.dispose()
      hwMastMat.dispose()
      hwBoxGeo.dispose()
      hwBoxMat.dispose()
      rainPlateGeo.dispose()
      rainPlateMat.dispose()
      hwLedGeo.dispose()
      sirenDomeGeo.dispose()
      hwBeaconGeo.dispose()
      soilTubeGeo.dispose()
      soilFillGeo.dispose()
      soilDiscGeo.dispose()
      crackHalfGeo.dispose()
    },
  }
}
