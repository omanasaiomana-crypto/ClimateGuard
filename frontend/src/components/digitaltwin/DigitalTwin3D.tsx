import React, { useEffect, useRef, useState, useCallback } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  CloudRain,
  Layers,
  Radio,
  Camera,
  Activity,
  Cpu,
  Droplets,
  Gauge,
} from 'lucide-react'
import { sampleTerrainElevation, createTerrainMaterial } from './terrainShader'
import { createWeatherSystem, type WeatherSystem } from './weatherSystem'
import {
  createSensorNodes,
  type SensorNodeManager,
  type SensorTelemetry,
  type LiveHardwareState,
} from './sensorNodes'
import type { DemGridData } from '@/lib/realWorldTwinApi'

export interface DigitalTwin3DProps {
  slopeDeg: number
  saturationM: number
  rain3dMm: number
  cohesion: number
  rootCohesion: number
  frictionAngle: number
  soilDepth: number
  corridorName: string
  instantFs: number
  className?: string
  onInspectNode?: (node: SensorTelemetry) => void
  // Dual Digital Twin extensions
  mode?: 'simulation' | 'realworld' | 'hardware'
  lat?: number
  lon?: number
  demGrid?: DemGridData | null
  cloudCoverPct?: number
  currentRainMmh?: number
  liveHardware?: LiveHardwareState
  compact?: boolean
}

export const DigitalTwin3D: React.FC<DigitalTwin3DProps> = ({
  slopeDeg,
  saturationM,
  rain3dMm,
  cohesion,
  rootCohesion,
  frictionAngle,
  soilDepth,
  corridorName,
  instantFs,
  className = '',
  onInspectNode,
  mode = 'simulation',
  lat = 12.92,
  lon = 75.68,
  demGrid = null,
  cloudCoverPct = 40,
  currentRainMmh,
  liveHardware,
  compact = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null)

  const [showWireframe, setShowWireframe] = useState<boolean>(true)
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true)
  const [showWeather, setShowWeather] = useState<boolean>(true)
  const [showSensors, setShowSensors] = useState<boolean>(true)
  const [activePreset, setActivePreset] = useState<'valley' | 'hotspot' | 'sensor' | 'cross'>(
    mode === 'hardware' ? 'sensor' : 'valley'
  )
  const [selectedSensor, setSelectedSensor] = useState<SensorTelemetry | null>(null)
  const [hoveredSensor, setHoveredSensor] = useState<SensorTelemetry | null>(null)
  const [fps, setFps] = useState<number>(60)

  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const terrainGeoRef = useRef<THREE.PlaneGeometry | null>(null)
  const terrainMatRef = useRef<THREE.ShaderMaterial | null>(null)
  const weatherRef = useRef<WeatherSystem | null>(null)
  const sensorNodesRef = useRef<SensorNodeManager | null>(null)
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster())
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2(-999, -999))
  const animFrameRef = useRef<number | null>(null)

  // Always-fresh ref so animate() never captures stale props
  const liveRef = useRef({
    slopeDeg,
    saturationM,
    rain3dMm,
    instantFs,
    showWeather,
    mode,
    lat,
    lon,
    demGrid,
    cloudCoverPct,
    currentRainMmh,
    liveHardware,
    onInspectNode,
  })
  liveRef.current = {
    slopeDeg,
    saturationM,
    rain3dMm,
    instantFs,
    showWeather,
    mode,
    lat,
    lon,
    demGrid,
    cloudCoverPct,
    currentRainMmh,
    liveHardware,
    onInspectNode,
  }

  const getHeightAt = useCallback((x: number, z: number) => {
    return sampleTerrainElevation(x, z, liveRef.current.demGrid, 180)
  }, [])

  const applyCameraPreset = useCallback(
    (preset: 'valley' | 'hotspot' | 'sensor' | 'cross') => {
      if (!cameraRef.current || !controlsRef.current) return
      setActivePreset(preset)

      const camera = cameraRef.current
      const controls = controlsRef.current
      const hwX = liveRef.current.liveHardware?.x ?? 0
      const hwZ = liveRef.current.liveHardware?.z ?? 0
      const hwY = getHeightAt(hwX, hwZ)

      switch (preset) {
        case 'valley':
          camera.position.set(-52, 38, -42)
          controls.target.set(6, 12, 4)
          break
        case 'hotspot':
          camera.position.set(2, 28, -26)
          controls.target.set(18, 12, -5)
          break
        case 'sensor':
          if (liveRef.current.mode === 'hardware' || liveRef.current.liveHardware?.enabled) {
            camera.position.set(hwX - 18, hwY + 14, hwZ + 20)
            controls.target.set(hwX, hwY + 3, hwZ)
          } else {
            camera.position.set(-36, 26, -12)
            controls.target.set(-42, 21, -18)
          }
          break
        case 'cross':
          camera.position.set(-78, 24, 0)
          controls.target.set(0, 14, 0)
          break
      }
      controls.update()
    },
    [getHeightAt]
  )

  // Initialize Three.js Scene once
  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const width = container.clientWidth || 640
    const height = container.clientHeight || 480

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0d1821')
    scene.fog = new THREE.FogExp2('#14202c', 0.0052)
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 600)
    if (liveRef.current.mode === 'hardware') {
      const hwX = liveRef.current.liveHardware?.x ?? 0
      const hwZ = liveRef.current.liveHardware?.z ?? 0
      const hwY = sampleTerrainElevation(hwX, hwZ, liveRef.current.demGrid, 180)
      camera.position.set(hwX - 20, hwY + 15, hwZ + 22)
    } else {
      camera.position.set(-52, 38, -42)
    }
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.maxPolarAngle = Math.PI * 0.49
    controls.minDistance = 8
    controls.maxDistance = 240
    if (liveRef.current.mode === 'hardware') {
      const hwX = liveRef.current.liveHardware?.x ?? 0
      const hwZ = liveRef.current.liveHardware?.z ?? 0
      const hwY = sampleTerrainElevation(hwX, hwZ, liveRef.current.demGrid, 180)
      controls.target.set(hwX, hwY + 3, hwZ)
    } else {
      controls.target.set(6, 12, 4)
    }
    controls.update()
    controlsRef.current = controls

    const ambientLight = new THREE.AmbientLight(0x7692a8, 0.7)
    scene.add(ambientLight)

    const sunLight = new THREE.DirectionalLight(0xdce7f2, 1.2)
    sunLight.position.set(45, 95, 30)
    scene.add(sunLight)

    const rimLight = new THREE.DirectionalLight(0x45a2cc, 0.45)
    rimLight.position.set(-60, 40, -50)
    scene.add(rimLight)

    const GRID_SIZE = 180
    const GRID_SEGS = 140
    const terrainGeo = new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE, GRID_SEGS, GRID_SEGS)
    terrainGeo.rotateX(-Math.PI * 0.5)
    terrainGeoRef.current = terrainGeo

    const pos = terrainGeo.getAttribute('position') as THREE.BufferAttribute | undefined
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i)
        const vz = pos.getZ(i)
        pos.setY(i, sampleTerrainElevation(vx, vz, liveRef.current.demGrid, GRID_SIZE))
      }
      pos.needsUpdate = true
    }
    terrainGeo.computeVertexNormals()

    const terrainMat = createTerrainMaterial()
    terrainMatRef.current = terrainMat
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat)
    scene.add(terrainMesh)

    const weather = createWeatherSystem(scene)
    weatherRef.current = weather

    const sensorNodes = createSensorNodes(scene)
    sensorNodesRef.current = sensorNodes

    if (sensorNodes.nodes.length > 0) {
      setSelectedSensor(sensorNodes.nodes[1] ?? null)
    }

    const handleResize = () => {
      if (!container || !renderer || !camera) return
      const w = container.clientWidth
      const h = container.clientHeight
      if (w <= 0 || h <= 0) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(container)
    window.addEventListener('resize', handleResize)

    const handlePointerMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect()
      mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    }

    const handleClick = () => {
      if (!cameraRef.current || !sensorNodesRef.current) return
      raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current)
      const hits = raycasterRef.current.intersectObjects(sensorNodesRef.current.interactiveMeshes, false)
      if (hits.length > 0 && hits[0]) {
        const found = sensorNodesRef.current.findNodeByMesh(hits[0].object)
        if (found) {
          setSelectedSensor(found)
          if (liveRef.current.onInspectNode) liveRef.current.onInspectNode(found)
        }
      }
    }

    container.addEventListener('mousemove', handlePointerMove)
    container.addEventListener('click', handleClick)

    let lastTime = performance.now()
    let frameCount = 0
    let fpsTime = lastTime

    const animate = (time: number) => {
      animFrameRef.current = requestAnimationFrame(animate)

      const delta = Math.min((time - lastTime) / 1000, 0.1)
      lastTime = time

      frameCount++
      if (time - fpsTime >= 1000) {
        setFps(Math.round((frameCount * 1000) / (time - fpsTime)))
        frameCount = 0
        fpsTime = time
      }

      controls.update()

      const cur = liveRef.current
      if (terrainMatRef.current) {
        const u = terrainMatRef.current.uniforms
        if (u['uTime']) u['uTime'].value = time * 0.001
        if (u['uHwActive']) u['uHwActive'].value = cur.liveHardware?.enabled ? 1.0 : 0.0
        if (u['uHwPos'] && cur.liveHardware) {
          u['uHwPos'].value.set(cur.liveHardware.x, cur.liveHardware.z)
        }
        if (u['uHwSoilSat']) u['uHwSoilSat'].value = (cur.liveHardware?.soilPct ?? 0) / 100.0
        if (u['uHwRainPct']) u['uHwRainPct'].value = (cur.liveHardware?.rainPct ?? 0) / 100.0
        if (u['uHwCrackMm']) u['uHwCrackMm'].value = cur.liveHardware?.crackMm ?? 0.0
        if (u['uHwVib']) u['uHwVib'].value = cur.liveHardware?.vibration ?? 0.0
      }

      if (weatherRef.current) {
        const globalRainNorm =
          cur.mode === 'hardware'
            ? 0.0 // Hardware twin shows localized rain right over the physical hardware station!
            : cur.currentRainMmh !== undefined
            ? Math.min(1.0, cur.currentRainMmh / 12.0 + cur.rain3dMm / 650.0)
            : Math.min(1.0, cur.rain3dMm / 400.0)
        weatherRef.current.update(delta, cur.showWeather ? globalRainNorm : 0.0)

        if (cur.liveHardware?.enabled && cur.showWeather) {
          const hwY = sampleTerrainElevation(cur.liveHardware.x, cur.liveHardware.z, cur.demGrid, 180)
          weatherRef.current.setLocalizedRain(
            true,
            cur.liveHardware.x,
            hwY,
            cur.liveHardware.z,
            cur.liveHardware.rainPct / 100.0
          )
        } else {
          weatherRef.current.setLocalizedRain(false, 0, 0, 0, 0)
        }
      }

      if (sensorNodesRef.current) {
        sensorNodesRef.current.update(delta, cur.saturationM, cur.instantFs, cur.rain3dMm)
        if (cur.liveHardware) {
          sensorNodesRef.current.updateHardwareRig(delta, cur.liveHardware, (x, z) =>
            sampleTerrainElevation(x, z, cur.demGrid, 180)
          )
        }

        if (cameraRef.current) {
          raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current)
          const hits = raycasterRef.current.intersectObjects(sensorNodesRef.current.interactiveMeshes, false)
          if (hits.length > 0 && hits[0]) {
            const hovered = sensorNodesRef.current.findNodeByMesh(hits[0].object)
            setHoveredSensor(hovered)
            container.style.cursor = 'pointer'
          } else {
            setHoveredSensor(null)
            container.style.cursor = 'grab'
          }
        }
      }

      renderer.render(scene, camera)
    }

    animFrameRef.current = requestAnimationFrame(animate)

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      resizeObserver.disconnect()
      window.removeEventListener('resize', handleResize)
      container.removeEventListener('mousemove', handlePointerMove)
      container.removeEventListener('click', handleClick)

      weather.dispose()
      sensorNodes.dispose()
      terrainGeo.dispose()
      terrainMat.dispose()
      renderer.dispose()
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement)
      }
    }
  }, [])

  // Rebuild terrain mesh whenever Real-World DEM elevation grid changes
  useEffect(() => {
    const geo = terrainGeoRef.current
    if (!geo) return
    const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!pos) return
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vz = pos.getZ(i)
      pos.setY(i, sampleTerrainElevation(vx, vz, demGrid, 180))
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()

    if (sensorNodesRef.current) {
      sensorNodesRef.current.reposition(
        (x, z) => sampleTerrainElevation(x, z, demGrid, 180),
        lat,
        lon,
        demGrid?.centerElevM ?? 840
      )
    }
  }, [demGrid, lat, lon])

  // Synchronize Simulation Props to 3D Shader Uniforms in Real-Time
  useEffect(() => {
    if (!terrainMatRef.current) return
    const u = terrainMatRef.current.uniforms
    if (u['uSaturationM']) u['uSaturationM'].value = saturationM
    if (u['uRainMm']) u['uRainMm'].value = rain3dMm
    if (u['uCohesion']) u['uCohesion'].value = cohesion
    if (u['uRootCohesion']) u['uRootCohesion'].value = rootCohesion
    if (u['uFrictionAngle']) u['uFrictionAngle'].value = frictionAngle
    if (u['uSoilDepth']) u['uSoilDepth'].value = soilDepth
    if (u['uWireframeOpacity']) u['uWireframeOpacity'].value = showWireframe ? 0.85 : 0.0
    if (u['uHeatmapOpacity']) u['uHeatmapOpacity'].value = showHeatmap ? 0.92 : 0.0
    if (u['uRainIntensity']) {
      u['uRainIntensity'].value =
        mode === 'hardware'
          ? (liveHardware?.rainPct ?? 0) / 100.0
          : currentRainMmh !== undefined
          ? Math.min(1.0, currentRainMmh / 10.0 + rain3dMm / 600.0)
          : rain3dMm / 400.0
    }
  }, [
    saturationM,
    rain3dMm,
    cohesion,
    rootCohesion,
    frictionAngle,
    soilDepth,
    showWireframe,
    showHeatmap,
    mode,
    currentRainMmh,
    liveHardware?.rainPct,
  ])

  useEffect(() => {
    if (!weatherRef.current) return
    const rainNorm =
      mode === 'hardware'
        ? 0.0
        : currentRainMmh !== undefined
        ? Math.min(1.0, currentRainMmh / 12.0 + rain3dMm / 650.0)
        : Math.min(1.0, rain3dMm / 400.0)
    weatherRef.current.setRainIntensity(showWeather ? rainNorm : 0.0)
    weatherRef.current.setCloudCover((cloudCoverPct ?? 40) / 100.0)
    weatherRef.current.group.visible = showWeather
  }, [showWeather, rain3dMm, cloudCoverPct, currentRainMmh, mode])

  useEffect(() => {
    if (!sensorNodesRef.current) return
    sensorNodesRef.current.group.visible = showSensors
  }, [showSensors])

  const minElev = demGrid?.minElevM ?? 640
  const maxElev = demGrid?.maxElevM ?? 1120

  const modeBadge =
    mode === 'hardware'
      ? { label: 'HARDWARE SENSOR TWIN', dot: 'bg-amber', text: 'text-amber' }
      : mode === 'realworld'
      ? { label: 'REAL-WORLD API TWIN', dot: 'bg-cyan-400', text: 'text-cyan-300' }
      : { label: '3D DIGITAL TWIN', dot: 'bg-lime', text: 'text-lime' }

  return (
    <div
      className={`relative w-full h-full ${
        compact ? 'min-h-[440px]' : 'min-h-[540px]'
      } bg-bg-0 select-none overflow-hidden rounded-[2px] border border-line ${className}`}
    >
      <div
        ref={mountRef}
        className={`w-full h-full ${compact ? 'min-h-[440px]' : 'min-h-[540px]'}`}
      />

      {/* TOP-LEFT OVERLAY: DIGITAL TWIN STATUS & LOCATION HUD */}
      <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 pointer-events-none">
        <div className="bg-bg-1/90 backdrop-blur-md border border-line/80 px-2.5 py-1.5 rounded-[2px] shadow-lg flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${modeBadge.dot} animate-pulse`} />
          <span className="font-display font-bold text-[12px] tracking-wider text-ink uppercase">
            {modeBadge.label} · {corridorName.split('–')[0]?.trim()}
          </span>
          <span className="text-line-strong">|</span>
          <span className={`font-mono text-[10.5px] font-bold ${modeBadge.text}`}>
            {mode === 'hardware'
              ? liveHardware?.nodeId || 'ESP32 LIVE'
              : mode === 'realworld'
              ? 'OPEN-METEO + SRTM DEM'
              : 'LIVE TELEMETRY SYNC'}
          </span>
        </div>

        <div className="bg-bg-1/80 backdrop-blur-md border border-line/60 px-2.5 py-1 rounded-[2px] font-mono text-[10px] text-ink-3 flex flex-wrap items-center gap-3">
          <span>
            LAT/LON: {lat.toFixed(4)}°N {lon.toFixed(4)}°E
          </span>
          <span>
            ELEV: {minElev}m – {maxElev}m
          </span>
          <span className="text-lime">{fps} FPS</span>
        </div>
      </div>

      {/* TOP-RIGHT OVERLAY: SIMULATION LAYER TOGGLES & CAMERA PRESETS */}
      <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
        <div className="bg-bg-1/90 backdrop-blur-md border border-line/80 p-1.5 rounded-[2px] shadow-lg flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setShowWireframe(!showWireframe)}
            className={`font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-[2px] border flex items-center gap-1 transition-all ${
              showWireframe
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 font-bold'
                : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>GRID</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHeatmap(!showHeatmap)}
            className={`font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-[2px] border flex items-center gap-1 transition-all ${
              showHeatmap
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 font-bold'
                : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
            }`}
          >
            <Activity className="w-3 h-3" />
            <span>HEATMAP</span>
          </button>

          <button
            type="button"
            onClick={() => setShowWeather(!showWeather)}
            className={`font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-[2px] border flex items-center gap-1 transition-all ${
              showWeather
                ? 'bg-blue-500/20 text-blue-300 border-blue-500/50 font-bold'
                : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
            }`}
          >
            <CloudRain className="w-3 h-3" />
            <span>RAIN</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSensors(!showSensors)}
            className={`font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-[2px] border flex items-center gap-1 transition-all ${
              showSensors
                ? 'bg-lime/20 text-lime border-lime/50 font-bold'
                : 'bg-bg-2 border-line text-ink-3 hover:text-ink'
            }`}
          >
            <Radio className="w-3 h-3" />
            <span>NODES</span>
          </button>
        </div>

        <div className="bg-bg-1/90 backdrop-blur-md border border-line/80 px-2 py-1 rounded-[2px] shadow-lg flex items-center gap-1 font-mono text-[10px]">
          <span className="text-ink-3 text-[9px] uppercase tracking-wider mr-1 flex items-center gap-1">
            <Camera className="w-2.5 h-2.5" /> CAM:
          </span>
          <button
            type="button"
            onClick={() => applyCameraPreset('valley')}
            className={`px-1.5 py-0.5 rounded-[2px] ${
              activePreset === 'valley' ? 'bg-lime text-lime-ink font-bold' : 'text-ink-2 hover:text-ink'
            }`}
          >
            VALLEY
          </button>
          <button
            type="button"
            onClick={() => applyCameraPreset('sensor')}
            className={`px-1.5 py-0.5 rounded-[2px] ${
              activePreset === 'sensor' ? 'bg-cyan-500 text-black font-bold' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {mode === 'hardware' ? 'HARDWARE RIG' : 'STATION'}
          </button>
          {mode !== 'hardware' && (
            <button
              type="button"
              onClick={() => applyCameraPreset('hotspot')}
              className={`px-1.5 py-0.5 rounded-[2px] ${
                activePreset === 'hotspot' ? 'bg-risk-red text-white font-bold' : 'text-ink-2 hover:text-ink'
              }`}
            >
              SCARP
            </button>
          )}
          <button
            type="button"
            onClick={() => applyCameraPreset('cross')}
            className={`px-1.5 py-0.5 rounded-[2px] ${
              activePreset === 'cross' ? 'bg-amber text-black font-bold' : 'text-ink-2 hover:text-ink'
            }`}
          >
            PROFILE
          </button>
        </div>
      </div>

      {/* FLOATING RAIN STATUS CALLOUT */}
      <div className="absolute top-16 left-3 z-10 pointer-events-none flex flex-col gap-1.5">
        {mode === 'hardware' && liveHardware ? (
          <div
            className={`backdrop-blur-sm border px-2.5 py-1 rounded-[2px] font-mono text-[10px] shadow-md flex items-center gap-2 ${
              liveHardware.rainPct > 5
                ? 'bg-sky-950/90 border-sky-400/70 text-sky-200'
                : 'bg-bg-1/80 border-line text-ink-3'
            }`}
          >
            <Droplets
              className={`w-3.5 h-3.5 ${
                liveHardware.rainPct > 5 ? 'text-sky-400 animate-bounce' : 'text-ink-3'
              }`}
            />
            <span>
              {liveHardware.rainPct > 5
                ? `RAINDROP DETECTED AT NODE (${liveHardware.rainPct.toFixed(0)}%) — LOCALIZED RAIN ACTIVE`
                : 'RAIN SENSOR DRY (0%) — PLACE DROP ON PLATE TO TRIGGER RAIN'}
            </span>
          </div>
        ) : (
          <div className="bg-bg-1/80 backdrop-blur-sm border border-cyan-500/40 px-2 py-1 rounded-[2px] font-mono text-[10px] text-cyan-300 shadow-md flex items-center gap-2">
            <CloudRain className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              PRECIP: {(currentRainMmh ?? rain3dMm / 24).toFixed(1)} mm/h · CLOUD: {cloudCoverPct}%
            </span>
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT OVERLAY: REAL-TIME STABILITY / HARDWARE REPLICATION HUD */}
      <div className="absolute bottom-3 left-3 z-10 bg-bg-1/92 backdrop-blur-md border border-line/80 p-2.5 rounded-[2px] shadow-xl max-w-[270px] font-mono text-[10.5px] space-y-1.5">
        {mode === 'hardware' && liveHardware ? (
          <>
            <div className="flex items-center justify-between border-b border-line pb-1">
              <span className="text-ink-3 uppercase text-[9.5px] tracking-wider flex items-center gap-1">
                <Gauge className="w-3 h-3 text-amber" /> PHYSICAL RIG REPLICA
              </span>
              <span
                className={`px-1.5 py-0.5 text-[9px] font-bold uppercase rounded-[2px] ${
                  liveHardware.sirenActive || liveHardware.level === 'Critical'
                    ? 'bg-risk-red/20 text-risk-red border border-risk-red/50'
                    : liveHardware.level === 'Warning'
                    ? 'bg-risk-orange/20 text-risk-orange border border-risk-orange/50'
                    : liveHardware.level === 'Watch'
                    ? 'bg-amber/20 text-amber border border-amber/50'
                    : 'bg-lime/20 text-lime border border-lime/50'
                }`}
              >
                {liveHardware.sirenActive ? 'SIREN ACTIVE' : liveHardware.level.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-ink-3 text-[9px]">SOIL MOISTURE</div>
                <div className="text-[22px] font-bold leading-none text-cyan-400">
                  {liveHardware.soilPct.toFixed(0)}%
                </div>
              </div>
              <div>
                <div className="text-ink-3 text-[9px]">RAIN PLATE</div>
                <div className="text-[22px] font-bold leading-none text-sky-400">
                  {liveHardware.rainPct.toFixed(0)}%
                </div>
              </div>
            </div>

            <div className="text-[9.5px] text-ink-2 space-y-0.5 pt-1 border-t border-line/50">
              <div className="flex justify-between">
                <span className="text-ink-3">TILT (PITCH / ROLL):</span>
                <span className="text-amber font-bold">
                  {liveHardware.pitchDeg.toFixed(1)}° / {liveHardware.rollDeg.toFixed(1)}°
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">CRACK / VIBRATION:</span>
                <span className="text-white font-bold">
                  {liveHardware.crackMm.toFixed(1)} mm · {liveHardware.vibration.toFixed(0)}/s
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">LOCAL FS ESTIMATE:</span>
                <span className={instantFs < 1.0 ? 'text-risk-red font-bold' : 'text-lime font-bold'}>
                  FS {instantFs.toFixed(2)}
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-line pb-1">
              <span className="text-ink-3 uppercase text-[9.5px] tracking-wider">
                GEOTECHNICAL DIGITAL TWIN
              </span>
              <span
                className={`px-1.5 py-0.5 text-[9px] font-bold uppercase rounded-[2px] ${
                  instantFs < 1.0
                    ? 'bg-risk-red/20 text-risk-red border border-risk-red/50'
                    : instantFs < 1.12
                    ? 'bg-amber/20 text-amber border border-amber/50'
                    : 'bg-lime/20 text-lime border border-lime/50'
                }`}
              >
                {instantFs < 1.0 ? 'FAILING (FS < 1.0)' : instantFs < 1.12 ? 'MARGINAL' : 'STABLE'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-ink-3 text-[9px]">FACTOR OF SAFETY</div>
                <div
                  className={`text-[22px] font-bold leading-none ${
                    instantFs < 1.0 ? 'text-risk-red' : instantFs < 1.12 ? 'text-amber' : 'text-lime'
                  }`}
                >
                  {instantFs.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-ink-3 text-[9px]">SOIL SATURATION</div>
                <div className="text-[22px] font-bold leading-none text-cyan-400">
                  {(saturationM * 100).toFixed(0)}%
                </div>
              </div>
            </div>

            <div className="text-[9.5px] text-ink-2 space-y-0.5 pt-1 border-t border-line/50">
              <div className="flex justify-between">
                <span className="text-ink-3">PORE PRESSURE:</span>
                <span className="text-white font-bold">
                  {(saturationM * 9.81 * soilDepth * Math.cos((slopeDeg * Math.PI) / 180)).toFixed(1)} kPa
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">72H RAINFALL:</span>
                <span className="text-lime font-bold">{rain3dMm.toFixed(1)} mm</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* BOTTOM-RIGHT OVERLAY: SELECTED SENSOR NODE TELEMETRY INSPECTOR (non-hardware modes) */}
      {!compact && mode !== 'hardware' && selectedSensor && (
        <div className="absolute bottom-3 right-3 z-10 bg-bg-1/95 backdrop-blur-md border border-line/80 p-3 rounded-[2px] shadow-2xl max-w-sm font-mono text-[11px] space-y-2">
          <div className="flex items-center justify-between border-b border-line pb-1.5">
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-lime" />
              <span className="font-bold text-ink text-[11.5px]">{selectedSensor.name}</span>
            </div>
            <span
              className={`px-1.5 py-0.5 text-[9px] uppercase font-bold rounded-[2px] ${
                selectedSensor.status === 'critical'
                  ? 'bg-risk-red text-white'
                  : selectedSensor.status === 'warning'
                  ? 'bg-amber text-black'
                  : 'bg-lime/20 text-lime'
              }`}
            >
              {selectedSensor.status.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10.5px]">
            <div className="bg-bg-2 p-1.5 rounded-[2px] border border-line/40">
              <div className="text-ink-3 text-[9px]">SOIL MOISTURE</div>
              <div className="text-cyan-400 font-bold text-[14px]">
                {selectedSensor.soilMoisturePct}%
              </div>
            </div>
            <div className="bg-bg-2 p-1.5 rounded-[2px] border border-line/40">
              <div className="text-ink-3 text-[9px]">PORE PRESS.</div>
              <div
                className={`font-bold text-[14px] ${
                  selectedSensor.porePressureKpa > 30 ? 'text-risk-red' : 'text-amber'
                }`}
              >
                {selectedSensor.porePressureKpa} kPa
              </div>
            </div>
            <div className="bg-bg-2 p-1.5 rounded-[2px] border border-line/40">
              <div className="text-ink-3 text-[9px]">TILT ANGLE</div>
              <div className="font-bold text-[14px] text-white">
                {selectedSensor.tiltAngleDeg.toFixed(2)}°
              </div>
            </div>
            <div className="bg-bg-2 p-1.5 rounded-[2px] border border-line/40">
              <div className="text-ink-3 text-[9px]">RAIN RATE</div>
              <div className="text-lime font-bold text-[14px]">
                {selectedSensor.rainfallRateMmh} mm/h
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[9.5px] text-ink-3 pt-1 border-t border-line/40">
            <span>ELEV: {selectedSensor.elevationM} m</span>
            <span>BAT: {selectedSensor.batteryPct}%</span>
            <span>PING: {selectedSensor.lastPingSecAgo}s AGO</span>
          </div>
        </div>
      )}

      {hoveredSensor && hoveredSensor.id !== selectedSensor?.id && mode !== 'hardware' && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-12 z-20 pointer-events-none bg-bg-1/95 border border-lime px-2 py-1 rounded-[2px] font-mono text-[10px] text-ink shadow-lg">
          <span className="text-lime font-bold">CLICK TO INSPECT:</span> {hoveredSensor.name}
        </div>
      )}

      {!compact && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 pointer-events-none font-mono text-[9.5px] text-ink-3 bg-bg-1/70 backdrop-blur-sm px-2 py-0.5 rounded-[2px] border border-line/40">
          Drag: Orbit · Right-Drag: Pan · Scroll: Zoom
        </div>
      )}
    </div>
  )
}

export default DigitalTwin3D
