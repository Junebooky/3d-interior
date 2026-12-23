import {decorModel,isDecor} from './decor.ts'
import { fixtureParts } from './fixtures.ts'
import { bathBounds } from './finishes.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { BayCover, House, Part, Room, Swing } from './architecture.ts'
import { rad } from './architecture.ts'
import { createTilePBR, createWallpaperPBR, createWoodBumpMap } from './materials.ts'
import { CLOUD_MODEL_URL_RE, defaultBath, hardwareColors, type Item, type Style } from './project.ts'
import palette from '../model/palette.json' with { type: 'json' }

export function dispose(group: T.Object3D) {
  const all = new Set<T.Material | T.BufferGeometry | T.Texture>()
  group.traverse((o) => {
    if (o instanceof T.Mesh) {
      all.add(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        all.add(m)
        for (const v of Object.values(m)) if (v instanceof T.Texture) all.add(v)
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
function floorMap(r: Room, h: House, color: string) {
  const canvas = document.createElement('canvas'),
    s = 0.146
  canvas.width = Math.ceil(r.w * s)
  canvas.height = Math.ceil(r.d * s)
  const c = canvas.getContext('2d')!,
    seed = seeded()
  const left = r.x - r.w / 2,
    top = r.y - r.d / 2
  c.scale(canvas.width / r.w, canvas.height / r.d)
  c.translate(-left, -top)
  c.fillStyle = color
  c.fillRect(left, top, r.w, r.d)
  const wood = r.mat === 'oak',
    W = wood ? 1320 : 390,
    D = wood ? 151 : 390
  for (let i = Math.floor(top / D); i <= (top + r.d) / D; i++) {
    const y = i * D
    for (let x = Math.floor(left / W) * W - (wood ? (i % 3) * 440 : 0); x <= left + r.w; x += W) {
      c.fillStyle = seed() > 0.54 ? '#ffffff' : '#603411'
      c.globalAlpha = seed() * (wood ? 0.087 : 0.042)
      c.fillRect(x, y, W, D)
      c.globalAlpha = wood ? 0.14 : 0.4
      c.strokeStyle = wood ? '#8c6f55' : 'white'
      c.lineWidth = wood ? 3 : 6
      c.strokeRect(x, y, W, D)
      if (wood)
        for (let j = 0; j < 26; j++) {
          c.globalAlpha = seed() * 0.048
          c.fillStyle = seed() > 0.48 ? '#7a5028' : '#fff'
          c.fillRect(x + seed() * 280, y + seed() * D, seed() * 1020, 3 + seed() * 6)
        }
    }
  }
  c.globalAlpha = 1
  for (const b of h.solid) {
    if (Math.abs(b.x - r.x) > (r.w + b.w) / 2 + 380 || Math.abs(b.y - r.y) > (r.d + b.d) / 2 + 380)
      continue
    c.shadowColor = 'rgba(52,39,26,.3)'
    c.shadowBlur = 17
    c.fillStyle = 'rgba(51,40,28,.7)'
    c.fillRect(b.x - b.w / 2, b.y - b.d / 2, b.w, b.d)
    c.shadowBlur = 5
    c.fillRect(b.x - b.w / 2, b.y - b.d / 2, b.w, b.d)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export type Mode = '3D' | '2D' | 'walk'
export function shell(
  h: House,
  s: Style,
  mode: Mode,
  cut: number,
  lid: boolean,
  onTextureReady?: () => void,
) {
  const group = new T.Group(),
    cache = new Map<string, T.Material>()
  const cube = new T.BoxGeometry(1, 1, 1),
    cyl = new T.CylinderGeometry(0.5, 0.5, 1, 32)
  const floor = mode === '2D',
    walk = mode === 'walk',
    photoreal = s.photoreal !== false,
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
        face = new T.MeshStandardMaterial({
          map: floorMap(r, h, floorCol),
          ...(photoreal && !floor && r.mat === 'oak'
            ? {
                bumpMap: createWoodBumpMap(r.w / 1100, r.d / 1100),
                bumpScale: 0.004,
                roughness: 0.54,
                envMapIntensity: 0.65,
              }
            : { roughness: 0.85 }),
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
export function createInteriorLights(h: House, s: Style, mode: Mode) {
  const group = new T.Group()
  if (s.lighting ? mode === '2D' : mode !== 'walk' || s.photoreal === false) return group
  const warmCol = new T.Color('#fff4e4').lerp(new T.Color('#ffd399'), s.warm)
  const ceilY = Math.max(1.8, (h.config.height - 90) / 1000)
  for (const r of h.rooms) {
    if (!(s.lighting ? ['living','master','bath','ensuite','west','east','kitchen','hall','entry'] : ['living','master','bath']).includes(r.id)) continue
    const isBath = r.id === 'bath'
    const base = isBath ? 0.75 : r.id === 'living' ? 0.65 : 0.55
    const light = new T.PointLight(warmCol, base, isBath ? 4.8 : 7.5, 1.5)
    light.position.set(r.x / 1000, ceilY, r.y / 1000)
    light.userData.baseIntensity = base
    group.add(light)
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
  if(isDecor(f.kind)) return decorModel(f,!!options.renderDetail)
  const root = new T.Group(),
    w = f.w / 1000,
    d = f.d / 1000,
    h = f.h / 1000,
    C = f.color
  type MatOpts = { roughness?: number; metalness?: number; opacity?: number }
  const mats = new Map<string, T.MeshStandardMaterial>()
  const mat = (color: string, opts?: MatOpts) => {
    const key = color + JSON.stringify(opts ?? {})
    if (!mats.has(key)) {
      const opacity = opts?.opacity
      const transparent = opacity !== undefined && opacity < 1
      const metalness =
        opts?.metalness ?? (f.material === '금속' ? 0.32 : f.material === '가죽' ? 0.04 : 0)
      mats.set(
        key,
        new T.MeshStandardMaterial({
          color,
          roughness:
            opts?.roughness ??
            (f.material === '패브릭'
              ? 0.99
              : f.material === '가죽'
                ? 0.56
                : f.material === '금속'
                  ? 0.34
                  : 0.62),
          metalness,
          envMapIntensity: metalness > 0.25 || transparent ? 0.85 : 0.16,
          transparent,
          opacity: opacity ?? 1,
          depthWrite: !transparent,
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
      ? new T.CylinderGeometry(0.5, 0.5, 1, options.renderDetail ? 48 : 24)
      : new RoundedBoxGeometry(a, b, c, options.renderDetail ? 5 : 2, Math.min(radius, a / 2, b / 2, c / 2))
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
  const feet = (height: number, side = 0.055) => {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) add(i * (0.46 - side / 2), j * 0.39, 0, side, 0.085, height, legs, 0.008)
  }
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
    case 'sofa':
      feet(0.15)
      add(0, 0, 0.12, 0.98, 0.95, 0.24, dark, 0.05)
      for (const i of [-1, 1]) add(0.456 * i, 0, 0.18, 0.088, 1, 0.56, C, 0.066)
      for (const i of [-1, 0, 1]) {
        add(0.272 * i, 0.115, 0.35, 0.269, 0.77, 0.205, light, 0.055)
        add(0.272 * i, -0.345, 0.35, 0.27, 0.294, 0.65, C, 0.082)
      }
      break
    case 'bed':
    case 'homeBed':
      add(0, 0, 0, 1, 1, 0.3, dark, 0.055)
      add(0, -0.466, 0.18, 1, 0.068, 0.82, C, 0.035)
      add(0, 0.032, 0.3, 0.982, 0.928, 0.21, '#fff9ef', 0.05)
      add(0, 0.17, 0.51, 0.986, 0.655, 0.16, '#f6f1e8', 0.068)
      add(0, 0.315, 0.66, 0.99, 0.2, 0.042, C)
      for (const i of [-1, 1]) add(i * 0.229, -0.278, 0.51, 0.449, 0.234, 0.162, '#fffcf5', 0.064)
      break
    case 'fridge':
      add(0, -0.052, 0, 1, 0.896, 1, dark, 0.028)
      for (const x of [-1, 1])
        for (const [z, H] of [
          [0.01, 0.407],
          [0.426, 0.57],
        ])
          add(0.251 * x, 0.448, z, 0.493, 0.104, H, z < 0.1 ? C : light, 0.022)
      add(-0.12, 0.5, 0.73, 0.105, 0.001, 0.082, steel)
      break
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
    case 'tv':
      add(0, 0, 0, 0.5, 0.94, 0.055, steel)
      add(0, 0, 0.04, 0.15, 0.22, 0.22, steel)
      add(0, 0, 0.135, 1, 0.24, 0.865, C)
      add(0, 0.122, 0.15, 0.98, 0.01, 0.835, '#182632')
      break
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
    case 'curtain':
      for (let i = 0; i < 24; i++)
        add((i - 11.5) / 24, i % 2 ? 0.13 : -0.13, 0, 1 / 24, 0.74, 1, i % 2 ? C : dark, 0.04)
      break
    case 'chair':
      feet(0.49, 0.09)
      add(0, 0, 0.48, 1, 1, 0.1, C, 0.04)
      add(0, -0.445, 0.56, 1, 0.11, 0.44, dark, 0.046)
      break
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
    case 'dining':
      feet(0.91, f.kind === 'table' ? 0.07 : 0.047)
      add(0, 0, 0.9, 1, 1, 0.1, C, 0.03)
      if (f.kind === 'desk') add(-0.31, 0, 0.51, 0.25, 0.81, 0.39, dark)
      break
    case 'drawers':
    case 'closet':
    case 'tvstand': {
      add(0, -0.043, 0, 1, 0.914, 1, dark)
      const n = f.kind === 'closet' ? 4 : 3
      for (let i = 0; i < n; i++) {
        const row = f.kind === 'drawers'
        add(
          row ? 0 : (i - 1.5 + 0.5 * (4 - n)) / n,
          0.453,
          row ? i / n + 0.01 : 0.03,
          row ? 0.98 : 1 / n - 0.009,
          0.094,
          row ? 1 / n - 0.018 : 0.957,
          C,
        )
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
        glassOpts = { roughness: 0.08, metalness: 0.38, opacity: 0.58 },
        clothOpts = { roughness: 0.85, metalness: 0.02 }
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
      // Keep the original three-seat sofa design and dimensions. The offline
      // model adds upholstery detail without changing the editor model.
      const cushion = (
        x: number, y: number, z: number, W: number, D: number, H: number,
        color: string, radius: number, seamPlane: 'seat' | 'back',
      ) => {
        const m = add(x, y, z, W, D, H, color, radius)
        if (!options.renderDetail) return m
        const sx = W * w, sy = H * h, sz = D * d
        const bevel = Math.min(radius, sx / 2, sy / 2, sz / 2)
        m.geometry.dispose()
        const detail = new RoundedBoxGeometry(sx, sy, sz, 12, bevel)
        // Shallow creases on the visible face. Inward displacements leave
        // the closed product's outer envelope and every component anchor intact.
        const pos = detail.attributes.position
        const normals = detail.attributes.normal
        for (let j = 0; j < pos.count; j++) {
          const px = pos.getX(j), py = pos.getY(j), pz = pos.getZ(j)
          const nx = normals.getX(j), ny = normals.getY(j), nz = normals.getZ(j)
          const u = 2 * px / sx
          const v = seamPlane === 'seat' ? 2 * pz / sz : 2 * py / sy
          const facing = seamPlane === 'seat' ? Math.max(0, ny) : Math.max(0, nz)
          const edge = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v)
          const crease = Math.min(.0025, bevel * .06) * facing * edge *
            Math.pow(Math.sin(12 * u + 2 * Math.sin(5 * v)), 8) *
            (.35 + .65 * Math.pow(Math.abs(v), 2))
          pos.setXYZ(j, px - crease * nx, py - crease * ny, pz - crease * nz)
        }
        pos.needsUpdate = true
        detail.computeBoundingBox()
        detail.computeBoundingSphere()
        m.geometry = detail
        m.userData.studioMaterial = 'leather'
        // Fine piping around the cushion perimeter. Follow its rounded
        // section rather than painting a straight line across its surface.
        const A = sx / 2, B = (seamPlane === 'seat' ? sz : sy) / 2
        const thread = Math.min(.0011, A * .03, B * .03)
        const aa = A - thread * .9, bb = B - thread * .9
        const r = Math.max(thread, Math.min(bevel, aa, bb))
        const points: T.Vector3[] = []
        for (let k = 0; k < 4; k++) {
          const mid = k * Math.PI / 2 + Math.PI / 4
          const cx = Math.sign(Math.cos(mid)) * (aa - r)
          const cy = Math.sign(Math.sin(mid)) * (bb - r)
          for (let j = 0; j <= 12; j++) {
            const a = k * Math.PI / 2 + j * Math.PI / 24
            const xx = cx + r * Math.cos(a)
            const yy = cy + r * Math.sin(a)
            points.push(seamPlane === 'seat' ? new T.Vector3(xx, 0, yy) : new T.Vector3(xx, yy, 0))
          }
        }
        const piping = new T.Mesh(
          new T.TubeGeometry(new T.CatmullRomCurve3(points, true, 'centripetal'), 128, thread, 8, true),
          mat(shade(color, .86), { roughness: .62, metalness: 0 }),
        )
        piping.userData.studioMaterial = 'leather'
        piping.castShadow = true
        piping.receiveShadow = true
        m.add(piping)
        return m
      }
      add(0, 0, 0, 0.94, 0.9, 0.022, '#2a2623', 0.005)
      for (const i of [-1, 1]) {
        add(0.435 * i, 0.02, 0.02, 0.126, 0.92, 0.47, C, 0.06)
        cushion(0.428 * i, 0.04, 0.42, 0.14, 0.86, 0.15, light, 0.07, 'seat')
        add(0.432 * i, -0.33, 0.46, 0.126, 0.28, 0.25, C, 0.06)
      }
      for (const i of [-1, 0, 1]) {
        const cx = i * 0.25
        add(cx, 0.37, 0.03, 0.241, 0.22, 0.26, dark, 0.035)
        add(cx, -0.04, 0.03, 0.243, 0.78, 0.26, dark, 0.02)
        cushion(cx, 0.095, 0.28, 0.242, 0.77, 0.175, light, 0.068, 'seat')
        add(cx, -0.44, 0.03, 0.243, 0.11, 0.91, dark, 0.04)
        cushion(cx, -0.295, 0.44, 0.24, 0.25, 0.31, C, 0.075, 'back')
        cushion(cx, -0.315, 0.74, 0.24, 0.23, 0.245, light, 0.072, 'back')
      }
      break
    }
    case 'homeFridge': {
      const shellOpts = { roughness: 0.42, metalness: 0.35 },
        linerOpts = { roughness: 0.52, metalness: 0.02 },
        glassPanel = { roughness: 0.14, metalness: 0.12 },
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
      const bodyOpts = { roughness: 0.34, metalness: 0.08 },
        glassOpts = { roughness: 0.14, metalness: 0.1 }
      add(0, -0.05, 0, 1, 0.9, 1, '#f4f5f7', 0.012, false, bodyOpts)
      add(0, 0.445, 0, 0.995, 0.09, 0.2, '#f4f5f7', 0.006, false, bodyOpts)
      add(0, 0.44, 0.2, 0.98, 0.07, 0.022, '#2a2d32', 0.003, false, bodyOpts)
      add(0, 0.455, 0.222, 0.99, 0.085, 0.768, C, 0.01, false, glassOpts)
      add(0, 0.496, 0.78, 0.42, 0.01, 0.035, '#9b9185', 0.002, false, glassOpts)
      add(0, 0.496, 0.275, 0.16, 0.01, 0.025, '#575c63', 0.002, false, bodyOpts)
      break
    }
    case 'homeTv': {
      const bodyOpts = { roughness: 0.42, metalness: 0.35 },
        screenOpts = { roughness: 0.12, metalness: 0.22 }
      add(0, -0.34, 0.28, 0.42, 0.28, 0.42, '#262930', 0.002, false, bodyOpts)
      add(0, 0.04, 0, 1, 0.65, 1, C, 0.004, false, bodyOpts)
      add(0, 0.39, 0.015, 0.986, 0.16, 0.972, '#090b0e', 0.002, false, screenOpts).userData.studioMaterial = 'screen'
      add(0, 0.46, 0.003, 0.99, 0.06, 0.014, '#252930', 0.001, false, bodyOpts)
      break
    }
    case 'homeTvStand': {
      const woodOpts = { roughness: 0.68, metalness: 0.02 },
        whiteOpts = { roughness: 0.42, metalness: 0.04 },
        soundOpts = { roughness: 0.48, metalness: 0.2 }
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
      const boxOpts = { roughness: 0.44, metalness: 0.12 },
        grilleOpts = { roughness: 0.88, metalness: 0.04 }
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
      const woodOpts = { roughness: 0.62, metalness: 0.04 },
        chromeOpts = { roughness: 0.22, metalness: 0.78 }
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
      const oakOpts = { roughness: 0.56, metalness: 0.02 },
        creamOpts = { roughness: 0.44, metalness: 0.04 },
        hwOpts = { roughness: 0.3, metalness: 0.5 }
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
      const metalOpts = { roughness: 0.38, metalness: 0.52 },
        fabricOpts = { roughness: 0.65, metalness: 0.02 },
        woodOpts = { roughness: 0.55, metalness: 0.04 }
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
    default:
      add(0, 0, 0, 1, 1, 1, C)
  }
  if (f.kind === 'homeTv' || typeof document === 'undefined') return root
  const a = document.createElement('canvas')
  a.width = a.height = 128
  const ctx = a.getContext('2d')!
  ctx.shadowColor = '#382818'
  ctx.shadowBlur = 11
  ctx.fillStyle = '#302317'
  ctx.fillRect(14, 14, 100, 100)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(w * 1.26, d * 1.26),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(a),
      opacity: 0.18,
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.001
  root.add(shadow)
  return root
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
