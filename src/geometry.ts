import {decorModel,isDecor} from './decor.ts'
import { fixtureParts } from './fixtures.ts'
import { bathBounds } from './finishes.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { BayCover, House, Part, Room, Swing } from './architecture.ts'
import { rad } from './architecture.ts'
import {
  createContactShadowTexture,
  createFurniturePBRMaterial,
  createTilePBR,
  createWallpaperPBR,
  createWoodBumpMap,
  type FurnitureSurface,
} from './materials.ts'
import {
  CLOUD_MODEL_URL_RE,
  defaultBath,
  hardwareColors,
  hasInteractiveModel,
  isRug,
  itemZ,
  type Item,
  type Style,
} from './project.ts'
import palette from '../model/palette.json' with { type: 'json' }

export function dispose(group: T.Object3D) {
  const all = new Set<T.Material | T.BufferGeometry | T.Texture>()
  group.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (!o.geometry.userData?.shared) all.add(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        all.add(m)
        for (const v of Object.values(m))
          if (v instanceof T.Texture && !v.userData?.shared) all.add(v)
      }
    }
  })
  all.forEach((g) => g.dispose())
  group.removeFromParent()
}
function seeded() {
  let n = 253
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296
}
// World-aligned plank joints continue through the open kitchen and hall.
function floorMaps(r: Room, h: House, color: string, withRoughness: boolean) {
  const canvas = document.createElement('canvas'),
    s = 0.146
  canvas.width = Math.ceil(r.w * s)
  canvas.height = Math.ceil(r.d * s)
  const roughC = withRoughness ? document.createElement('canvas') : undefined
  if (roughC) {
    roughC.width = canvas.width
    roughC.height = canvas.height
  }
  const c = canvas.getContext('2d')!,
    rc = roughC?.getContext('2d') ?? undefined,
    seed = seeded()
  const left = r.x - r.w / 2,
    top = r.y - r.d / 2
  c.scale(canvas.width / r.w, canvas.height / r.d)
  c.translate(-left, -top)
  c.fillStyle = color
  c.fillRect(left, top, r.w, r.d)
  if (rc) {
    rc.scale(canvas.width / r.w, canvas.height / r.d)
    rc.translate(-left, -top)
    rc.fillStyle = '#7c7c7c'
    rc.fillRect(left, top, r.w, r.d)
  }
  const wood = r.mat === 'oak',
    W = wood ? 1320 : 390,
    D = wood ? 151 : 390
  for (let i = Math.floor(top / D); i <= (top + r.d) / D; i++) {
    const y = i * D
    for (let x = Math.floor(left / W) * W - (wood ? (i % 3) * 440 : 0); x <= left + r.w; x += W) {
      const s1 = seed(),
        s2 = seed()
      c.fillStyle = s1 > 0.54 ? '#ffffff' : '#603411'
      c.globalAlpha = s2 * (wood ? 0.095 : 0.042)
      c.fillRect(x, y, W, D)
      c.globalAlpha = wood ? 0.16 : 0.4
      c.strokeStyle = wood ? '#826449' : 'white'
      c.lineWidth = wood ? 3 : 6
      c.strokeRect(x, y, W, D)
      if (rc && wood) {
        const rv = Math.round(104 + s1 * 38)
        rc.fillStyle = `rgb(${rv},${rv},${rv})`
        rc.fillRect(x + 1.5, y + 1.5, W - 3, D - 3)
        rc.strokeStyle = '#dadada'
        rc.lineWidth = 3.5
        rc.strokeRect(x, y, W, D)
      }
      if (wood)
        for (let j = 0; j < 26; j++) {
          c.globalAlpha = seed() * 0.052
          c.fillStyle = seed() > 0.48 ? '#7a5028' : '#fff'
          c.fillRect(x + seed() * 280, y + seed() * D, seed() * 1020, 3 + seed() * 6)
        }
    }
  }
  c.globalAlpha = 1
  for (const b of h.solid) {
    if (Math.abs(b.x - r.x) > (r.w + b.w) / 2 + 380 || Math.abs(b.y - r.y) > (r.d + b.d) / 2 + 380)
      continue
    c.shadowColor = 'rgba(44,32,20,.34)'
    c.shadowBlur = 19
    c.fillStyle = 'rgba(46,35,24,.72)'
    c.fillRect(b.x - b.w / 2, b.y - b.d / 2, b.w, b.d)
    c.shadowBlur = 6
    c.fillRect(b.x - b.w / 2, b.y - b.d / 2, b.w, b.d)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const roughnessMap = roughC ? new T.CanvasTexture(roughC) : undefined
  if (roughnessMap) roughnessMap.anisotropy = 4
  return { map, roughnessMap }
}
export type Mode = '3D' | '2D' | 'walk'
export function shell(
  h: House,
  s: Style,
  mode: Mode,
  cut: number,
  lid: boolean,
  onTextureReady?: () => void,
  software = false,
) {
  const group = new T.Group(),
    cache = new Map<string, T.Material>()
  const cube = new T.BoxGeometry(1, 1, 1),
    cyl = new T.CylinderGeometry(0.5, 0.5, 1, 32)
  const floor = mode === '2D',
    walk = mode === 'walk',
    photoreal = s.photoreal !== false && !software,
    bath = s.bath ?? defaultBath()
  const material = (color: string, matName: string, isBathFixture = false): T.Material => {
    const resolvedColor =
      photoreal && !floor && isBathFixture && (matName === 'hardware' || matName === 'steel')
        ? hardwareColors[bath.hardware]
        : color
    const key = `${resolvedColor}:${matName}:${photoreal ? 1 : 0}:${floor ? 1 : 0}`
    if (!cache.has(key)) {
      if (photoreal && !floor && matName === 'china') {
        cache.set(
          key,
          new T.MeshPhysicalMaterial({
            color: resolvedColor,
            roughness: 0.14,
            metalness: 0.02,
            clearcoat: 1,
            clearcoatRoughness: 0.08,
            envMapIntensity: 1.15,
          }),
        )
      } else if (photoreal && !floor && matName === 'glass') {
        cache.set(
          key,
          new T.MeshPhysicalMaterial({
            color: resolvedColor,
            roughness: 0.06,
            metalness: 0.04,
            clearcoat: 1,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            envMapIntensity: 1.35,
          }),
        )
      } else if (photoreal && !floor && (matName === 'hardware' || matName === 'steel')) {
        cache.set(
          key,
          new T.MeshStandardMaterial({
            color: resolvedColor,
            roughness: 0.22,
            metalness: 0.88,
            envMapIntensity: 1.25,
          }),
        )
      } else if (photoreal && !floor && matName === 'stone') {
        cache.set(
          key,
          new T.MeshPhysicalMaterial({
            color: resolvedColor,
            roughness: 0.28,
            metalness: 0.02,
            clearcoat: 0.42,
            clearcoatRoughness: 0.18,
            envMapIntensity: 0.92,
          }),
        )
      } else if (photoreal && !floor && matName === 'cabinet') {
        cache.set(
          key,
          new T.MeshPhysicalMaterial({
            color: resolvedColor,
            roughness: 0.38,
            metalness: 0.02,
            clearcoat: 0.2,
            clearcoatRoughness: 0.36,
            envMapIntensity: 0.68,
          }),
        )
      } else {
        cache.set(
          key,
          new T.MeshStandardMaterial({
            color: resolvedColor,
            roughness: matName === 'stone' ? 0.36 : matName === 'cabinet' ? 0.45 : 0.85,
            transparent: matName === 'glass',
            opacity: matName === 'glass' ? 0.28 : 1,
            depthWrite: matName !== 'glass',
          }),
        )
      }
    }
    return cache.get(key)!
  }
  const cap = material(floor ? '#464c54' : '#f8f6f1', 'wall')
  const wallH = walk ? h.config.height : floor ? 85 : cut === 0 ? h.config.height : cut
  const roomMap = new Map(h.rooms.map((r) => [r.id, r]))
  for (const p of fixtureParts(h,bath.fixtures)) {
    if (
      (p.role === 'ceiling' && !walk && !lid) ||
      (p.role === 'header' && !walk && !lid) ||
      (walk && p.role === 'slider')
    )
      continue
    if (p.role === 'door') continue
    if (p.role === 'trim' && floor) continue
    if (floor && (p.id.endsWith('.sill') || p.id.startsWith('fridge-upper'))) continue
    const wall = p.role === 'wall' || p.mat === 'wall',
      isWindow = ['frame', 'glass', 'slider'].includes(p.role)
    const track = floor && p.id.endsWith('.track')
    let height = p.h
    if (track) height = 40
    if (
      !track &&
      (wall || isWindow || p.role === 'trim' || p.role === 'door') &&
      !lid
    ) {
      height = Math.min(height, wallH - p.z)
      if (height <= 0) continue
    }
    const sf = s.surfaces?.[p.id]
    const color =
      sf?.color ??
      s.overrides[p.id] ??
      p.color ??
      { wall: s.wall, oak: s.oak, ceiling: s.ceiling }[p.mat] ??
      palette[p.mat as keyof typeof palette]
    const isBathFixture = /^(main|en)-/.test(p.owner ?? p.id)
    let mat: T.Material | T.Material[] = material(track ? '#abcfe1' : color, p.mat, isBathFixture)
    if (!floor && (photoreal || s.wallFinish === 'custom') && p.role === 'wall' && p.mat === 'wall') {
      const spanW = Math.max(p.w, p.d)
      const qx = Math.max(0.5, Math.round((spanW / 1000) * 2) / 2)
      const qy = Math.max(0.5, Math.round((height / 1000) * 2) / 2)
      if (sf?.tile) {
        const mKey = `wt:${sf.tile}:${sf.tileSize ?? '600x600'}:${color}:${bath.groutColor}:${bath.groutWidth}:${qx}:${qy}`
        if (!cache.has(mKey)) {
          const tl = createTilePBR(
            sf.tile,
            sf.tileSize ?? '600x600',
            color,
            sf.groutColor ?? bath.groutColor,
            sf.groutWidth ?? bath.groutWidth,
            qx * 1000,
            qy * 1000,
            sf.gloss ?? 0.35,
          )
          cache.set(
            mKey,
            new T.MeshStandardMaterial({
              map: tl.map,
              bumpMap: tl.bumpMap,
              bumpScale: tl.bumpScale,
              roughnessMap: tl.roughnessMap,
              roughness: tl.roughness,
              metalness: 0.05,
              envMapIntensity: 0.9,
            }),
          )
        }
        mat = cache.get(mKey)!
      } else {
        const wpPattern = sf?.wallpaper ?? s.wallFinish ?? 'silk'
        const customImg = sf?.wallpaper ? sf.image : s.wallImage
        const mKey = `wp:${wpPattern}:${color}:${qx}:${qy}:${customImg ? p.id : ''}`
        if (!cache.has(mKey)) {
          const wp = createWallpaperPBR(
            wpPattern,
            color,
            customImg ? spanW : qx * 1000,
            customImg ? height : qy * 1000,
            customImg,
            onTextureReady,
          )
          cache.set(
            mKey,
            new T.MeshStandardMaterial({
              map: wp.map,
              bumpMap: wp.bumpMap,
              bumpScale: wp.bumpScale,
              roughness: wp.roughness,
              metalness: 0.02,
              envMapIntensity: 0.45,
            }),
          )
        }
        mat = cache.get(mKey)!
      }
    }
    if (p.role === 'floor') {
      const r = roomMap.get(p.id)!
      const wet = r.id === 'bath' || r.id === 'ensuite'
      const rsf = wet ? undefined : s.surfaces?.[r.id]
      const floorCol = wet ? bath.floorColor : s.overrides[p.id] ?? rsf?.color ?? color
      let face: T.Material
      if (wet || (!floor && photoreal && rsf?.tile)) {
        const tl = createTilePBR(
          rsf?.tile ?? bath.floorTile,
          rsf?.tileSize ?? bath.floorTileSize,
          floorCol,
          rsf?.groutColor ?? bath.groutColor,
          rsf?.groutWidth ?? bath.groutWidth,
          r.w,
          r.d,
          rsf?.gloss ?? 0.22,
          wet ? bath.floorImage : undefined,
          onTextureReady,
        )
        face = new T.MeshStandardMaterial({
          map: tl.map,
          bumpMap: tl.bumpMap,
          bumpScale: tl.bumpScale,
          roughnessMap: tl.roughnessMap,
          roughness: tl.roughness,
          metalness: 0.06,
          envMapIntensity: 0.9,
        })
      } else {
        const is3dWood = photoreal && !floor && r.mat === 'oak'
        const fm = floorMaps(r, h, floorCol, is3dWood)
        face = is3dWood
          ? new T.MeshPhysicalMaterial({
              map: fm.map,
              roughnessMap: fm.roughnessMap,
              bumpMap: createWoodBumpMap(r.w / 1100, r.d / 1100),
              bumpScale: 0.0046,
              roughness: 0.48,
              metalness: 0.01,
              clearcoat: 0.24,
              clearcoatRoughness: 0.36,
              envMapIntensity: 0.78,
            })
          : new T.MeshStandardMaterial({
              map: fm.map,
              roughness: 0.85,
            })
      }
      mat = [mat, mat, face, mat, mat, mat]
    } else if (wall && !walk) mat = [mat, mat, cap, mat, mat, mat]
    const m = new T.Mesh(p.shape === 'round' ? cyl : cube, mat)
    m.scale.set(
      (p.w / 1000) * (track && p.w < p.d ? 0.55 : 1),
      height / 1000,
      (p.d / 1000) * (track && p.d < p.w ? 0.55 : 1),
    )
    m.position.set(p.x / 1000, ((track ? 0 : p.z) + height / 2) / 1000, p.y / 1000)
    m.rotation.y = -rad(p.a)
    m.receiveShadow = true
    m.castShadow = !floor && !['floor', 'glass', 'slider', 'ceiling', 'header'].includes(p.role)
    m.userData.part = p satisfies Part
    group.add(m)
    // Architectural baseboard molding (걸레받이) along floor-resting walls in 3D & walk modes
    if (!floor && photoreal && p.role === 'wall' && p.mat === 'wall' && p.z === 0 && height >= 140) {
      const skirtH = Math.min(58, height)
      const skirtMat = material('#f0ece3', 'cabinet')
      const skirt = new T.Mesh(cube, skirtMat)
      const widenW = p.w >= p.d ? p.w + 4 : p.w + 14
      const widenD = p.d > p.w ? p.d + 4 : p.d + 14
      skirt.scale.set(widenW / 1000, skirtH / 1000, widenD / 1000)
      skirt.position.set(p.x / 1000, skirtH / 2 / 1000, p.y / 1000)
      skirt.rotation.y = -rad(p.a)
      skirt.receiveShadow = true
      skirt.castShadow = false
      skirt.userData.part = p satisfies Part
      group.add(skirt)
    }
  }
  return group
}
export function createBathDetails(h: House, s: Style, mode: Mode, cut: number, lid: boolean, onTextureReady?: () => void) {
  const group = new T.Group()
  if (mode === '2D') return group
  const bath = s.bath ?? defaultBath()
  const photoreal = s.photoreal !== false
  const walk = mode === 'walk'
  const wallH = walk ? h.config.height : lid ? h.config.height : cut === 0 ? h.config.height : cut
  const topZ = Math.min(wallH, h.config.height)
  if (topZ <= 120) return group

  const tileMat = (wMm: number, hMm: number) => {
    const tl = createTilePBR(
      bath.wallTile,
      bath.wallTileSize,
      bath.wallColor,
      bath.groutColor,
      bath.groutWidth,
      wMm,
      hMm,
      0.34,
      bath.wallImage,
      onTextureReady,
    )
    return new T.MeshStandardMaterial({
      map: tl.map,
      bumpMap: tl.bumpMap,
      bumpScale: tl.bumpScale,
      roughnessMap: tl.roughnessMap,
      roughness: tl.roughness,
      metalness: 0.06,
      envMapIntensity: photoreal ? 0.95 : 0.3,
    })
  }

  for (const roomId of ['bath', 'ensuite'] as const) {
    const r = h.rooms.find((x) => x.id === roomId)
    if (!r) continue
    const {x0,x1,y0,y1} = bathBounds(h,r)
    const prefix = roomId === 'bath' ? 'bath' : 'ensuite'
    const door = h.doors.find((d) => d.id.startsWith(prefix))
    const addTilePanel = (cx: number, cy: number, pw: number, pd: number, zBot: number, zTop: number) => {
      const ph = zTop - zBot
      if (ph < 40 || pw < 20 && pd < 20) return
      const span = Math.max(pw, pd)
      const mesh = new T.Mesh(new T.BoxGeometry(pw / 1000, ph / 1000, pd / 1000), tileMat(span, ph))
      mesh.position.set(cx / 1000, (zBot + ph / 2) / 1000, cy / 1000)
      mesh.receiveShadow = true
      group.add(mesh)
    }
    const splitSpan = (start: number, end: number, axisFixed: number, horizontal: boolean) => {
      const t = 8
      if (!door || (horizontal ? Math.abs(door.y - axisFixed) > 120 : Math.abs(door.x - axisFixed) > 120)) {
        if (horizontal) addTilePanel((start + end) / 2, axisFixed, end - start, t, 0, topZ)
        else addTilePanel(axisFixed, (start + end) / 2, t, end - start, 0, topZ)
        return
      }
      const dCenter = horizontal ? door.x : door.y
      // Door hinge is at one edge of the opening; find opening span using adjacent jamb/door radius
      const dir = horizontal
        ? Math.cos(rad(door.start)) >= 0
          ? 1
          : -1
        : Math.sin(rad(door.start)) >= 0
          ? 1
          : -1
      const a = Math.min(dCenter, dCenter + dir * door.r)
      const b = Math.max(dCenter, dCenter + dir * door.r)
      if (a - start > 30) {
        if (horizontal) addTilePanel((start + a) / 2, axisFixed, a - start, t, 0, topZ)
        else addTilePanel(axisFixed, (start + a) / 2, t, a - start, 0, topZ)
      }
      if (end - b > 30) {
        if (horizontal) addTilePanel((b + end) / 2, axisFixed, end - b, t, 0, topZ)
        else addTilePanel(axisFixed, (b + end) / 2, t, end - b, 0, topZ)
      }
      if (topZ > h.config.doorTop) {
        if (horizontal) addTilePanel((a + b) / 2, axisFixed, b - a, t, h.config.doorTop, topZ)
        else addTilePanel(axisFixed, (a + b) / 2, t, b - a, h.config.doorTop, topZ)
      }
    }

    splitSpan(x0, x1, y0 + 4, true)
    splitSpan(x0, x1, y1 - 4, true)
    splitSpan(y0, y1, x0 + 4, false)
    splitSpan(y0, y1, x1 - 4, false)

    // Illuminated mirror cabinet mounted behind the basin
    const basin = h.builtIns.find((b) => b.id === (roomId === 'bath' ? 'main-basin' : 'en-basin'))
    if (basin && !basin.hidden && topZ > 1550) {
      const dists = [
        { side: 'w' as const, d: Math.abs(basin.x - x0) },
        { side: 'e' as const, d: Math.abs(basin.x - x1) },
        { side: 'n' as const, d: Math.abs(basin.y - y0) },
        { side: 's' as const, d: Math.abs(basin.y - y1) },
      ].sort((a, b) => a.d - b.d)
      const back = dists[0].side
      const cab = new T.Group()
      const cabW = (back === 'n' || back === 's' ? Math.max(580, basin.w * 1.15) : Math.max(580, basin.d * 1.15)) / 1000
      const cabH = Math.min(0.76, (topZ - 1160) / 1000)
      const cabD = 0.14
      const frame = bath.fixtures?.mirror
      const framed = frame === 'oak' || frame === 'dark'
      const body = new T.Mesh(
        new T.BoxGeometry(cabW, cabH, cabD),
        new T.MeshStandardMaterial({ color: frame==='oak'?'#bc9168':frame==='dark'?'#252629':'#f3f1ec', roughness: 0.45, metalness: 0.05 }),
      )
      body.castShadow = true
      cab.add(body)
      const mirror = new T.Mesh(
        new T.BoxGeometry(cabW * (framed?0.88:0.96), cabH * (framed?0.90:0.95), 0.012),
        new T.MeshPhysicalMaterial({
          color: '#e8eef5',
          metalness: 0.96,
          roughness: 0.04,
          clearcoat: 1,
          envMapIntensity: 1.9,
        }),
      )
      mirror.position.z = cabD / 2 + 0.006
      cab.add(mirror)
      if (bath.shelfDepth) {
        const depth=bath.shelfDepth / 1000
        const shelf=new T.Mesh(new T.BoxGeometry(cabW,0.018,depth),
          new T.MeshStandardMaterial({color:hardwareColors[bath.hardware],roughness:0.32,metalness:0.55}))
        shelf.position.set(0,-cabH / 2 - 0.09,(depth - cabD) / 2)
        shelf.castShadow=true
        cab.add(shelf)
      }
      if (bath.mirrorLed) {
        const tint = bath.ledKelvin===6000 ? '#ebf4ff' : bath.ledKelvin===4000 ? '#fff1dc' : '#ffd79b'
        const ledMat = new T.MeshStandardMaterial({
          color: tint,
          emissive: new T.Color(tint),
          emissiveIntensity: 2.1,
          roughness: 0.2,
        })
        for (const ly of [-cabH / 2 - 0.012, cabH / 2 + 0.012]) {
          const strip = new T.Mesh(new T.BoxGeometry(cabW * 0.92, 0.018, 0.025), ledMat)
          strip.position.set(0, ly, cabD * 0.35)
          cab.add(strip)
        }
        const ledLight = new T.PointLight(tint, photoreal ? 1.5 : 0.7, 2.8, 1.5)
        ledLight.position.set(0, 0, cabD / 2 + 0.18)
        cab.add(ledLight)
      }
      const mountY = (1180 + cabH * 500) / 1000
      if (back === 'n') cab.position.set(basin.x / 1000, mountY, (y0 + 10) / 1000 + cabD / 2)
      else if (back === 's') {
        cab.position.set(basin.x / 1000, mountY, (y1 - 10) / 1000 - cabD / 2)
        cab.rotation.y = Math.PI
      } else if (back === 'w') {
        cab.position.set((x0 + 10) / 1000 + cabD / 2, mountY, basin.y / 1000)
        cab.rotation.y = Math.PI / 2
      } else {
        cab.position.set((x1 - 10) / 1000 - cabD / 2, mountY, basin.y / 1000)
        cab.rotation.y = -Math.PI / 2
      }
      group.add(cab)
    }

    // Shower partition (glass screen / tiled half-wall / none)
    if (bath.partition !== 'none') {
      const hwMat = new T.MeshStandardMaterial({
        color: hardwareColors[bath.hardware],
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25,
      })
      const glassMat = new T.MeshPhysicalMaterial({
        color: '#d8e6ef',
        roughness: 0.06,
        metalness: 0.05,
        clearcoat: 1,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        envMapIntensity: 1.35,
      })
      if (roomId === 'bath') {
        const tub = h.builtIns.find((b) => b.id === 'main-tub' && !b.hidden)
        if (basin && tub) {
          const dir = Math.sign(basin.x - tub.x) || 1
          const px = (tub.x + dir * (tub.w / 2 + 32)) / 1000
          const pz = (y0 + 380) / 1000
          const screenLen = 0.72
          if (bath.partition === 'glass') {
            const screenH = Math.min(1.42, (topZ - tub.h) / 1000)
            if (screenH > 0.25) {
              const glass = new T.Mesh(new T.BoxGeometry(0.012, screenH, screenLen), glassMat)
              glass.position.set(px, tub.h / 1000 + screenH / 2, pz)
              const post = new T.Mesh(new T.BoxGeometry(0.026, screenH + 0.02, 0.026), hwMat)
              post.position.set(px, tub.h / 1000 + screenH / 2, y0 / 1000 + 0.02)
              group.add(glass, post)
            }
          } else {
            const wallP = Math.min(1.18, topZ / 1000)
            const brick = new T.Mesh(new T.BoxGeometry(0.075, wallP, screenLen), tileMat(720, wallP * 1000))
            brick.position.set(px, wallP / 2, pz)
            brick.castShadow = true
            brick.receiveShadow = true
            group.add(brick)
          }
        }
      } else {
        const wc = h.builtIns.find((b) => b.id === 'en-wc' && !b.hidden)
        if (basin) {
          const anchorX = Math.abs(basin.x - x0) < Math.abs(basin.x - x1) ? x0 : x1
          const dir = anchorX === x0 ? 1 : -1
          const screenLen = Math.min(0.86, (x1 - x0) * 0.00056)
          const py = ((wc && wc.y < basin.y ? basin.y + basin.d / 2 + 55 : basin.y - basin.d / 2 - 55)) / 1000
          const px = (anchorX + dir * (screenLen * 500 + 10)) / 1000
          if (bath.partition === 'glass') {
            const screenH = Math.min(1.92, topZ / 1000)
            const glass = new T.Mesh(new T.BoxGeometry(screenLen, screenH, 0.012), glassMat)
            glass.position.set(px, screenH / 2, py)
            const post = new T.Mesh(new T.BoxGeometry(0.026, screenH, 0.026), hwMat)
            post.position.set((anchorX + dir * 20) / 1000, screenH / 2, py)
            group.add(glass, post)
          } else {
            const wallP = Math.min(1.22, topZ / 1000)
            const brick = new T.Mesh(
              new T.BoxGeometry(screenLen, wallP, 0.075),
              tileMat(screenLen * 1000, wallP * 1000),
            )
            brick.position.set(px, wallP / 2, py)
            brick.castShadow = true
            brick.receiveShadow = true
            group.add(brick)
          }
        }
      }
    }
  }
  return group
}
export function createInteriorLights(h: House, s: Style, mode: Mode, software = false) {
  const group = new T.Group()
  if (mode === '2D' || (!s.lighting && (s.photoreal === false || (software && mode === '3D')))) return group
  const warmCol = new T.Color('#fff4e4').lerp(new T.Color('#ffd399'), s.warm)
  const ceilY = Math.max(1.75, (h.config.height - 90) / 1000)
  if (s.lighting) {
    for (const r of h.rooms) {
      if (!['living', 'master', 'bath', 'ensuite', 'west', 'east', 'kitchen', 'hall', 'entry'].includes(r.id))
        continue
      const isBath = r.id === 'bath' || r.id === 'ensuite'
      const base = isBath ? 0.72 : r.id === 'living' ? 0.65 : 0.52
      const light = new T.PointLight(warmCol, base, isBath ? 4.8 : 7.8, 1.55)
      light.position.set(r.x / 1000, ceilY, r.y / 1000)
      light.userData.baseIntensity = base
      group.add(light)
    }
    return group
  }
  const roomScale = mode === '3D' ? 0.45 : 1
  for (const r of h.rooms) {
    if (!['living', 'master', 'bath'].includes(r.id)) continue
    const isBath = r.id === 'bath'
    const base = (isBath ? 0.72 : r.id === 'living' ? 0.65 : 0.55) * roomScale
    const light = new T.PointLight(warmCol, base, isBath ? 5.2 : 8.5, 1.5)
    light.position.set(r.x / 1000, ceilY, r.y / 1000)
    light.userData.baseIntensity = base
    group.add(light)
  }
  // Natural cool-daylight south window bounce portal in 3D & walk modes on hardware GPU
  if (!software) {
    const living = h.rooms.find((r) => r.id === 'living')
    if (living) {
      const portalBase = mode === '3D' ? 0.38 : 0.48
      const portal = new T.PointLight(new T.Color('#edf4ff'), portalBase, 9.5, 1.45)
      portal.position.set(living.x / 1000, 1.4, (living.y + living.d * 0.4) / 1000)
      portal.userData.baseIntensity = portalBase
      group.add(portal)
    }
  }
  return group
}
const shade = (color: string, l: number) => '#' + new T.Color(color).multiplyScalar(l).getHexString()
export type CoverRig = {
  cloth: T.Mesh
  hem: T.Mesh
  roll: T.Mesh
  topY: number
  clothH: number
  baseRadius: number
}
export function applyCover(group: T.Object3D, t: number) {
  const rig = group.userData.cover as CoverRig | undefined
  if (!rig) return
  const u = Math.max(0, Math.min(1, t))
  const eased = u * u * (3 - 2 * u)
  const sy = Math.max(0.04, 1 - 0.94 * eased)
  rig.cloth.scale.y = sy
  rig.cloth.position.y = rig.topY - (rig.clothH * sy) / 2
  rig.hem.position.y = rig.topY - rig.clothH * sy
  const r = rig.baseRadius * (1 + 0.65 * eased)
  rig.roll.scale.x = r
  rig.roll.scale.z = r
}
export function createBayCover(c: BayCover, mode: Mode) {
  const group = new T.Group()
  group.position.set(c.x / 1000, 0, c.y / 1000)
  const floor = mode === '2D'
  const coverW = (c.width - 10) / 1000
  const topY = floor ? 0.085 : c.topZ / 1000
  const clothH = floor ? 0.065 : (c.topZ - c.bottomZ) / 1000
  const baseRadius = floor ? 0.024 : 0.032
  const linenCanvas = document.createElement('canvas')
  linenCanvas.width = 128
  linenCanvas.height = 128
  const lctx = linenCanvas.getContext('2d')!
  lctx.fillStyle = '#efe9dd'
  lctx.fillRect(0, 0, 128, 128)
  for (let x = 0; x < 128; x += 4) {
    lctx.fillStyle = x % 8 === 0 ? 'rgba(130, 114, 92, 0.08)' : 'rgba(255, 255, 255, 0.08)'
    lctx.fillRect(x, 0, 2, 128)
  }
  for (let y = 0; y < 128; y += 6) {
    lctx.fillStyle = 'rgba(120, 106, 86, 0.06)'
    lctx.fillRect(0, y, 128, 2)
  }
  const linenMap = new T.CanvasTexture(linenCanvas)
  linenMap.colorSpace = T.SRGBColorSpace
  linenMap.wrapS = linenMap.wrapT = T.RepeatWrapping
  linenMap.repeat.set(3, 6)
  const linenMat = new T.MeshStandardMaterial({
    map: linenMap,
    roughness: 0.94,
    metalness: 0,
    transparent: floor,
    opacity: floor ? 0.68 : 1,
  })
  const cloth = new T.Mesh(new T.BoxGeometry(0.014, clothH, coverW), linenMat)
  cloth.position.set(0, topY - clothH / 2, 0)
  cloth.castShadow = !floor
  cloth.receiveShadow = true
  cloth.userData.bayCover = true
  group.add(cloth)
  const roll = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 24), linenMat)
  roll.rotation.x = Math.PI / 2
  roll.scale.set(baseRadius, coverW + 0.012, baseRadius)
  roll.position.set(0, topY + 0.008, 0)
  roll.castShadow = !floor
  roll.userData.bayCover = true
  group.add(roll)
  const barMat = new T.MeshStandardMaterial({ color: '#8c8478', roughness: 0.45, metalness: 0.2 })
  for (const s of [-1, 1]) {
    const bracket = new T.Mesh(new T.BoxGeometry(0.036, 0.036, 0.018), barMat)
    bracket.position.set(0, topY, s * (coverW / 2 + 0.006))
    bracket.userData.bayCover = true
    group.add(bracket)
  }
  const hemMat = new T.MeshStandardMaterial({ color: '#cbbba4', roughness: 0.65, metalness: 0.05 })
  const hem = new T.Mesh(new T.BoxGeometry(0.022, 0.022, coverW + 0.01), hemMat)
  hem.position.set(0, topY - clothH, 0)
  hem.castShadow = !floor
  hem.userData.bayCover = true
  group.add(hem)
  group.userData.cover = { cloth, hem, roll, topY, clothH, baseRadius } satisfies CoverRig
  applyCover(group, 0)
  return group
}
export type DoorRig = {
  id: string
  swing: Swing
  pivot: T.Group
  leafMat: T.MeshStandardMaterial
  baseColor: string
}
export function applyDoor(rig: DoorRig, t: number) {
  const u = Math.max(0, Math.min(1, t))
  const eased = u * u * (3 - 2 * u)
  const angle = rig.swing.start + (rig.swing.end - rig.swing.start) * eased
  rig.pivot.rotation.y = -rad(angle)
}
export function createDoors(h: House, s: Style, mode: Mode, cut: number, lid: boolean) {
  const group = new T.Group()
  const rigs = new Map<string, DoorRig>()
  const floor = mode === '2D',
    walk = mode === 'walk'
  const wallH = walk ? h.config.height : floor ? 85 : cut === 0 ? h.config.height : cut
  const partMap = new Map(h.parts.map((p) => [p.id, p]))
  for (const d of h.doors) {
    const leafPart = partMap.get(d.id + '.leaf')
    if (!leafPart) continue
    const leafH = !lid ? Math.min(leafPart.h, wallH - leafPart.z) : leafPart.h
    if (leafH <= 0) continue
    const pivot = new T.Group()
    pivot.position.set(d.x / 1000, 0, d.y / 1000)
    pivot.userData.doorId = d.id
    const baseColor =
      s.overrides[leafPart.id] ??
      leafPart.color ??
      palette[leafPart.mat as keyof typeof palette]
    const leafMat = new T.MeshStandardMaterial({ color: baseColor, roughness: 0.78 })
    const leaf = new T.Mesh(new T.BoxGeometry((d.r - 12) / 1000, leafH / 1000, 0.038), leafMat)
    leaf.position.set(d.r / 2 / 1000, (leafPart.z + leafH / 2) / 1000, 0)
    leaf.castShadow = !floor
    leaf.receiveShadow = true
    leaf.userData.part = leafPart
    leaf.userData.doorId = d.id
    pivot.add(leaf)
    const handlePart = partMap.get(d.id + '.handle')
    if (handlePart) {
      const handleH = !lid ? Math.min(handlePart.h, wallH - handlePart.z) : handlePart.h
      if (handleH > 0) {
        const handleColor =
          s.overrides[handlePart.id] ??
          handlePart.color ??
          palette[handlePart.mat as keyof typeof palette]
        const handleMat = new T.MeshStandardMaterial({ color: handleColor, roughness: 0.35, metalness: 0.45 })
        const handle = new T.Mesh(new T.BoxGeometry(0.11, handleH / 1000, 0.104), handleMat)
        handle.position.set((d.r - 95) / 1000, (handlePart.z + handleH / 2) / 1000, 0)
        handle.castShadow = !floor
        handle.receiveShadow = true
        handle.userData.part = handlePart
        handle.userData.doorId = d.id
        pivot.add(handle)
      }
    }
    const rig: DoorRig = { id: d.id, swing: d, pivot, leafMat, baseColor }
    rigs.set(d.id, rig)
    group.add(pivot)
  }
  return { group, rigs }
}
export type FridgeDoorRig = {
  pivot: T.Group
  maxAngle: number
}
export type LiftTopRig = {
  topGroup: T.Group
  arms: T.Mesh[]
  baseY: number
  liftY: number
  liftZ: number
}
export type SlidingDoorRig = {
  group: T.Group
  baseX: number
  slideX: number
}
export type LampLightRig = {
  shadeMat: T.MeshStandardMaterial
  bulbMat: T.MeshStandardMaterial
  halo: T.Mesh
  pointLight: T.PointLight
  baseIntensity: number
}
export type SpeakerAudioRig = {
  ledMat: T.MeshStandardMaterial
  waves: T.Mesh[]
}
export function animateSpeakerWaves(group: T.Object3D, timeMs: number, level: number) {
  const spk = group.userData.speakerAudio as SpeakerAudioRig | undefined
  if (!spk) return
  if (level <= 0.01) {
    for (const ring of spk.waves) ring.visible = false
    return
  }
  spk.waves.forEach((ring, idx) => {
    const phase = ((timeMs / 950) + idx * 0.5) % 1
    const s = 0.65 + phase * 1.45
    ring.scale.setScalar(s)
    ring.visible = true
    ;(ring.material as T.MeshBasicMaterial).opacity = (1 - phase) * 0.52 * level
  })
}
export function applyFridgeDoors(group: T.Object3D, t: number, maxAngleRad?: number) {
  const u = Math.max(0, Math.min(1, t))
  const eased = u * u * (3 - 2 * u)
  const rigs = group.userData.fridgeDoors as FridgeDoorRig[] | undefined
  if (rigs) {
    for (const rig of rigs) {
      const ang = maxAngleRad !== undefined ? Math.sign(rig.maxAngle) * maxAngleRad : rig.maxAngle
      rig.pivot.rotation.y = ang * eased
    }
  }
  const lift = group.userData.liftTop as LiftTopRig | undefined
  if (lift) {
    const dir = Math.sign(lift.liftZ) || 1
    lift.topGroup.position.y = lift.baseY + lift.liftY * eased
    lift.topGroup.position.z = lift.liftZ * eased
    for (const arm of lift.arms) arm.rotation.x = -dir * 0.58 * (1 - eased)
  }
  const sliders = group.userData.slidingDoors as SlidingDoorRig[] | undefined
  if (sliders) {
    for (const s of sliders) s.group.position.x = s.baseX + s.slideX * eased
  }
  const lamp = group.userData.lampLight as LampLightRig | undefined
  if (lamp) {
    lamp.shadeMat.emissiveIntensity = 1.35 * eased
    lamp.bulbMat.emissiveIntensity = 2.4 * eased
    lamp.halo.visible = eased > 0.01
    ;(lamp.halo.material as T.MeshBasicMaterial).opacity = 0.22 * eased
    lamp.pointLight.intensity = lamp.baseIntensity * eased
  }
  const spk = group.userData.speakerAudio as SpeakerAudioRig | undefined
  if (spk) {
    spk.ledMat.emissiveIntensity = 2.1 * eased
    if (eased <= 0.01) for (const ring of spk.waves) ring.visible = false
  }
}
export function furniture(f: Item, options: { renderDetail?: boolean } = {}) {
  const attachShadow = (target: T.Group) => {
    if (
      f.kind === 'homeTv' ||
      isRug(f.kind) ||
      itemZ(f) > 0 ||
      typeof document === 'undefined'
    )
      return target
    const w = f.w / 1000,
      d = f.d / 1000
    const roundBase = [
      'oliveTree',
      'strelitzia',
      'budVase',
      'monstera',
      'bonsaiPine',
      'rubberTree',
      'ceramicVaseSet',
      'mushroomLamp',
      'arcFloorLamp',
      'pleatedLamp',
      'boucleChair',
      'travertineTable',
      'islandStool',
      'knitPouf',
      'roundDining',
      'lamp',
      'homeFloorLamp',
    ].includes(f.kind)
    const map = createContactShadowTexture(roundBase)
    if (!map) return target
    const spread = roundBase ? 1.12 : 1.14
    const shadow = new T.Mesh(
      new T.PlaneGeometry(w * spread, d * spread),
      new T.MeshBasicMaterial({
        map,
        opacity: roundBase ? 0.36 : 0.3,
        transparent: true,
        depthWrite: false,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.001
    target.add(shadow)
    return target
  }
  if (isDecor(f.kind)) return attachShadow(decorModel(f, !!options.renderDetail))
  const root = new T.Group(),
    w = f.w / 1000,
    d = f.d / 1000,
    h = f.h / 1000,
    C = f.color
  type MatOpts = {
    roughness?: number
    metalness?: number
    opacity?: number
    surface?: FurnitureSurface
    clearcoat?: number
    sheen?: number
    doubleSided?: boolean
  }
  const baseSurface: FurnitureSurface = isRug(f.kind)
    ? 'rug'
    : f.material === '가죽'
      ? 'leather'
      : f.material === '패브릭'
        ? 'cloth'
        : f.material === '금속'
          ? 'metal'
          : f.material === '우드'
            ? 'oak'
            : 'painted'
  const mats = new Map<string, T.MeshStandardMaterial>()
  const mat = (color: string, opts?: MatOpts) => {
    const surface: FurnitureSurface =
      opts?.surface ??
      (opts?.opacity !== undefined && opts.opacity < 0.65
        ? 'furniture-glass'
        : opts?.metalness !== undefined && opts.metalness >= 0.42
          ? 'metal'
          : opts?.metalness !== undefined && opts.metalness <= 0.12 && baseSurface === 'metal'
            ? 'painted'
            : baseSurface)
    const key = color + ':' + surface + ':' + JSON.stringify(opts ?? {})
    if (!mats.has(key)) {
      mats.set(
        key,
        createFurniturePBRMaterial(color, surface, {
          roughness: opts?.roughness,
          metalness: opts?.metalness,
          opacity: opts?.opacity,
          clearcoat: opts?.clearcoat,
          sheen: opts?.sheen,
          doubleSided: opts?.doubleSided,
        }),
      )
    }
    return mats.get(key)!
  }
  // Fractions keep the visual body inside the product envelope while resizing.
  const addTo = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    W: number,
    D: number,
    H: number,
    color = C,
    radius = 0.014,
    round = false,
    matOpts?: MatOpts,
  ) => {
    const a = W * w,
      b = H * h,
      c = D * d
    const geo = round
      ? new T.CylinderGeometry(0.5, 0.5, 1, options.renderDetail ? 56 : 32)
      : new RoundedBoxGeometry(a, b, c, options.renderDetail ? 6 : 3, Math.min(radius, a / 2, b / 2, c / 2))
    const mesh = new T.Mesh(geo, mat(color, matOpts))
    if (round) mesh.scale.set(a, b, c)
    mesh.position.set(x * w, (z + H / 2) * h, y * d)
    mesh.castShadow = !(matOpts?.opacity !== undefined && matOpts.opacity < 1)
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const add = (
    x: number,
    y: number,
    z: number,
    W: number,
    D: number,
    H: number,
    color = C,
    radius = 0.014,
    round = false,
    matOpts?: MatOpts,
  ) => addTo(root, x, y, z, W, D, H, color, radius, round, matOpts)
  const addTaperLeg = (
    x: number,
    y: number,
    z: number,
    H: number,
    rTop: number,
    rBot: number,
    color: string,
    tiltX = 0,
    tiltZ = 0,
    matOpts: MatOpts = { surface: 'oak', roughness: 0.46 },
  ) => {
    const geo = new T.CylinderGeometry(rTop, rBot, H * h, options.renderDetail ? 28 : 18)
    const mesh = new T.Mesh(geo, mat(color, matOpts))
    mesh.position.set(x * w, (z + H / 2) * h, y * d)
    mesh.rotation.x = tiltX
    mesh.rotation.z = tiltZ
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const sculptedCushion = (
    x: number,
    y: number,
    z: number,
    W: number,
    D: number,
    H: number,
    color: string,
    radius: number,
    seamPlane: 'seat' | 'back',
    surf: FurnitureSurface,
    withPiping = true,
  ) => {
    const sx = W * w,
      sy = H * h,
      sz = D * d
    const bevel = Math.min(radius, sx / 2, sy / 2, sz / 2)
    const segs = options.renderDetail ? 12 : 7
    const detail = new RoundedBoxGeometry(sx, sy, sz, segs, bevel)
    const pos = detail.attributes.position
    const normals = detail.attributes.normal
    for (let j = 0; j < pos.count; j++) {
      const px = pos.getX(j),
        py = pos.getY(j),
        pz = pos.getZ(j)
      const nx = normals.getX(j),
        ny = normals.getY(j),
        nz = normals.getZ(j)
      const u = (2 * px) / Math.max(sx, 1e-5)
      const v = seamPlane === 'seat' ? (2 * pz) / Math.max(sz, 1e-5) : (2 * py) / Math.max(sy, 1e-5)
      const facing = seamPlane === 'seat' ? Math.max(0, ny) : Math.max(0, nz)
      const edge = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v)
      const crease =
        Math.min(0.0028, bevel * 0.065) *
        facing *
        edge *
        Math.pow(Math.sin(12 * u + 2 * Math.sin(5 * v)), 8) *
        (0.35 + 0.65 * Math.pow(Math.abs(v), 2))
      pos.setXYZ(j, px - crease * nx, py - crease * ny, pz - crease * nz)
    }
    pos.needsUpdate = true
    detail.computeVertexNormals()
    detail.computeBoundingBox()
    detail.computeBoundingSphere()
    const m = new T.Mesh(detail, mat(color, { surface: surf }))
    m.position.set(x * w, (z + H / 2) * h, y * d)
    m.userData.studioMaterial = surf
    m.castShadow = true
    m.receiveShadow = true
    root.add(m)
    if (withPiping) {
      const A = sx / 2,
        B = (seamPlane === 'seat' ? sz : sy) / 2
      const thread = Math.min(0.0013, A * 0.03, B * 0.03)
      const aa = A - thread * 0.9,
        bb = B - thread * 0.9
      const r = Math.max(thread, Math.min(bevel, aa, bb))
      const points: T.Vector3[] = []
      const arcSegs = options.renderDetail ? 12 : 7
      for (let k = 0; k < 4; k++) {
        const mid = (k * Math.PI) / 2 + Math.PI / 4
        const cx = Math.sign(Math.cos(mid)) * (aa - r)
        const cy = Math.sign(Math.sin(mid)) * (bb - r)
        for (let j = 0; j <= arcSegs; j++) {
          const ang = (k * Math.PI) / 2 + (j * Math.PI) / (2 * arcSegs)
          const xx = cx + r * Math.cos(ang)
          const yy = cy + r * Math.sin(ang)
          points.push(seamPlane === 'seat' ? new T.Vector3(xx, 0, yy) : new T.Vector3(xx, yy, 0))
        }
      }
      const piping = new T.Mesh(
        new T.TubeGeometry(
          new T.CatmullRomCurve3(points, true, 'centripetal'),
          options.renderDetail ? 128 : 64,
          thread,
          options.renderDetail ? 8 : 6,
          true,
        ),
        mat(shade(color, 0.86), { surface: surf, roughness: surf === 'leather' ? 0.54 : 0.88 }),
      )
      piping.userData.studioMaterial = surf
      piping.castShadow = true
      piping.receiveShadow = true
      m.add(piping)
    }
    return m
  }
  const addShape = (
    parent: T.Object3D,
    geo: T.BufferGeometry,
    px: number,
    py: number,
    pz: number,
    sx: number,
    sy: number,
    sz: number,
    color: string,
    matOpts?: MatOpts,
  ) => {
    const mesh = new T.Mesh(geo, mat(color, matOpts))
    mesh.scale.set(sx, sy, sz)
    mesh.position.set(px * w, pz * h, py * d)
    mesh.castShadow = !(matOpts?.opacity !== undefined && matOpts.opacity < 1)
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const georgiaBottle = (parent: T.Object3D, x: number, y: number, z: number, bw = 0.072, bh = 0.24) => {
    const bottleOpts = { roughness: 0.16, metalness: 0.1 }
    const capOpts = { roughness: 0.35, metalness: 0.06 }
    const rw = bw / w,
      rd = bw / d,
      rh = bh / h
    addTo(parent, x, y, z, rw, rd, rh * 0.68, '#140d0a', 0, true, bottleOpts)
    addTo(parent, x, y, z + rh * 0.66, rw * 0.72, rd * 0.72, rh * 0.16, '#1a110d', 0, true, bottleOpts)
    addTo(parent, x, y, z + rh * 0.81, rw * 0.38, rd * 0.38, rh * 0.07, '#140d0a', 0, true, bottleOpts)
    addTo(parent, x, y, z + rh * 0.88, rw * 0.42, rd * 0.42, rh * 0.12, '#0c0d10', 0, true, capOpts)
  }
  const dark = shade(C, 0.73),
    light = shade(C, 1.15),
    legs = '#735641',
    steel = '#444a51'
  const gamingMonitor = (cx: number, cy: number, baseZ: number, mw: number, md: number, mh: number) => {
    const bezel = '#14171c',
      stand = '#1d2128',
      rgb = '#38bdf8',
      standOpts = { roughness: 0.35, metalness: 0.5 },
      rgbOpts = { roughness: 0.2, metalness: 0.2 },
      screenOpts = { roughness: 0.16, metalness: 0.1 }
    for (const s of [-1, 1]) {
      const leg = add(
        cx + s * mw * 0.14,
        cy + md * 0.08,
        baseZ,
        mw * 0.24,
        md * 0.09,
        mh * 0.04,
        stand,
        0.005,
        false,
        standOpts,
      )
      leg.rotation.y = s * -0.42
    }
    add(cx, cy - md * 0.22, baseZ + mh * 0.03, mw * 0.08, md * 0.16, mh * 0.54, stand, 0.006, false, standOpts)
    add(cx, cy - md * 0.31, baseZ + mh * 0.12, mw * 0.025, md * 0.03, mh * 0.34, rgb, 0.003, false, rgbOpts)
    const screenZ = baseZ + mh * 0.22,
      screenH = mh * 0.77,
      centerY = cy - md * 0.06
    add(cx, centerY, screenZ, mw * 0.36, md * 0.08, screenH, bezel, 0.006, false, standOpts)
    add(
      cx,
      centerY + md * 0.038,
      screenZ + screenH * 0.03,
      mw * 0.35,
      md * 0.02,
      screenH * 0.94,
      '#111927',
      0.003,
      false,
      screenOpts,
    )
    add(cx, centerY + md * 0.046, screenZ + screenH * 0.14, mw * 0.28, md * 0.01, screenH * 0.12, rgb, 0.002, false, rgbOpts)
    for (const s of [-1, 1]) {
      const wx = cx + s * mw * 0.335,
        wy = centerY + md * 0.08,
        wingW = mw * 0.33
      const backWing = add(wx, wy, screenZ, wingW, md * 0.08, screenH, bezel, 0.006, false, standOpts)
      backWing.rotation.y = -s * 0.18
      const frontWing = add(
        wx,
        wy + md * 0.036,
        screenZ + screenH * 0.03,
        wingW * 0.96,
        md * 0.02,
        screenH * 0.94,
        '#111927',
        0.003,
        false,
        screenOpts,
      )
      frontWing.rotation.y = -s * 0.18
    }
  }
  switch (f.kind) {
    case 'sofa': {
      const oakOpt: MatOpts = { surface: 'oak', roughness: 0.44 }
      const brassOpt: MatOpts = { surface: 'metal', roughness: 0.24, metalness: 0.84 }
      for (const sx of [-0.43, 0.43])
        for (const sy of [-0.38, 0.38]) {
          addTaperLeg(sx, sy, 0.02, 0.13, 0.023, 0.015, '#8b6847', sy * 0.05, -sx * 0.04, oakOpt)
          addTaperLeg(sx, sy, 0, 0.022, 0.0155, 0.014, '#c29d63', 0, 0, brassOpt)
        }
      add(0, 0, 0.125, 0.94, 0.9, 0.032, '#8b6847', 0.008, false, oakOpt)
      add(0, -0.01, 0.15, 0.975, 0.94, 0.2, dark, 0.045, false, { surface: 'cloth' })
      add(0, -0.425, 0.15, 0.975, 0.13, 0.72, dark, 0.048, false, { surface: 'cloth' })
      for (const i of [-1, 1]) {
        add(0.456 * i, 0.01, 0.16, 0.088, 0.96, 0.52, C, 0.052, false, { surface: 'cloth' })
        sculptedCushion(0.448 * i, 0.02, 0.62, 0.098, 0.86, 0.095, light, 0.045, 'seat', 'cloth', false)
      }
      for (const i of [-1, 0, 1]) {
        sculptedCushion(0.272 * i, 0.105, 0.34, 0.268, 0.76, 0.205, light, 0.058, 'seat', 'cloth')
        sculptedCushion(0.272 * i, -0.305, 0.44, 0.268, 0.25, 0.54, C, 0.072, 'back', 'cloth')
      }
      for (const s of [-1, 1]) {
        const pillow = sculptedCushion(
          s * 0.365,
          -0.14,
          0.51,
          0.14,
          0.26,
          0.26,
          s < 0 ? '#ebe4d7' : shade(C, 0.84),
          0.06,
          'back',
          'cloth',
          false,
        )
        pillow.rotation.y = -s * 0.38
        pillow.rotation.z = s * 0.14
      }
      break
    }
    case 'bed':
    case 'homeBed': {
      const oakOpt: MatOpts = { surface: 'oak', roughness: 0.46 }
      const frameSurf: FurnitureSurface = f.kind === 'homeBed' ? 'cloth' : 'oak'
      for (const sx of [-0.46, 0.46])
        for (const sy of [-0.46, 0.46])
          addTaperLeg(sx, sy, 0, 0.08, 0.024, 0.017, '#7a5a3e', 0, 0, oakOpt)
      // Bed surround rails + recessed plinth
      add(0, 0.015, 0.07, 1, 0.97, 0.23, dark, 0.032, false, { surface: frameSurf })
      // Framed headboard with vertical upholstered channel panels
      add(0, -0.466, 0.07, 1, 0.068, 0.93, dark, 0.028, false, { surface: frameSurf })
      for (let i = 0; i < 4; i++) {
        const cx = -0.345 + i * 0.23
        sculptedCushion(cx, -0.432, 0.28, 0.218, 0.036, 0.66, C, 0.024, 'back', 'cloth', false)
      }
      // Quilted ivory mattress
      sculptedCushion(0, 0.032, 0.29, 0.972, 0.916, 0.22, '#fbf7f0', 0.048, 'seat', 'cloth')
      // Crisp white folded-back top sheet cuff
      sculptedCushion(0, -0.14, 0.495, 0.982, 0.17, 0.075, '#ffffff', 0.034, 'seat', 'cloth', false)
      // Plush draped duvet comforter
      sculptedCushion(0, 0.185, 0.48, 0.988, 0.62, 0.185, '#f5efe6', 0.072, 'seat', 'cloth', false)
      // Textured woven bed-runner throw across the foot
      add(0, 0.315, 0.652, 0.994, 0.21, 0.032, C, 0.018, false, { surface: 'rug' })
      // Two plump sleeping pillows + two decorative front accent cushions
      for (const i of [-1, 1]) {
        const sleepPillow = sculptedCushion(i * 0.235, -0.305, 0.51, 0.43, 0.21, 0.165, '#fffdf8', 0.068, 'seat', 'cloth', false)
        sleepPillow.rotation.x = 0.22
        const accentPillow = sculptedCushion(i * 0.21, -0.195, 0.525, 0.31, 0.13, 0.155, shade(C, 0.92), 0.052, 'back', 'cloth', false)
        accentPillow.rotation.x = -0.18
      }
      break
    }
    case 'fridge': {
      const bodyOpt: MatOpts = { surface: 'metal', roughness: 0.36, metalness: 0.52 }
      const panelOpt: MatOpts = { surface: 'painted', roughness: 0.18, metalness: 0.16, clearcoat: 0.72 }
      const chromeOpt: MatOpts = { surface: 'metal', roughness: 0.22, metalness: 0.85 }
      for (const sx of [-0.42, 0.42])
        add(sx, 0.41, 0, 0.08, 0.08, 0.016, '#23262b', 0.004, true, bodyOpt)
      add(0, -0.048, 0.012, 1, 0.904, 0.988, '#2b3036', 0.022, false, bodyOpt)
      add(0, 0.18, 0.982, 0.92, 0.38, 0.018, '#25292f', 0.008, false, bodyOpt)
      // Recessed central pocket handle groove
      add(0, 0.432, 0.412, 0.985, 0.05, 0.026, '#1b1e23', 0.004, false, bodyOpt)
      add(0, 0.432, 0.018, 0.018, 0.05, 0.96, '#1b1e23', 0.003, false, bodyOpt)
      for (const x of [-1, 1]) {
        add(0.252 * x, 0.452, 0.018, 0.486, 0.092, 0.39, C, 0.016, false, panelOpt)
        add(0.252 * x, 0.452, 0.44, 0.486, 0.092, 0.546, light, 0.016, false, panelOpt)
      }
      // Minimalist ice/water dispenser niche on upper-left door
      add(-0.25, 0.492, 0.62, 0.19, 0.018, 0.145, '#1e2228', 0.004, false, bodyOpt)
      add(-0.25, 0.498, 0.623, 0.17, 0.014, 0.008, '#9aa3ad', 0.002, false, chromeOpt)
      add(-0.25, 0.498, 0.742, 0.11, 0.006, 0.014, '#cde7ff', 0.002, false, { surface: 'screen' })
      break
    }
    case 'dryer':
    case 'washer': {
      const bezelOpts = { roughness: 0.14, metalness: 0.25 },
        glassOpts = { roughness: 0.08, metalness: 0.35 }
      add(0, -0.04, 0, 1, 0.92, 1)
      add(0, 0.42, 0.808, 0.98, 0.04, 0.17, steel)
      const tub = (cx: number, cy: number, cz: number, dia: number, thick: number, color: string, opts: MatOpts, parent: T.Object3D = root) => {
        const mesh = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 36), mat(color, opts))
        mesh.scale.set(dia * w, thick * d, dia * w)
        mesh.rotation.x = Math.PI / 2
        mesh.position.set(cx * w, cz * h, cy * d)
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
      }
      tub(0, 0.415, 0.39, 0.54, (0.54 * w) / d, '#22252a', bezelOpts)
      tub(0, 0.42, 0.39, 0.42, (0.42 * w) / d, '#6f7885', { roughness: 0.3, metalness: 0.65 })
      const pivot = new T.Group()
      pivot.position.set(-0.355 * w, 0, 0.42 * d)
      tub(0.355, 0.032, 0.39, 0.71, (0.71 * w) / d, steel, bezelOpts, pivot)
      tub(0.355, 0.045, 0.407, 0.565, (0.565 * w) / d, '#1e303b', glassOpts, pivot)
      root.add(pivot)
      root.userData.fridgeDoors = [{ pivot, maxAngle: -rad(110) }] satisfies FridgeDoorRig[]
      applyFridgeDoors(root, 0)
      break
    }
    case 'tv': {
      const metalOpt: MatOpts = { surface: 'metal', roughness: 0.26, metalness: 0.82 }
      const backOpt: MatOpts = { surface: 'painted', roughness: 0.38, metalness: 0.25 }
      add(0, 0.04, 0, 0.46, 0.88, 0.024, '#545b64', 0.008, false, metalOpt)
      add(0, -0.02, 0.022, 0.095, 0.16, 0.15, '#454b53', 0.006, false, metalOpt)
      add(0, -0.03, 0.15, 0.58, 0.15, 0.46, '#1f2329', 0.01, false, backOpt)
      add(0, 0.045, 0.12, 1, 0.075, 0.88, C, 0.005, false, metalOpt)
      const scr = add(0, 0.082, 0.132, 0.986, 0.016, 0.856, '#0c1219', 0.002, false, { surface: 'screen' })
      scr.userData.studioMaterial = 'screen'
      break
    }
    case 'lamp':
    case 'homeFloorLamp': {
      const isHome = f.kind === 'homeFloorLamp'
      const metalOpts = { roughness: 0.28, metalness: 0.68 }
      const baseColor = isHome ? '#262930' : steel
      const stemColor = isHome ? '#b69862' : legs
      // Weighted floor base & slim upright column
      add(0, 0, 0, 0.96, 0.96, 0.028, baseColor, 0.012, true, metalOpts)
      add(0, 0, 0.025, 0.068, 0.068, 0.77, stemColor, 0.004, true, metalOpts)
      add(0, 0, 0.76, 0.12, 0.12, 0.025, stemColor, 0.004, true, metalOpts)
      // Warm cream fabric lamp shade with emissive indirect glow
      const shadeMat = new T.MeshStandardMaterial({
        color: C,
        emissive: new T.Color('#ffac4d'),
        emissiveIntensity: 0,
        roughness: 0.78,
        metalness: 0.02,
        side: T.DoubleSide,
      })
      const shadeGeo = new T.CylinderGeometry(0.38 * w, 0.48 * w, 0.21 * h, 28, 1, false)
      const shade = new T.Mesh(shadeGeo, shadeMat)
      shade.position.set(0, 0.875 * h, 0)
      shade.castShadow = true
      shade.receiveShadow = true
      root.add(shade)
      // Warm inner bulb
      const bulbMat = new T.MeshStandardMaterial({
        color: '#fff4da',
        emissive: new T.Color('#ffd38a'),
        emissiveIntensity: 0,
        roughness: 0.2,
      })
      const bulb = new T.Mesh(new T.SphereGeometry(0.055, 16, 12), bulbMat)
      bulb.position.set(0, 0.83 * h, 0)
      root.add(bulb)
      // Subtle translucent amber halo visible when indirect lamp is ON
      const halo = new T.Mesh(
        new T.SphereGeometry(0.46, 20, 16),
        new T.MeshBasicMaterial({ color: '#ffb961', transparent: true, opacity: 0, depthWrite: false }),
      )
      halo.position.set(0, 0.85 * h, 0)
      halo.visible = false
      root.add(halo)
      // Warm indirect living room PointLight
      const pointLight = new T.PointLight(0xffb45c, 0, 8.2, 1.35)
      pointLight.position.set(0, 0.84 * h, 0)
      root.add(pointLight)
      root.userData.lampLight = {
        shadeMat,
        bulbMat,
        halo,
        pointLight,
        baseIntensity: 5.8,
      } satisfies LampLightRig
      applyFridgeDoors(root, 0)
      break
    }
    case 'curtain': {
      const rodOpt: MatOpts = { surface: 'metal', roughness: 0.26, metalness: 0.82 }
      // Brushed metal ceiling/wall curtain rod + end finials + mounting brackets
      const rod = new T.Mesh(
        new T.CylinderGeometry(0.011, 0.011, w * 0.99, options.renderDetail ? 24 : 16),
        mat('#8c929a', rodOpt),
      )
      rod.rotation.z = Math.PI / 2
      rod.position.set(0, h * 0.982, 0)
      rod.castShadow = true
      root.add(rod)
      for (const s of [-1, 1]) {
        add(s * 0.494, 0, 0.97, 0.012, 0.28, 0.024, '#7d838b', 0.006, true, rodOpt)
        add(s * 0.36, -0.22, 0.975, 0.012, 0.44, 0.014, '#7d838b', 0.003, false, rodOpt)
      }
      // Two continuous wave-pleated linen drape panels (left & right with center split)
      const cols = options.renderDetail ? 56 : 36
      const rows = options.renderDetail ? 16 : 10
      const drapeMat = mat(C, { surface: 'cloth', roughness: 0.86, doubleSided: true })
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? -0.485 * w : 0.018 * w
        const x1 = side < 0 ? -0.018 * w : 0.485 * w
        const pos: number[] = []
        const uvs: number[] = []
        const idx: number[] = []
        for (let iy = 0; iy <= rows; iy++) {
          const ty = iy / rows
          const yPos = ty * h * 0.972
          const amp = d * (0.42 - 0.07 * ty)
          for (let ix = 0; ix <= cols; ix++) {
            const tx = ix / cols
            const xPos = x0 + (x1 - x0) * tx
            const zPos = amp * Math.sin(tx * Math.PI * 9.5 + (side < 0 ? 0 : 0.8))
            pos.push(xPos, yPos, zPos)
            uvs.push(tx * 2, ty * 3)
            if (iy > 0 && ix > 0) {
              const a = iy * (cols + 1) + ix
              const b = a - 1
              const c = a - (cols + 1)
              const e = c - 1
              idx.push(e, b, a, e, a, c)
            }
          }
        }
        const geo = new T.BufferGeometry()
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
        geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
        geo.setIndex(idx)
        geo.computeVertexNormals()
        const panel = new T.Mesh(geo, drapeMat)
        panel.castShadow = true
        panel.receiveShadow = true
        root.add(panel)
      }
      break
    }
    case 'chair': {
      const oakOpt: MatOpts = { surface: 'oak', roughness: 0.44 }
      // 4 splayed tapered solid-oak legs
      for (const sx of [-0.41, 0.41]) {
        addTaperLeg(sx, 0.39, 0, 0.51, 0.021, 0.014, C, 0.06, -sx * 0.07, oakOpt)
        addTaperLeg(sx, -0.39, 0, 0.94, 0.022, 0.015, C, -0.05, -sx * 0.05, oakOpt)
      }
      // Mortised under-seat rails & side stretchers
      for (const sx of [-0.4, 0.4]) add(sx, 0, 0.22, 0.045, 0.74, 0.026, dark, 0.006, false, oakOpt)
      add(0, 0, 0.22, 0.78, 0.05, 0.024, dark, 0.006, false, oakOpt)
      for (const sy of [-0.34, 0.35]) add(0, sy, 0.47, 0.82, 0.055, 0.045, dark, 0.008, false, oakOpt)
      for (const sx of [-0.38, 0.38]) add(sx, 0.01, 0.47, 0.055, 0.74, 0.045, dark, 0.008, false, oakOpt)
      // Contoured upholstered fabric seat cushion
      sculptedCushion(0, 0.03, 0.5, 0.92, 0.86, 0.075, shade(C, 1.18), 0.028, 'seat', 'cloth', false)
      // Curved Scandinavian wrap backrest (3 angled segments forming smooth arc)
      add(0, -0.435, 0.73, 0.62, 0.065, 0.23, C, 0.022, false, oakOpt)
      for (const s of [-1, 1]) {
        const wing = add(s * 0.355, -0.385, 0.73, 0.25, 0.062, 0.225, C, 0.02, false, oakOpt)
        wing.rotation.y = s * 0.36
      }
      break
    }
    case 'frameDesk': {
      // Thin laminated board, two end frames, levelers and crossed rear braces.
      const top = Math.min(0.012 / h, 0.08)
      const post = Math.min(0.025, w * 0.08, d * 0.1, h * 0.1)
      const pw = post / w, pd = post / d, ph = post / h
      const steel = { metalness: 0.32, roughness: 0.36 }
      const foot = Math.min(0.008/h,0.03)
      add(0,0,1-top,1,1,top,C,0.0015)
      for (const side of [-1,1]) {
        const x=side*(0.49-pw/2)
        for (const end of [-1,1]) {
          const y=end*(0.48-pd/2)
          add(x,y,foot,pw,pd,1-top-foot,C,0.002,false,steel)
          add(x,y,0,pw*0.9,pd*0.9,foot,'#484949',0.001,true)
        }
        for(const z of [foot+0.025,1-top-ph])add(x,0,z,pw,0.96-2*pd,ph,C,0.002,false,steel)
        add(0,side*(0.48-pd/2),1-top-ph,0.98-2*pw,pd,ph,C,0.002,false,steel)
        const run=(0.98-pw)*w, rise=0.63*h
        const brace=add(0,-0.48+pd*(1.1+side*0.08),0.52-ph*0.22,Math.hypot(run,rise)/w,pd*0.14,ph*0.44,C,0.001,false,steel)
        brace.rotation.z=side*Math.atan2(rise,run)
      }
      break
    }
    case 'desk':
    case 'table':
    case 'dining': {
      const oakOpt: MatOpts = { surface: 'oak', roughness: 0.45 }
      const pullOpt: MatOpts = { surface: 'metal', roughness: 0.26, metalness: 0.82 }
      const isTable = f.kind === 'table'
      const isDesk = f.kind === 'desk'
      const topH = isTable ? 0.085 : 0.052
      const legTop = 1 - topH
      for (const sx of [-0.44, 0.44])
        for (const sy of [-0.41, 0.41]) {
          if (isDesk && sx < 0) continue
          addTaperLeg(
            sx,
            sy,
            0,
            legTop,
            isTable ? 0.024 : 0.027,
            isTable ? 0.015 : 0.017,
            legs,
            sy * 0.035,
            -sx * 0.03,
            oakOpt,
          )
        }
      // Recessed structural apron under tabletop
      for (const sy of [-0.39, 0.39])
        add(isDesk ? 0.12 : 0, sy, legTop - 0.075, isDesk ? 0.64 : 0.86, 0.042, 0.075, dark, 0.006, false, oakOpt)
      for (const sx of isDesk ? [0.43] : [-0.43, 0.43])
        add(sx, 0, legTop - 0.075, 0.034, 0.78, 0.075, dark, 0.006, false, oakOpt)
      // Chamfered solid-wood tabletop with subtle under-bevel shadow lip
      add(0, 0, 1 - topH, 1, 1, topH, C, 0.012, false, oakOpt)
      add(0, 0, 1 - topH - 0.014, 0.96, 0.94, 0.016, dark, 0.005, false, oakOpt)
      if (isTable) {
        // Slatted lower magazine shelf + styled coffee-table art book
        for (let i = 0; i < 5; i++) {
          const sy = -0.28 + i * 0.14
          add(0, sy, 0.3, 0.84, 0.09, 0.038, shade(C, 0.92), 0.004, false, oakOpt)
        }
        add(-0.14, 0.02, 0.34, 0.28, 0.36, 0.055, '#ebe4d6', 0.005, false, { surface: 'painted' })
      }
      if (isDesk) {
        // Left storage pedestal with 3 flush drawers & brushed metal pulls + right kneehole pencil drawer
        add(-0.325, 0, 0.08, 0.29, 0.86, legTop - 0.09, dark, 0.012, false, oakOpt)
        for (const sx of [-0.44, -0.21])
          for (const sy of [-0.38, 0.38])
            addTaperLeg(sx, sy, 0, 0.085, 0.02, 0.015, legs, 0, 0, oakOpt)
        for (let i = 0; i < 3; i++) {
          const dz = 0.11 + i * 0.255
          add(-0.325, 0.436, dz, 0.27, 0.024, 0.235, C, 0.006, false, oakOpt)
          add(-0.325, 0.456, dz + 0.15, 0.09, 0.018, 0.016, '#b9965f', 0.003, false, pullOpt)
        }
        add(0.14, 0.405, legTop - 0.11, 0.56, 0.022, 0.095, C, 0.005, false, oakOpt)
        add(0.14, 0.422, legTop - 0.065, 0.1, 0.016, 0.015, '#b9965f', 0.003, false, pullOpt)
      }
      break
    }
    case 'drawers':
    case 'closet':
    case 'tvstand': {
      const oakOpt: MatOpts = { surface: 'oak', roughness: 0.46 }
      const pullOpt: MatOpts = { surface: 'metal', roughness: 0.24, metalness: 0.84 }
      if (f.kind === 'tvstand') {
        // Scandinavian media console on tapered oak legs with slatted side doors & open center media bay
        for (const sx of [-0.44, 0, 0.44])
          for (const sy of [-0.38, 0.38])
            addTaperLeg(sx, sy, 0, 0.24, 0.022, 0.014, legs, 0, 0, oakOpt)
        add(0, -0.02, 0.23, 1, 0.94, 0.77, dark, 0.014, false, oakOpt)
        add(0, 0, 0.94, 1, 0.98, 0.06, C, 0.008, false, oakOpt)
        // Center open media compartment + shelf + matte media player
        add(0, 0.03, 0.28, 0.32, 0.88, 0.64, shade(C, 0.52), 0.006, false, oakOpt)
        add(0, 0.04, 0.58, 0.315, 0.84, 0.04, C, 0.004, false, oakOpt)
        add(0, 0.12, 0.625, 0.24, 0.58, 0.11, '#1d2026', 0.005, false, { surface: 'metal', roughness: 0.34, metalness: 0.55 })
        // Left & right slatted cabinet doors
        for (const s of [-1, 1]) {
          const cx = s * 0.33
          add(cx, 0.462, 0.27, 0.318, 0.036, 0.65, C, 0.007, false, oakOpt)
          for (let k = -3; k <= 3; k++)
            add(cx + k * 0.038, 0.484, 0.31, 0.016, 0.014, 0.57, shade(C, 0.84), 0.003, false, oakOpt)
          add(cx - s * 0.125, 0.496, 0.58, 0.012, 0.022, 0.18, '#c29d63', 0.003, false, pullOpt)
        }
      } else if (f.kind === 'drawers') {
        for (const sx of [-0.43, 0.43])
          for (const sy of [-0.38, 0.38])
            addTaperLeg(sx, sy, 0, 0.13, 0.022, 0.015, legs, 0, 0, oakOpt)
        add(0, -0.03, 0.12, 0.99, 0.92, 0.85, dark, 0.012, false, oakOpt)
        add(0, 0, 0.962, 1, 0.98, 0.038, C, 0.007, false, oakOpt)
        for (let i = 0; i < 3; i++) {
          const z0 = 0.145 + i * 0.272
          add(0, 0.448, z0, 0.964, 0.045, 0.254, C, 0.008, false, oakOpt)
          add(0, 0.468, z0 + 0.022, 0.92, 0.016, 0.21, shade(C, 1.05), 0.005, false, oakOpt)
          for (const sx of [-0.22, 0.22])
            add(sx, 0.486, z0 + 0.145, 0.095, 0.024, 0.018, '#b9965f', 0.003, false, pullOpt)
        }
      } else {
        // closet: 4-door wardrobe with recessed toe-kick plinth, shaker door bevels & long slim metal pulls
        const cabOpt: MatOpts = { surface: 'painted', roughness: 0.44, clearcoat: 0.12 }
        add(0, -0.05, 0, 0.98, 0.86, 0.038, dark, 0.004, false, cabOpt)
        add(0, -0.038, 0.036, 1, 0.92, 0.946, dark, 0.01, false, cabOpt)
        add(0, -0.02, 0.98, 1, 0.955, 0.02, C, 0.004, false, cabOpt)
        for (let i = 0; i < 4; i++) {
          const cx = (i - 1.5) / 4
          add(cx, 0.445, 0.044, 0.241, 0.044, 0.928, C, 0.006, false, cabOpt)
          add(cx, 0.468, 0.075, 0.205, 0.014, 0.866, shade(C, 0.96), 0.004, false, cabOpt)
          const hx = cx + (i % 2 === 0 ? 0.095 : -0.095)
          add(hx, 0.485, 0.38, 0.01, 0.024, 0.19, '#9aa1aa', 0.002, false, pullOpt)
        }
      }
      break
    }
    case 'homeWardrobe1': {
      const frame = '#25292e',
        frameOpts = { roughness: 0.38, metalness: 0.45 },
        smoked = { roughness: 0.1, metalness: 0.25, opacity: 0.72 }
      for (const px of [-0.488, 0.055, 0.488]) {
        for (const py of [-0.465, 0.465])
          add(px, py, 0, 0.022, 0.052, 1, frame, 0.004, false, frameOpts)
        for (const pz of [0.02, 0.435, 0.96])
          add(px, 0, pz, 0.022, 0.94, 0.016, frame, 0.003, false, frameOpts)
      }
      add(0, 0, 0.965, 0.99, 0.96, 0.03, C, 0.006)
      const lx = -0.217,
        lw = 0.515
      add(lx, 0, 0, lw, 0.92, 0.03, dark, 0.004)
      add(lx, -0.02, 0.03, lw, 0.88, 0.365, dark, 0.006)
      for (let i = 0; i < 4; i++) {
        const dz = 0.036 + i * 0.088
        add(lx, 0.43, dz, 0.495, 0.06, 0.082, C, 0.005)
        add(lx, 0.468, dz + 0.06, 0.11, 0.03, 0.011, frame, 0.002, false, frameOpts)
      }
      add(lx, 0, 0.385, 0.49, 0.86, 0.018, dark, 0.003)
      add(lx, 0, 0.402, 0.51, 0.92, 0.012, '#1a1d21', 0.003, false, smoked)
      const rx = 0.272,
        rw = 0.405
      add(rx, 0, 0.025, rw, 0.92, 0.026, C, 0.005)
      add(rx, 0, 0.445, rw, 0.92, 0.026, C, 0.005)
      for (const [cx, span, rz] of [
        [lx, lw, 0.885],
        [rx, rw, 0.885],
        [rx, rw, 0.415],
      ]) {
        const rod = add(cx, 0, 0, 0.022 / w, 0.022 / d, (span * w) / h, frame, 0.01, true, frameOpts)
        rod.rotation.z = Math.PI / 2
        rod.position.y = rz * h
      }
      break
    }
    case 'homeWardrobe2': {
      const alum = '#b8bec4',
        alumOpts = { roughness: 0.3, metalness: 0.55 },
        doorFrame = '#1c1f24',
        doorFrameOpts = { roughness: 0.3, metalness: 0.48 },
        glassOpts = { roughness: 0.08, metalness: 0.38, opacity: 0.58, surface: 'furniture-glass' as const },
        clothOpts = { roughness: 0.85, metalness: 0.02, surface: 'cloth' as const }
      add(0, -0.475, 0, 1, 0.05, 1, dark, 0.005)
      for (const px of [-0.488, -0.01, 0.01, 0.488]) add(px, 0, 0, 0.02, 0.98, 1, C, 0.004)
      add(0, 0, 0, 1, 0.98, 0.042, C, 0.005)
      add(0, 0, 0.974, 1, 0.98, 0.026, C, 0.005)
      add(0, 0.43, 0.042, 0.956, 0.09, 0.012, alum, 0.002, false, alumOpts)
      add(0, 0.43, 0.962, 0.956, 0.09, 0.012, alum, 0.002, false, alumOpts)
      // Interior shelves, dividers, chrome hanging rods, and colorful garments revealed when doors slide open.
      add(-0.355, -0.05, 0.085, 0.225, 0.72, 0.15, C, 0.005)
      for (const lx of [-0.45, -0.26])
        add(lx, -0.05, 0.042, 0.012, 0.68, 0.043, doorFrame, 0.002, false, doorFrameOpts)
      add(-0.355, 0.315, 0.2, 0.07, 0.02, 0.012, doorFrame, 0.002, false, doorFrameOpts)
      add(-0.235, 0.02, 0.05, 0.014, 0.74, 0.9, doorFrame, 0.002, false, doorFrameOpts)
      add(-0.125, -0.05, 0.47, 0.21, 0.72, 0.022, C, 0.004)
      add(0.095, -0.05, 0.2, 0.14, 0.7, 0.02, C, 0.004)
      add(0.095, -0.05, 0.78, 0.14, 0.7, 0.02, C, 0.004)
      add(0.168, 0.02, 0.05, 0.014, 0.74, 0.9, doorFrame, 0.002, false, doorFrameOpts)
      add(0.32, -0.05, 0.5, 0.28, 0.72, 0.022, C, 0.004)
      // Chrome clothes hanging bars across compartments
      for (const [rx, rw, rz] of [
        [-0.355, 0.22, 0.885],
        [-0.125, 0.21, 0.885],
        [-0.125, 0.21, 0.41],
        [0.09, 0.14, 0.73],
        [0.32, 0.28, 0.885],
        [0.32, 0.28, 0.44],
      ]) {
        add(rx, -0.04, rz, rw, 0.036, 0.014, alum, 0.004, false, alumOpts)
      }
      // Left outer bay: long coats & jackets on upper rod
      const leftCoats: [number, string, number][] = [
        [-0.43, '#b8946e', 0.49],
        [-0.39, '#2b3240', 0.47],
        [-0.35, '#d6cfc4', 0.45],
        [-0.31, '#4b5748', 0.48],
        [-0.27, '#1f232a', 0.46],
      ]
      for (const [gx, gc, gh] of leftCoats) {
        add(gx, -0.04, 0.88 - gh, 0.028, 0.62, gh, gc, 0.008, false, clothOpts)
        add(gx, -0.04, 0.89, 0.008, 0.18, 0.02, alum, 0.002, false, alumOpts)
      }
      // Left inner bay: shirts above, folded knits on shelf, slacks hanging below
      const shirts: [number, string][] = [
        [-0.20, '#e8ebef'],
        [-0.165, '#9cb6cc'],
        [-0.13, '#3c4a5e'],
        [-0.095, '#d4b499'],
        [-0.06, '#f1ede4'],
      ]
      for (const [gx, gc] of shirts) add(gx, -0.04, 0.54, 0.022, 0.56, 0.34, gc, 0.006, false, clothOpts)
      for (const [si, sc] of ['#d6cfc2', '#8d9aa8', '#48525e'].entries())
        add(-0.15 + si * 0.06, -0.05, 0.492, 0.048, 0.42, 0.06, sc, 0.008, false, clothOpts)
      for (const [gx, gc] of [
        [-0.20, '#2a303a'],
        [-0.16, '#434a54'],
        [-0.12, '#7d6b58'],
        [-0.08, '#1f2329'],
      ] as [number, string][])
        add(gx, -0.04, 0.1, 0.024, 0.44, 0.305, gc, 0.005, false, clothOpts)
      // Right narrow bay: storage boxes + stacked knitwear
      for (const [sz, sc] of [
        [0.805, '#c9b8a3'],
        [0.845, '#e8e3da'],
        [0.222, '#7c8b99'],
        [0.262, '#d9d3c7'],
      ] as [number, string][])
        add(0.095, -0.05, sz, 0.105, 0.44, 0.036, sc, 0.006, false, clothOpts)
      for (const [gx, gc] of [
        [0.055, '#ede8df'],
        [0.09, '#718093'],
        [0.125, '#c48f78'],
      ] as [number, string][])
        add(gx, -0.04, 0.44, 0.022, 0.52, 0.285, gc, 0.006, false, clothOpts)
      // Right wide bay: dresses/blouses on upper rod & folded sweaters + hangers below
      for (const [gx, gc, gh] of [
        [0.205, '#d9cfc5', 0.34],
        [0.245, '#b87c76', 0.36],
        [0.285, '#3b4e63', 0.35],
        [0.325, '#e7e2d9', 0.33],
        [0.365, '#4c5f52', 0.36],
        [0.405, '#2b2d34', 0.35],
        [0.445, '#c9a684', 0.34],
      ] as [number, string, number][]) {
        add(gx, -0.04, 0.88 - gh, 0.024, 0.58, gh, gc, 0.007, false, clothOpts)
        add(gx, -0.04, 0.89, 0.008, 0.18, 0.02, alum, 0.002, false, alumOpts)
      }
      for (const [gx, gc] of [
        [0.21, '#253142'],
        [0.25, '#3d4c5c'],
        [0.29, '#c7b8a3'],
        [0.33, '#20242a'],
      ] as [number, string][])
        add(gx, -0.04, 0.12, 0.024, 0.44, 0.315, gc, 0.005, false, clothOpts)
      for (const [sz, sc] of [
        [0.525, '#dfd9cf'],
        [0.565, '#9eaab8'],
        [0.605, '#bfa38a'],
      ] as [number, string][])
        add(0.4, -0.05, sz, 0.085, 0.44, 0.036, sc, 0.006, false, clothOpts)
      // 4 smoked-glass sliding panels; center 2 front-track doors slide outward on open.
      const dw = 0.242
      const slidingDoors: SlidingDoorRig[] = []
      for (const [i, dx] of [-0.356, -0.119, 0.119, 0.356].entries()) {
        const dy = i === 0 || i === 3 ? 0.432 : 0.468
        const doorGroup = new T.Group()
        addTo(doorGroup, -dw / 2 + 0.005, dy, 0.054, 0.01, 0.024, 0.908, doorFrame, 0.002, false, doorFrameOpts)
        addTo(doorGroup, dw / 2 - 0.005, dy, 0.054, 0.01, 0.024, 0.908, doorFrame, 0.002, false, doorFrameOpts)
        addTo(doorGroup, 0, dy, 0.054, dw, 0.024, 0.014, doorFrame, 0.002, false, doorFrameOpts)
        addTo(doorGroup, 0, dy, 0.948, dw, 0.024, 0.014, doorFrame, 0.002, false, doorFrameOpts)
        addTo(doorGroup, 0, dy, 0.068, dw - 0.02, 0.014, 0.88, '#1e2228', 0.002, false, glassOpts)
        const baseX = dx * w
        doorGroup.position.x = baseX
        root.add(doorGroup)
        if (i === 1) slidingDoors.push({ group: doorGroup, baseX, slideX: -0.232 * w })
        else if (i === 2) slidingDoors.push({ group: doorGroup, baseX, slideX: 0.232 * w })
      }
      root.userData.slidingDoors = slidingDoors
      applyFridgeDoors(root, 0)
      break
    }
    case 'homeSofa': {
      // Sculpted top-grain leather three-seat sofa with subtle upholstery creases and 3D perimeter piping
      // active in both the live 3D editor and offline export while preserving exact outer envelope.
      add(0, 0, 0, 0.94, 0.9, 0.022, '#2a2623', 0.005, false, { surface: 'oak', roughness: 0.5 })
      for (const i of [-1, 1]) {
        add(0.435 * i, 0.02, 0.02, 0.126, 0.92, 0.47, C, 0.06, false, { surface: 'leather' })
        sculptedCushion(0.428 * i, 0.04, 0.42, 0.14, 0.86, 0.15, light, 0.07, 'seat', 'leather')
        add(0.432 * i, -0.33, 0.46, 0.126, 0.28, 0.25, C, 0.06, false, { surface: 'leather' })
      }
      for (const i of [-1, 0, 1]) {
        const cx = i * 0.25
        add(cx, 0.37, 0.03, 0.241, 0.22, 0.26, dark, 0.035, false, { surface: 'leather' })
        add(cx, -0.04, 0.03, 0.243, 0.78, 0.26, dark, 0.02, false, { surface: 'leather' })
        sculptedCushion(cx, 0.095, 0.28, 0.242, 0.77, 0.175, light, 0.068, 'seat', 'leather')
        add(cx, -0.44, 0.03, 0.243, 0.11, 0.91, dark, 0.04, false, { surface: 'leather' })
        sculptedCushion(cx, -0.295, 0.44, 0.24, 0.25, 0.31, C, 0.075, 'back', 'leather')
        sculptedCushion(cx, -0.315, 0.74, 0.24, 0.23, 0.245, light, 0.072, 'back', 'leather')
      }
      break
    }
    case 'homeFridge': {
      const shellOpts: MatOpts = { roughness: 0.42, metalness: 0.35, surface: 'metal' },
        linerOpts: MatOpts = { roughness: 0.52, metalness: 0.02, surface: 'painted' },
        glassPanel: MatOpts = { roughness: 0.14, metalness: 0.08, clearcoat: 0.78, surface: 'painted' },
        shelfGlass = { roughness: 0.15, metalness: 0.08, opacity: 0.38 },
        drawerFrost = { roughness: 0.28, metalness: 0.05, opacity: 0.44 },
        ledOpts = { roughness: 0.12, metalness: 0.1 },
        metalOpts = { roughness: 0.25, metalness: 0.65 },
        fruitOpts = { roughness: 0.28, metalness: 0.02 },
        eggOpts = { roughness: 0.45, metalness: 0.02 },
        pastryOpts = { roughness: 0.72, metalness: 0 }
      // Outer shell + crisp white interior liner (open-plan top fridge with NO center vertical divider)
      add(0, -0.455, 0, 0.996, 0.08, 0.996, '#2a2e33', 0.012, false, shellOpts)
      add(0, 0, 0, 0.996, 0.885, 0.032, '#2a2e33', 0.01, false, shellOpts)
      add(0, 0, 0.968, 0.996, 0.885, 0.03, '#2a2e33', 0.01, false, shellOpts)
      for (const s of [-1, 1]) {
        add(s * 0.472, -0.02, 0.03, 0.052, 0.85, 0.94, '#2a2e33', 0.008, false, shellOpts)
        add(s * 0.438, -0.02, 0.032, 0.018, 0.82, 0.936, '#f4f7fa', 0.004, false, linerOpts)
      }
      add(0, -0.408, 0.032, 0.86, 0.02, 0.936, '#f4f7fa', 0.004, false, linerOpts)
      add(0, -0.02, 0.412, 0.86, 0.82, 0.03, '#e5e9ee', 0.004, false, linerOpts)
      add(0, 0.36, 0.955, 0.78, 0.05, 0.012, '#e8f6ff', 0.002, false, ledOpts)
      // Center vertical divider ONLY in lower freezer/cellar half
      add(0, -0.01, 0.032, 0.036, 0.81, 0.38, '#e3e8ee', 0.004, false, linerOpts)
      // Full-width upper fridge glass shelves (continuous across left and right!)
      for (const sz of [0.45, 0.615, 0.78]) {
        add(0, -0.04, sz, 0.855, 0.76, 0.014, '#cfe6f5', 0.003, false, shelfGlass)
        add(0, 0.335, sz, 0.855, 0.024, 0.016, '#eef2f6', 0.003, false, metalOpts)
      }
      // UPPER-LEFT (-X): White Eggs 30-pack, Cherry Tomatoes, Strawberries
      const sphereGeo = new T.SphereGeometry(0.5, 12, 10)
      const coneGeo = new T.ConeGeometry(0.5, 1, 10)
      // 30 white eggs tray (5 x 6 grid) at z = 0.464, x = -0.23
      add(-0.23, -0.04, 0.464, 0.34, 0.42, 0.018, '#cfb999', 0.004, false, pastryOpts)
      for (let ex = 0; ex < 5; ex++)
        for (let ey = 0; ey < 6; ey++)
          addShape(
            root,
            sphereGeo,
            -0.35 + ex * 0.06,
            -0.19 + ey * 0.06,
            0.494,
            0.038,
            0.048,
            0.038,
            '#faf8f2',
            eggOpts,
          )
      // Cherry tomatoes clear punnet at z = 0.629, x = -0.30
      add(-0.30, -0.02, 0.629, 0.22, 0.32, 0.055, '#e8f4fa', 0.004, false, drawerFrost)
      for (let ti = 0; ti < 12; ti++) {
        const tx = -0.36 + (ti % 3) * 0.06,
          ty = -0.12 + Math.floor(ti / 3) * 0.068,
          tz = 0.656 + (ti % 2) * 0.016
        addShape(root, sphereGeo, tx, ty, tz, 0.032, 0.03, 0.032, '#de2318', fruitOpts)
        add(tx, ty, tz + 0.008, 0.012, 0.012, 0.006, '#2e7d32', 0.001, true, fruitOpts)
      }
      // Strawberries clear punnet at z = 0.629, x = -0.095
      add(-0.095, -0.02, 0.629, 0.17, 0.30, 0.055, '#e8f4fa', 0.004, false, drawerFrost)
      for (let si = 0; si < 9; si++) {
        const sx = -0.145 + (si % 3) * 0.05,
          sy = -0.11 + Math.floor(si / 3) * 0.088,
          sz = 0.66
        const b = addShape(root, coneGeo, sx, sy, sz, 0.03, 0.038, 0.03, '#c8192b', fruitOpts)
        b.rotation.x = Math.PI
        add(sx, sy, sz + 0.011, 0.022, 0.022, 0.006, '#388e3c', 0.001, true, fruitOpts)
      }
      // UPPER-RIGHT (+X): Coca-Cola Zero cans/bottle & Sprite cans/bottle
      for (let ci = 0; ci < 6; ci++) {
        const cx = 0.13 + (ci % 3) * 0.082,
          cy = -0.14 + Math.floor(ci / 3) * 0.11,
          cz = 0.794
        add(cx, cy, cz, 0.066, 0.066, 0.066, '#141518', 0, true, metalOpts)
        add(cx, cy, cz + 0.038, 0.067, 0.067, 0.016, '#d4141d', 0, true, metalOpts)
        add(cx, cy, cz + 0.062, 0.062, 0.062, 0.006, '#dce1e7', 0, true, metalOpts)
      }
      // Coca-Cola Zero 1.5L bottle
      add(0.36, -0.18, 0.632, 0.095, 0.095, 0.12, '#1d0c0d', 0, true, glassPanel)
      add(0.36, -0.18, 0.675, 0.097, 0.097, 0.032, '#cc141d', 0, true, linerOpts)
      add(0.36, -0.18, 0.752, 0.036, 0.036, 0.014, '#d01820', 0, true, linerOpts)
      // Sprite cans + 1.5L bottle at z = 0.464
      for (let si = 0; si < 6; si++) {
        const sx = 0.13 + (si % 3) * 0.082,
          sy = -0.14 + Math.floor(si / 3) * 0.11,
          sz = 0.464
        add(sx, sy, sz, 0.066, 0.066, 0.066, '#0e9647', 0, true, metalOpts)
        add(sx, sy, sz + 0.044, 0.067, 0.067, 0.014, '#d7f242', 0, true, metalOpts)
        add(sx, sy, sz + 0.062, 0.062, 0.062, 0.006, '#dce1e7', 0, true, metalOpts)
      }
      add(0.36, -0.18, 0.464, 0.095, 0.095, 0.125, '#78dfa0', 0, true, glassPanel)
      add(0.36, -0.18, 0.589, 0.036, 0.036, 0.014, '#0c7c3a', 0, true, linerOpts)

      // LOWER-LEFT (-X): Freezer Drawers with Hotteok, Bungeoppang, Mandu
      for (const dz of [0.036, 0.16, 0.284]) {
        add(-0.225, -0.02, dz, 0.40, 0.72, 0.012, '#d8ecf8', 0.003, false, shelfGlass)
        add(-0.225, 0.34, dz, 0.40, 0.022, 0.088, '#d8ecf8', 0.004, false, drawerFrost)
      }
      // 1) 냉동 호떡 (top freezer drawer z = 0.296)
      for (let hi = 0; hi < 4; hi++) {
        const hx = -0.31 + (hi % 2) * 0.16,
          hy = -0.14 + Math.floor(hi / 2) * 0.2
        add(hx, hy, 0.296, 0.12, 0.12, 0.018, '#d49547', 0, true, pastryOpts)
        add(hx, hy, 0.314, 0.075, 0.075, 0.004, '#9e5a22', 0, true, pastryOpts)
      }
      // 2) 냉동 붕어빵 (middle freezer drawer z = 0.172)
      for (let bi = 0; bi < 4; bi++) {
        const bx = -0.31 + (bi % 2) * 0.16,
          by = -0.14 + Math.floor(bi / 2) * 0.22
        addShape(root, sphereGeo, bx, by, 0.186, 0.07, 0.026, 0.12, '#d9a55b', pastryOpts)
        add(bx, by - 0.075, 0.178, 0.05, 0.04, 0.01, '#c88c42', 0.002, false, pastryOpts)
        add(bx, by, 0.188, 0.04, 0.05, 0.005, '#5d2629', 0.002, false, pastryOpts)
      }
      // 3) 냉동 만두 (bottom freezer drawer z = 0.048)
      for (let mi = 0; mi < 6; mi++) {
        const mx = -0.33 + (mi % 3) * 0.105,
          my = -0.14 + Math.floor(mi / 3) * 0.20
        addShape(root, sphereGeo, mx, my, 0.064, 0.065, 0.028, 0.05, '#f4ecdb', pastryOpts)
      }
      // LOWER-RIGHT (+X): 3 frosted cellar drawers
      for (const dz of [0.036, 0.16, 0.284]) {
        add(0.225, -0.02, dz, 0.40, 0.72, 0.012, '#e4e0d8', 0.003, false, shelfGlass)
        add(0.225, 0.34, dz, 0.40, 0.022, 0.088, '#e4e0d8', 0.004, false, drawerFrost)
      }

      // 4 Hinged BESPOKE Doors (pivot at outer left/right front edge)
      const doorConfigs: [number, number, number, string, boolean][] = [
        [-1, 0.446, 0.55, '#d2d9dd', true],
        [1, 0.446, 0.55, C, true],
        [-1, 0.006, 0.412, '#9ebcd4', false],
        [1, 0.006, 0.412, '#aca59c', false],
      ]
      const fridgeDoors: FridgeDoorRig[] = []
      for (const [side, bz, bh, col, hasRack] of doorConfigs) {
        const pivot = new T.Group()
        pivot.position.set(side * 0.5 * w, 0, 0.396 * d)
        const doorCenter = -side * 0.249
        addTo(pivot, doorCenter, 0.052, bz, 0.492, 0.104, bh, col, 0.012, false, glassPanel)
        if (hasRack) {
          addTo(pivot, doorCenter, -0.025, bz + 0.11, 0.42, 0.065, 0.055, '#dcebf7', 0.003, false, drawerFrost)
          addTo(pivot, doorCenter, -0.025, bz + 0.31, 0.42, 0.065, 0.055, '#dcebf7', 0.003, false, drawerFrost)
        }
        root.add(pivot)
        fridgeDoors.push({ pivot, maxAngle: side * 1.85 })
      }
      root.userData.fridgeDoors = fridgeDoors
      applyFridgeDoors(root, 0)
      break
    }
    case 'homeMiniFridge': {
      const bodyOpts = { roughness: 0.32, metalness: 0.2 },
        linerOpts = { roughness: 0.5, metalness: 0.02 },
        glassOpts = { roughness: 0.15, metalness: 0.08, opacity: 0.38 },
        ledOpts = { roughness: 0.15, metalness: 0.1 }
      add(0, -0.455, 0, 0.99, 0.08, 0.99, C, 0.012, false, bodyOpts)
      add(0, 0, 0, 0.99, 0.88, 0.045, C, 0.01, false, bodyOpts)
      add(0, 0, 0.955, 0.99, 0.88, 0.042, C, 0.01, false, bodyOpts)
      for (const s of [-1, 1]) {
        add(s * 0.465, -0.02, 0.04, 0.06, 0.84, 0.92, C, 0.008, false, bodyOpts)
        add(s * 0.425, -0.02, 0.045, 0.02, 0.8, 0.91, '#f4f7fa', 0.004, false, linerOpts)
      }
      add(0, -0.405, 0.045, 0.84, 0.02, 0.91, '#f4f7fa', 0.004, false, linerOpts)
      add(0, 0.3, 0.94, 0.64, 0.06, 0.015, '#e8f6ff', 0.002, false, ledOpts)
      for (const sz of [0.36, 0.68]) {
        add(0, -0.05, sz, 0.83, 0.7, 0.018, '#cfe6f5', 0.003, false, glassOpts)
        add(0, 0.3, sz, 0.83, 0.025, 0.02, '#e2e6eb', 0.002, false, bodyOpts)
      }
      // 750ml label-free Georgia Black plastic coffee bottles inside
      for (const bz of [0.055, 0.38])
        for (const bx of [-0.18, 0.14])
          for (const by of [-0.14, 0.08]) georgiaBottle(root, bx, by, bz)
      for (const bx of [-0.18, 0.14]) georgiaBottle(root, bx, -0.04, 0.70, 0.068, 0.21)

      // Single right-hinged door with 2 bottle racks on inside
      const pivot = new T.Group()
      pivot.position.set(0.495 * w, 0, 0.39 * d)
      addTo(pivot, -0.495, 0.055, 0.008, 0.985, 0.11, 0.984, C, 0.014, false, bodyOpts)
      addTo(pivot, -0.88, 0.058, 0.84, 0.07, 0.115, 0.12, '#9fa6b0', 0.003, false, bodyOpts)
      addTo(pivot, -0.495, -0.028, 0.15, 0.78, 0.09, 0.07, '#dcebf7', 0.003, false, glassOpts)
      georgiaBottle(pivot, -0.66, -0.05, 0.165, 0.068, 0.22)
      georgiaBottle(pivot, -0.34, -0.05, 0.165, 0.068, 0.22)
      root.add(pivot)
      root.userData.fridgeDoors = [{ pivot, maxAngle: 1.85 }] satisfies FridgeDoorRig[]
      applyFridgeDoors(root, 0)
      break
    }
    case 'homeRecycleBin': {
      const plastic = { roughness: 0.42, metalness: 0.02 },
        trim = shade(C, 0.92),
        labels = ['PLASTIC', 'VINYL', 'PAPER'] as const
      const binFront = (label: (typeof labels)[number]) => {
        if (typeof document === 'undefined') return null
        const canvas = document.createElement('canvas')
        canvas.width = 160
        canvas.height = 120
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = C
        ctx.fillRect(0, 0, 160, 120)
        ctx.strokeStyle = '#d3d7dd'
        ctx.lineWidth = 4
        ctx.strokeRect(4, 4, 152, 112)
        ctx.strokeStyle = '#2d3138'
        ctx.fillStyle = '#2d3138'
        ctx.lineWidth = 2.6
        if (label === 'PAPER') {
          ctx.strokeRect(64, 24, 26, 30)
          ctx.strokeRect(70, 29, 26, 30)
        } else if (label === 'VINYL') {
          ctx.strokeRect(65, 29, 30, 28)
          ctx.beginPath()
          ctx.arc(73, 29, 4, Math.PI, 0)
          ctx.arc(87, 29, 4, Math.PI, 0)
          ctx.stroke()
        } else {
          ctx.strokeRect(66, 26, 13, 31)
          ctx.strokeRect(82, 32, 11, 25)
        }
        ctx.font = 'bold 17px -apple-system, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(label, 80, 86)
        const map = new T.CanvasTexture(canvas)
        map.colorSpace = T.SRGBColorSpace
        return map
      }
      for (const [i, label] of labels.entries()) {
        const z0 = i * 0.325
        add(0, -0.04, z0, 0.88, 0.72, 0.24, trim, 0.025, false, plastic)
        add(0, -0.01, z0 + 0.22, 0.95, 0.85, 0.1, C, 0.02, false, plastic)
        add(0, -0.01, z0 + 0.31, 0.96, 0.86, 0.022, trim, 0.008, false, plastic)
        const sideMat = mat(C, plastic)
        const frontMat = new T.MeshStandardMaterial({
          map: binFront(label),
          roughness: 0.36,
          metalness: 0.02,
        })
        const door = new T.Mesh(
          new T.BoxGeometry(0.9 * w, 0.21 * h, 0.04 * d),
          [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat],
        )
        door.position.set(0, (z0 + 0.205) * h, 0.35 * d)
        door.rotation.x = -0.32
        door.castShadow = true
        door.receiveShadow = true
        root.add(door)
        for (const s of [-1, 1]) {
          const handle = add(s * 0.485, -0.02, z0 + 0.23, 0.03, 0.28, 0.022, trim, 0.004, false, plastic)
          handle.rotation.x = 0.22
        }
      }
      break
    }
    case 'homeGamingDesk': {
      const frame = '#1b1e24',
        frameOpts = { roughness: 0.35, metalness: 0.5 },
        rgb = '#38bdf8',
        rgbOpts = { roughness: 0.2, metalness: 0.2 }
      for (const s of [-1, 1]) {
        const sx = s * 0.45
        add(sx, 0, 0, 0.05, 0.86, 0.035, frame, 0.006, false, frameOpts)
        add(sx, -0.22, 0.035, 0.045, 0.075, 0.53, frame, 0.004, false, frameOpts)
        const diag = add(sx, 0.02, 0.03, 0.042, 0.07, 0.62, frame, 0.004, false, frameOpts)
        diag.rotation.x = 0.64
        diag.position.y = 0.295 * h
        add(sx, 0, 0.565, 0.04, 0.86, 0.012, rgb, 0.003, false, rgbOpts)
      }
      add(0, -0.34, 0.22, 0.88, 0.04, 0.06, frame, 0.004, false, frameOpts)
      add(0, 0, 0.565, 1, 0.96, 0.03, C, 0.01)
      add(0, -0.47, 0.57, 0.96, 0.02, 0.022, rgb, 0.004, false, rgbOpts)
      add(0, 0.12, 0.595, 0.56, 0.44, 0.006, '#15181d', 0.002)
      add(-0.05, 0.14, 0.601, 0.28, 0.18, 0.016, '#1f242c', 0.003)
      add(-0.05, 0.14, 0.614, 0.26, 0.14, 0.006, rgb, 0.002, false, rgbOpts)
      add(0.24, 0.16, 0.601, 0.05, 0.12, 0.022, '#1f242c', 0.008)
      gamingMonitor(0, -0.22, 0.595, 0.54, 0.34, 0.4)
      break
    }
    case 'homeGamingMonitor': {
      gamingMonitor(0, 0, 0, 1, 1, 1)
      break
    }
    case 'homeWasherTower': {
      const bodyOpts = { roughness: 0.36, metalness: 0.42 },
        bezelOpts = { roughness: 0.14, metalness: 0.25 },
        glassOpts = { roughness: 0.08, metalness: 0.35 },
        drumOpts = { roughness: 0.28, metalness: 0.65 }
      const disc = (
        cx: number,
        cy: number,
        cz: number,
        dia: number,
        thick: number,
        color: string,
        opts: MatOpts,
        parent: T.Object3D = root,
      ) => {
        const mesh = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 36), mat(color, opts))
        mesh.scale.set(dia * w, thick * d, dia * w)
        mesh.rotation.x = Math.PI / 2
        mesh.position.set(cx * w, cz * h, cy * d)
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
      }
      add(0, -0.03, 0.495, 0.98, 0.9, 0.008, '#14161a', 0.002, false, bodyOpts)
      const drumDoors: FridgeDoorRig[] = []
      for (const [z0, uH, bottom] of [
        [0, 0.495, true],
        [0.503, 0.497, false],
      ] as const) {
        add(0, -0.03, z0, 1, 0.94, uH, C, 0.012, false, bodyOpts)
        add(0, 0.455, z0 + uH * 0.85, 0.99, 0.08, uH * 0.145, light, 0.006, false, bodyOpts)
        add(0, 0.46, z0 + uH * 0.84, 0.99, 0.07, uH * 0.01, '#181b20', 0.002, false, bodyOpts)
        disc(0, 0.48, z0 + uH * 0.92, 0.085, 0.035, '#5a606a', bodyOpts)
        add(0.24, 0.48, z0 + uH * 0.9, 0.28, 0.03, uH * 0.055, '#11151b', 0.003, false, bezelOpts)
        // Recessed stainless steel drum interior + rubber gasket
        disc(0, 0.42, z0 + uH * 0.45, 0.54, 0.05, '#22252a', bezelOpts)
        disc(0, 0.428, z0 + uH * 0.45, 0.42, 0.04, '#6f7885', drumOpts)
        add(0, 0.422, z0 + uH * 0.41, 0.05, 0.06, uH * 0.18, '#8d96a3', 0.002, false, drumOpts)
        // Left-hinged circular drum door
        const pivot = new T.Group()
        pivot.position.set(-0.36 * w, 0, 0.43 * d)
        disc(0.36, 0.025, z0 + uH * 0.45, 0.72, 0.055, '#101216', bezelOpts, pivot)
        disc(0.36, 0.042, z0 + uH * 0.45, 0.52, 0.03, '#1c242e', glassOpts, pivot)
        disc(0.36, 0.048, z0 + uH * 0.45, 0.36, 0.02, '#5d6570', bodyOpts, pivot)
        root.add(pivot)
        drumDoors.push({ pivot, maxAngle: -rad(75) })
        if (bottom) add(-0.27, 0.455, 0.028, 0.22, 0.06, 0.065, dark, 0.004, false, bodyOpts)
        else add(0.22, 0.455, z0 + 0.025, 0.44, 0.06, 0.085, dark, 0.004, false, bodyOpts)
      }
      root.userData.fridgeDoors = drumDoors
      applyFridgeDoors(root, 0)
      break
    }
    case 'homeAirPurifier': {
      const satin = { roughness: 0.36, metalness: 0.08 },
        silver = { roughness: 0.28, metalness: 0.45 },
        rib = { roughness: 0.32, metalness: 0.25 },
        led = { roughness: 0.2, metalness: 0.1 }
      add(0, -0.04, 0, 0.99, 0.92, 1, C, 0.045, false, satin)
      add(0, 0.455, 0.85, 0.985, 0.08, 0.145, '#b5b7bb', 0.016, false, silver)
      add(0.16, 0.492, 0.885, 0.26, 0.015, 0.055, '#8a9099', 0.003, false, silver)
      add(0.16, 0.495, 0.946, 0.24, 0.012, 0.012, '#2ba6ff', 0.002, false, led)
      add(0, 0.435, 0.015, 0.94, 0.05, 0.835, '#121417', 0.006, false, satin)
      for (let i = 0; i < 15; i++)
        add(-0.45 + (0.9 * i) / 14, 0.47, 0.01, 0.026, 0.05, 0.84, '#d5d7db', 0.004, false, rib)
      break
    }
    case 'homeDishwasher': {
      const bodyOpts: MatOpts = { roughness: 0.34, metalness: 0.08, surface: 'painted' },
        glassOpts: MatOpts = { roughness: 0.14, metalness: 0.08, clearcoat: 0.76, surface: 'painted' }
      add(0, -0.05, 0, 1, 0.9, 1, '#f4f5f7', 0.012, false, bodyOpts)
      add(0, 0.445, 0, 0.995, 0.09, 0.2, '#f4f5f7', 0.006, false, bodyOpts)
      add(0, 0.44, 0.2, 0.98, 0.07, 0.022, '#2a2d32', 0.003, false, bodyOpts)
      add(0, 0.455, 0.222, 0.99, 0.085, 0.768, C, 0.01, false, glassOpts)
      add(0, 0.496, 0.78, 0.42, 0.01, 0.035, '#9b9185', 0.002, false, glassOpts)
      add(0, 0.496, 0.275, 0.16, 0.01, 0.025, '#575c63', 0.002, false, bodyOpts)
      break
    }
    case 'homeTv': {
      const bodyOpts: MatOpts = { roughness: 0.36, metalness: 0.45, surface: 'metal' },
        screenOpts: MatOpts = { roughness: 0.11, metalness: 0.22, surface: 'screen' }
      add(0, -0.34, 0.28, 0.42, 0.28, 0.42, '#262930', 0.002, false, bodyOpts)
      add(0, 0.04, 0, 1, 0.65, 1, C, 0.004, false, bodyOpts)
      add(0, 0.39, 0.015, 0.986, 0.16, 0.972, '#090b0e', 0.002, false, screenOpts).userData.studioMaterial = 'screen'
      add(0, 0.46, 0.003, 0.99, 0.06, 0.014, '#252930', 0.001, false, bodyOpts)
      break
    }
    case 'homeTvStand': {
      const woodOpts: MatOpts = { roughness: 0.52, metalness: 0.02, surface: 'oak' },
        whiteOpts: MatOpts = { roughness: 0.38, metalness: 0.03, clearcoat: 0.18, surface: 'painted' },
        soundOpts: MatOpts = { roughness: 0.62, metalness: 0.12, surface: 'cloth' }
      add(0, -0.02, 0, 0.56, 0.88, 0.07, '#b5a28e', 0.002, false, woodOpts)
      add(0, -0.01, 0.07, 0.58, 0.94, 0.79, '#f4f4f1', 0.006, false, whiteOpts)
      for (const s of [-1, 1]) {
        add(s * 0.145, 0.465, 0.09, 0.282, 0.045, 0.74, '#f8f8f5', 0.004, false, whiteOpts)
        add(s * 0.38, 0, 0, 0.24, 1, 0.1, C, 0.004, false, woodOpts)
        add(s * 0.486, 0, 0.1, 0.028, 1, 0.79, C, 0.004, false, woodOpts)
        add(s * 0.278, 0, 0.1, 0.024, 1, 0.79, C, 0.004, false, woodOpts)
        add(s * 0.34, 0, 0.89, 0.31, 1, 0.11, C, 0.004, false, woodOpts)
      }
      add(0, 0.08, 0.86, 0.34, 0.22, 0.14, '#17191d', 0.005, false, soundOpts)
      add(0, 0.195, 0.875, 0.32, 0.012, 0.09, '#0d0f12', 0.002, false, soundOpts)
      break
    }
    case 'homeSpeaker': {
      const boxOpts: MatOpts = { roughness: 0.4, metalness: 0.14, surface: 'painted' },
        grilleOpts: MatOpts = { roughness: 0.88, metalness: 0.02, surface: 'cloth' }
      for (const sx of [-0.38, 0.38])
        for (const sy of [-0.38, 0.38]) add(sx, sy, 0, 0.12, 0.12, 0.03, '#0d0e11', 0.003, false, boxOpts)
      add(0, -0.01, 0.03, 1, 0.94, 0.97, C, 0.008, false, boxOpts)
      add(0, 0.468, 0.05, 0.92, 0.04, 0.91, '#0f1114', 0.004, false, grilleOpts)
      add(0, 0.492, 0.1, 0.22, 0.01, 0.032, '#9ca3af', 0.001, false, boxOpts)
      const ledMat = new T.MeshStandardMaterial({
        color: '#22c55e',
        emissive: new T.Color('#22c55e'),
        emissiveIntensity: 0,
        roughness: 0.2,
      })
      const led = new T.Mesh(new T.SphereGeometry(0.011, 10, 8), ledMat)
      led.position.set(0.32 * w, 0.1 * h, 0.495 * d)
      root.add(led)
      const waves: T.Mesh[] = []
      const ringGeo = new T.TorusGeometry(0.09, 0.006, 8, 28)
      for (let i = 0; i < 2; i++) {
        const ring = new T.Mesh(
          ringGeo,
          new T.MeshBasicMaterial({ color: '#60a5fa', transparent: true, opacity: 0, depthWrite: false }),
        )
        ring.position.set(0, 0.52 * h, (0.52 + i * 0.04) * d)
        ring.visible = false
        root.add(ring)
        waves.push(ring)
      }
      root.userData.speakerAudio = { ledMat, waves } satisfies SpeakerAudioRig
      applyFridgeDoors(root, 0)
      break
    }
    case 'homeShelf': {
      const woodOpts: MatOpts = { roughness: 0.5, metalness: 0.02, surface: 'oak' },
        chromeOpts: MatOpts = { roughness: 0.18, metalness: 0.86, surface: 'metal' }
      for (let i = 0; i < 5; i++) add(0, 0, i * 0.238, 1, 1, 0.048, C, 0.004, false, woodOpts)
      for (let tier = 0; tier < 4; tier++) {
        const z0 = tier * 0.238 + 0.048,
          tierH = 0.19,
          sideSign = tier % 2 === 0 ? 1 : -1
        add(sideSign * 0.477, 0, z0, 0.046, 0.99, tierH, C, 0.004, false, woodOpts)
        add(-sideSign * 0.39, 0, z0, 0.052 / w, 0.052 / d, tierH, '#d6dbe2', 0, true, chromeOpts)
      }
      break
    }
    case 'homeLiftTable': {
      const oakOpts: MatOpts = { roughness: 0.48, metalness: 0.02, surface: 'oak' },
        creamOpts: MatOpts = { roughness: 0.36, metalness: 0.03, clearcoat: 0.22, surface: 'painted' },
        hwOpts: MatOpts = { roughness: 0.26, metalness: 0.68, surface: 'metal' }
      // 4 tapered light-oak cylindrical legs (matching product photos)
      const legGeo = new T.CylinderGeometry(0.024, 0.014, 0.44 * h, 18)
      const legMat = mat('#d4bc9b', oakOpts)
      for (const lx of [-0.39, 0.39])
        for (const ly of [-0.34, 0.34]) {
          const leg = new T.Mesh(legGeo, legMat)
          leg.position.set(lx * w, 0.22 * h, ly * d)
          leg.castShadow = true
          leg.receiveShadow = true
          root.add(leg)
        }
      // Seamless wraparound light-oak apron box enclosing right solid section & left open storage cavity
      // (Rotated 180° around Y so fixed cream-white top is on the opposite side and oak top lifts toward the sofa side)
      add(0, 0, 0.44, 0.996, 0.996, 0.06, C, 0.006, false, oakOpts)
      add(0.34, 0, 0.50, 0.316, 0.996, 0.41, C, 0.006, false, oakOpts)
      add(-0.16, -0.478, 0.50, 0.676, 0.044, 0.41, C, 0.004, false, oakOpts)
      add(-0.16, 0.478, 0.50, 0.676, 0.044, 0.41, C, 0.004, false, oakOpts)
      add(-0.486, 0, 0.50, 0.028, 0.996, 0.41, C, 0.004, false, oakOpts)
      add(0.175, 0, 0.50, 0.024, 0.92, 0.41, '#b89f80', 0.003, false, oakOpts)
      // Tiny silver logo badge at sofa-facing corner
      add(0.455, -0.501, 0.85, 0.055, 0.006, 0.032, '#c5cbd3', 0.001, false, hwOpts)
      // Right-end (+X, opposite side in room view) fixed cream-white tabletop
      add(0.34, 0, 0.925, 0.32, 1, 0.075, '#ebe8e0', 0.006, false, creamOpts)
      // White/silver dual scissor lift mechanism inside the left cavity
      const arms: T.Mesh[] = []
      for (const ax of [-0.41, 0.11]) {
        const arm = add(ax, -0.04, 0.52, 0.02, 0.26, 0.36, '#eceef2', 0.002, false, hwOpts)
        arms.push(arm)
      }
      // Cross tie bar & liftable oak tabletop lifting toward +Z (sofa side in user living room setup)
      const topGroup = new T.Group()
      addTo(topGroup, -0.16, 0, 0.925, 0.675, 1, 0.075, '#d4be9f', 0.006, false, oakOpts)
      addTo(topGroup, -0.15, -0.08, 0.72, 0.52, 0.025, 0.05, '#e8ecf0', 0.002, false, hwOpts)
      root.add(topGroup)
      root.userData.liftTop = {
        topGroup,
        arms,
        baseY: 0,
        liftY: 0.2,
        liftZ: 0.13,
      } satisfies LiftTopRig
      applyFridgeDoors(root, 0)
      break
    }
    case 'homeUmbrellaStand': {
      const metalOpts: MatOpts = { roughness: 0.34, metalness: 0.62, surface: 'metal' },
        fabricOpts: MatOpts = { roughness: 0.72, metalness: 0.02, surface: 'cloth' },
        woodOpts: MatOpts = { roughness: 0.48, metalness: 0.02, surface: 'oak' }
      add(0, 0, 0, 0.98, 0.98, 0.03, C, 0.004, false, metalOpts)
      add(0, 0, 0.49, 0.94, 0.94, 0.025, C, 0.004, false, metalOpts)
      for (const sx of [-0.42, 0.42])
        for (const sy of [-0.42, 0.42]) add(sx, sy, 0.03, 0.08, 0.08, 0.46, C, 0.003, false, metalOpts)
      const umbrellas: [number, number, string][] = [
        [-0.22, -0.1, '#233c6e'],
        [0.02, 0.14, '#d8e2ec'],
        [0.22, -0.08, '#2b5b44'],
      ]
      for (const [ux, uy, ucol] of umbrellas) {
        add(ux, uy, 0.07, 0.24, 0.24, 0.72, ucol, 0, true, fabricOpts)
        add(ux, uy, 0.79, 0.08, 0.08, 0.16, '#cfd6df', 0, true, metalOpts)
        add(ux + 0.08, uy, 0.94, 0.22, 0.09, 0.035, '#7c5338', 0.004, false, woodOpts)
      }
      break
    }
    case 'rug':
      add(0, 0, 0, 1, 1, 0.62, shade(C, 0.88), 0.006, false, { surface: 'rug' })
      add(0, 0, 0.38, 0.976, 0.968, 0.62, C, 0.006, false, { surface: 'rug' })
      break
    default:
      add(0, 0, 0, 1, 1, 1, C, 0.018)
  }
  return attachShadow(root)
}
export async function readModel(src: string) {
  let buffer: ArrayBuffer
  if (CLOUD_MODEL_URL_RE.test(src)) {
    const res = await fetch(src)
    if (!res.ok) throw Error('클라우드 3D 모델을 불러올 수 없어요.')
    buffer = await res.arrayBuffer()
  } else {
    const bytes = Uint8Array.from(atob(src.split(',')[1]), (v) => v.charCodeAt(0))
    buffer = bytes.buffer
  }
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!url.startsWith('data:') && !url.startsWith('blob:'))
      throw Error('외부 참조가 없는 모델을 선택하세요.')
    return url
  })
  const { scene } = await new GLTFLoader(manager).parseAsync(buffer, '')
  const bounds = new T.Box3().setFromObject(scene),
    size = bounds.getSize(new T.Vector3())
  if (!Number.isFinite(size.length()) || Math.min(...size.toArray()) <= 0)
    throw Error('모델의 크기를 확인할 수 없어요.')
  const center = bounds.getCenter(new T.Vector3())
  scene.position.sub(new T.Vector3(center.x, bounds.min.y, center.z))
  scene.traverse((m) => {
    if (m instanceof T.Mesh) m.castShadow = m.receiveShadow = true
  })
  return { scene, size }
}

const catalogGlbCache = new Map<string, Promise<{ scene: T.Group; size: T.Vector3 }>>()

export function canLoadCatalogGlb(f: Item): boolean {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  if (f.model || f.kind === 'custom' || hasInteractiveModel(f.kind)) return false
  return /^[a-zA-Z0-9]+$/.test(f.kind)
}

function fetchCatalogGlbTemplate(kind: string) {
  let pending = catalogGlbCache.get(kind)
  if (!pending) {
    pending = (async () => {
      const res = await fetch(`/models/furniture/${kind}.glb`)
      if (!res.ok) throw Error(`Missing catalog GLB: ${kind}`)
      const buf = await res.arrayBuffer()
      const { scene } = await new GLTFLoader().parseAsync(buf, '')
      const bounds = new T.Box3().setFromObject(scene)
      const size = bounds.getSize(new T.Vector3())
      const center = bounds.getCenter(new T.Vector3())
      scene.position.sub(new T.Vector3(center.x, bounds.min.y, center.z))
      scene.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        o.geometry.userData.shared = true
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          for (const v of Object.values(m)) if (v instanceof T.Texture) v.userData.shared = true
        }
      })
      const wrapper = new T.Group()
      wrapper.add(scene)
      wrapper.updateMatrixWorld(true)
      return { scene: wrapper, size }
    })()
    pending.catch(() => catalogGlbCache.delete(kind))
    catalogGlbCache.set(kind, pending)
  }
  return pending
}

function upgradeGlbMaterial(srcMat: T.Material, f: Item): T.Material {
  const std = srcMat as T.MeshPhysicalMaterial
  const name = (srcMat.name || '').toLowerCase()
  const C = f.color
  const hasTransmission = (std.transmission ?? 0) > 0.1 || std.transparent

  let targetHex = '#' + (std.color ? std.color.getHexString() : new T.Color(C).getHexString())
  let surf: FurnitureSurface | null = null

  if (name.startsWith('tint_leather_dark')) {
    targetHex = shade(C, 0.76)
    surf = 'leather'
  } else if (name.startsWith('tint_leather_light')) {
    targetHex = shade(C, 1.12)
    surf = 'leather'
  } else if (name.startsWith('tint_leather')) {
    targetHex = C
    surf = 'leather'
  } else if (name.startsWith('tint_cloth_edge')) {
    targetHex = shade(C, 0.88)
    surf = 'cloth'
  } else if (name.startsWith('tint_cloth')) {
    targetHex = C
    surf = 'cloth'
  } else if (name.startsWith('tint_rug')) {
    targetHex = C
    surf = 'rug'
  } else if (name.startsWith('tint_oak') || name.startsWith('tint_walnut')) {
    targetHex = name.endsWith('_w1d') ? shade(C, 0.8) : C
    surf = 'oak'
  } else if (name.startsWith('tint_china_travertine') || name.startsWith('tint_china_arcbase')) {
    targetHex = C
    surf = 'stone'
  } else if (name.startsWith('tint_china_rubber_saucer')) {
    targetHex = shade(C, 0.96)
    surf = 'china'
  } else if (name.startsWith('tint_china')) {
    targetHex = C
    surf = 'china'
  } else if (name.startsWith('tint_painted_glasstable') || hasTransmission) {
    targetHex = name.startsWith('tint_') ? C : targetHex
    surf = 'furniture-glass'
  } else if (name.startsWith('tint_painted')) {
    targetHex = C
    surf = (std.metalness ?? 0) >= 0.45 ? 'metal' : 'painted'
  } else if (name.includes('mirror_glass') || ((std.metalness ?? 0) >= 0.95 && (std.roughness ?? 1) <= 0.06)) {
    surf = 'mirror'
  } else if (name.includes('screen') || name.includes('oled')) {
    surf = 'screen'
  } else if (name.includes('cane') || name.includes('cord') || name.includes('rattan')) {
    surf = 'rattan'
  } else if (name.includes('leaf') || name.includes('ivy') || name.includes('foliage') || name.includes('pine')) {
    surf = 'foliage'
  } else if (name.includes('oak') || name.includes('walnut') || name.includes('wood') || name.includes('shelf') || name.includes('log')) {
    surf = 'oak'
  } else if (
    name.includes('cloth') ||
    name.includes('pillow') ||
    name.includes('mattress') ||
    name.includes('duvet') ||
    name.includes('sheet') ||
    name.includes('bolster') ||
    name.includes('canvas')
  ) {
    surf = 'cloth'
  } else if ((std.metalness ?? 0) >= 0.45) {
    surf = 'metal'
  } else {
    surf = 'painted'
  }

  const next = createFurniturePBRMaterial(targetHex, surf, {
    roughness: surf === 'furniture-glass' ? 0.05 : surf === 'mirror' ? 0.02 : std.roughness,
    metalness: surf === 'furniture-glass' ? 0.06 : surf === 'mirror' ? 0.98 : std.metalness,
    opacity: surf === 'furniture-glass' ? Math.min(0.32, std.opacity < 1 ? std.opacity : 0.26) : 1,
    doubleSided: surf === 'foliage' || std.side === T.DoubleSide,
  })
  if (std.emissive && std.emissive.getHex() > 0 && (std.emissiveIntensity ?? 0) > 0) {
    next.emissive.copy(std.emissive)
    next.emissiveIntensity = Math.min(2.2, std.emissiveIntensity)
  }
  return next
}

export async function loadCatalogGlb(f: Item): Promise<T.Group> {
  const { scene: tpl, size } = await fetchCatalogGlbTemplate(f.kind)
  const clone = tpl.clone(true)
  clone.scale.set(
    f.w / 1000 / Math.max(size.x, 1e-4),
    f.h / 1000 / Math.max(size.y, 1e-4),
    f.d / 1000 / Math.max(size.z, 1e-4),
  )
  const upgraded = new Map<T.Material, T.Material>()
  clone.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mapOne = (m: T.Material) => {
      if (!upgraded.has(m)) upgraded.set(m, upgradeGlbMaterial(m, f))
      return upgraded.get(m)!
    }
    o.material = Array.isArray(o.material) ? o.material.map(mapOne) : mapOne(o.material)
    const mat0 = Array.isArray(o.material) ? o.material[0] : o.material
    const isGlass = (mat0 as T.MeshStandardMaterial).transparent
    o.castShadow = !isGlass
    o.receiveShadow = true
  })
  const root = new T.Group()
  root.add(clone)
  if (f.kind !== 'homeTv' && !isRug(f.kind) && itemZ(f) === 0 && typeof document !== 'undefined') {
    const roundBase = [
      'oliveTree',
      'strelitzia',
      'budVase',
      'monstera',
      'bonsaiPine',
      'rubberTree',
      'ceramicVaseSet',
      'mushroomLamp',
      'arcFloorLamp',
      'pleatedLamp',
      'boucleChair',
      'travertineTable',
      'islandStool',
      'knitPouf',
      'roundDining',
    ].includes(f.kind)
    const shadowMap = createContactShadowTexture(roundBase)
    if (shadowMap) {
      const spread = roundBase ? 1.12 : 1.14
      const shadow = new T.Mesh(
        new T.PlaneGeometry((f.w / 1000) * spread, (f.d / 1000) * spread),
        new T.MeshBasicMaterial({
          map: shadowMap,
          opacity: roundBase ? 0.36 : 0.3,
          transparent: true,
          depthWrite: false,
        }),
      )
      shadow.rotation.x = -Math.PI / 2
      shadow.position.y = 0.001
      root.add(shadow)
    }
  }
  return root
}
