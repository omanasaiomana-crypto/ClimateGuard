import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Cpu, Layers, Radio, Eye, Sparkles } from 'lucide-react'
import type { LoraRadioConfig, LoraSensorPayload, LoraLinkMetrics } from '@/lib/loraRadioEngine'

export interface PcbComponentInfo {
  id: string
  name: string
  partNumber: string
  bus: string
  pins: string
  description: string
}

export const PCB_COMPONENTS: Record<string, PcbComponentInfo> = {
  esp32: {
    id: 'esp32',
    name: 'ESP32-WROOM-32 MCU',
    partNumber: 'Espressif ESP-WROOM-32 (30-Pin DevKit)',
    bus: 'SPI (VSPI) + I2C + 12-bit ADC1',
    pins: 'GPIO 34/35/32/33 (ADC), 21/22 (I2C), 5/18/19/23 (SPI)',
    description:
      'Dual-core 240 MHz microcontroller sampling all geotechnical sensors every 1s, formatting binary 22-byte frames, and driving the SX1278 LoRa transceiver over SPI—completely bypassing Wi-Fi/Cellular when offline.',
  },
  lora: {
    id: 'lora',
    name: 'SX1278 / RFM95W LoRa Transceiver',
    partNumber: 'Semtech SX1278 CSS Sub-GHz Module',
    bus: 'SPI (NSS=GPIO5, SCK=18, MISO=19, MOSI=23, DIO0=2)',
    pins: '3.3V Regulated · +20 dBm PA · 50 Ω SMA Edge Feed',
    description:
      'Chirp Spread Spectrum (CSS) sub-GHz radio operating at -137 dBm sensitivity. Transmits slope telemetry kilometers across mountain valleys to the Hill-Station Relay even during total cellular & internet blackouts.',
  },
  antenna: {
    id: 'antenna',
    name: '50 Ω SMA Omni LoRa Antenna',
    partNumber: '3.0 dBi Quarter-Wave Helical Dipole + Gold SMA',
    bus: 'RF Coaxial Feedline (433 / 868 / 915 MHz)',
    pins: 'SMA-F Edge Mount · 50 Ω Microstrip Trace',
    description:
      'Impedance-matched 50 Ω helical whip antenna radiating LoRa chirp packets toward the Hill-Station Relay mast.',
  },
  oled: {
    id: 'oled',
    name: 'SSD1306 0.96" I2C OLED',
    partNumber: '128×64 Monochrome OLED (0x3C)',
    bus: 'I2C (SDA=GPIO21, SCL=GPIO22)',
    pins: 'VCC 3.3V, GND, SCL, SDA',
    description:
      'Live local diagnostics display showing soil %, rain %, tilt, LoRa packet sequence, and RSSI/SNR link quality directly on the board.',
  },
  soil: {
    id: 'soil',
    name: 'Capacitive Soil Moisture Probe v1.2',
    partNumber: 'TLC555 Corrosion-Resistant Capacitive Sensor',
    bus: 'Analog ADC1_CH6 (GPIO 34)',
    pins: 'AOUT → RC Filter → GPIO 34 (12-bit)',
    description:
      'Measures dielectric permittivity of surrounding soil without resistive electrode corrosion. Triggers Watch above 50% and Risk Heatmap saturation.',
  },
  rain: {
    id: 'rain',
    name: 'Raindrop Detection Plate + LM393',
    partNumber: 'Nickel-Plated Interdigitated Rain Grid',
    bus: 'Analog ADC1_CH7 (GPIO 35)',
    pins: 'AO → 3.3V Divider → GPIO 35',
    description:
      'Detects surface water droplets across interleaved conductive traces, driving localized storm-cloud & rain events over the node.',
  },
  mpu: {
    id: 'mpu',
    name: 'MPU-6050 6-DOF IMU',
    partNumber: 'InvenSense MPU-6050 MEMS Accelerometer/Gyro',
    bus: 'I2C (0x68 · SDA=GPIO21, SCL=GPIO22)',
    pins: 'VCC 3.3V, GND, SCL, SDA, INT',
    description:
      'Computes pitch and roll slope inclination in degrees. A >0.5° delta within 60 seconds escalates node status to Warning.',
  },
  crack: {
    id: 'crack',
    name: 'Linear Tension Crack Gauge',
    partNumber: '60 mm Precision Slide Potentiometer',
    bus: 'Analog ADC1_CH4 (GPIO 32)',
    pins: 'Wiper → GPIO 32 (0–60 mm travel)',
    description:
      'Measures millimeter-scale ground fissure dilation across an active landslide scarp.',
  },
  vib: {
    id: 'vib',
    name: 'SW-420 Vibration + DHT22 + Buzzer',
    partNumber: 'SW-420 Spring Sensor · DHT22 · Active Piezo',
    bus: 'GPIO 26 (IRQ), GPIO 4 (1-Wire), GPIO 18 (PWM/Buzzer)',
    pins: 'Hardware Interrupt + Status LEDs (GPIO 25/14/13)',
    description:
      'Detects seismic/rockfall bursts (≥5 pulses/s → Critical), ambient temp/humidity, and human-gated emergency siren actuation.',
  },
  power: {
    id: 'power',
    name: 'LiFePO4 18650 + Solar MPPT Power Stage',
    partNumber: 'TP4056 + AMS1117-3.3 LDO + Screw Terminal',
    bus: '3.3V Low-Noise Analog & RF Power Rails',
    pins: 'Solar 5–6V In · 18650 3.7V Cell · 3.3V @ 800mA',
    description:
      'Autonomous off-grid solar + battery power stage enabling multi-week offline field operation with zero grid electricity.',
  },
}

export interface LoRaPcbBoard3DProps {
  sensorPayload: LoraSensorPayload
  radioConfig: LoraRadioConfig
  linkMetrics: LoraLinkMetrics
  txPulseTrigger: number
  lastPacketSeq: number
  onSelectComponent?: (comp: PcbComponentInfo | null) => void
  className?: string
}

function createPcbSilkscreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 768
  const ctx = canvas.getContext('2d')!

  // Matte emerald-black FR-4 solder mask
  ctx.fillStyle = '#0c2117'
  ctx.fillRect(0, 0, 1024, 768)

  // Subtle fiberglass weave & copper ground-pour stipple
  ctx.strokeStyle = 'rgba(26, 74, 48, 0.35)'
  ctx.lineWidth = 1
  for (let i = 0; i < 1024; i += 16) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 768)
    ctx.stroke()
  }
  for (let j = 0; j < 768; j += 16) {
    ctx.beginPath()
    ctx.moveTo(0, j)
    ctx.lineTo(1024, j)
    ctx.stroke()
  }

  // Gold perimeter keep-out border
  ctx.strokeStyle = '#d4af37'
  ctx.lineWidth = 3
  ctx.strokeRect(18, 18, 988, 732)

  // Copper PCB Traces (SPI, I2C, ADC, RF 50-ohm, Power)
  const drawTrace = (pts: [number, number][], color: string, width = 4) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
    ctx.stroke()
  }

  // Power rails (copper-red)
  drawTrace([[130, 610], [260, 610], [320, 520], [450, 520]], '#b45309', 6)
  drawTrace([[130, 635], [290, 635], [340, 545], [450, 545]], '#d97706', 5)

  // SPI Bus (ESP32 -> SX1278 LoRa) - 4 parallel impedance-matched tracks
  for (let k = 0; k < 4; k++) {
    const y = 300 + k * 14
    drawTrace([[510, y], [610, y], [645, y - 35], [715, y - 35]], '#22d3ee', 3)
  }

  // 50-ohm RF Microstrip (SX1278 -> SMA Antenna)
  drawTrace([[875, 275], [965, 275]], '#fbbf24', 8)

  // I2C Bus (ESP32 -> OLED & MPU-6050)
  drawTrace([[460, 220], [460, 150], [380, 150]], '#a3e635', 3)
  drawTrace([[475, 220], [475, 165], [380, 165]], '#a3e635', 3)
  drawTrace([[510, 440], [610, 440], [660, 490]], '#a3e635', 3)
  drawTrace([[510, 455], [600, 455], [650, 505]], '#a3e635', 3)

  // ADC sensor traces (Soil, Rain, Crack)
  drawTrace([[360, 310], [240, 310], [180, 250]], '#38bdf8', 3)
  drawTrace([[360, 345], [220, 345], [180, 390]], '#60a5fa', 3)
  drawTrace([[360, 430], [260, 430], [230, 520]], '#fb923c', 3)

  // White crisp silkscreen component boxes & labels
  ctx.strokeStyle = 'rgba(235, 245, 240, 0.85)'
  ctx.fillStyle = 'rgba(235, 245, 240, 0.92)'
  ctx.lineWidth = 2
  ctx.font = 'bold 16px monospace'

  const labels: [string, number, number][] = [
    ['CLIMATEGUARD LORA NODE REV 2.4 · OFFLINE RF CARRIER', 40, 50],
    ['U1: ESP32-WROOM-32', 370, 225],
    ['U2: SX1278 LORA 433/868MHz', 685, 175],
    ['50Ω RF', 895, 258],
    ['J1: SMA', 925, 315],
    ['U3: OLED 0.96" I2C', 210, 95],
    ['J2: SOIL ADC34', 65, 165],
    ['J3: RAIN ADC35', 65, 340],
    ['U4: MPU-6050', 640, 460],
    ['RV1: CRACK 60mm', 280, 680],
    ['U5/U6: DHT22 + SW420', 640, 620],
    ['U7: SOLAR + LiFePO4 18650', 55, 515],
  ]
  for (const [text, x, y] of labels) {
    ctx.fillText(text, x, y)
  }

  // Gold solder vias along traces
  ctx.fillStyle = '#eab308'
  const vias: [number, number][] = [
    [510, 300], [510, 314], [510, 328], [510, 342],
    [715, 265], [715, 279], [715, 293], [715, 307],
    [875, 275], [955, 275], [460, 150], [475, 165],
    [360, 310], [360, 345], [360, 430], [260, 610],
  ]
  for (const [vx, vy] of vias) {
    ctx.beginPath()
    ctx.arc(vx, vy, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#050a08'
    ctx.beginPath()
    ctx.arc(vx, vy, 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#eab308'
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 8
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createShieldLabelTexture(title: string, subtitle: string, bg = '#cbd5e1'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)'
  ctx.lineWidth = 6
  ctx.strokeRect(12, 12, 488, 232)
  ctx.fillStyle = '#1e293b'
  ctx.font = 'bold 40px monospace'
  ctx.fillText(title, 36, 115)
  ctx.fillStyle = '#475569'
  ctx.font = '24px monospace'
  ctx.fillText(subtitle, 36, 168)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function drawOledScreen(
  ctx: CanvasRenderingContext2D,
  payload: LoraSensorPayload,
  cfg: LoraRadioConfig,
  metrics: LoraLinkMetrics,
  seq: number
) {
  ctx.fillStyle = '#030b14'
  ctx.fillRect(0, 0, 256, 128)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 14px monospace'
  ctx.fillText(`LORA ${cfg.bandMhz}MHz SF${cfg.sf} · PKT #${seq}`, 8, 20)
  ctx.fillStyle = cfg.networkBlackout ? '#f59e0b' : '#a3e635'
  ctx.font = 'bold 13px monospace'
  ctx.fillText(cfg.networkBlackout ? 'CELL/NET: OFFLINE -> LORA OK' : 'RF LINK: HILL RELAY ACTIVE', 8, 40)

  ctx.fillStyle = '#e2e8f0'
  ctx.font = '14px monospace'
  ctx.fillText(`SOIL:${payload.soilPct.toFixed(0)}%  RAIN:${payload.rainPct.toFixed(0)}%`, 8, 64)
  ctx.fillText(`CRACK:${payload.crackMm.toFixed(1)}mm TILT:${payload.tiltDeg.toFixed(1)}°`, 8, 84)
  ctx.fillStyle = metrics.linkMarginDb > 6 ? '#a3e635' : '#ef4444'
  ctx.fillText(`RSSI:${metrics.rssiDbm}dBm SNR:${metrics.snrDb}dB`, 8, 108)
}

export const LoRaPcbBoard3D: React.FC<LoRaPcbBoard3DProps> = ({
  sensorPayload,
  radioConfig,
  linkMetrics,
  txPulseTrigger,
  lastPacketSeq,
  onSelectComponent,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null)
  const [exploded, setExploded] = useState(false)
  const [autoSpin, setAutoSpin] = useState(false)
  const [selectedId, setSelectedId] = useState<string>('lora')
  const [hoveredName, setHoveredName] = useState<string | null>(null)
  const [fps, setFps] = useState(60)

  const stateRef = useRef({
    sensorPayload,
    radioConfig,
    linkMetrics,
    txPulseTrigger,
    lastPacketSeq,
    exploded,
    autoSpin,
    selectedId,
    onSelectComponent,
  })
  stateRef.current = {
    sensorPayload,
    radioConfig,
    linkMetrics,
    txPulseTrigger,
    lastPacketSeq,
    exploded,
    autoSpin,
    selectedId,
    onSelectComponent,
  }

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const width = container.clientWidth || 640
    const height = container.clientHeight || 480

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#091118')
    scene.fog = new THREE.FogExp2('#091118', 0.015)

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 150)
    camera.position.set(11.5, 11.0, 14.5)

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.minDistance = 5
    controls.maxDistance = 32
    controls.maxPolarAngle = Math.PI * 0.48
    controls.target.set(0, 0.8, 0)

    // Studio PBR Lighting (Key + Rim + Fill + Hemisphere)
    scene.add(new THREE.HemisphereLight(0xa5d8ff, 0x0f172a, 0.65))
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.1)
    keyLight.position.set(10, 18, 12)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(2048, 2048)
    keyLight.shadow.camera.near = 1
    keyLight.shadow.camera.far = 45
    const d = 12
    keyLight.shadow.camera.left = -d
    keyLight.shadow.camera.right = d
    keyLight.shadow.camera.top = d
    keyLight.shadow.camera.bottom = -d
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0)
    rimLight.position.set(-12, 8, -10)
    scene.add(rimLight)

    // Workbench surface
    const benchGeo = new THREE.PlaneGeometry(60, 60)
    benchGeo.rotateX(-Math.PI * 0.5)
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x0b131b, roughness: 0.85, metalness: 0.1 })
    const bench = new THREE.Mesh(benchGeo, benchMat)
    bench.position.y = -0.65
    bench.receiveShadow = true
    scene.add(bench)

    const gridHelper = new THREE.GridHelper(32, 32, 0x1e3a4c, 0x102230)
    gridHelper.position.y = -0.64
    scene.add(gridHelper)

    const boardGroup = new THREE.Group()
    scene.add(boardGroup)

    const interactiveMeshes: THREE.Object3D[] = []
    const explodableParts: { obj: THREE.Object3D; baseY: number; explodeOffset: number }[] = []
    const registerPart = (obj: THREE.Object3D, compId: string, explodeOffset = 1.6) => {
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true
          child.receiveShadow = true
          child.userData = { compId }
          interactiveMeshes.push(child)
        }
      })
      explodableParts.push({ obj, baseY: obj.position.y, explodeOffset })
    }

    // 1. Main Carrier FR-4 PCB (13 x 0.24 x 9.6 units)
    const pcbTex = createPcbSilkscreenTexture()
    const pcbTopMat = new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.42, metalness: 0.18 })
    const pcbEdgeMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.5, metalness: 0.1 })
    const pcbGeo = new THREE.BoxGeometry(13.0, 0.24, 9.6)
    const pcbMesh = new THREE.Mesh(pcbGeo, [
      pcbEdgeMat, pcbEdgeMat, pcbTopMat, pcbEdgeMat, pcbEdgeMat, pcbEdgeMat,
    ])
    pcbMesh.castShadow = true
    pcbMesh.receiveShadow = true
    boardGroup.add(pcbMesh)

    // Brass M3 Corner Standoffs + Screws
    const standoffGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.65, 6)
    const screwGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12)
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.25 })
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 })
    for (const [sx, sz] of [[-5.9, -4.2], [5.9, -4.2], [-5.9, 4.2], [5.9, 4.2]] as [number, number][]) {
      const st = new THREE.Mesh(standoffGeo, brassMat)
      st.position.set(sx, -0.32, sz)
      st.castShadow = true
      boardGroup.add(st)
      const sc = new THREE.Mesh(screwGeo, steelMat)
      sc.position.set(sx, 0.16, sz)
      boardGroup.add(sc)
    }

    // 2. ESP32-WROOM-32 DevKit Module
    const espGroup = new THREE.Group()
    espGroup.position.set(-0.6, 0.12, -0.2)
    boardGroup.add(espGroup)

    const espCarrier = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.14, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.15 })
    )
    espCarrier.position.y = 0.35
    espGroup.add(espCarrier)

    // Gold 2x15 header pins
    const pinGeo = new THREE.BoxGeometry(0.08, 0.35, 0.08)
    for (let i = 0; i < 15; i++) {
      const px = -1.55 + i * 0.22
      const pTop = new THREE.Mesh(pinGeo, brassMat)
      pTop.position.set(px, 0.18, -0.9)
      const pBot = new THREE.Mesh(pinGeo, brassMat)
      pBot.position.set(px, 0.18, 0.9)
      espGroup.add(pTop, pBot)
    }

    // Brushed Nickel RF Shield Can
    const espCanTex = createShieldLabelTexture('ESP-WROOM-32', '240MHz WiFi/BT/SPI', '#d8dee6')
    const espCan = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.26, 1.45),
      new THREE.MeshStandardMaterial({ map: espCanTex, metalness: 0.85, roughness: 0.22 })
    )
    espCan.position.set(0.35, 0.55, 0)
    espGroup.add(espCan)

    // USB-C port & CP2102 chip
    const usbPort = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.65),
      steelMat
    )
    usbPort.position.set(-1.62, 0.52, 0)
    espGroup.add(usbPort)
    const cp2102 = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.08, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 })
    )
    cp2102.position.set(-0.95, 0.45, 0)
    espGroup.add(cp2102)
    registerPart(espGroup, 'esp32', 2.0)

    // 3. SX1278 LoRa Transceiver Module + Crystal + SMA + Antenna
    const loraGroup = new THREE.Group()
    loraGroup.position.set(3.2, 0.12, -1.5)
    boardGroup.add(loraGroup)

    const loraPcb = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.12, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x0f2942, roughness: 0.4, metalness: 0.2 })
    )
    loraPcb.position.y = 0.25
    loraGroup.add(loraPcb)

    const loraCanTex = createShieldLabelTexture('SX1278 LoRa', '433/868MHz +20dBm', '#e2e8f0')
    const loraCan = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.26, 1.25),
      new THREE.MeshStandardMaterial({ map: loraCanTex, metalness: 0.88, roughness: 0.18 })
    )
    loraCan.position.set(-0.2, 0.44, 0)
    loraGroup.add(loraCan)

    // 32 MHz Crystal Oscillator
    const xtal = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.1, 0.22),
      steelMat
    )
    xtal.position.set(0.68, 0.36, -0.35)
    loraGroup.add(xtal)

    // Castellated Gold Pads
    for (let k = 0; k < 7; k++) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.1), brassMat)
      pad.position.set(-1.12, 0.14, -0.66 + k * 0.22)
      loraGroup.add(pad)
    }
    registerPart(loraGroup, 'lora', 2.4)

    // Gold SMA Edge Connector + Helical Whip Antenna
    const antGroup = new THREE.Group()
    antGroup.position.set(6.05, 0.25, -1.5)
    boardGroup.add(antGroup)

    const smaBody = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.45), brassMat)
    const smaBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 16), brassMat)
    smaBarrel.rotation.z = Math.PI * 0.5
    smaBarrel.position.set(0.45, 0, 0)
    antGroup.add(smaBody, smaBarrel)

    // Articulated vertical LoRa antenna whip
    const antKnuckle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.22, 0.7, 14),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.55 })
    )
    antKnuckle.position.set(0.85, 0.25, 0)
    const antMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.17, 4.4, 16),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45, metalness: 0.1 })
    )
    antMast.position.set(0.85, 2.7, 0)
    const antTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.4 })
    )
    antTip.position.set(0.85, 4.92, 0)
    antGroup.add(antKnuckle, antMast, antTip)

    // Animated RF pulse ring around antenna tip
    const rfRingGeo = new THREE.TorusGeometry(0.6, 0.04, 12, 32)
    rfRingGeo.rotateX(Math.PI * 0.5)
    const rfRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 })
    const rfRing = new THREE.Mesh(rfRingGeo, rfRingMat)
    rfRing.position.set(0.85, 4.8, 0)
    antGroup.add(rfRing)
    registerPart(antGroup, 'antenna', 2.6)

    // 4. SSD1306 0.96" OLED Display (Dynamic Live CanvasTexture)
    const oledGroup = new THREE.Group()
    oledGroup.position.set(-2.2, 0.12, -3.1)
    boardGroup.add(oledGroup)

    const oledPcb = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.12, 1.75),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 })
    )
    oledPcb.position.y = 0.22
    oledGroup.add(oledPcb)

    const oledCanvas = document.createElement('canvas')
    oledCanvas.width = 256
    oledCanvas.height = 128
    const oledCtx = oledCanvas.getContext('2d')!
    drawOledScreen(oledCtx, sensorPayload, radioConfig, linkMetrics, lastPacketSeq)
    const oledTex = new THREE.CanvasTexture(oledCanvas)
    oledTex.colorSpace = THREE.SRGBColorSpace

    const oledGlass = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.08, 1.15),
      new THREE.MeshPhysicalMaterial({
        map: oledTex,
        emissiveMap: oledTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.85,
        roughness: 0.12,
        clearcoat: 1.0,
      })
    )
    oledGlass.position.set(0, 0.31, 0.05)
    oledGroup.add(oledGlass)
    registerPart(oledGroup, 'oled', 1.8)

    // 5. MPU-6050 6-DOF IMU Breakout
    const mpuGroup = new THREE.Group()
    mpuGroup.position.set(2.3, 0.12, 1.35)
    boardGroup.add(mpuGroup)
    const mpuPcb = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.1, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.45 })
    )
    mpuPcb.position.y = 0.16
    const mpuChip = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.08, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
    )
    mpuChip.position.y = 0.24
    mpuGroup.add(mpuPcb, mpuChip)
    registerPart(mpuGroup, 'mpu', 1.7)

    // 6. Capacitive Soil Moisture Probe (plugged into J2 + protruding sensor blade)
    const soilGroup = new THREE.Group()
    soilGroup.position.set(-4.9, 0.12, -2.5)
    boardGroup.add(soilGroup)
    const soilHeader = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.3, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    )
    soilHeader.position.y = 0.15
    const soilBlade = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.09, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    )
    soilBlade.position.set(-2.0, 0.15, 0)
    const soilCopperBar = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.11, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 })
    )
    soilCopperBar.position.set(-2.3, 0.15, 0)
    soilGroup.add(soilHeader, soilBlade, soilCopperBar)
    registerPart(soilGroup, 'soil', 1.4)

    // 7. Raindrop Plate Module (interdigitated traces + moisture droplets)
    const rainGroup = new THREE.Group()
    rainGroup.position.set(-4.9, 0.12, 0.25)
    boardGroup.add(rainGroup)
    const rainPlate = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.1, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 })
    )
    rainPlate.position.set(-1.3, 0.16, 0)
    rainGroup.add(rainPlate)

    // Nickel-plated sensing grid bars
    const gridBarMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 })
    for (let g = 0; g < 7; g++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.03, 0.08), gridBarMat)
      bar.position.set(-1.3, 0.22, -0.6 + g * 0.2)
      rainGroup.add(bar)
    }

    // Glistening water drops on plate (visible proportionally to rainPct!)
    const drops: THREE.Mesh[] = []
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.05,
      transmission: 0.65,
      transparent: true,
      opacity: 0.85,
    })
    for (let dIdx = 0; dIdx < 6; dIdx++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), dropMat)
      drop.scale.set(1.2, 0.5, 1.2)
      drop.position.set(-2.0 + (dIdx % 3) * 0.7, 0.26, dIdx < 3 ? -0.35 : 0.35)
      drop.visible = false
      rainGroup.add(drop)
      drops.push(drop)
    }
    registerPart(rainGroup, 'rain', 1.5)

    // 8. Linear Slide Potentiometer (Tension Crack Gauge with animated moving wiper)
    const crackGroup = new THREE.Group()
    crackGroup.position.set(-0.6, 0.12, 3.2)
    boardGroup.add(crackGroup)
    const crackBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.38, 0.75), steelMat)
    crackBody.position.y = 0.2
    const crackSlot = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.06, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x09090b })
    )
    crackSlot.position.y = 0.4
    const crackKnob = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.55, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
    )
    crackKnob.position.set(-1.5, 0.58, 0)
    crackGroup.add(crackBody, crackSlot, crackKnob)
    registerPart(crackGroup, 'crack', 1.5)

    // 9. SW-420 Vibration + DHT22 + Buzzer + LEDs
    const auxGroup = new THREE.Group()
    auxGroup.position.set(3.1, 0.12, 3.0)
    boardGroup.add(auxGroup)

    // DHT22 White Louver Housing
    const dhtHousing = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.85, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 })
    )
    dhtHousing.position.set(-0.8, 0.45, 0)
    auxGroup.add(dhtHousing)

    // SW-420 Module + Brass vibration cylinder
    const swPcb = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.1, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 })
    )
    swPcb.position.set(0.65, 0.12, 0.1)
    const swCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.55, 12), brassMat)
    swCyl.rotation.z = Math.PI * 0.5
    swCyl.position.set(0.65, 0.26, 0.1)
    auxGroup.add(swPcb, swCyl)

    // Active Piezo Buzzer
    const buzzer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.45, 20),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.4 })
    )
    buzzer.position.set(1.9, 0.24, -0.3)
    auxGroup.add(buzzer)

    // Status LEDs (PWR green, TX cyan, ALERT red)
    const txLedMat = new THREE.MeshBasicMaterial({ color: 0x164e63 })
    const alertLedMat = new THREE.MeshBasicMaterial({ color: 0x450a0a })
    const pwrLed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshBasicMaterial({ color: 0x22c55e }))
    pwrLed.position.set(1.5, 0.2, 0.65)
    const txLed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), txLedMat)
    txLed.position.set(1.85, 0.2, 0.65)
    const alertLed = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), alertLedMat)
    alertLed.position.set(2.2, 0.2, 0.65)
    auxGroup.add(pwrLed, txLed, alertLed)
    registerPart(auxGroup, 'vib', 1.6)

    // 10. Solar MPPT + LiFePO4 18650 Power Stage
    const pwrGroup = new THREE.Group()
    pwrGroup.position.set(-4.5, 0.12, 3.0)
    boardGroup.add(pwrGroup)
    const holder = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.4, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 })
    )
    holder.position.y = 0.2
    const cell18650 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 2.35, 20),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.3 })
    )
    cell18650.rotation.z = Math.PI * 0.5
    cell18650.position.y = 0.45
    const terminalBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.45, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 })
    )
    terminalBlock.position.set(1.65, 0.22, 0.1)
    pwrGroup.add(holder, cell18650, terminalBlock)
    registerPart(pwrGroup, 'power', 1.5)

    // 11. Animated SPI Signal Packet Sphere (ESP32 -> SX1278)
    const spiPulseMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.0 })
    const spiPulse = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), spiPulseMat)
    spiPulse.position.set(0.8, 0.24, -0.5)
    boardGroup.add(spiPulse)

    // Raycasting for component click & hover
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2(-99, -99)

    const onMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect()
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    }
    const onClick = () => {
      raycaster.setFromCamera(mouse, camera)
      const hits = raycaster.intersectObjects(interactiveMeshes, false)
      if (hits.length > 0 && hits[0]) {
        const compId = hits[0].object.userData?.compId as string | undefined
        if (compId && PCB_COMPONENTS[compId]) {
          setSelectedId(compId)
          stateRef.current.onSelectComponent?.(PCB_COMPONENTS[compId] ?? null)
        }
      }
    }
    container.addEventListener('mousemove', onMove)
    container.addEventListener('click', onClick)

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth
      const h = container.clientHeight
      if (w <= 0 || h <= 0) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    })
    resizeObserver.observe(container)

    let lastTxSeen = -1
    let txAnimProgress = 1.0
    let lastOledUpdate = 0
    let lastTime = performance.now()
    let frameCount = 0
    let fpsTimer = lastTime
    let animId = 0

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate)
      const dt = Math.min((now - lastTime) / 1000, 0.1)
      lastTime = now

      frameCount++
      if (now - fpsTimer >= 1000) {
        setFps(Math.round((frameCount * 1000) / (now - fpsTimer)))
        frameCount = 0
        fpsTimer = now
      }

      const st = stateRef.current
      if (st.autoSpin) {
        boardGroup.rotation.y += dt * 0.35
      }
      controls.update()

      // Smooth Exploded View
      for (const p of explodableParts) {
        const targetY = p.baseY + (st.exploded ? p.explodeOffset : 0)
        p.obj.position.y = THREE.MathUtils.lerp(p.obj.position.y, targetY, 0.12)
      }

      // Sync Crack Slider position to crackMm (0..60mm)
      const crackNorm = Math.min(1, Math.max(0, st.sensorPayload.crackMm / 60))
      crackKnob.position.x = THREE.MathUtils.lerp(crackKnob.position.x, -1.55 + crackNorm * 3.1, 0.2)

      // Sync Rain droplets visibility
      const dropCount = Math.round((st.sensorPayload.rainPct / 100) * drops.length)
      drops.forEach((dr, i) => {
        dr.visible = i < dropCount
      })

      // Sync Soil Moisture bar color
      const soilMat = soilCopperBar.material as THREE.MeshStandardMaterial
      soilMat.emissiveIntensity = 0.2 + (st.sensorPayload.soilPct / 100) * 1.4

      // Trigger SPI + LoRa TX RF Ring Burst on new packet
      if (st.txPulseTrigger !== lastTxSeen) {
        lastTxSeen = st.txPulseTrigger
        txAnimProgress = 0.0
      }

      if (txAnimProgress < 1.0) {
        txAnimProgress = Math.min(1.0, txAnimProgress + dt * 1.6)
        // Phase 1: SPI pulse from ESP32 to SX1278
        if (txAnimProgress < 0.45) {
          const p = txAnimProgress / 0.45
          spiPulse.position.set(THREE.MathUtils.lerp(0.6, 2.5, p), 0.28, THREE.MathUtils.lerp(-0.3, -1.5, p))
          spiPulseMat.opacity = 1.0
          txLedMat.color.setHex(0x22d3ee)
          rfRingMat.opacity = 0.0
        } else {
          // Phase 2: RF wave ring rising from SMA antenna tip
          const p = (txAnimProgress - 0.45) / 0.55
          spiPulseMat.opacity = 0.0
          txLedMat.color.setHex(0x38bdf8)
          rfRingMat.opacity = (1.0 - p) * 0.95
          const s = 0.6 + p * 3.6
          rfRing.scale.set(s, s, s)
          rfRing.position.y = 4.8 + p * 2.4
        }
      } else {
        spiPulseMat.opacity = 0.0
        rfRingMat.opacity = 0.0
        txLedMat.color.setHex(0x164e63)
      }

      // Siren / Alert Red LED strobe
      if (st.sensorPayload.sirenActive) {
        alertLedMat.color.setHex(Math.sin(now * 0.015) > 0 ? 0xff2233 : 0x450a0a)
      } else {
        alertLedMat.color.setHex(0x450a0a)
      }

      // Refresh OLED CanvasTexture at ~4 Hz
      if (now - lastOledUpdate > 250) {
        lastOledUpdate = now
        drawOledScreen(oledCtx, st.sensorPayload, st.radioConfig, st.linkMetrics, st.lastPacketSeq)
        oledTex.needsUpdate = true
      }

      // Hover detection
      raycaster.setFromCamera(mouse, camera)
      const hits = raycaster.intersectObjects(interactiveMeshes, false)
      if (hits.length > 0 && hits[0]) {
        const cid = hits[0].object.userData?.compId as string | undefined
        setHoveredName(cid && PCB_COMPONENTS[cid] ? PCB_COMPONENTS[cid]!.name : null)
        container.style.cursor = 'pointer'
      } else {
        setHoveredName(null)
        container.style.cursor = 'grab'
      }

      renderer.render(scene, camera)
    }

    animId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(animId)
      resizeObserver.disconnect()
      container.removeEventListener('mousemove', onMove)
      container.removeEventListener('click', onClick)
      pcbTex.dispose()
      espCanTex.dispose()
      loraCanTex.dispose()
      oledTex.dispose()
      renderer.dispose()
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement)
      }
    }
  }, [])

  const activeInfo = PCB_COMPONENTS[selectedId] ?? PCB_COMPONENTS['lora']!

  return (
    <div className={`relative w-full h-full min-h-[480px] bg-[#091118] rounded-[2px] border border-line overflow-hidden select-none ${className}`}>
      <div ref={mountRef} className="w-full h-full min-h-[480px]" />

      {/* Top-Left PCB HUD */}
      <div className="absolute top-3 left-3 z-10 pointer-events-none space-y-1.5">
        <div className="bg-bg-1/90 backdrop-blur-md border border-line px-2.5 py-1.5 rounded-[2px] flex items-center gap-2 font-mono text-[11px]">
          <Cpu className="w-3.5 h-3.5 text-lime" />
          <span className="font-bold text-ink">3D HARDWARE BOARD · REV 2.4</span>
          <span className="text-line-strong">|</span>
          <span className="text-cyan-300 font-bold">SX1278 LoRa + ALL CIRCUITS</span>
        </div>
        <div className="bg-bg-1/80 backdrop-blur-md border border-line/60 px-2.5 py-1 rounded-[2px] font-mono text-[10px] text-ink-3 flex items-center gap-3">
          <span>OFFLINE RF MODE: {radioConfig.bandMhz} MHz</span>
          <span>SF{radioConfig.sf} · BW {radioConfig.bwKhz}kHz</span>
          <span className="text-lime">{fps} FPS</span>
        </div>
      </div>

      {/* Top-Right Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setExploded(!exploded)}
          className={`px-2.5 py-1 rounded-[2px] border font-mono text-[10px] uppercase flex items-center gap-1 transition-colors ${
            exploded ? 'bg-amber text-black border-amber font-bold' : 'bg-bg-1/90 text-ink-2 border-line hover:text-ink'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>{exploded ? 'ASSEMBLE PCB' : 'EXPLODE VIEW'}</span>
        </button>
        <button
          type="button"
          onClick={() => setAutoSpin(!autoSpin)}
          className={`px-2.5 py-1 rounded-[2px] border font-mono text-[10px] uppercase flex items-center gap-1 transition-colors ${
            autoSpin ? 'bg-lime text-lime-ink border-lime font-bold' : 'bg-bg-1/90 text-ink-2 border-line hover:text-ink'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span>{autoSpin ? 'ORBITING' : 'AUTO-SPIN'}</span>
        </button>
      </div>

      {/* Hover Tooltip */}
      {hoveredName && (
        <div className="absolute top-14 right-3 z-10 pointer-events-none bg-bg-1/95 border border-cyan-400/60 px-2.5 py-1 rounded-[2px] font-mono text-[10px] text-cyan-300 flex items-center gap-1.5">
          <Eye className="w-3 h-3" />
          <span>CLICK TO INSPECT: {hoveredName}</span>
        </div>
      )}

      {/* Bottom Selected Circuit Inspector Overlay */}
      <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-md z-10 bg-bg-1/92 backdrop-blur-md border border-line p-3 rounded-[2px] font-mono text-[10.5px] space-y-1.5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-line pb-1">
          <span className="text-lime font-bold flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-cyan-400" />
            {activeInfo.name}
          </span>
          <span className="text-[9.5px] text-amber">{activeInfo.partNumber}</span>
        </div>
        <div className="text-[10px] text-cyan-300">BUS: {activeInfo.bus}</div>
        <div className="text-[10px] text-ink-3">PINS: {activeInfo.pins}</div>
        <p className="font-sans text-[11px] text-ink-2 leading-snug">{activeInfo.description}</p>
      </div>
    </div>
  )
}

export default LoRaPcbBoard3D
