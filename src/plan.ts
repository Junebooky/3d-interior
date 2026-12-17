import { instantiate, validateAsset, type Asset } from './assets.ts'
import { furniture } from './geometry.ts'
import * as T from 'three'
export const types = ['바닥', '벽', '문', '창문'] as const
export type Block = {
  type: (typeof types)[number] | '제품'
  product?: Asset
  turn?: number
  x: number
  y: number
  w: number
  d: number
  h: number
  z: number
}
export type Drawing = {
  version: 1
  image: string
  width: number
  depth: number
  height: number
  blocks: Block[]
}
export function checkDrawing(p: Drawing) {
  if (
    !p ||
    p.version !== 1 ||
    typeof p.image !== 'string' ||
    (p.image && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.image)) ||
    ![p.width, p.depth, p.height].every((v) => Number.isFinite(v) && v > 0 && v <= 100000) ||
    !Array.isArray(p.blocks) ||
    p.blocks.length > 600
  )
    throw Error('도면 형식이나 크기를 확인해 주세요.')
  if (p.blocks.filter((b) => b?.type === '제품').length > 30)
    throw Error('검토 도면에는 제품을 최대 30개까지 넣을 수 있어요.')
  p.blocks.forEach((b, i) => {
    if (
      !b ||
      !(b.type === '제품' ? b.product && productFits(b, validateAsset(b.product)) : types.includes(b.type)) ||
      ![b.x, b.y, b.w, b.d, b.z, b.h].every(Number.isFinite) ||
      b.x < 0 ||
      b.y < 0 ||
      b.z < 0 ||
      b.w <= 0 ||
      b.d <= 0 ||
      b.h <= 0 ||
      b.x + b.w > p.width + 0.01 ||
      b.y + b.d > p.depth + 0.01 ||
      b.z + b.h > p.height + 0.01 ||
      (b.type === '문' && b.z !== 0)
    )
      throw Error(i + 1 + '번 부재의 치수나 높이를 확인해 주세요.')
  })
  return p
}
function productFits(b: Block, a: Asset) {
  return (
    [0, 1, 2, 3].includes(b.turn ?? 0) &&
    b.w === ((b.turn ?? 0) % 2 ? a.d : a.w) &&
    b.d === ((b.turn ?? 0) % 2 ? a.w : a.d) &&
    b.h === a.h
  )
}
export function clashes(p: Drawing) {
  return p.blocks.flatMap((a, i) =>
    a.type === '제품' &&
    p.blocks.some(
      (b) =>
        b !== a &&
        b.type !== '바닥' &&
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.d &&
        a.y + a.d > b.y &&
        a.z < b.z + b.h &&
        a.z + a.h > b.z,
    )
      ? [i + 1]
      : [],
  )
}
export function block(
  type: (typeof types)[number],
  x: number,
  y: number,
  w: number,
  d: number,
  height: number,
): Block {
  const z = type === '창문' ? Math.min(850, height / 2) : 0
  return {
    type,
    x,
    y,
    w,
    d,
    z,
    h:
      type === '바닥'
        ? Math.min(100, height)
        : type === '벽'
          ? height
          : Math.min(2100, height) - Math.min(z, 1000),
  }
}
// A run must persist across adjacent scan lines. Labels and dimension lines are usually thinner.
export function trace(data: Uint8ClampedArray, w: number, h: number, plan: Drawing, threshold = 85) {
  const result: Block[] = []
  for (const vertical of [false, true]) {
    const n = vertical ? h : w,
      m = vertical ? w : h
    const minLength = Math.max(10, Math.round(n * 0.045))
    const thickness = Math.max(2, Math.round(Math.min(w, h) * 0.003))
    let active: { start: number; end: number; first: number; last: number }[] = []
    for (let row = 0; row <= m; row++) {
      let start = -1
      for (let col = 0; col <= n; col++) {
        const i = (vertical ? col * w + row : row * w + col) * 4
        const black =
          col < n && row < m && data[i + 3] > 128 && Math.max(data[i], data[i + 1], data[i + 2]) < threshold
        if (black && start === -1) start = col
        if (black || start === -1) continue
        if (col - start >= minLength) {
          const prev = active.find(
            (r) =>
              r.last === row - 1 &&
              Math.abs(r.start - start) <= thickness &&
              Math.abs(r.end - col) <= thickness,
          )
          if (prev) prev.last = row
          else active.push({ start, end: col, first: row, last: row })
        }
        start = -1
      }
      active = active.filter((r) => {
        if (r.last === row) return true
        const a = r.end - r.start,
          b = row - r.first
        if (b >= thickness && a >= 3 * b && result.length < 600) {
          const sx = plan.width / w,
            sy = plan.depth / h
          const [x, y, dx, dy] = vertical ? [r.first, r.start, b, a] : [r.start, r.first, a, b]
          const X = Math.round(x * sx),
            Y = Math.round(y * sy)
          const W = Math.round((x + dx) * sx) - X,
            D = Math.round((y + dy) * sy) - Y
          if (W && D) result.push(block('벽', X, Y, W, D, plan.height))
        }
        return false
      })
    }
  }
  return result
}
export function planModel(p: Drawing, renderDetail = false) {
  checkDrawing(p)
  const group = new T.Group()
  for (const [index, b] of p.blocks.entries()) {
    const box = (role: string, z: number, h: number, color: number) => {
      if (h <= 0) return
      const glass = role === 'glass'
      const mesh = new T.Mesh(
        new T.BoxGeometry(b.w / 1000, h / 1000, b.d / 1000),
        new T.MeshStandardMaterial({ color, transparent: glass, opacity: glass ? 0.32 : 1 }),
      )
      mesh.name = role + '-' + index
      mesh.position.set((b.x + b.w / 2) / 1000, (z + h / 2) / 1000, (b.y + b.d / 2) / 1000)
      group.add(mesh)
    }
    if (b.type === '제품' && b.product) {
      const mesh = furniture(instantiate(b.product), { renderDetail })
      mesh.name = 'product-' + index
      mesh.position.set((b.x + b.w / 2) / 1000, b.z / 1000, (b.y + b.d / 2) / 1000)
      mesh.rotation.y = (-(b.turn ?? 0) * Math.PI) / 2
      group.add(mesh)
    } else if (b.type === '바닥') box('floor', -b.h, b.h, 0xd8b78e)
    else if (b.type === '벽') box('wall', b.z, b.h, 0xf6f4ef)
    else {
      box('sill', 0, b.z, 0xf6f4ef)
      box('header', b.z + b.h, p.height - b.z - b.h, 0xf6f4ef)
      if (b.type === '창문') box('glass', b.z, b.h, 0x86c7e0)
    }
  }
  return group
}

// One candidate per floor rectangle. Never place a camera inside a product or wall.
export function cameras(p: Drawing, height = 1600) {
  checkDrawing(p)
  if (!Number.isFinite(height) || height < 400 || height >= p.height - 50)
    throw Error('카메라 높이를 확인해 주세요.')
  return p.blocks.flatMap((floor, id) => {
    if (floor.type !== '바닥') return []
    let best,
      clearance = 199
    for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8])
      for (const fy of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const x = floor.x + floor.w * fx,
          y = floor.y + floor.d * fy
        let gap = Math.min(floor.w * fx, floor.d * fy, floor.w * (1 - fx), floor.d * (1 - fy))
        for (const b of p.blocks) {
          if (b.type === '바닥') continue
          gap = Math.min(gap, Math.max(b.x - x, x - b.x - b.w, b.y - y, y - b.y - b.d))
        }
        if (gap > clearance) {
          clearance = gap
          best = { id, x, y, height }
        }
      }
    return best ? [best] : []
  })
}
