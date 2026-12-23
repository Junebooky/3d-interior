import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Item } from './project.ts'

// Unmirrored plan coordinates in mm. Wall pieces face into the room.
export const decorCatalog = [
  ['strelitzia', '극락조 화분', 750, 710, 1630, '#d3c6ad', 8500, 7770, 0],
  ['oliveTree', '올리브 나무 화분', 820, 780, 1770, '#bb7955', 6510, 7750, 0],
  ['budVase', '가지와 도자기 화병', 330, 300, 510, '#a8b2a4', 6350, 5380, 0],
  ['monstera', '몬스테라 화분', 720, 680, 1240, '#e6dfd3', 11950, 6880, 0],
  ['bonsaiPine', '세라믹 분재 오브제', 420, 320, 460, '#4a524d', 7420, 5380, 0],
  ['archPrint', '테라코타 아치 액자', 820, 48, 990, '#ba6444', 5495, 6100, -90],
  ['mistPrint', '안개 산수화 액자', 1360, 48, 740, '#567e79', 9005, 6800, 90],
  ['haloMirror', '브라스 원형 거울', 740, 44, 740, '#b08e59', 5495, 7320, -90],
  ['archMirror', '아치형 전신 거울', 780, 64, 1780, '#c29b64', 750, 7780, 180],
  ['woodRelief', '우드 릴리프 월아트', 960, 52, 960, '#b98b60', 12360, 5550, 90],
  ['entrySlider', '슬림 3연동 중문', 1100, 106, 2150, '#393736', 1820, 4265, 90],
  ['oakScreen', '오크 루버 파티션', 900, 110, 2100, '#bf936b', 6150, 4820, 0],
  ['phPendant', '루이스 펜던트 조명', 500, 500, 420, '#f3ece0', 7450, 3050, 0],
  ['mushroomLamp', '머쉬룸 테이블 램프', 320, 320, 440, '#e8cfa8', 10050, 6980, 0],
  ['arcFloorLamp', '아치형 플로어 램프', 1020, 420, 1920, '#d8cdb8', 8320, 5950, 90],
  ['wallSconce', '브라스 월 스콘스 조명', 180, 150, 380, '#c49e63', 4250, 3775, 0],
  ['boucleChair', '부클레 라운지 암체어', 780, 760, 750, '#efeae1', 7520, 6550, 0],
  ['rattanBench', '케인 우드 벤치', 1180, 400, 450, '#c89d70', 11050, 4450, 0],
  ['travertineTable', '트라버틴 원형 사이드 테이블', 480, 480, 520, '#dfd5c5', 8380, 5020, 0],
  ['islandStool', '아일랜드 홈바 스툴', 420, 420, 750, '#c49a6c', 8150, 2820, 180],
  ['knitPouf', '부클레 원형 스툴 푸프', 520, 520, 380, '#dcd4c6', 1150, 6550, 0],
  ['rattanCabinet', '케인 도어 사이드보드', 1380, 420, 780, '#c59a6d', 3120, 6650, -90],
  ['magazineRack', '우드 매거진 랙', 440, 300, 480, '#8f6847', 1950, 7550, 180],
  ['turntableStand', '턴테이블 오디오 스탠드', 640, 420, 740, '#9b704b', 4450, 6650, 90],
] as const
export type DecorKind = (typeof decorCatalog)[number][0]
export function isDecor(kind: string): kind is DecorKind {
  return decorCatalog.some(([k]) => kind === k)
}
export const hanging: Partial<Record<DecorKind, number>> = {
  archPrint: 950,
  mistPrint: 1060,
  haloMirror: 1050,
  woodRelief: 1020,
  phPendant: 1730,
  wallSconce: 1380,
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
  } else if (k === 'oakScreen') {
    for (const y of [0.022, 2.078]) box(0, y, 0, 0.9, 0.044, 0.11, tint, 'oak')
    for (let j = 0; j < 13; j++) box(-0.43 + (j * 0.86) / 12, 1.05, 0, 0.04, 2.012, 0.09, tint, 'oak')
  } else if (k === 'monstera') {
    const potProfile = [
      [0, 0],
      [0.145, 0],
      [0.172, 0.05],
      [0.192, 0.24],
      [0.184, 0.34],
      [0.188, 0.36],
      [0.17, 0.36],
      [0.165, 0.31],
    ]
    mesh(
      new T.LatheGeometry(potProfile.map(([x, y]) => new T.Vector2(x, y)), segments),
      tint,
      0,
      0,
      0,
      'china',
      0.34,
    )
    mesh(new T.CylinderGeometry(0.168, 0.16, 0.04, segments), '#382a20', 0, 0.31)
    for (let i = 0; i < 11; i++) {
      const ang = i * 2.39996,
        t = i / 11,
        dir = new V(Math.cos(ang), 0, Math.sin(ang))
      const root = new V(0, 0.31, 0),
        end = dir.clone().multiplyScalar(0.24 * (1 - 0.38 * t))
      end.y = 0.56 + 0.46 * t
      const mid = root.clone().lerp(end, 0.54).addScaledVector(dir, 0.03)
      mid.y += 0.04
      branch([root, mid, end], 0.008, '#3f6938')
      leaf(end, ang, 0.27 - 0.06 * t, 0.125 - 0.02 * t, 0.05 + 0.7 * t, i)
    }
  } else if (k === 'bonsaiPine') {
    const tray = mesh(new T.CylinderGeometry(0.17, 0.145, 0.065, segments), tint, 0, 0.038, 0, 'china', 0.35)
    tray.scale.set(1.2, 1, 0.9)
    const soil = mesh(new T.CylinderGeometry(0.155, 0.14, 0.025, segments), '#3c2e22', 0, 0.068, 0)
    soil.scale.set(1.18, 1, 0.88)
    branch(
      [new V(-0.02, 0.06, 0), new V(-0.09, 0.18, 0.02), new V(0.05, 0.28, -0.02), new V(0.01, 0.39, 0)],
      0.022,
      '#614632',
    )
    branch([new V(-0.06, 0.2, 0.01), new V(-0.14, 0.27, 0.03)], 0.012, '#614632')
    branch([new V(0.03, 0.27, -0.01), new V(0.13, 0.33, 0.02)], 0.011, '#614632')
    const pads: [number, number, number, number, string][] = [
      [-0.14, 0.28, 0.03, 0.085, '#355c37'],
      [0.13, 0.34, 0.02, 0.08, '#467042'],
      [0.01, 0.41, 0, 0.098, '#2d5232'],
      [-0.04, 0.35, -0.03, 0.072, '#517a49'],
    ]
    for (const [px, py, pz, pr, pc] of pads) {
      const pad = mesh(new T.SphereGeometry(pr, detail ? 22 : 14, detail ? 14 : 10), pc, px, py, pz, 'foliage', 0.45)
      pad.scale.set(1.25, 0.46, 1.05)
    }
  } else if (k === 'archMirror') {
    const w = 0.78,
      h = 1.78,
      r = w / 2,
      straight = h - r
    const outer = new T.Shape()
    outer.moveTo(-r, 0)
    outer.lineTo(-r, straight)
    outer.absarc(0, straight, r, pi, 0, true)
    outer.lineTo(r, 0)
    outer.closePath()
    const inner = new T.Path()
    const ir = r - 0.024
    inner.moveTo(-ir, 0.024)
    inner.lineTo(-ir, straight)
    inner.absarc(0, straight, ir, pi, 0, true)
    inner.lineTo(ir, 0.024)
    inner.closePath()
    outer.holes.push(inner)
    mesh(
      new T.ExtrudeGeometry(outer, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, curveSegments: 32 }),
      tint,
      0,
      0,
      -0.01,
      'painted',
      0.26,
      0.75,
    )
    const glassShape = new T.Shape()
    glassShape.moveTo(-ir, 0.024)
    glassShape.lineTo(-ir, straight)
    glassShape.absarc(0, straight, ir, pi, 0, true)
    glassShape.lineTo(ir, 0.024)
    glassShape.closePath()
    mesh(new T.ExtrudeGeometry(glassShape, { depth: 0.006, bevelEnabled: false, curveSegments: 32 }), '#dce6e9', 0, 0, 0.018, 'painted', 0.02, 1)
    mesh(new T.ExtrudeGeometry(glassShape, { depth: 0.01, bevelEnabled: false, curveSegments: 24 }), '#2c2f34', 0, 0, -0.012, 'painted', 0.7, 0)
    box(0, 0.62, -0.028, 0.42, 1.2, 0.018, '#303238', 'painted', 0.4)
  } else if (k === 'woodRelief') {
    const w = 0.96,
      h = 0.96
    box(0, 0, -0.01, w - 0.03, h - 0.03, 0.018, '#e8dccb', 'oak')
    for (const s of [-1, 1]) {
      box((s * (w - 0.022)) / 2, 0, 0, 0.022, h, 0.052, tint, 'oak')
      box(0, (s * (h - 0.022)) / 2, 0, w - 0.044, 0.022, 0.052, tint, 'oak')
    }
    const blocks: [number, number, number, number, string][] = [
      [-0.22, 0.16, 0.34, 0.46, tint],
      [0.18, 0.22, 0.38, 0.34, '#d7be9e'],
      [-0.18, -0.24, 0.42, 0.28, '#8d623f'],
      [0.2, -0.18, 0.34, 0.42, tint],
    ]
    for (const [bx, by, bw, bh, bc] of blocks) box(bx, by, 0.008, bw, bh, 0.018, bc, 'oak')
    disc(0.02, 0.02, 0.02, 0.16, '#caa277')
    for (let i = 0; i < 5; i++) box(-0.34 + i * 0.045, 0.16, 0.02, 0.02, 0.42, 0.014, '#7d5536', 'oak')
  } else if (k === 'phPendant') {
    const shadeTiers: [number, number, number, number][] = [
      [0.25, 0.09, 0.08, 0.17],
      [0.175, 0.055, 0.03, 0.1],
      [0.11, 0.035, 0.0, 0.055],
    ]
    for (const [rOut, rIn, y0, y1] of shadeTiers) {
      const prof = [
        [rOut, y0],
        [rOut * 0.86, (y0 + y1) * 0.55],
        [rIn, y1],
        [rIn, y1 - 0.006],
        [rOut * 0.84, (y0 + y1) * 0.52],
        [rOut - 0.005, y0],
      ]
      mesh(
        new T.LatheGeometry(prof.map(([x, y]) => new T.Vector2(x, y)), segments),
        tint,
        0,
        0,
        0,
        'painted',
        0.24,
        0.25,
      )
    }
    const glow = mesh(new T.SphereGeometry(0.048, 20, 14), '#fff3d6', 0, 0.055, 0, 'painted', 0.15)
    glow.material.emissive = new T.Color('#ffe2a8')
    glow.material.emissiveIntensity = 0.85
    mesh(new T.CylinderGeometry(0.022, 0.028, 0.055, 24), '#b8945d', 0, 0.19, 0, 'painted', 0.25, 0.82)
    mesh(new T.CylinderGeometry(0.004, 0.004, 0.21, 12), '#3c3a37', 0, 0.31, 0, 'painted', 0.6)
    mesh(new T.CylinderGeometry(0.052, 0.06, 0.028, 28), tint, 0, 0.406, 0, 'painted', 0.32, 0.2)
  } else if (k === 'mushroomLamp') {
    const stemProf = [
      [0, 0],
      [0.088, 0],
      [0.092, 0.016],
      [0.054, 0.11],
      [0.042, 0.25],
      [0.056, 0.29],
    ]
    mesh(
      new T.LatheGeometry(stemProf.map(([x, y]) => new T.Vector2(x, y)), segments),
      tint,
      0,
      0,
      0,
      'china',
      0.22,
    )
    const domeProf: [number, number][] = []
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * (pi * 0.52)
      domeProf.push([0.16 * Math.cos(a), 0.26 + 0.18 * Math.sin(a)])
    }
    domeProf.push([0, 0.44])
    const dome = mesh(
      new T.LatheGeometry(domeProf.map(([x, y]) => new T.Vector2(x, y)), segments),
      tint,
      0,
      0,
      0,
      'china',
      0.2,
    )
    dome.material.emissive = new T.Color('#ffdca4')
    dome.material.emissiveIntensity = 0.22
    const bulb = mesh(new T.SphereGeometry(0.042, 18, 14), '#fff5dc', 0, 0.27, 0, 'painted', 0.15)
    bulb.material.emissive = new T.Color('#ffe4ad')
    bulb.material.emissiveIntensity = 0.9
    mesh(new T.CylinderGeometry(0.016, 0.016, 0.012, 20), '#b8945d', 0, 0.443, 0, 'painted', 0.24, 0.85)
  } else if (k === 'arcFloorLamp') {
    mesh(new T.CylinderGeometry(0.16, 0.17, 0.26, segments), tint, -0.34, 0.13, 0, 'china', 0.45)
    const curvePts = [
      new V(-0.34, 0.25, 0),
      new V(-0.34, 1.18, 0),
      new V(-0.22, 1.68, 0),
      new V(0.08, 1.9, 0),
      new V(0.33, 1.72, 0),
    ]
    mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(curvePts), detail ? 36 : 20, 0.012, detail ? 12 : 8, false),
      '#b8955e',
      0,
      0,
      0,
      'painted',
      0.24,
      0.85,
    )
    const shadeProf: [number, number][] = []
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * (pi * 0.5)
      shadeProf.push([0.18 * Math.cos(a), 1.54 + 0.17 * Math.sin(a)])
    }
    shadeProf.push([0, 1.71])
    mesh(
      new T.LatheGeometry(shadeProf.map(([x, y]) => new T.Vector2(x, y)), segments),
      '#b8955e',
      0.33,
      0,
      0,
      'painted',
      0.24,
      0.82,
    )
    const bulb = mesh(new T.SphereGeometry(0.055, 18, 14), '#fff5dc', 0.33, 1.55, 0, 'painted', 0.2)
    bulb.material.emissive = new T.Color('#ffe3aa')
    bulb.material.emissiveIntensity = 0.9
  } else if (k === 'wallSconce') {
    disc(0, 0.19, -0.065, 0.058, tint, 0.84)
    box(0, 0.19, -0.025, 0.018, 0.018, 0.08, tint, 'painted', 0.84)
    mesh(new T.CylinderGeometry(0.008, 0.008, 0.38, 18), tint, 0, 0.19, 0.01, 'painted', 0.24, 0.84)
    const globe = mesh(new T.SphereGeometry(0.072, 26, 20), '#fffaf0', 0, 0.22, 0.02, 'china', 0.18)
    globe.material.emissive = new T.Color('#ffe7b8')
    globe.material.emissiveIntensity = 0.72
  } else if (k === 'boucleChair') {
    for (const sx of [-0.26, 0.26])
      for (const sz of [-0.24, 0.24])
        mesh(new T.CylinderGeometry(0.022, 0.016, 0.2, 18), '#8e6946', sx, 0.1, sz, 'oak', 0.45)
    const seat = mesh(new T.CylinderGeometry(0.35, 0.33, 0.18, segments), tint, 0, 0.28, 0.02, 'cloth', 0.92)
    seat.scale.set(1.06, 1, 1.02)
    const cushion = mesh(new T.SphereGeometry(0.33, 28, 18), tint, 0, 0.37, 0.03, 'cloth', 0.94)
    cushion.scale.set(1.02, 0.34, 0.98)
    const backArc = new T.CatmullRomCurve3([
      new V(-0.32, 0.48, 0.16),
      new V(-0.35, 0.56, -0.12),
      new V(0, 0.62, -0.3),
      new V(0.35, 0.56, -0.12),
      new V(0.32, 0.48, 0.16),
    ])
    mesh(new T.TubeGeometry(backArc, detail ? 32 : 18, 0.115, detail ? 16 : 10, false), tint, 0, 0, 0, 'cloth', 0.94)
    box(0, 0.38, -0.26, 0.54, 0.28, 0.14, tint, 'cloth')
  } else if (k === 'rattanBench') {
    const w = 1.18,
      d = 0.4
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const leg = mesh(
          new T.CylinderGeometry(0.022, 0.015, 0.38, 18),
          tint,
          sx * (w * 0.5 - 0.08),
          0.19,
          sz * (d * 0.5 - 0.06),
          'oak',
          0.44,
        )
        leg.rotation.z = -sx * 0.06
      }
    box(0, 0.39, 0, w, 0.045, d, tint, 'oak')
    box(0, 0.415, 0, w - 0.09, 0.012, d - 0.08, '#dfc49b', 'cloth')
    box(0, 0.14, 0, w - 0.18, 0.024, 0.028, tint, 'oak')
    const bolster = mesh(new T.CylinderGeometry(0.055, 0.055, 0.34, 22), '#ebe4d8', w * 0.3, 0.455, 0, 'cloth', 0.88)
    bolster.rotation.x = pi / 2
  } else if (k === 'travertineTable') {
    mesh(new T.CylinderGeometry(0.24, 0.24, 0.036, segments), tint, 0, 0.502, 0, 'china', 0.42)
    mesh(new T.CylinderGeometry(0.145, 0.165, 0.484, segments), tint, 0, 0.242, 0, 'china', 0.48)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * pi * 2
      mesh(
        new T.CylinderGeometry(0.018, 0.02, 0.47, 12),
        '#cfc3b0',
        0.148 * Math.cos(a),
        0.24,
        0.148 * Math.sin(a),
        'china',
        0.5,
      )
    }
  } else if (k === 'islandStool') {
    const steel = '#282b30'
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const leg = mesh(
          new T.CylinderGeometry(0.011, 0.009, 0.65, 14),
          steel,
          sx * 0.16,
          0.325,
          sz * 0.16,
          'painted',
          0.34,
          0.76,
        )
        leg.rotation.z = -sx * 0.05
        leg.rotation.x = sz * 0.05
      }
    const ring = mesh(new T.TorusGeometry(0.165, 0.008, 10, 32), steel, 0, 0.22, 0, 'painted', 0.34, 0.76)
    ring.rotation.x = pi / 2
    box(0, 0.66, 0.01, 0.39, 0.038, 0.36, tint, 'oak')
    box(0, 0.715, -0.155, 0.37, 0.095, 0.034, tint, 'oak')
  } else if (k === 'knitPouf') {
    mesh(new T.CylinderGeometry(0.21, 0.21, 0.024, 32), '#7f6246', 0, 0.012, 0, 'oak', 0.5)
    const body = mesh(new T.SphereGeometry(0.26, segments, detail ? 28 : 18), tint, 0, 0.195, 0, 'cloth', 0.95)
    body.scale.set(1, 0.71, 1)
    const seam = mesh(new T.TorusGeometry(0.215, 0.009, 10, 36), '#c9bfb0', 0, 0.31, 0, 'cloth', 0.92)
    seam.rotation.x = pi / 2
  } else if (k === 'rattanCabinet') {
    const w = 1.38,
      d = 0.42,
      h = 0.78
    for (const sx of [-w * 0.44, w * 0.44])
      for (const sz of [-d * 0.36, d * 0.36])
        mesh(new T.CylinderGeometry(0.02, 0.014, 0.18, 16), tint, sx, 0.09, sz, 'oak', 0.44)
    box(0, 0.48, 0, w, h - 0.18, d - 0.02, tint, 'oak')
    const dw = (w - 0.06) / 3
    for (const i of [-1, 0, 1]) {
      const cx = i * (dw + 0.01)
      box(cx, 0.48, d * 0.5 - 0.008, dw, h - 0.23, 0.018, tint, 'oak')
      box(cx, 0.48, d * 0.5 + 0.003, dw - 0.07, h - 0.31, 0.006, '#dfc59e', 'cloth')
      mesh(new T.SphereGeometry(0.011, 12, 10), '#b8945d', cx + (i <= 0 ? dw * 0.36 : -dw * 0.36), 0.5, d * 0.5 + 0.016, 'painted', 0.25, 0.84)
    }
  } else if (k === 'magazineRack') {
    for (const sx of [-0.19, 0.19]) {
      for (const s of [-1, 1]) {
        const bar = box(sx, 0.24, 0, 0.022, 0.51, 0.028, tint, 'oak')
        bar.rotation.x = s * 0.32
      }
    }
    for (const sz of [-0.11, 0.11]) box(0, 0.44, sz, 0.42, 0.022, 0.022, tint, 'oak')
    box(0, 0.15, 0, 0.38, 0.02, 0.022, tint, 'oak')
    box(0, 0.25, 0, 0.36, 0.22, 0.16, '#efe7d8', 'cloth')
    const books: [number, number, string][] = [
      [-0.08, -0.02, '#b96546'],
      [0.03, 0.01, '#4b6b68'],
      [0.1, -0.01, '#d5b27c'],
    ]
    for (const [bx, bz, bc] of books) {
      const bk = box(bx, 0.31, bz, 0.15, 0.21, 0.022, bc, 'painted')
      bk.rotation.x = -0.14
    }
  } else {
    // turntableStand
    const w = 0.64,
      d = 0.42
    for (const sx of [-0.26, 0.26])
      for (const sz of [-0.15, 0.15])
        mesh(new T.CylinderGeometry(0.018, 0.012, 0.18, 16), tint, sx, 0.09, sz, 'oak', 0.44)
    box(0, 0.41, 0, w, 0.46, d, tint, 'oak')
    box(0, 0.39, 0.02, w - 0.048, 0.4, d - 0.03, '#3b2b1f', 'oak')
    for (const dx of [-0.12, 0.04, 0.18]) box(dx, 0.39, 0.02, 0.016, 0.39, d - 0.04, tint, 'oak')
    const sleeves = ['#c86d4c', '#e6dbc8', '#42606b', '#d1a359', '#2b2d34', '#8b5d46']
    for (let i = 0; i < sleeves.length; i++) {
      box(-0.24 + i * 0.018, 0.36, 0.03, 0.01, 0.31, 0.31, sleeves[i], 'painted')
    }
    box(0, 0.665, 0, 0.45, 0.045, 0.35, '#26292e', 'painted', 0.35)
    mesh(new T.CylinderGeometry(0.145, 0.145, 0.012, 36), '#181a1e', -0.03, 0.694, 0, 'painted', 0.22)
    mesh(new T.CylinderGeometry(0.048, 0.048, 0.014, 24), '#c96f4b', -0.03, 0.696, 0, 'painted', 0.4)
    box(0.14, 0.705, -0.02, 0.012, 0.012, 0.22, '#c5a46d', 'painted', 0.85)
    box(0, 0.71, 0, 0.456, 0.06, 0.356, '#dfe8ec', 'furniture-glass')
  }
  // Batch opaque meshes sharing material/color so every decor asset stays well below 50 draw calls.
  if (group.children.length > 24) {
    const batches = new Map<string, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]>()
    for (const child of [...group.children]) {
      if (!(child instanceof T.Mesh) || child.userData.studioMaterial === 'furniture-glass') continue
      const key = [
        child.userData.studioMaterial,
        child.material.color.getHex(),
        child.material.roughness.toFixed(2),
        child.material.metalness.toFixed(2),
      ].join('/')
      if (!batches.has(key)) batches.set(key, [])
      batches.get(key)!.push(child)
    }
    for (const batch of batches.values()) {
      if (batch.length < 2) continue
      const combined = mergeGeometries(
        batch.map((m) => {
          m.updateMatrix()
          const g = m.geometry.clone().applyMatrix4(m.matrix)
          return g.index ? g.toNonIndexed() : g
        }),
      )
      if (!combined) continue
      const [first, ...rest] = batch
      first.geometry = combined
      first.position.set(0, 0, 0)
      first.rotation.set(0, 0, 0)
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
