import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { House, Part, Room } from './architecture.ts'
import { rad } from './architecture.ts'
import type { Item, Style } from './project.ts'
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
export function shell(h: House, s: Style, mode: Mode, cut: number, lid: boolean) {
  const group = new T.Group(),
    cache = new Map<string, T.MeshStandardMaterial>()
  const cube = new T.BoxGeometry(1, 1, 1),
    cyl = new T.CylinderGeometry(0.5, 0.5, 1, 32)
  const material = (color: string, glass = false) => {
    if (!cache.has(color))
      cache.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: 0.85,
          transparent: glass,
          opacity: glass ? 0.28 : 1,
          depthWrite: !glass,
        }),
      )
    return cache.get(color)!
  }
  const floor = mode === '2D',
    walk = mode === 'walk'
  const cap = material(floor ? '#464c54' : '#f8f6f1')
  const wallH = walk ? h.config.height : floor ? 85 : cut === 0 ? h.config.height : cut
  const roomMap = new Map(h.rooms.map((r) => [r.id, r]))
  for (const p of h.parts) {
    if (
      (p.role === 'ceiling' && !walk && !lid) ||
      (p.role === 'header' && !walk && !lid) ||
      (walk && p.role === 'slider')
    )
      continue
    if (p.role === 'trim' && floor) continue
    if (floor && p.id.endsWith('.sill')) continue
    const wall = p.role === 'wall' || p.mat === 'wall',
      isWindow = ['frame', 'glass', 'slider'].includes(p.role)
    const track = floor && p.id.endsWith('.track')
    let height = p.h
    if (track) height = 40
    if (
      !track &&
      (wall || isWindow || p.role === 'trim' || p.role === 'door' || p.id.startsWith('dress-storage')) &&
      !lid
    ) {
      height = Math.min(height, wallH - p.z)
      if (height <= 0) continue
    }
    const color =
      s.overrides[p.id] ??
      { wall: s.wall, oak: s.oak, ceiling: s.ceiling }[p.mat] ??
      palette[p.mat as keyof typeof palette]
    let mat: T.Material | T.Material[] = material(track ? '#abcfe1' : color, p.mat === 'glass')
    if (p.role === 'floor') {
      const r = roomMap.get(p.id)!
      const face = new T.MeshStandardMaterial({ map: floorMap(r, h, color), roughness: 0.85 })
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
const shade = (color: string, l: number) => '#' + new T.Color(color).multiplyScalar(l).getHexString()
export function furniture(f: Item) {
  const root = new T.Group(),
    w = f.w / 1000,
    d = f.d / 1000,
    h = f.h / 1000,
    C = f.color
  const mats = new Map<string, T.MeshStandardMaterial>()
  const mat = (color: string) => {
    if (!mats.has(color))
      mats.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: f.material === '패브릭' ? 0.99 : f.material === '금속' ? 0.34 : 0.62,
          metalness: f.material === '금속' ? 0.32 : 0,
        }),
      )
    return mats.get(color)!
  }
  // Fractions keep the visual body inside the product envelope while resizing.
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
  ) => {
    const a = W * w,
      b = H * h,
      c = D * d
    const geo = round
      ? new T.CylinderGeometry(0.5, 0.5, 1, 48)
      : new RoundedBoxGeometry(a, b, c, 2, Math.min(radius, a / 2, b / 2, c / 2))
    const mesh = new T.Mesh(geo, mat(color))
    if (round) mesh.scale.set(a, b, c)
    mesh.position.set(x * w, (z + H / 2) * h, y * d)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const dark = shade(C, 0.73),
    light = shade(C, 1.15),
    legs = '#735641',
    steel = '#444a51'
  const feet = (height: number, side = 0.055) => {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) add(i * (0.46 - side / 2), j * 0.39, 0, side, 0.085, height, legs, 0.008)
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
    case 'washer':
      add(0, -0.04, 0, 1, 0.92, 1)
      add(0, 0.42, 0.808, 0.98, 0.04, 0.17, steel)
      add(0, 0.452, 0.39, 0.71, (0.71 * w) / d, 0.08, steel, 0.01, true).rotation.x = Math.PI / 2
      add(0, 0.465, 0.407, 0.565, (0.565 * w) / d, 0.064, '#1e303b', 0.01, true).rotation.x = Math.PI / 2
      break
    case 'tv':
      add(0, 0, 0, 0.5, 0.94, 0.055, steel)
      add(0, 0, 0.04, 0.15, 0.22, 0.22, steel)
      add(0, 0, 0.135, 1, 0.24, 0.865, C)
      add(0, 0.122, 0.15, 0.98, 0.01, 0.835, '#182632')
      break
    case 'lamp':
      add(0, 0, 0, 1, 1, 0.035, steel, 0.015, true)
      add(0, 0, 0.03, 0.071, 0.071, 0.79, legs, 0.005, true)
      add(0, 0, 0.78, 0.97, 0.97, 0.22, C, 0.01, true)
      break
    case 'curtain':
      for (let i = 0; i < 24; i++)
        add((i - 11.5) / 24, i % 2 ? 0.13 : -0.13, 0, 1 / 24, 0.74, 1, i % 2 ? C : dark, 0.04)
      break
    case 'chair':
      feet(0.49, 0.09)
      add(0, 0, 0.48, 1, 1, 0.1, C, 0.04)
      add(0, -0.445, 0.56, 1, 0.11, 0.44, dark, 0.046)
      break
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
    default:
      add(0, 0, 0, 1, 1, 1, C)
  }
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
  const bytes = Uint8Array.from(atob(src.split(',')[1]), (v) => v.charCodeAt(0))
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!url.startsWith('data:') && !url.startsWith('blob:'))
      throw Error('외부 참조가 없는 모델을 선택하세요.')
    return url
  })
  const { scene } = await new GLTFLoader(manager).parseAsync(bytes.buffer, '')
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
