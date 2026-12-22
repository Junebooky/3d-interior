import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Item } from './project.ts'

// Unmirrored plan coordinates in mm. Wall pieces face into the room.
export const decorCatalog = [
  ['strelitzia', '극락조 화분', 750, 710, 1630, '#d3c6ad', 8500, 7770, 0],
  ['oliveTree', '올리브 나무 화분', 820, 780, 1770, '#bb7955', 6510, 7750, 0],
  ['budVase', '가지와 도자기 화병', 330, 300, 510, '#a8b2a4', 6350, 5380, 0],
  ['archPrint', '테라코타 아치 액자', 820, 48, 990, '#ba6444', 5495, 6100, -90],
  ['mistPrint', '안개 산수화 액자', 1360, 48, 740, '#567e79', 9005, 6800, 90],
  ['haloMirror', '브라스 원형 거울', 740, 44, 740, '#b08e59', 5495, 7320, -90],
  ['entrySlider', '슬림 3연동 중문', 1100, 106, 2150, '#393736', 1820, 4265, 90],
  ['oakScreen', '오크 루버 파티션', 900, 110, 2100, '#bf936b', 6150, 4820, 0],
] as const
export type DecorKind = (typeof decorCatalog)[number][0]
export function isDecor(kind: string): kind is DecorKind {
  return decorCatalog.some(([k]) => kind === k)
}
export const hanging: Partial<Record<DecorKind, number>> = {
  archPrint: 950,
  mistPrint: 1060,
  haloMirror: 1050,
}

const V = T.Vector3
const pi = Math.PI
export function decorModel(f: Item, detail: boolean) {
  const group = new T.Group(),
    k = f.kind,
    tint = f.color
  const segments = detail ? 64 : 28
  function mesh(
    geo: T.BufferGeometry,
    color: string,
    x = 0,
    y = 0,
    z = 0,
    surface = 'painted',
    roughness = 0.5,
    metalness = 0,
  ) {
    const glass = surface === 'furniture-glass'
    const material = new T.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      transparent: glass,
      opacity: glass ? 0.21 : 1,
      depthWrite: !glass,
    })
    const m = new T.Mesh(geo, material)
    m.position.set(x, y, z)
    m.userData.studioMaterial = surface
    m.castShadow = !glass
    m.receiveShadow = true
    group.add(m)
    return m
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    s = 'painted',
    metal = 0,
  ) {
    return mesh(
      new RoundedBoxGeometry(w, h, d, detail ? 2 : 1, Math.min(0.003, w / 5, h / 5, d / 5)),
      c,
      x,
      y,
      z,
      s,
      s === 'furniture-glass' ? 0.05 : 0.36,
      metal,
    )
  }
  function disc(x: number, y: number, z: number, r: number, c: string, metal = 0) {
    const m = mesh(
      new T.CylinderGeometry(r, r, 0.003, segments * 2),
      c,
      x,
      y,
      z,
      'painted',
      metal ? 0.035 : 0.75,
      metal,
    )
    m.rotation.x = pi / 2
    return m
  }
  function branch(points: T.Vector3[], radius: number, color: string) {
    mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), detail ? 14 : 7, radius, detail ? 8 : 5, false),
      color,
    )
  }
  // Curved leaf blades with a central fold, rolled edges and a raised midrib.
  function leaf(
    start: T.Vector3,
    angle: number,
    length: number,
    width: number,
    lift: number,
    n: number,
  ) {
    const direction = new V(Math.cos(angle), 0, Math.sin(angle)),
      side = new V(-direction.z, 0, direction.x)
    const rows = detail ? 16 : 8,
      cols = detail ? 6 : 4,
      pos: number[] = [],
      idx: number[] = [],
      rib: T.Vector3[] = []
    for (let i = 0; i <= rows; i++) {
      const t = i / rows,
        span = width * (0.007 + Math.sin(pi * t) ** 0.68)
      const mid = start.clone().addScaledVector(direction, length * t)
      mid.y += length * (lift * t + 0.32 * Math.sin(pi * t))
      rib.push(mid)
      for (let j = 0; j <= cols; j++) {
        const s = (2 * j) / cols - 1
        const p = mid.clone().addScaledVector(side, span * s)
        p.y += span * (0.25 * Math.abs(s) + s * (0.4 * Math.sin(t * 4 + n) + 0.05 * Math.sin(28 * t)))
        pos.push(...p.toArray())
        const a = i * (cols + 1) + j
        if (i && j) idx.push(a - cols - 2, a - 1, a, a - cols - 2, a, a - cols - 1)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const shades =
      k === 'oliveTree'
        ? ['#667343', '#88925f', '#475b32']
        : ['#295838', '#427745', '#315f30', '#558147']
    const blade = mesh(geo, shades[n % shades.length], 0, 0, 0, 'foliage', 0.39)
    blade.material.side = T.DoubleSide
    if (width > 0.05) branch(rib, 0.002, '#83a557')
  }
  if (k === 'oliveTree' || k === 'strelitzia' || k === 'budVase') {
    const vase = k === 'budVase',
      tree = k === 'oliveTree'
    const profile = vase
      ? [
          [0, 0],
          [0.061, 0],
          [0.078, 0.02],
          [0.09, 0.09],
          [0.078, 0.14],
          [0.035, 0.18],
          [0.031, 0.218],
          [0.024, 0.218],
          [0.023, 0.16],
        ]
      : [
          [0, 0],
          [0.144, 0],
          [0.151, 0.018],
          [0.19, 0.353],
          [0.196, 0.366],
          [0.196, 0.38],
          [0.177, 0.38],
          [0.174, 0.33],
        ]
    mesh(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        segments,
      ),
      tint,
      0,
      0,
      0,
      vase ? 'china' : 'painted',
      vase ? 0.17 : 0.68,
    )
    if (!vase) {
      mesh(new T.CylinderGeometry(0.177, 0.17, 0.04, segments), '#382a20', 0, 0.33)
      for (let i = 0; i < 28; i++) {
        const r = 0.155 * Math.sqrt(i / 28)
        mesh(
          new T.SphereGeometry(0.012 + 0.006 * Math.sin(i), 8, 6),
          i % 2 ? '#765841' : '#594334',
          r * Math.cos(i * 2.4),
          0.35,
          r * Math.sin(i * 2.4),
        ).scale.y = 0.55
      }
    }
    if (tree)
      branch(
        [new V(0, 0.32, 0), new V(-0.037, 0.65, 0.013), new V(0.018, 0.92, 0), new V(0, 1.42, 0)],
        0.024,
        '#70503a',
      )
    for (let i = 0; i < (tree ? 17 : vase ? 5 : 12); i++) {
      const angle = i * 2.4,
        dir = new V(Math.cos(angle), 0, Math.sin(angle))
      const t = i / (tree ? 17 : vase ? 5 : 12)
      const root = new V(0, tree ? 0.78 + t * 0.57 : vase ? 0.16 : 0.33, 0)
      const end = dir.clone().multiplyScalar((tree ? 0.32 : vase ? 0.118 : 0.17) * (1 - 0.63 * t))
      end.y = tree ? 1.02 + 0.64 * t + 0.08 * Math.sin(i) : vase ? 0.36 + t * 0.17 : 0.64 + 0.56 * t
      const elbow = root
        .clone()
        .lerp(end, 0.55)
        .addScaledVector(dir, tree ? 0.05 : -0.024)
      branch(
        [root, elbow, end],
        tree ? 0.008 : vase ? 0.002 : 0.009,
        tree || vase ? '#674d35' : '#517339',
      )
      if (!tree && !vase) leaf(end, angle, 0.26 - t * 0.095, 0.081, 0.2 + 2.6 * t, i)
      else
        for (let j = 0; j < (tree ? 10 : 5); j++) {
          const b = j % 2 ? 1 : -1
          const start = elbow.clone().lerp(end, j / (tree ? 10 : 5))
          const tip = start.clone().addScaledVector(dir, 0.025)
          tip.y += 0.04
          tip.x += 0.042 * b * dir.z
          tip.z -= 0.042 * b * dir.x
          branch([start, tip], 0.002, '#70533a')
          for (let q = 0; q < 3; q++)
            leaf(
              tip,
              angle + b * 1.12 + q * 2,
              tree ? 0.067 : 0.041,
              tree ? 0.014 : 0.012,
              0.38 + 0.6 * Math.sin(i + j + q),
              i + j + q,
            )
        }
    }
  } else if (k === 'haloMirror') {
    disc(0, 0, 0, 0.37, tint, 0.72)
    disc(0, 0, 0.034, 0.356, '#d6dfe1', 1)
    mesh(new T.TorusGeometry(0.363, 0.008, 12, segments * 2), tint, 0, 0, 0.035, 'painted', 0.21, 0.83)
    mesh(
      new T.CylinderGeometry(0.363, 0.363, 0.032, segments * 2),
      tint,
      0,
      0.0,
      0.017,
      'painted',
      0.26,
      0.8,
    ).rotation.x = pi / 2
  } else if (k === 'archPrint' || k === 'mistPrint') {
    const arch = k === 'archPrint',
      w = arch ? 0.82 : 1.36,
      h = arch ? 0.99 : 0.74
    box(0, 0, 0, w - 0.02, h - 0.02, 0.016, '#f1e8d7', 'cloth')
    for (const s of [-1, 1]) {
      box((s * (w - 0.018)) / 2, 0, 0.01, 0.018, h, 0.048, '#956940', 'oak')
      box(0, (s * (h - 0.018)) / 2, 0.01, w - 0.036, 0.018, 0.048, '#956940', 'oak')
    }
    if (arch) {
      disc(0.185, 0.265, 0.011, 0.09, '#db9b54')
      for (let j = 0; j < 5; j++) {
        const r = 0.302 - j * 0.055,
          shape = new T.Shape()
        shape.moveTo(-r, -0.35)
        shape.lineTo(-r, 0.012)
        shape.absarc(0, 0.012, r, pi, 0, true)
        shape.lineTo(r, -0.35)
        shape.lineTo(r - 0.035, -0.35)
        shape.absarc(0, 0.012, r - 0.035, 0, pi, false)
        shape.lineTo(-r + 0.035, -0.35)
        mesh(
          new T.ExtrudeGeometry(shape, { depth: 0.002, bevelEnabled: false, curveSegments: 24 }),
          j % 2 ? tint : '#784437',
          0,
          0,
          0.014,
        )
      }
    } else {
      disc(0.28, 0.137, 0.011, 0.096, '#d19663')
      for (let j = 0; j < 4; j++) {
        const shape = new T.Shape()
        shape.moveTo(-0.59, -0.28)
        for (let i = 0; i <= 80; i++) {
          const x = i / 80
          shape.lineTo(
            1.18 * x - 0.59,
            0.092 - 0.092 * j + 0.054 * Math.cos(10 * x + j * 2) + 0.024 * Math.sin(21 * x + j),
          )
        }
        shape.lineTo(0.59, -0.28)
        mesh(
          new T.ExtrudeGeometry(shape, { depth: 0.001, bevelEnabled: false }),
          ['#c1c6bb', '#8ea69c', tint, '#324b4a'][j],
          0,
          0,
          0.014 + j * 0.003,
        )
      }
    }
  } else if (k === 'entrySlider') {
    for (const y of [0.012, 2.138]) box(0, y, 0, 1.14, 0.024, 0.106, tint, 'painted', 0.55)
    for (const s of [-1, 1]) box(0.557 * s, 1.075, 0, 0.026, 2.102, 0.106, tint, 'painted', 0.55)
    for (const s of [-1, 0, 1]) {
      const x = s * 0.356,
        z = s * 0.034
      box(x, 1.075, z, 0.338, 2.05, 0.009, '#d8e6e3', 'furniture-glass')
      for (const b of [-1, 1]) {
        box(x + b * 0.178, 1.075, z, 0.02, 2.102, 0.029, tint, 'painted', 0.55)
        box(x, 1.075 + b * 1.038, z, 0.336, 0.026, 0.029, tint, 'painted', 0.55)
      }
    }
    for (const s of [-1, 1])
      box(0.493, 1, 0.034 + s * 0.018, 0.028, 0.245, 0.014, '#bd9f6e', 'painted', 0.79)
  } else {
    for (const y of [0.022, 2.078]) box(0, y, 0, 0.9, 0.044, 0.11, tint, 'oak')
    for (let j = 0; j < 13; j++) box(-0.43 + (j * 0.86) / 12, 1.05, 0, 0.04, 2.012, 0.09, tint, 'oak')
  }
  // One draw call per foliage shade instead of one per leaf or twig.
  if (k === 'oliveTree' || k === 'budVase' || k === 'strelitzia') {
    const batches = new Map<string, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]>()
    for (const child of group.children) {
      if (!(child instanceof T.Mesh)) continue
      const key = [
        child.userData.studioMaterial,
        child.material.color.getHex(),
        child.geometry.type,
      ].join('/')
      if (!batches.has(key)) batches.set(key, [])
      batches.get(key)!.push(child)
    }
    for (const batch of batches.values()) {
      if (batch.length < 2) continue
      const combined = mergeGeometries(
        batch.map((m) => {
          m.updateMatrix()
          return m.geometry.applyMatrix4(m.matrix)
        }),
      )
      const [first, ...rest] = batch
      first.geometry = combined
      first.position.set(0, 0, 0)
      first.scale.setScalar(1)
      group.remove(...rest)
    }
  }
  const bounds = new T.Box3().setFromObject(group, true),
    size = bounds.getSize(new V()),
    center = bounds.getCenter(new V())
  group.scale.set(f.w / 1000 / size.x, f.h / 1000 / size.y, f.d / 1000 / size.z)
  group.position.set(-center.x, -bounds.min.y, -center.z).multiply(group.scale)
  return new T.Group().add(group)
}
