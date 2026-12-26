import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createFurniturePBRMaterial, type FurnitureSurface } from './materials.ts'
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
  ['rubberTree', '화이트 도자기 고무나무 화분', 680, 640, 1480, '#f5f3ee', 7450, 7700, 0],
  ['hangingPlanter', '행잉 아이비 플랜터', 380, 380, 680, '#ece6dc', 3800, 8480, 0],
  ['ceramicVaseSet', '오브제 세라믹 화병 세트', 380, 240, 340, '#ebe4d8', 6880, 5380, 0],
  ['chaiseSofa', '모듈형 라운지 데이베드', 1680, 820, 720, '#eae3d7', 10850, 5750, 0],
  ['wishboneChair', '위시본 우드 다이닝 체어', 550, 530, 760, '#c79c6d', 7350, 3550, 180],
  ['velvetBench', '벨벳 수납 스툴 벤치', 1050, 420, 440, '#c9b8a6', 4050, 7620, 180],
  ['roundDining', '원형 세라믹 다이닝 테이블', 1050, 1050, 740, '#efebe4', 7350, 4350, 0],
  ['glassCoffeeTable', '강화유리 모듈 소파 테이블', 1000, 560, 380, '#dce6ea', 10850, 6850, 0],
  ['consoleDesk', '슬림 우드 콘솔 테이블', 1100, 340, 780, '#b98b60', 3100, 4610, 180],
  ['openBookshelf', '오픈형 우드 북선반', 920, 320, 1540, '#be9268', 2420, 6650, 90],
  ['trolleyCart', '크롬 트롤리 홈바 카트', 580, 400, 720, '#e7e2d8', 8680, 4250, 90],
  ['linearPendant', '슬림 리니어 식탁 펜던트', 1100, 120, 360, '#c79d66', 7350, 4350, 0],
  ['pleatedLamp', '플리츠 세라믹 단스탠드', 340, 340, 480, '#efe6d5', 420, 5500, 0],
  ['wallClock', '미니멀 브라스 벽시계', 380, 42, 380, '#c29d63', 9195, 6300, -90],
  ['layeredRug', '오가닉 페블 라운드 러그', 1400, 980, 14, '#dfd7ca', 6350, 6450, 0],
  ['fireplaceConsole', '맨틀피스 벽난로 콘솔', 1200, 360, 880, '#f2ede4', 9560, 5750, -90],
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
  hangingPlanter: 1500,
  linearPendant: 1780,
  wallClock: 1520,
}

const V = T.Vector3
const pi = Math.PI
type DecorSurface =
  | 'painted'
  | 'oak'
  | 'cloth'
  | 'china'
  | 'foliage'
  | 'furniture-glass'
  | 'rattan'
  | 'stone'
  | 'rug'
  | 'mirror'

const canonicalTag = (s: DecorSurface): string =>
  s === 'rattan' || s === 'rug'
    ? 'cloth'
    : s === 'stone'
      ? 'china'
      : s === 'mirror'
        ? 'painted'
        : s

export function decorModel(f: Item, detail: boolean) {
  const group = new T.Group(),
    k = f.kind,
    tint = f.color
  const segments = detail ? 64 : 36
  const matCache = new Map<string, T.MeshStandardMaterial>()
  function mesh(
    geo: T.BufferGeometry,
    color: string,
    x = 0,
    y = 0,
    z = 0,
    surface: DecorSurface = 'painted',
    roughness?: number,
    metalness?: number,
    doubleSided = false,
  ) {
    const glass = surface === 'furniture-glass'
    const isMirror = surface === 'mirror' || ((metalness ?? 0) >= 0.96 && (roughness ?? 1) <= 0.04)
    const pbrSurface: FurnitureSurface = isMirror
      ? 'mirror'
      : glass
        ? 'furniture-glass'
        : (metalness ?? 0) >= 0.45
          ? 'metal'
          : surface
    const matKey = `${color}:${pbrSurface}:${roughness ?? ''}:${metalness ?? ''}:${doubleSided ? 1 : 0}`
    let material = matCache.get(matKey)
    if (!material) {
      material = createFurniturePBRMaterial(color, pbrSurface, {
        roughness,
        metalness,
        doubleSided,
        ...(k === 'rubberTree' && surface === 'foliage' ? { clearcoat: 0.56 } : {}),
        ...(k === 'rubberTree' && surface === 'china' ? { clearcoat: 0.94 } : {}),
      })
      matCache.set(matKey, material)
    }
    const m = new T.Mesh(geo, material)
    m.position.set(x, y, z)
    m.userData.studioMaterial = canonicalTag(surface)
    m.userData.pbrSurface = pbrSurface
    m.castShadow = !glass
    m.receiveShadow = true
    group.add(m)
    return m
  }
  function glowMesh(
    geo: T.BufferGeometry,
    color: string,
    emissiveHex: string,
    intensity: number,
    x = 0,
    y = 0,
    z = 0,
    surface: DecorSurface = 'painted',
    roughness?: number,
    doubleSided = false,
  ) {
    const m = mesh(geo, color, x, y, z, surface, roughness, undefined, doubleSided)
    m.material = m.material.clone()
    m.material.emissive = new T.Color(emissiveHex)
    m.material.emissiveIntensity = intensity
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
    s: DecorSurface = 'painted',
    metal?: number,
    bevel = 0.006,
  ) {
    return mesh(
      new RoundedBoxGeometry(w, h, d, detail ? 4 : 3, Math.min(bevel, w / 4.5, h / 4.5, d / 4.5)),
      c,
      x,
      y,
      z,
      s,
      s === 'furniture-glass' ? 0.05 : undefined,
      metal,
    )
  }
  function cushion(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    radius = 0.048,
    plane: 'seat' | 'back' = 'seat',
  ) {
    const bevel = Math.min(radius, w * 0.45, h * 0.45, d * 0.45)
    const geo = new RoundedBoxGeometry(w, h, d, detail ? 8 : 5, bevel)
    const pos = geo.attributes.position
    const norm = geo.attributes.normal
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i),
        py = pos.getY(i),
        pz = pos.getZ(i)
      const nx = norm.getX(i),
        ny = norm.getY(i),
        nz = norm.getZ(i)
      const u = (2 * px) / Math.max(w, 1e-4)
      const v = plane === 'seat' ? (2 * pz) / Math.max(d, 1e-4) : (2 * py) / Math.max(h, 1e-4)
      const facing = plane === 'seat' ? Math.max(0, ny) : Math.max(0, nz)
      const edge = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v)
      const crease =
        Math.min(0.0024, bevel * 0.06) *
        facing *
        edge *
        Math.pow(Math.sin(10 * u + 1.8 * Math.sin(5 * v)), 8)
      pos.setXYZ(i, px - crease * nx, py - crease * ny, pz - crease * nz)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    return mesh(geo, c, x, y, z, 'cloth')
  }
  function disc(x: number, y: number, z: number, r: number, c: string, metal = 0) {
    const m = mesh(
      new T.CylinderGeometry(r, r, 0.003, segments * 2),
      c,
      x,
      y,
      z,
      metal >= 0.98 ? 'mirror' : 'painted',
      metal ? 0.03 : 0.68,
      metal,
    )
    m.rotation.x = pi / 2
    return m
  }
  function branch(points: T.Vector3[], radius: number, color: string, surf: DecorSurface = 'oak') {
    mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), detail ? 18 : 10, radius, detail ? 10 : 7, false),
      color,
      0,
      0,
      0,
      surf,
      0.62,
    )
  }
  // Curved leaf blades with UVs, central fold, rolled edges, raised midrib and species contour.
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
    const isMonstera = k === 'monstera'
    const isRubber = k === 'rubberTree'
    const rows = detail ? (isMonstera ? 22 : 16) : isMonstera ? 14 : 10,
      cols = detail ? 8 : 6,
      pos: number[] = [],
      uvs: number[] = [],
      idx: number[] = [],
      rib: T.Vector3[] = []
    for (let i = 0; i <= rows; i++) {
      const t = i / rows
      let profile = Math.sin(pi * t) ** (isRubber ? 0.56 : 0.68)
      if (isMonstera) {
        // Characteristic Monstera deliciosa heart base + lateral fenestration notches
        const fen =
          1 -
          0.62 * Math.exp(-(((t - 0.34) / 0.045) ** 2)) -
          0.66 * Math.exp(-(((t - 0.56) / 0.045) ** 2)) -
          0.58 * Math.exp(-(((t - 0.76) / 0.042) ** 2))
        profile = Math.sin(pi * t) ** 0.58 * Math.max(0.22, fen)
      }
      const span = width * (0.008 + profile)
      const mid = start.clone().addScaledVector(direction, length * t)
      mid.y += length * (lift * t + (isRubber ? 0.24 : 0.32) * Math.sin(pi * t))
      rib.push(mid)
      for (let j = 0; j <= cols; j++) {
        const s = (2 * j) / cols - 1
        const p = mid.clone().addScaledVector(side, span * s)
        p.y += span * ((isRubber ? 0.18 : 0.25) * Math.abs(s) + s * (0.34 * Math.sin(t * 4 + n) + 0.04 * Math.sin(24 * t)))
        pos.push(...p.toArray())
        uvs.push((s + 1) * 0.5, t)
        const a = i * (cols + 1) + j
        if (i && j) idx.push(a - cols - 2, a - 1, a, a - cols - 2, a, a - cols - 1)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const shades =
      k === 'oliveTree'
        ? ['#667343', '#88925f', '#475b32']
        : isRubber
          ? ['#1a3d25', '#244d31', '#15321e', '#2d5938']
          : ['#295838', '#427745', '#315f30', '#558147']
    mesh(geo, shades[n % shades.length], 0, 0, 0, 'foliage', isRubber ? 0.19 : 0.34, undefined, true)
    if (width > 0.05) branch(rib, 0.0022, isRubber ? '#986958' : '#83a557', 'foliage')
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
    glowMesh(new T.SphereGeometry(0.048, 20, 14), '#fff3d6', '#ffe2a8', 0.85, 0, 0.055, 0, 'painted', 0.15)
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
    glowMesh(
      new T.LatheGeometry(domeProf.map(([x, y]) => new T.Vector2(x, y)), segments),
      tint,
      '#ffdca4',
      0.22,
      0,
      0,
      0,
      'china',
      0.2,
    )
    glowMesh(new T.SphereGeometry(0.042, 18, 14), '#fff5dc', '#ffe4ad', 0.9, 0, 0.27, 0, 'painted', 0.15)
    mesh(new T.CylinderGeometry(0.016, 0.016, 0.012, 20), '#b8945d', 0, 0.443, 0, 'painted', 0.24, 0.85)
  } else if (k === 'arcFloorLamp') {
    mesh(new T.CylinderGeometry(0.16, 0.17, 0.26, segments), tint, -0.34, 0.13, 0, 'stone', 0.45)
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
    glowMesh(new T.SphereGeometry(0.055, 18, 14), '#fff5dc', '#ffe3aa', 0.9, 0.33, 1.55, 0, 'painted', 0.2)
  } else if (k === 'wallSconce') {
    disc(0, 0.19, -0.065, 0.058, tint, 0.84)
    box(0, 0.19, -0.025, 0.018, 0.018, 0.08, tint, 'painted', 0.84)
    mesh(new T.CylinderGeometry(0.008, 0.008, 0.38, 18), tint, 0, 0.19, 0.01, 'painted', 0.24, 0.84)
    glowMesh(new T.SphereGeometry(0.072, 26, 20), '#fffaf0', '#ffe7b8', 0.72, 0, 0.22, 0.02, 'china', 0.18)
  } else if (k === 'boucleChair') {
    for (const sx of [-0.26, 0.26])
      for (const sz of [-0.24, 0.24])
        mesh(new T.CylinderGeometry(0.022, 0.016, 0.2, 18), '#8e6946', sx, 0.1, sz, 'oak', 0.45)
    const seat = mesh(new T.CylinderGeometry(0.35, 0.33, 0.18, segments), tint, 0, 0.28, 0.02, 'cloth', 0.92)
    seat.scale.set(1.06, 1, 1.02)
    const seatPad = mesh(new T.SphereGeometry(0.33, 28, 18), tint, 0, 0.37, 0.03, 'cloth', 0.94)
    seatPad.scale.set(1.02, 0.34, 0.98)
    const backArc = new T.CatmullRomCurve3([
      new V(-0.32, 0.48, 0.16),
      new V(-0.35, 0.56, -0.12),
      new V(0, 0.62, -0.3),
      new V(0.35, 0.56, -0.12),
      new V(0.32, 0.48, 0.16),
    ])
    mesh(new T.TubeGeometry(backArc, detail ? 32 : 18, 0.115, detail ? 16 : 10, false), tint, 0, 0, 0, 'cloth', 0.9)
    cushion(0, 0.38, -0.26, 0.54, 0.28, 0.14, tint, 0.055, 'back')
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
    box(0, 0.415, 0, w - 0.09, 0.012, d - 0.08, '#dfc49b', 'rattan')
    box(0, 0.14, 0, w - 0.18, 0.024, 0.028, tint, 'oak')
    const bolster = mesh(new T.CylinderGeometry(0.055, 0.055, 0.34, 24), '#ebe4d8', w * 0.3, 0.455, 0, 'cloth', 0.88)
    bolster.rotation.x = pi / 2
  } else if (k === 'travertineTable') {
    mesh(new T.CylinderGeometry(0.24, 0.24, 0.036, segments), tint, 0, 0.502, 0, 'stone', 0.42)
    mesh(new T.CylinderGeometry(0.145, 0.165, 0.484, segments), tint, 0, 0.242, 0, 'stone', 0.48)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * pi * 2
      mesh(
        new T.CylinderGeometry(0.018, 0.02, 0.47, 14),
        '#cfc3b0',
        0.148 * Math.cos(a),
        0.24,
        0.148 * Math.sin(a),
        'stone',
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
      box(cx, 0.48, d * 0.5 + 0.003, dw - 0.07, h - 0.31, 0.006, '#dfc59e', 'rattan')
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
  } else if (k === 'turntableStand') {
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
  } else if (k === 'rubberTree') {
    const saucerProf = [
      [0, 0],
      [0.176, 0],
      [0.19, 0.012],
      [0.192, 0.026],
      [0.178, 0.026],
      [0.168, 0.01],
    ]
    mesh(
      new T.LatheGeometry(saucerProf.map(([x, y]) => new T.Vector2(x, y)), segments),
      tint,
      0,
      0,
      0,
      'china',
      0.16,
    )
    const potProf = [
      [0, 0.01],
      [0.152, 0.01],
      [0.162, 0.06],
      [0.186, 0.28],
      [0.19, 0.372],
      [0.196, 0.384],
      [0.194, 0.395],
      [0.176, 0.395],
      [0.172, 0.34],
    ]
    mesh(
      new T.LatheGeometry(potProf.map(([x, y]) => new T.Vector2(x, y)), segments),
      tint,
      0,
      0,
      0,
      'china',
      0.13,
    )
    mesh(new T.CylinderGeometry(0.172, 0.165, 0.038, segments), '#2c2118', 0, 0.345, 0)
    for (let i = 0; i < 20; i++) {
      const r = 0.148 * Math.sqrt((i + 0.5) / 20)
      const peb = mesh(
        new T.SphereGeometry(0.012 + 0.004 * Math.sin(i), 8, 6),
        i % 2 ? '#594b40' : '#40352d',
        r * Math.cos(i * 2.4),
        0.365,
        r * Math.sin(i * 2.4),
      )
      peb.scale.y = 0.52
    }
    const stems = [
      [new V(0, 0.34, 0), new V(-0.02, 0.68, 0.015), new V(0.025, 1.04, -0.01), new V(0.01, 1.36, 0)],
      [new V(0.01, 0.44, 0), new V(0.085, 0.72, 0.05), new V(0.13, 0.98, 0.08)],
      [new V(-0.01, 0.52, 0), new V(-0.095, 0.8, -0.045), new V(-0.12, 1.08, -0.07)],
    ]
    stems.forEach((pts, si) => {
      branch(pts, si === 0 ? 0.018 : 0.012, '#533d2d')
      const tip = pts[pts.length - 1]
      const sheath = mesh(new T.ConeGeometry(0.011, 0.085, 12), '#a9453a', tip.x, tip.y + 0.04, tip.z, 'foliage', 0.28)
      sheath.rotation.z = si === 1 ? -0.18 : si === 2 ? 0.18 : 0.04
    })
    for (let i = 0; i < 16; i++) {
      const si = i % 3
      const curve = new T.CatmullRomCurve3(stems[si])
      const u = 0.22 + 0.72 * (Math.floor(i / 3) / 5)
      const node = curve.getPoint(Math.min(0.96, u))
      const ang = i * 2.39996 + si * 0.7
      const dir = new V(Math.cos(ang), 0.32, Math.sin(ang)).normalize()
      const petioleEnd = node.clone().addScaledVector(dir, 0.055)
      branch([node, petioleEnd], 0.0045, '#6a4839')
      leaf(petioleEnd, ang, 0.205 - 0.035 * u, 0.088 - 0.012 * u, 0.12 + 0.35 * u, i)
    }
  } else if (k === 'hangingPlanter') {
    const brass = '#b8945d'
    const ring = mesh(new T.TorusGeometry(0.024, 0.0045, 10, 24), brass, 0, 0.655, 0, 'painted', 0.26, 0.84)
    ring.rotation.y = pi / 4
    const bowlProf = [
      [0, 0.2],
      [0.082, 0.205],
      [0.132, 0.26],
      [0.145, 0.335],
      [0.136, 0.345],
      [0.126, 0.31],
    ]
    mesh(new T.LatheGeometry(bowlProf.map(([x, y]) => new T.Vector2(x, y)), segments), tint, 0, 0, 0, 'china', 0.26)
    mesh(new T.CylinderGeometry(0.128, 0.118, 0.03, 28), '#37291f', 0, 0.315, 0)
    for (let c = 0; c < 3; c++) {
      const a = (c * pi * 2) / 3
      branch(
        [new V(0.136 * Math.cos(a), 0.34, 0.136 * Math.sin(a)), new V(0.012 * Math.cos(a), 0.635, 0.012 * Math.sin(a))],
        0.0035,
        '#c9bba3',
      )
    }
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628 + 0.2
      const dir = new V(Math.cos(a), 0, Math.sin(a))
      const rim = dir.clone().multiplyScalar(0.128).setY(0.33)
      const mid = dir.clone().multiplyScalar(0.168).setY(0.22 - (i % 3) * 0.03)
      const low = dir.clone().multiplyScalar(0.145 + (i % 2) * 0.025).setY(0.03 + (i % 4) * 0.035)
      branch([rim, mid, low], 0.003, '#43693a')
      for (let j = 0; j < 4; j++) {
        const pt = new T.CatmullRomCurve3([rim, mid, low]).getPoint((j + 0.4) / 4.2)
        leaf(pt, a + (j % 2 ? 0.45 : -0.45), 0.068, 0.032, -0.35, i + j)
      }
    }
  } else if (k === 'ceramicVaseSet') {
    const tray = mesh(new T.CylinderGeometry(0.12, 0.115, 0.018, segments), '#d7cbb9', 0, 0.009, 0, 'stone', 0.44)
    tray.scale.set(1.55, 1, 0.96)
    const donut = mesh(new T.TorusGeometry(0.058, 0.028, 18, 36), tint, -0.075, 0.095, 0.01, 'china', 0.2)
    donut.scale.set(0.95, 1.18, 0.72)
    mesh(new T.CylinderGeometry(0.018, 0.022, 0.042, 20), tint, -0.075, 0.175, 0.01, 'china', 0.2)
    const tallProf = [
      [0, 0.018],
      [0.042, 0.018],
      [0.054, 0.09],
      [0.048, 0.19],
      [0.026, 0.235],
      [0.028, 0.255],
      [0.021, 0.255],
    ]
    mesh(new T.LatheGeometry(tallProf.map(([x, y]) => new T.Vector2(x, y)), segments), '#dfd5c5', 0.065, 0, -0.02, 'china', 0.22)
    for (let s = 0; s < 3; s++) {
      const tip = new V(0.065 + (s - 1) * 0.035, 0.33 - s * 0.012, -0.02 + (s - 1) * 0.02)
      branch([new V(0.065, 0.22, -0.02), tip], 0.0022, '#9a7e5c')
      const plume = mesh(new T.SphereGeometry(0.016, 12, 10), '#e7decb', tip.x, tip.y, tip.z, 'cloth', 0.85)
      plume.scale.set(0.65, 1.7, 0.65)
    }
    const bud = mesh(new T.SphereGeometry(0.044, 24, 18), '#ba7557', 0.03, 0.058, 0.045, 'china', 0.38)
    bud.scale.y = 0.92
    mesh(new T.CylinderGeometry(0.013, 0.016, 0.024, 18), '#ba7557', 0.03, 0.1, 0.045, 'china', 0.38)
  } else if (k === 'chaiseSofa') {
    const w = 1.68,
      d = 0.82
    for (const sx of [-0.66, 0.66])
      for (const sz of [-0.28, 0.28])
        mesh(new T.CylinderGeometry(0.032, 0.026, 0.1, 18), '#8c6745', sx, 0.05, sz, 'oak', 0.44)
    box(0, 0.15, 0, w - 0.04, 0.1, d - 0.04, '#dfd6c7', 'cloth', undefined, 0.024)
    cushion(0, 0.3, 0.02, w, 0.21, d - 0.02, tint, 0.065, 'seat')
    cushion(-0.26, 0.54, -d * 0.5 + 0.11, w * 0.64, 0.34, 0.2, tint, 0.065, 'back')
    const arm = mesh(new T.CylinderGeometry(0.085, 0.085, d * 0.68, 28), '#ded5c5', -w * 0.5 + 0.14, 0.46, 0.04, 'cloth', 0.88)
    arm.rotation.x = pi / 2
    cushion(0.32, 0.47, -0.14, 0.38, 0.14, 0.26, '#d6cab8', 0.048, 'seat')
  } else if (k === 'wishboneChair') {
    const oak = tint
    for (const sx of [-0.21, 0.21]) {
      const front = mesh(new T.CylinderGeometry(0.017, 0.012, 0.43, 18), oak, sx, 0.215, 0.18, 'oak', 0.4)
      front.rotation.z = -sx * 0.08
      const rear = mesh(new T.CylinderGeometry(0.018, 0.013, 0.72, 18), oak, sx, 0.36, -0.18, 'oak', 0.4)
      rear.rotation.x = -0.05
    }
    for (const sx of [-0.2, 0.2]) box(sx, 0.18, 0, 0.02, 0.02, 0.36, oak, 'oak')
    for (const sz of [-0.17, 0.17]) box(0, 0.22, sz, 0.41, 0.02, 0.02, oak, 'oak')
    box(0, 0.435, 0.01, 0.45, 0.036, 0.41, '#e3cfa9', 'rattan', undefined, 0.012)
    const rail = new T.CatmullRomCurve3([
      new V(-0.24, 0.65, 0.08),
      new V(-0.25, 0.71, -0.08),
      new V(0, 0.745, -0.22),
      new V(0.25, 0.71, -0.08),
      new V(0.24, 0.65, 0.08),
    ])
    mesh(new T.TubeGeometry(rail, detail ? 28 : 18, 0.018, 12, false), oak, 0, 0, 0, 'oak', 0.38)
    const yStem = [new V(0, 0.44, -0.19), new V(0, 0.6, -0.205)]
    branch(yStem, 0.013, oak)
    branch([new V(0, 0.59, -0.205), new V(-0.085, 0.735, -0.21)], 0.011, oak)
    branch([new V(0, 0.59, -0.205), new V(0.085, 0.735, -0.21)], 0.011, oak)
  } else if (k === 'velvetBench') {
    const w = 1.05,
      d = 0.42
    box(0, 0.035, 0, w - 0.14, 0.07, d - 0.1, '#b8945c', 'painted', 0.84, 0.012)
    cushion(0, 0.24, 0, w - 0.16, 0.34, d, tint, 0.06, 'seat')
    for (const sx of [-1, 1])
      mesh(new T.CylinderGeometry(d * 0.5, d * 0.5, 0.34, 32), tint, sx * (w * 0.5 - d * 0.5), 0.24, 0, 'cloth', 0.86)
    for (let i = 0; i < 6; i++) {
      const cx = -0.35 + i * 0.14
      cushion(cx, 0.415, 0, 0.128, 0.048, d - 0.04, tint, 0.02, 'seat')
    }
  } else if (k === 'roundDining') {
    mesh(new T.CylinderGeometry(0.28, 0.295, 0.024, segments), tint, 0, 0.012, 0, 'china', 0.36)
    const pedProf = [
      [0.19, 0.024],
      [0.155, 0.18],
      [0.115, 0.48],
      [0.145, 0.69],
      [0.24, 0.708],
    ]
    mesh(new T.LatheGeometry(pedProf.map(([x, y]) => new T.Vector2(x, y)), segments), tint, 0, 0, 0, 'china', 0.34)
    mesh(new T.CylinderGeometry(0.525, 0.512, 0.032, segments), tint, 0, 0.724, 0, 'china', 0.22)
  } else if (k === 'glassCoffeeTable') {
    const w = 1,
      d = 0.56,
      h = 0.38,
      chrome = '#d6dde3'
    for (const sz of [-d * 0.45, d * 0.45]) {
      const loop = new T.CatmullRomCurve3([
        new V(-w * 0.47, 0.016, sz),
        new V(-w * 0.47, h - 0.02, sz),
        new V(w * 0.47, h - 0.02, sz),
        new V(w * 0.47, 0.016, sz),
      ])
      mesh(new T.TubeGeometry(loop, 24, 0.013, 10, false), chrome, 0, 0, 0, 'painted', 0.16, 0.9)
    }
    for (const sx of [-w * 0.46, w * 0.46]) {
      box(sx, 0.016, 0, 0.024, 0.024, d * 0.9, chrome, 'painted', 0.9)
      box(sx, 0.14, 0, 0.022, 0.022, d * 0.9, chrome, 'painted', 0.9)
    }
    box(0, 0.148, 0, w * 0.88, 0.016, d * 0.86, '#8b6443', 'oak')
    box(-0.14, 0.172, 0.02, 0.26, 0.028, 0.2, '#e9e1d2', 'painted')
    box(0, h - 0.008, 0, w, 0.014, d, tint, 'furniture-glass')
  } else if (k === 'consoleDesk') {
    const w = 1.1,
      d = 0.34,
      h = 0.78
    for (const sx of [-w * 0.45, w * 0.45])
      for (const sz of [-d * 0.38, d * 0.38])
        mesh(new T.CylinderGeometry(0.02, 0.014, h - 0.03, 16), tint, sx, (h - 0.03) * 0.5, sz, 'oak', 0.42)
    box(0, 0.18, 0, w - 0.1, 0.022, d - 0.07, tint, 'oak')
    box(0, h - 0.075, 0, w, 0.13, d, tint, 'oak')
    for (const sx of [-0.26, 0.26]) {
      box(sx, h - 0.078, d * 0.5 + 0.003, 0.48, 0.096, 0.01, tint, 'oak')
      mesh(new T.CylinderGeometry(0.01, 0.01, 0.016, 16), '#c29c61', sx, h - 0.078, d * 0.5 + 0.014, 'painted', 0.25, 0.84).rotation.x = pi / 2
    }
  } else if (k === 'openBookshelf') {
    const w = 0.92,
      d = 0.32,
      h = 1.54
    for (const sx of [-w * 0.44, w * 0.44])
      for (const sz of [-d * 0.4, d * 0.4])
        box(sx, h * 0.5, sz, 0.026, h, 0.026, '#2e3137', 'painted', 0.65)
    const levels = [0.14, 0.58, 1.02, 1.46]
    for (const sy of levels) box(0, sy, 0, w, 0.03, d, tint, 'oak')
    const bookColors = ['#c26b4a', '#4a6765', '#dfd5c3', '#8c6142', '#334454', '#c9a15e']
    for (let i = 0; i < 6; i++) {
      box(-0.3 + i * 0.036, 0.71, 0, 0.028, 0.22 - (i % 2) * 0.025, 0.2, bookColors[i], 'painted')
    }
    for (let i = 0; i < 5; i++) {
      box(0.12 + i * 0.038, 1.14, 0.01, 0.03, 0.21, 0.19, bookColors[(i + 2) % 6], 'painted')
    }
    mesh(new T.CylinderGeometry(0.085, 0.055, 0.07, 24), '#ece5d9', -0.18, 1.51, 0, 'china', 0.28)
  } else if (k === 'trolleyCart') {
    const w = 0.58,
      d = 0.4,
      chrome = '#d6dde3'
    for (const sx of [-w * 0.42, w * 0.42])
      for (const sz of [-d * 0.4, d * 0.4]) {
        const wheel = mesh(new T.CylinderGeometry(0.032, 0.032, 0.016, 20), '#282b30', sx, 0.032, sz, 'painted', 0.5)
        wheel.rotation.z = pi / 2
        mesh(new T.CylinderGeometry(0.01, 0.01, 0.62, 14), chrome, sx, 0.36, sz, 'painted', 0.18, 0.88)
      }
    for (const sy of [0.2, 0.58]) {
      box(0, sy, 0, w - 0.04, 0.024, d - 0.03, tint, 'painted')
      const rail = mesh(new T.TorusGeometry(0.22, 0.006, 8, 32), chrome, 0, sy + 0.055, 0, 'painted', 0.18, 0.88)
      rail.rotation.x = pi / 2
      rail.scale.set(1.22, 0.82, 1)
    }
    mesh(new T.CylinderGeometry(0.01, 0.01, d - 0.04, 14), chrome, -w * 0.46, 0.7, 0, 'painted', 0.18, 0.88).rotation.x = pi / 2
    mesh(new T.CylinderGeometry(0.034, 0.036, 0.14, 20), '#355245', -0.12, 0.66, -0.04, 'china', 0.18)
    mesh(new T.CylinderGeometry(0.012, 0.014, 0.06, 16), '#355245', -0.12, 0.75, -0.04, 'china', 0.18)
    for (const cx of [0.06, 0.16])
      mesh(new T.CylinderGeometry(0.028, 0.022, 0.065, 20), '#f5f1e9', cx, 0.625, 0.03, 'china', 0.22)
  } else if (k === 'linearPendant') {
    const w = 1.1
    box(0, 0.346, 0, 0.32, 0.026, 0.068, '#2b2e34', 'painted', 0.5)
    for (const sx of [-0.36, 0.36])
      mesh(new T.CylinderGeometry(0.0025, 0.0025, 0.31, 10), '#3a3d44', sx, 0.19, 0, 'painted', 0.4, 0.6)
    box(0, 0.032, 0, w, 0.036, 0.056, tint, 'oak')
    const strip = box(0, 0.009, 0, w - 0.03, 0.014, 0.042, '#fff7e5', 'china')
    strip.material = strip.material.clone()
    strip.material.emissive = new T.Color('#ffe2a8')
    strip.material.emissiveIntensity = 0.92
  } else if (k === 'pleatedLamp') {
    const jarProf = [
      [0, 0],
      [0.068, 0],
      [0.105, 0.08],
      [0.112, 0.17],
      [0.062, 0.24],
      [0.036, 0.265],
    ]
    mesh(new T.LatheGeometry(jarProf.map(([x, y]) => new T.Vector2(x, y)), segments), '#dfd6c8', 0, 0, 0, 'china', 0.22)
    mesh(new T.CylinderGeometry(0.022, 0.026, 0.035, 20), '#b9955d', 0, 0.28, 0, 'painted', 0.25, 0.84)
    const pleats = 28
    const shadeGeo = new T.CylinderGeometry(0.078, 0.17, 0.185, pleats * 2, 1, true)
    const pos = shadeGeo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i),
        vz = pos.getZ(i)
      const r = Math.hypot(vx, vz)
      if (r > 1e-4) {
        const scale = 1 + (i % 2 ? 0.048 : -0.048)
        pos.setX(i, vx * scale)
        pos.setZ(i, vz * scale)
      }
    }
    shadeGeo.computeVertexNormals()
    glowMesh(shadeGeo, tint, '#ffe3ac', 0.24, 0, 0.375, 0, 'cloth', 0.78, true)
    glowMesh(new T.SphereGeometry(0.04, 16, 12), '#fff5dc', '#ffe4ad', 0.9, 0, 0.34, 0, 'painted', 0.2)
    mesh(new T.SphereGeometry(0.012, 14, 10), '#b9955d', 0, 0.472, 0, 'painted', 0.25, 0.84)
  } else if (k === 'wallClock') {
    const r = 0.19
    mesh(new T.CylinderGeometry(r, r, 0.032, segments), tint, 0, 0, 0, 'painted', 0.26, 0.82).rotation.x = pi / 2
    disc(0, 0, 0.017, r - 0.014, '#f8f4ec')
    mesh(new T.TorusGeometry(r - 0.008, 0.008, 12, segments), tint, 0, 0, 0.018, 'painted', 0.24, 0.84)
    for (let i = 0; i < 12; i++) {
      const a = (i * pi) / 6
      const tick = box(0.142 * Math.sin(a), 0.142 * Math.cos(a), 0.02, 0.006, 0.022, 0.004, tint, 'painted', 0.82)
      tick.rotation.z = -a
    }
    const hour = box(-0.034, 0.022, 0.023, 0.009, 0.088, 0.004, '#2a2d33', 'painted', 0.5)
    hour.rotation.z = 0.95
    const min = box(0.042, 0.038, 0.025, 0.007, 0.125, 0.004, '#2a2d33', 'painted', 0.5)
    min.rotation.z = -0.82
    disc(0, 0, 0.027, 0.012, tint, 0.85)
  } else if (k === 'layeredRug') {
    const makePad = (rx: number, rz: number, depth: number) => {
      const s = new T.Shape()
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * pi * 2
        const wobble = 1 + 0.045 * Math.sin(2 * a + 0.6) + 0.025 * Math.cos(3 * a)
        const px = rx * wobble * Math.cos(a)
        const py = rz * wobble * Math.sin(a)
        if (i === 0) s.moveTo(px, py)
        else s.lineTo(px, py)
      }
      s.closePath()
      const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.006, curveSegments: 16 })
      g.rotateX(pi / 2)
      return g
    }
    mesh(makePad(0.66, 0.46, 0.008), tint, 0, 0.01, 0, 'rug', 0.94)
    mesh(makePad(0.49, 0.33, 0.006), '#efe9de', 0.05, 0.014, -0.02, 'rug', 0.92)
  } else {
    // fireplaceConsole
    const w = 1.2,
      d = 0.36,
      h = 0.88
    box(0, 0.035, 0, w, 0.07, d, tint, 'painted')
    box(0, h - 0.035, 0, w, 0.07, d, tint, 'painted')
    box(0, h - 0.095, -0.01, w - 0.08, 0.05, d - 0.04, tint, 'painted')
    for (const sx of [-w * 0.36, w * 0.36]) {
      box(sx, 0.44, 0, 0.24, 0.74, d - 0.04, tint, 'painted')
      for (const fOff of [-0.06, 0, 0.06])
        box(sx + fOff, 0.44, d * 0.5 - 0.012, 0.022, 0.64, 0.016, '#e6dfd3', 'painted')
    }
    box(0, 0.72, 0, 0.52, 0.18, d - 0.04, tint, 'painted')
    box(0, 0.35, -0.04, 0.54, 0.56, d - 0.1, '#26282d', 'painted')
    for (const [lx, lz, rot] of [
      [-0.08, 0.01, 0.18],
      [0.07, 0.02, -0.22],
      [0, -0.02, 0.05],
    ] as const) {
      const log = mesh(new T.CylinderGeometry(0.034, 0.038, 0.32, 14), '#7b583b', lx, 0.11, lz, 'oak', 0.65)
      log.rotation.z = pi / 2
      log.rotation.y = rot
    }
    const ember = box(0, 0.085, 0.01, 0.28, 0.03, 0.14, '#ff9d47', 'painted')
    ember.material = ember.material.clone()
    ember.material.emissive = new T.Color('#ff7b29')
    ember.material.emissiveIntensity = 0.95
  }
  // Batch opaque meshes sharing material/color so every decor asset stays well below 50 draw calls.
  if (group.children.length > 24) {
    const batches = new Map<string, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]>()
    for (const child of [...group.children]) {
      if (!(child instanceof T.Mesh) || child.userData.studioMaterial === 'furniture-glass') continue
      const key = [
        child.userData.studioMaterial,
        child.userData.pbrSurface,
        child.material.color.getHex(),
        child.material.roughness.toFixed(2),
        child.material.metalness.toFixed(2),
        child.material.emissive.getHex(),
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
