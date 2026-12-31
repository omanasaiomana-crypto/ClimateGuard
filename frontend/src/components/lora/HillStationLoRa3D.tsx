import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Camera, Mountain, Radio, WifiOff } from 'lucide-react'
import type { LoraRadioConfig, LoraSensorPayload, LoraLinkMetrics } from '@/lib/loraRadioEngine'

export interface HillStationLoRa3DProps {
  radioConfig: LoraRadioConfig
  sensorPayload: LoraSensorPayload
  linkMetrics: LoraLinkMetrics
  txPulseTrigger: number
  className?: string
}

function getHillElevation(x: number, z: number): number {
  // Dramatic hill-station summit peak near (-12, -10)
  const dxPeak = x + 12
  const dzPeak = z + 10
  const peakDist = Math.sqrt(dxPeak * dxPeak + dzPeak * dzPeak)
  const summit = Math.exp(-(peakDist * peakDist) / (2 * 38 * 38)) * 34.0

  // Secondary mid-slope shoulder near (-56, 34)
  const dxNode = x + 56
  const dzNode = z - 34
  const nodeShoulder = Math.exp(-(dxNode * dxNode + dzNode * dzNode) / (2 * 24 * 24)) * 16.0

  // Distant mountain backdrop ridge
  const ridge = Math.exp(-Math.pow(z + 75, 2) / (2 * 22 * 22)) * (18.0 + Math.sin(x * 0.05) * 6.0)

  // Valley floor & undulating foothills
  const foothills =
    Math.sin(x * 0.045 + 0.6) * Math.cos(z * 0.045) * 5.5 +
    Math.sin(x * 0.11 - z * 0.08) * 2.2 +
    Math.cos(x * 0.22 + z * 0.19) * 0.7

  // Flatten valley base near monitor station (58, 26)
  const dxMon = x - 58
  const dzMon = z - 26
  const monDist = Math.sqrt(dxMon * dxMon + dzMon * dzMon)
  const monFlatten = Math.min(1.0, monDist / 20.0)

  return Math.max(1.0, (summit + nodeShoulder + ridge + foothills + 4.0) * (0.25 + 0.75 * monFlatten))
}

export const HillStationLoRa3D: React.FC<HillStationLoRa3DProps> = ({
  radioConfig,
  sensorPayload,
  linkMetrics,
  txPulseTrigger,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null)
  const [preset, setPreset] = useState<'overview' | 'summit' | 'node' | 'monitor'>('overview')
  const [fps, setFps] = useState(60)

  const camRef = useRef<THREE.PerspectiveCamera | null>(null)
  const ctrlRef = useRef<OrbitControls | null>(null)

  const stateRef = useRef({
    radioConfig,
    sensorPayload,
    linkMetrics,
    txPulseTrigger,
  })
  stateRef.current = { radioConfig, sensorPayload, linkMetrics, txPulseTrigger }

  const applyPreset = (p: 'overview' | 'summit' | 'node' | 'monitor') => {
    setPreset(p)
    const cam = camRef.current
    const ctrl = ctrlRef.current
    if (!cam || !ctrl) return

    const summitY = getHillElevation(-12, -10)
    const nodeY = getHillElevation(-56, 34)
    const monY = getHillElevation(58, 26)

    switch (p) {
      case 'overview':
        cam.position.set(18, 62, 108)
        ctrl.target.set(-4, 18, 12)
        break
      case 'summit':
        cam.position.set(-12 + 18, summitY + 18, -10 + 22)
        ctrl.target.set(-12, summitY + 9, -10)
        break
      case 'node':
        cam.position.set(-56 + 16, nodeY + 12, 34 + 18)
        ctrl.target.set(-56, nodeY + 3, 34)
        break
      case 'monitor':
        cam.position.set(58 - 18, monY + 12, 26 + 20)
        ctrl.target.set(58, monY + 4, 26)
        break
    }
    ctrl.update()
  }

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const width = container.clientWidth || 640
    const height = container.clientHeight || 480

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0c1926')
    scene.fog = new THREE.FogExp2('#152638', 0.0042)

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 500)
    camera.position.set(18, 62, 108)
    camRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.maxPolarAngle = Math.PI * 0.47
    controls.minDistance = 12
    controls.maxDistance = 210
    controls.target.set(-4, 18, 12)
    controls.update()
    ctrlRef.current = controls

    // Atmospheric Daylight + Rim Lighting
    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72))
    const sun = new THREE.DirectionalLight(0xfff1db, 1.85)
    sun.position.set(70, 110, 45)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.near = 10
    sun.shadow.camera.far = 260
    sun.shadow.camera.left = -110
    sun.shadow.camera.right = 110
    sun.shadow.camera.top = 110
    sun.shadow.camera.bottom = -110
    scene.add(sun)

    // 1. Realistic Mountain Hill-Station Terrain with Vertex Colors
    const SIZE = 210
    const SEGS = 135
    const terrainGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS)
    terrainGeo.rotateX(-Math.PI * 0.5)
    const pos = terrainGeo.getAttribute('position') as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vz = pos.getZ(i)
      const vy = getHillElevation(vx, vz)
      pos.setY(i, vy)
    }
    pos.needsUpdate = true
    terrainGeo.computeVertexNormals()
    const norm = terrainGeo.getAttribute('normal') as THREE.BufferAttribute

    const cValleyForest = new THREE.Color('#143322')
    const cHighMeadow = new THREE.Color('#274c31')
    const cRockyCrag = new THREE.Color('#47525e')
    const cSummitStone = new THREE.Color('#64748b')

    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i)
      const ny = norm.getY(i)
      const slopeSteepness = 1.0 - ny
      const col = cValleyForest.clone()
      if (vy > 22) col.lerp(cHighMeadow, Math.min(1, (vy - 22) / 16))
      if (slopeSteepness > 0.16) col.lerp(cRockyCrag, Math.min(1, (slopeSteepness - 0.16) * 4.5))
      if (vy > 34) col.lerp(cSummitStone, Math.min(1, (vy - 34) / 10))
      colors[i * 3 + 0] = col.r
      colors[i * 3 + 1] = col.g
      colors[i * 3 + 2] = col.b
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
    })
    const terrain = new THREE.Mesh(terrainGeo, terrainMat)
    terrain.receiveShadow = true
    terrain.castShadow = true
    scene.add(terrain)

    // Subtle procedural pine/shola trees scattered across forested slopes
    const treeTrunkGeo = new THREE.CylinderGeometry(0.18, 0.25, 1.4, 5)
    const treeCrownGeo = new THREE.ConeGeometry(1.15, 3.2, 6)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.9 })
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x163824, roughness: 0.85 })
    const treeGroup = new THREE.Group()
    for (let t = 0; t < 160; t++) {
      const tx = ((Math.sin(t * 12.9898) * 43758.5453) % 1) * 160 - 80
      const tz = ((Math.sin(t * 78.233) * 19341.123) % 1) * 160 - 80
      // Keep clear of stations
      if (Math.hypot(tx + 12, tz + 10) < 12) continue
      if (Math.hypot(tx + 56, tz - 34) < 10) continue
      if (Math.hypot(tx - 58, tz - 26) < 12) continue
      const ty = getHillElevation(tx, tz)
      if (ty > 33) continue
      const tree = new THREE.Group()
      tree.position.set(tx, ty, tz)
      const tr = new THREE.Mesh(treeTrunkGeo, trunkMat)
      tr.position.y = 0.7
      const cr = new THREE.Mesh(treeCrownGeo, crownMat)
      cr.position.y = 2.6
      cr.castShadow = true
      tree.add(tr, cr)
      treeGroup.add(tree)
    }
    scene.add(treeGroup)

    // 2. HILL-STATION LORA RADIO RELAY TOWER (Summit Crest @ -12, -10)
    const summitPos = new THREE.Vector3(-12, getHillElevation(-12, -10), -10)
    const towerGroup = new THREE.Group()
    towerGroup.position.copy(summitPos)
    scene.add(towerGroup)

    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.28 })
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 })

    const towerPad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.2, 7.2), concreteMat)
    towerPad.position.y = 0.4
    towerPad.castShadow = true
    towerPad.receiveShadow = true
    towerGroup.add(towerPad)

    // Tapered 4-Leg Steel Lattice Mast (16 units tall)
    const TOWER_H = 16.0
    const legGeo = new THREE.CylinderGeometry(0.14, 0.2, TOWER_H, 8)
    const corners: [number, number][] = [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]
    for (const [cx, cz] of corners) {
      const leg = new THREE.Mesh(legGeo, steelMat)
      leg.position.set(cx * 0.72, 1.0 + TOWER_H * 0.5, cz * 0.72)
      leg.rotation.z = cx * 0.036
      leg.rotation.x = -cz * 0.036
      leg.castShadow = true
      towerGroup.add(leg)
    }
    // Horizontal cross-braces
    for (let lvl = 1; lvl <= 5; lvl++) {
      const y = 1.0 + lvl * 2.8
      const span = 2.4 - lvl * 0.22
      const ring = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, span), steelMat)
      ring.position.y = y
      // Hollow frame look via wireframe/thin bars
      const braceA = new THREE.Mesh(new THREE.BoxGeometry(span, 0.12, 0.12), steelMat)
      braceA.position.set(0, y, span * 0.5)
      const braceB = new THREE.Mesh(new THREE.BoxGeometry(span, 0.12, 0.12), steelMat)
      braceB.position.set(0, y, -span * 0.5)
      const braceC = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, span), steelMat)
      braceC.position.set(span * 0.5, y, 0)
      const braceD = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, span), steelMat)
      braceD.position.set(-span * 0.5, y, 0)
      towerGroup.add(braceA, braceB, braceC, braceD)
      ring.geometry.dispose()
    }

    // Weatherproof NEMA LoRa Gateway Cabinet + Solar Array on Tower Platform
    const nemaBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 2.1, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 })
    )
    nemaBox.position.set(0, 4.5, 0)
    nemaBox.castShadow = true
    towerGroup.add(nemaBox)

    const solarPanel = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.12, 2.4),
      new THREE.MeshPhysicalMaterial({ color: 0x0f294a, roughness: 0.15, metalness: 0.7, clearcoat: 1.0 })
    )
    solarPanel.position.set(2.4, 3.4, 1.4)
    solarPanel.rotation.x = 0.52
    solarPanel.rotation.y = 0.35
    solarPanel.castShadow = true
    towerGroup.add(solarPanel)

    // High-Gain Fiberglass Colinear LoRa Omni Antenna at Summit Top
    const colinearAnt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 6.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    )
    colinearAnt.position.set(0, 19.8, 0)
    colinearAnt.castShadow = true
    towerGroup.add(colinearAnt)

    const towerBeaconMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 14), towerBeaconMat)
    towerBeacon.position.set(0, 23.1, 0)
    towerGroup.add(towerBeacon)

    const towerAntennaTip = new THREE.Vector3(summitPos.x, summitPos.y + 21.5, summitPos.z)

    // 3. MID-SLOPE FIELD SENSOR + LORA BOARD NODE (-56, 34)
    const fieldPos = new THREE.Vector3(-56, getHillElevation(-56, 34), 34)
    const fieldGroup = new THREE.Group()
    fieldGroup.position.copy(fieldPos)
    scene.add(fieldGroup)

    const fieldMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 5.2, 10), steelMat)
    fieldMast.position.y = 2.6
    const fieldBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.6, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x0c2117, roughness: 0.45 })
    )
    fieldBox.position.y = 3.2
    const fieldAnt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 2.6, 10),
      new THREE.MeshStandardMaterial({ color: 0x18181b })
    )
    fieldAnt.position.y = 6.2
    const fieldBeaconMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 })
    const fieldBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), fieldBeaconMat)
    fieldBeacon.position.y = 7.6
    fieldGroup.add(fieldMast, fieldBox, fieldAnt, fieldBeacon)

    const fieldAntennaTip = new THREE.Vector3(fieldPos.x, fieldPos.y + 7.4, fieldPos.z)

    // 4. VALLEY COMMAND MONITOR BASE STATION (58, 26)
    const monPos = new THREE.Vector3(58, getHillElevation(58, 26), 26)
    const monGroup = new THREE.Group()
    monGroup.position.copy(monPos)
    scene.add(monGroup)

    const shelter = new THREE.Mesh(
      new THREE.BoxGeometry(7.0, 3.6, 5.0),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.25 })
    )
    shelter.position.y = 1.8
    shelter.castShadow = true
    shelter.receiveShadow = true
    const monMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 8.5, 10), steelMat)
    monMast.position.set(-2.2, 4.25, -1.5)
    const monDish = new THREE.Mesh(
      new THREE.ConeGeometry(1.4, 0.9, 18, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide, metalness: 0.5 })
    )
    monDish.position.set(-2.2, 7.6, -1.5)
    monDish.lookAt(towerAntennaTip.clone().sub(monPos))
    const monLedMat = new THREE.MeshBasicMaterial({ color: 0x22c55e })
    const monLed = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), monLedMat)
    monLed.position.set(-2.2, 8.7, -1.5)
    monGroup.add(shelter, monMast, monDish, monLed)

    const monAntennaTip = new THREE.Vector3(monPos.x - 2.2, monPos.y + 8.5, monPos.z - 1.5)

    // 5. DEAD CELLULAR TOWER IN VALLEY (shows offline blackout clearly)
    const cellPos = new THREE.Vector3(16, getHillElevation(16, 48), 48)
    const cellGroup = new THREE.Group()
    cellGroup.position.copy(cellPos)
    scene.add(cellGroup)
    const cellPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.4, 11.0, 10),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
    )
    cellPole.position.y = 5.5
    const cellDeadLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 })
    const cellDeadLed = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), cellDeadLedMat)
    cellDeadLed.position.y = 11.2
    cellGroup.add(cellPole, cellDeadLed)

    // 6. RF LINE-OF-SIGHT CURVES & ANIMATED PACKET PULSES + WAVEFRONT RINGS
    const curveUp = new THREE.QuadraticBezierCurve3(
      fieldAntennaTip,
      fieldAntennaTip.clone().lerp(towerAntennaTip, 0.5).add(new THREE.Vector3(0, 7.5, 0)),
      towerAntennaTip
    )
    const curveDown = new THREE.QuadraticBezierCurve3(
      towerAntennaTip,
      towerAntennaTip.clone().lerp(monAntennaTip, 0.5).add(new THREE.Vector3(0, 7.5, 0)),
      monAntennaTip
    )

    const arcMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    const arcUpLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curveUp.getPoints(48)), arcMat)
    const arcDownLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curveDown.getPoints(48)), arcMat)
    scene.add(arcUpLine, arcDownLine)

    // Traveling glowing RF LoRa Packet Spheres
    const pktUpMat = new THREE.MeshBasicMaterial({ color: 0xc4f236, transparent: true, opacity: 0.0 })
    const pktUp = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 14), pktUpMat)
    const pktDownMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 })
    const pktDown = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 14), pktDownMat)
    scene.add(pktUp, pktDown)

    // Expanding 3D RF Wavefront Rings from Hill Tower & Field Node
    const ringGeo = new THREE.TorusGeometry(1.5, 0.14, 10, 42)
    ringGeo.rotateX(Math.PI * 0.5)
    const nodeRingMat = new THREE.MeshBasicMaterial({ color: 0xc4f236, transparent: true, opacity: 0.0 })
    const nodeRing = new THREE.Mesh(ringGeo, nodeRingMat)
    nodeRing.position.copy(fieldAntennaTip)
    const towerRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 })
    const towerRing = new THREE.Mesh(ringGeo, towerRingMat)
    towerRing.position.copy(towerAntennaTip)
    scene.add(nodeRing, towerRing)

    // 7. Rain particle streaks over hill station when rainPct > 5
    const RAIN_COUNT = 3500
    const rainGeo = new THREE.BufferGeometry()
    const rainPos = new Float32Array(RAIN_COUNT * 3)
    for (let i = 0; i < RAIN_COUNT; i++) {
      rainPos[i * 3 + 0] = THREE.MathUtils.randFloat(-95, 95)
      rainPos[i * 3 + 1] = THREE.MathUtils.randFloat(0, 75)
      rainPos[i * 3 + 2] = THREE.MathUtils.randFloat(-95, 95)
    }
    const rainAttr = new THREE.Float32BufferAttribute(rainPos, 3)
    rainAttr.setUsage(THREE.DynamicDrawUsage)
    rainGeo.setAttribute('position', rainAttr)
    const rainMat = new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.75, transparent: true, opacity: 0.5 })
    const rainPoints = new THREE.Points(rainGeo, rainMat)
    scene.add(rainPoints)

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
    let rfProgress = 1.0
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

      controls.update()
      const st = stateRef.current

      // Update arc color by link status
      const linkHex =
        st.linkMetrics.linkStatus === 'LOST'
          ? 0xef4444
          : st.linkMetrics.linkStatus === 'WEAK'
          ? 0xf59e0b
          : 0x38bdf8
      arcMat.color.setHex(linkHex)
      arcMat.opacity = st.linkMetrics.linkStatus === 'LOST' ? 0.25 : 0.65

      // Dead cellular tower indicator
      cellDeadLedMat.color.setHex(
        st.radioConfig.networkBlackout
          ? Math.sin(now * 0.008) > 0
            ? 0xef4444
            : 0x450a0a
          : 0x22c55e
      )

      // Trigger multi-hop RF animation: Field Node -> Hill Station -> Monitor
      if (st.txPulseTrigger !== lastTxSeen) {
        lastTxSeen = st.txPulseTrigger
        rfProgress = 0.0
      }

      if (rfProgress < 1.0) {
        rfProgress = Math.min(1.0, rfProgress + dt * 0.72)
        if (rfProgress < 0.5) {
          // Hop 1: Field Sensor -> Hill Station Summit Tower
          const t = rfProgress / 0.5
          pktUp.position.copy(curveUp.getPoint(t))
          pktUpMat.opacity = 1.0
          pktDownMat.opacity = 0.0

          nodeRingMat.opacity = (1.0 - t) * 0.85
          const s = 1.0 + t * 14.0
          nodeRing.scale.set(s, s, s)
          towerRingMat.opacity = 0.0
          towerBeaconMat.color.setHex(0x22d3ee)
        } else {
          // Hop 2: Hill Station Summit Relay -> Valley Monitor Base
          const t = (rfProgress - 0.5) / 0.5
          pktUpMat.opacity = 0.0
          if (st.linkMetrics.linkStatus !== 'LOST') {
            pktDown.position.copy(curveDown.getPoint(t))
            pktDownMat.opacity = 1.0
          }
          nodeRingMat.opacity = 0.0
          towerRingMat.opacity = (1.0 - t) * 0.9
          const s = 1.0 + t * 22.0
          towerRing.scale.set(s, s, s)
          towerBeaconMat.color.setHex(0xc4f236)
          monLedMat.color.setHex(t > 0.85 && st.linkMetrics.linkStatus !== 'LOST' ? 0xc4f236 : 0x22c55e)
        }
      } else {
        pktUpMat.opacity = 0.0
        pktDownMat.opacity = 0.0
        nodeRingMat.opacity = 0.0
        towerRingMat.opacity = 0.0
      }

      // Rain particles
      const rain01 = Math.max(st.radioConfig.rainIntensityPct, st.sensorPayload.rainPct) / 100
      rainPoints.visible = rain01 > 0.05
      if (rainPoints.visible) {
        rainGeo.setDrawRange(0, Math.floor(RAIN_COUNT * rain01))
        const arr = rainAttr.array as Float32Array
        const count = Math.floor(RAIN_COUNT * rain01)
        for (let i = 0; i < count; i++) {
          let y = (arr[i * 3 + 1] ?? 0) - dt * 55
          if (y < 0) y = 75
          arr[i * 3 + 1] = y
        }
        rainAttr.needsUpdate = true
      }

      renderer.render(scene, camera)
    }

    animId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(animId)
      resizeObserver.disconnect()
      terrainGeo.dispose()
      terrainMat.dispose()
      rainGeo.dispose()
      rainMat.dispose()
      renderer.dispose()
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div className={`relative w-full h-full min-h-[480px] bg-[#0c1926] rounded-[2px] border border-line overflow-hidden select-none ${className}`}>
      <div ref={mountRef} className="w-full h-full min-h-[480px]" />

      {/* Top-Left Hill Station HUD */}
      <div className="absolute top-3 left-3 z-10 pointer-events-none space-y-1.5">
        <div className="bg-bg-1/90 backdrop-blur-md border border-line px-2.5 py-1.5 rounded-[2px] flex items-center gap-2 font-mono text-[11px]">
          <Mountain className="w-3.5 h-3.5 text-amber" />
          <span className="font-bold text-ink">HILL-STATION LORA RELAY</span>
          <span className="text-line-strong">|</span>
          <span className="text-lime font-bold">ELEV {radioConfig.hillElevationM} m</span>
        </div>

        <div
          className={`backdrop-blur-md border px-2.5 py-1 rounded-[2px] font-mono text-[10px] flex items-center gap-2 ${
            radioConfig.networkBlackout
              ? 'bg-amber/15 border-amber/70 text-amber'
              : 'bg-bg-1/85 border-line text-ink-2'
          }`}
        >
          <WifiOff className="w-3.5 h-3.5" />
          <span>
            {radioConfig.networkBlackout
              ? 'CELLULAR / INTERNET: 0 BARS (OFFLINE) → LORA RF LINK ACTIVE'
              : 'CELLULAR STANDBY · LORA SUB-GHZ MESH ACTIVE'}
          </span>
          <span className="text-lime ml-2">{fps} FPS</span>
        </div>
      </div>

      {/* Top-Right Camera Presets */}
      <div className="absolute top-3 right-3 z-10 bg-bg-1/90 backdrop-blur-md border border-line px-2 py-1 rounded-[2px] flex items-center gap-1 font-mono text-[10px]">
        <Camera className="w-3 h-3 text-ink-3 mr-1" />
        {(
          [
            ['overview', 'VALLEY'],
            ['summit', 'HILL TOWER'],
            ['node', 'FIELD PCB'],
            ['monitor', 'MONITOR'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => applyPreset(key)}
            className={`px-2 py-0.5 rounded-[2px] ${
              preset === key ? 'bg-lime text-lime-ink font-bold' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Bottom Link-Budget Overlay */}
      <div className="absolute bottom-3 left-3 z-10 bg-bg-1/92 backdrop-blur-md border border-line p-2.5 rounded-[2px] font-mono text-[10.5px] space-y-1.5 shadow-2xl max-w-xs">
        <div className="flex items-center justify-between border-b border-line pb-1">
          <span className="text-cyan-300 font-bold flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" /> OFFLINE RF HOP LINK
          </span>
          <span
            className={`px-1.5 py-0.5 text-[9px] font-bold rounded-[2px] ${
              linkMetrics.linkStatus === 'STRONG'
                ? 'bg-lime/20 text-lime'
                : linkMetrics.linkStatus === 'MARGINAL'
                ? 'bg-amber/20 text-amber'
                : 'bg-risk-red/20 text-risk-red'
            }`}
          >
            {linkMetrics.linkStatus}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-[10px]">
          <div>
            <div className="text-ink-3 text-[8.5px]">RSSI</div>
            <div className="text-lime font-bold">{linkMetrics.rssiDbm} dBm</div>
          </div>
          <div>
            <div className="text-ink-3 text-[8.5px]">SNR</div>
            <div className="text-cyan-300 font-bold">{linkMetrics.snrDb} dB</div>
          </div>
          <div>
            <div className="text-ink-3 text-[8.5px]">MARGIN</div>
            <div className="text-amber font-bold">+{linkMetrics.linkMarginDb} dB</div>
          </div>
        </div>
        <div className="text-[9.5px] text-ink-3 flex justify-between pt-1 border-t border-line/40">
          <span>DIST: {radioConfig.distanceKm} km</span>
          <span>ToA: {linkMetrics.timeOnAirMs} ms</span>
          <span>FRESNEL: {linkMetrics.fresnelRadiusM} m</span>
        </div>
      </div>
    </div>
  )
}

export default HillStationLoRa3D
