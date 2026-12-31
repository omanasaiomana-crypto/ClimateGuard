import * as THREE from 'three'

export interface WeatherSystem {
  group: THREE.Group
  update: (delta: number, rainIntensity: number) => void
  dispose: () => void
  setRainIntensity: (intensity: number) => void
  setCloudCover: (cover01: number) => void
  setLocalizedRain: (active: boolean, x: number, groundY: number, z: number, intensity01: number) => void
}

/**
 * Atmospheric weather simulation:
 * 1. Global valley rain streaks, storm cloud canopy & monsoon lightning
 * 2. Localized Hardware-Synced Rain Micro-Cloud & Rain Column directly over
 *    the physical sensor node whenever a raindrop touches the rain plate!
 */
export function createWeatherSystem(scene: THREE.Scene): WeatherSystem {
  const group = new THREE.Group()
  scene.add(group)

  // 1. Global Valley Rain Streaks
  const MAX_RAIN_DROPS = 12000
  const rainGeo = new THREE.BufferGeometry()
  const positions = new Float32Array(MAX_RAIN_DROPS * 3)
  const velocities = new Float32Array(MAX_RAIN_DROPS)

  const rainBounds = {
    xMin: -120,
    xMax: 120,
    yMin: 0,
    yMax: 90,
    zMin: -120,
    zMax: 120,
  }

  for (let i = 0; i < MAX_RAIN_DROPS; i++) {
    positions[i * 3 + 0] = THREE.MathUtils.randFloat(rainBounds.xMin, rainBounds.xMax)
    positions[i * 3 + 1] = THREE.MathUtils.randFloat(rainBounds.yMin, rainBounds.yMax)
    positions[i * 3 + 2] = THREE.MathUtils.randFloat(rainBounds.zMin, rainBounds.zMax)
    velocities[i] = THREE.MathUtils.randFloat(85.0, 130.0)
  }

  const posAttr = new THREE.Float32BufferAttribute(positions, 3)
  posAttr.setUsage(THREE.DynamicDrawUsage)
  rainGeo.setAttribute('position', posAttr)

  const rainMat = new THREE.PointsMaterial({
    color: 0x9dc9f5,
    size: 0.85,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const rainPoints = new THREE.Points(rainGeo, rainMat)
  group.add(rainPoints)

  // 2. Global Clouds
  const cloudGroup = new THREE.Group()
  group.add(cloudGroup)

  const createCloudTexture = () => {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      grad.addColorStop(0, 'rgba(215, 230, 245, 0.78)')
      grad.addColorStop(0.4, 'rgba(180, 200, 220, 0.38)')
      grad.addColorStop(0.8, 'rgba(140, 160, 180, 0.12)')
      grad.addColorStop(1, 'rgba(100, 120, 140, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 128, 128)
    }
    return new THREE.CanvasTexture(canvas)
  }

  const cloudTex = createCloudTexture()
  const cloudMat = new THREE.SpriteMaterial({
    map: cloudTex,
    color: 0xb5c7d8,
    transparent: true,
    opacity: 0.35,
    blending: THREE.NormalBlending,
    depthWrite: false,
  })

  const clouds: THREE.Sprite[] = []
  const cloudConfigs = [
    { x: -35, y: 55, z: -20, scale: 50 },
    { x: 10, y: 62, z: -40, scale: 65 },
    { x: 45, y: 58, z: 15, scale: 55 },
    { x: -15, y: 48, z: 25, scale: 42 },
    { x: 25, y: 50, z: -10, scale: 48 },
  ]

  for (const cfg of cloudConfigs) {
    const sprite = new THREE.Sprite(cloudMat)
    sprite.position.set(cfg.x, cfg.y, cfg.z)
    sprite.scale.set(cfg.scale, cfg.scale * 0.45, 1)
    cloudGroup.add(sprite)
    clouds.push(sprite)
  }

  // 3. Localized Hardware Rain Column + Storm Cloud (directly over hardware sensor!)
  const localGroup = new THREE.Group()
  localGroup.visible = false
  group.add(localGroup)

  const LOCAL_DROPS = 1800
  const localGeo = new THREE.BufferGeometry()
  const localPositions = new Float32Array(LOCAL_DROPS * 3)
  const localVelocities = new Float32Array(LOCAL_DROPS)
  const LOCAL_RADIUS = 16.0
  const LOCAL_HEIGHT = 36.0

  for (let i = 0; i < LOCAL_DROPS; i++) {
    const angle = Math.random() * Math.PI * 2
    const rad = Math.sqrt(Math.random()) * LOCAL_RADIUS
    localPositions[i * 3 + 0] = Math.cos(angle) * rad
    localPositions[i * 3 + 1] = Math.random() * LOCAL_HEIGHT
    localPositions[i * 3 + 2] = Math.sin(angle) * rad
    localVelocities[i] = THREE.MathUtils.randFloat(38.0, 65.0)
  }

  const localPosAttr = new THREE.Float32BufferAttribute(localPositions, 3)
  localPosAttr.setUsage(THREE.DynamicDrawUsage)
  localGeo.setAttribute('position', localPosAttr)

  const localRainMat = new THREE.PointsMaterial({
    color: 0x62d5ff,
    size: 1.05,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const localRainPoints = new THREE.Points(localGeo, localRainMat)
  localGroup.add(localRainPoints)

  // Storm cloud directly hovering above the hardware node
  const localCloudMat = new THREE.SpriteMaterial({
    map: cloudTex,
    color: 0x6e95b8,
    transparent: true,
    opacity: 0.0,
    blending: THREE.NormalBlending,
    depthWrite: false,
  })
  const localCloudA = new THREE.Sprite(localCloudMat)
  localCloudA.position.set(0, LOCAL_HEIGHT + 2, 0)
  localCloudA.scale.set(36, 14, 1)
  localGroup.add(localCloudA)

  const localCloudB = new THREE.Sprite(localCloudMat)
  localCloudB.position.set(5, LOCAL_HEIGHT + 4, -4)
  localCloudB.scale.set(28, 11, 1)
  localGroup.add(localCloudB)

  // Ground raindrop splash halo right at the hardware node
  const splashGeo = new THREE.RingGeometry(1.2, 14.0, 32)
  splashGeo.rotateX(-Math.PI * 0.5)
  const splashMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const splashRing = new THREE.Mesh(splashGeo, splashMat)
  splashRing.position.y = 0.6
  localGroup.add(splashRing)

  let localRainIntensity = 0.0
  let cloudCoverOverride = 0.35

  // 4. Lightning flash simulation
  const lightningLight = new THREE.DirectionalLight(0xd5e5ff, 0)
  lightningLight.position.set(20, 100, 10)
  group.add(lightningLight)

  let lightningTimer = 8.0
  let isFlashing = false
  let flashFrames = 0

  return {
    group,
    setRainIntensity: (intensity: number) => {
      const currentIntensity = Math.max(0, Math.min(1.0, intensity))
      const visibleCount = Math.floor(MAX_RAIN_DROPS * currentIntensity)
      rainGeo.setDrawRange(0, visibleCount)
      rainPoints.visible = visibleCount > 0
      rainMat.opacity = 0.2 + currentIntensity * 0.5
      cloudMat.opacity = Math.max(cloudCoverOverride * 0.5, 0.15 + currentIntensity * 0.35)
    },
    setCloudCover: (cover01: number) => {
      cloudCoverOverride = Math.max(0.05, Math.min(1.0, cover01))
      cloudMat.opacity = 0.08 + cloudCoverOverride * 0.45
    },
    setLocalizedRain: (active: boolean, x: number, groundY: number, z: number, intensity01: number) => {
      localRainIntensity = active ? Math.max(0, Math.min(1.0, intensity01)) : 0.0
      localGroup.position.set(x, groundY, z)
      localGroup.visible = active && localRainIntensity > 0.02
      const count = Math.floor(LOCAL_DROPS * localRainIntensity)
      localGeo.setDrawRange(0, count)
      localRainMat.opacity = 0.35 + localRainIntensity * 0.65
      localCloudMat.opacity = Math.min(0.88, 0.25 + localRainIntensity * 0.65)
      splashMat.opacity = localRainIntensity * 0.35
    },
    update: (delta: number, rainIntensity: number) => {
      const clampedRain = Math.max(0, Math.min(1.0, rainIntensity))

      // Global rain motion
      if (clampedRain > 0.01) {
        const currentPosAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute | undefined
        if (currentPosAttr) {
          const positionsArr = currentPosAttr.array as Float32Array
          const activeCount = Math.floor(MAX_RAIN_DROPS * clampedRain)
          const windX = -12.0 * clampedRain
          const windZ = 4.0 * clampedRain

          for (let i = 0; i < activeCount; i++) {
            const idx = i * 3
            const vel = velocities[i] ?? 100.0
            const curY = positionsArr[idx + 1]
            const curX = positionsArr[idx + 0]
            const curZ = positionsArr[idx + 2]

            if (curY !== undefined && curX !== undefined && curZ !== undefined) {
              const nextY = curY - vel * delta * (0.8 + clampedRain * 0.5)
              const nextX = curX + windX * delta
              const nextZ = curZ + windZ * delta

              if (nextY < rainBounds.yMin) {
                positionsArr[idx + 1] = rainBounds.yMax
                positionsArr[idx + 0] = THREE.MathUtils.randFloat(rainBounds.xMin, rainBounds.xMax)
                positionsArr[idx + 2] = THREE.MathUtils.randFloat(rainBounds.zMin, rainBounds.zMax)
              } else {
                positionsArr[idx + 1] = nextY
                positionsArr[idx + 0] = nextX
                positionsArr[idx + 2] = nextZ
              }
            }
          }
          currentPosAttr.needsUpdate = true
        }
      }

      // Localized Hardware Rain Column motion
      if (localGroup.visible && localRainIntensity > 0.02) {
        const lAttr = localGeo.getAttribute('position') as THREE.BufferAttribute | undefined
        if (lAttr) {
          const arr = lAttr.array as Float32Array
          const activeLocal = Math.floor(LOCAL_DROPS * localRainIntensity)
          for (let i = 0; i < activeLocal; i++) {
            const idx = i * 3
            const vel = localVelocities[i] ?? 48.0
            let ny = (arr[idx + 1] ?? 0) - vel * delta * (0.7 + localRainIntensity * 0.6)
            if (ny < 0) {
              ny = LOCAL_HEIGHT
              const angle = Math.random() * Math.PI * 2
              const rad = Math.sqrt(Math.random()) * LOCAL_RADIUS
              arr[idx + 0] = Math.cos(angle) * rad
              arr[idx + 2] = Math.sin(angle) * rad
            }
            arr[idx + 1] = ny
          }
          lAttr.needsUpdate = true
        }
        const sScale = 0.6 + ((Date.now() * 0.0025) % 0.65)
        splashRing.scale.set(sScale, 1, sScale)
      }

      // Slow cloud drift
      for (let c = 0; c < clouds.length; c++) {
        const cloud = clouds[c]
        if (!cloud) continue
        cloud.position.x += Math.sin(c * 1.5 + Date.now() * 0.0003) * 0.04
        cloud.position.z += 0.02
        if (cloud.position.z > 80) {
          cloud.position.z = -80
        }
      }

      // Lightning flash controller (only during heavy rain)
      const effectiveLightningRain = Math.max(clampedRain, localRainIntensity)
      if (effectiveLightningRain > 0.45) {
        lightningTimer -= delta
        if (lightningTimer <= 0 && !isFlashing) {
          isFlashing = true
          flashFrames = 3
          lightningLight.intensity = (0.8 + Math.random() * 0.8) * effectiveLightningRain
        }
      }

      if (isFlashing) {
        flashFrames--
        if (flashFrames <= 0) {
          lightningLight.intensity = 0
          isFlashing = false
          lightningTimer = THREE.MathUtils.randFloat(10.0, 22.0)
        }
      }
    },
    dispose: () => {
      scene.remove(group)
      rainGeo.dispose()
      rainMat.dispose()
      localGeo.dispose()
      localRainMat.dispose()
      localCloudMat.dispose()
      splashGeo.dispose()
      splashMat.dispose()
      cloudTex.dispose()
      cloudMat.dispose()
    },
  }
}
