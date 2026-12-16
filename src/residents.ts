import * as T from 'three'
import { offset, rad, type House, type Point } from './architecture.ts'
import { walkable } from './checks.ts'
import { itemZ, type Item } from './project.ts'

export type ResidentId = 'woman' | 'man'

export type ResidentHooks = {
  setFridgeOpen?: (id: string, open: boolean) => void
  setBayCoverOpen?: (open: boolean) => void
}

type Rig = {
  root: T.Group
  hips: T.Group
  torso: T.Group
  head: T.Group
  leftArm: T.Group
  rightArm: T.Group
  leftLeg: T.Group
  rightLeg: T.Group
  leftShin: T.Group
  rightShin: T.Group
  height: number
  hipY: number
}

type Goal =
  | { kind: 'roam'; roomId: string; target: Point }
  | { kind: 'sofa'; itemId: string; approach: Point; seat: Point; faceYaw: number }
  | { kind: 'fridge'; itemId: string; approach: Point; faceYaw: number }
  | { kind: 'bayCover'; approach: Point; faceYaw: number }
  | { kind: 'babyCare'; approach: Point; faceYaw: number }
  | { kind: 'kiss'; partnerTarget: Point; meetPoint: Point; facePoint: Point }

type ActionState =
  | { kind: 'none' }
  | { kind: 'idle'; remainMs: number }
  | { kind: 'sitting'; remainMs: number; approach: Point; seat: Point; faceYaw: number; elapsedMs: number }
  | { kind: 'fridgeOpen'; itemId: string; remainMs: number; faceYaw: number; opened: boolean }
  | { kind: 'bayOpen'; remainMs: number; faceYaw: number; opened: boolean }
  | { kind: 'babyCare'; remainMs: number; faceYaw: number }
  | { kind: 'kissWait'; remainMs: number; faceYaw: number }
  | { kind: 'kissing'; remainMs: number; faceYaw: number }

type BabyRig = {
  root: T.Group
  body: T.Group
  leftArm: T.Mesh
  rightArm: T.Mesh
}

type AgentState = {
  id: ResidentId
  active: boolean
  pos: Point
  yaw: number
  path: Point[]
  goal: Goal | null
  action: ActionState
  phase: number
  sitBlend: number
  lastRoom: string
  rig: Rig
}

export const GRID = 140
const HABITABLE_ROOMS = ['living', 'kitchen', 'master', 'dress', 'west', 'east', 'hall', 'entry', 'utility']

export type WalkGrid = {
  cells: Map<string, Point>
  roomCells: Map<string, Point[]>
}

function key(x: number, y: number) {
  return `${x},${y}`
}

function wrapAngle(diff: number) {
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

/** Build a single connected walkable grid across all rooms and doorways. */
export function buildWalkGrid(house: House, items: Item[]): WalkGrid {
  const cells = new Map<string, Point>()
  const roomCells = new Map<string, Point[]>()
  for (let x = GRID; x < house.w; x += GRID) {
    for (let y = GRID; y < house.d; y += GRID) {
      const p = { x, y }
      if (!walkable(p, house, items)) continue
      cells.set(key(x, y), p)
      for (const r of house.rooms) {
        if (!HABITABLE_ROOMS.includes(r.id)) continue
        if (Math.abs(x - r.x) <= r.w / 2 - 90 && Math.abs(y - r.y) <= r.d / 2 - 90) {
          let list = roomCells.get(r.id)
          if (!list) {
            list = []
            roomCells.set(r.id, list)
          }
          list.push(p)
        }
      }
    }
  }
  return { cells, roomCells }
}

export function nearestGridCell(cells: Map<string, Point>, p: Point): Point | undefined {
  let best: Point | undefined
  let bestDist = Infinity
  for (const c of cells.values()) {
    const d = Math.hypot(c.x - p.x, c.y - p.y)
    if (d < bestDist) {
      bestDist = d
      best = c
    }
  }
  return best
}

/** 8-directional BFS through doorways with corner-clipping prevention. */
export function findGridPath(cells: Map<string, Point>, from: Point, to: Point): Point[] {
  const start = nearestGridCell(cells, from)
  const goal = nearestGridCell(cells, to)
  if (!start || !goal) return []
  const sk = key(start.x, start.y)
  const gk = key(goal.x, goal.y)
  if (sk === gk) return [goal]
  const queue = [sk]
  const prev = new Map<string, string | null>([[sk, null]])
  const dirs = [
    [GRID, 0],
    [-GRID, 0],
    [0, GRID],
    [0, -GRID],
    [GRID, GRID],
    [GRID, -GRID],
    [-GRID, GRID],
    [-GRID, -GRID],
  ]
  let head = 0
  while (head < queue.length) {
    const cur = queue[head++]
    if (cur === gk) break
    const c = cells.get(cur)!
    for (const [dx, dy] of dirs) {
      const nk = key(c.x + dx, c.y + dy)
      if (prev.has(nk) || !cells.has(nk)) continue
      if (dx !== 0 && dy !== 0) {
        if (!cells.has(key(c.x + dx, c.y)) || !cells.has(key(c.x, c.y + dy))) continue
      }
      prev.set(nk, cur)
      queue.push(nk)
    }
  }
  if (!prev.has(gk)) return []
  const out: Point[] = []
  let cur: string | null = gk
  while (cur && cur !== sk) {
    out.push(cells.get(cur)!)
    cur = prev.get(cur) ?? null
  }
  out.reverse()
  return out
}

function makeRig(id: ResidentId): Rig {
  const woman = id === 'woman'
  const height = woman ? 1.63 : 1.82
  const s = height / 1.72
  const root = new T.Group()
  const hips = new T.Group()
  const torso = new T.Group()
  const head = new T.Group()
  const leftArm = new T.Group()
  const rightArm = new T.Group()
  const leftLeg = new T.Group()
  const rightLeg = new T.Group()
  const leftShin = new T.Group()
  const rightShin = new T.Group()

  const mat = (color: string, roughness = 0.72) =>
    new T.MeshStandardMaterial({ color, roughness, metalness: 0.03 })
  const box = (
    parent: T.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: string,
    rx = 0,
    rz = 0,
  ) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color))
    m.position.set(x, y, z)
    m.rotation.set(rx, 0, rz)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  const cyl = (
    parent: T.Object3D,
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    color: string,
  ) => {
    const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, 14), mat(color))
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  const hipY = (woman ? 0.86 : 0.94) * s
  hips.position.set(0, hipY, 0)
  root.add(hips)

  const skin = '#e8c4aa'
  const topColor = woman ? '#191b1f' : '#f4f5f7'
  const shoeColor = woman ? '#e5dfd6' : '#22252a'

  // Articulated legs (thighs + knee joints + shins) for natural walking and sofa sitting
  const thighLen = hipY * 0.51
  const shinLen = hipY - thighLen - 0.065 * s
  const legSpread = (woman ? 0.082 : 0.095) * s
  const legRTop = (woman ? 0.056 : 0.078) * s
  const legRKnee = (woman ? 0.044 : 0.064) * s
  const legRBot = (woman ? 0.036 : 0.048) * s
  for (const [legGrp, shinGrp, sx] of [
    [leftLeg, leftShin, -legSpread],
    [rightLeg, rightShin, legSpread],
  ] as const) {
    legGrp.position.set(sx, 0, 0)
    if (woman) {
      cyl(legGrp, legRTop, legRKnee, thighLen, 0, -thighLen / 2, 0, '#15171b')
    } else {
      // Man wears crisp black shorts ending just above the knee
      const shortLen = thighLen * 0.92
      cyl(legGrp, legRTop * 1.08, legRKnee * 1.12, shortLen, 0, -shortLen / 2, 0, '#17191d')
      cyl(legGrp, legRKnee * 0.85, legRKnee * 0.82, thighLen * 0.14, 0, -thighLen + thighLen * 0.05, 0, skin)
    }
    shinGrp.position.set(0, -thighLen, 0)
    cyl(shinGrp, legRKnee * 0.88, legRBot, shinLen, 0, -shinLen / 2, 0, woman ? '#15171b' : skin)
    box(shinGrp, 0.085 * s, 0.065 * s, 0.19 * s, 0, -shinLen - 0.032 * s, 0.025 * s, shoeColor)
    legGrp.add(shinGrp)
    hips.add(legGrp)
  }

  // Torso (woman: oversized black long-sleeve tee; man: clean white short-sleeve tee)
  const torsoH = (woman ? 0.48 : 0.54) * s
  const torsoW = (woman ? 0.30 : 0.36) * s
  const torsoD = (woman ? 0.19 : 0.21) * s
  hips.add(torso)
  box(torso, torsoW, torsoH, torsoD, 0, torsoH / 2 - (woman ? 0.08 : 0.02) * s, 0, topColor)
  if (woman) {
    box(torso, torsoW * 1.04, 0.13 * s, torsoD * 1.08, 0, 0.01 * s, 0, topColor)
  }

  // Arms
  const shoulderY = torsoH - 0.06 * s
  const shoulderX = torsoW / 2 + 0.048 * s
  const armLen = (woman ? 0.44 : 0.50) * s
  const armR = (woman ? 0.046 : 0.056) * s
  for (const [grp, sx] of [
    [leftArm, -shoulderX],
    [rightArm, shoulderX],
  ] as const) {
    grp.position.set(sx, shoulderY, 0)
    if (woman) {
      cyl(grp, armR, armR * 0.85, armLen, 0, -armLen / 2, 0, topColor)
    } else {
      // Short white sleeves + bare forearms
      const sleeveLen = armLen * 0.39
      const forearmLen = armLen - sleeveLen
      cyl(grp, armR * 1.08, armR * 1.02, sleeveLen, 0, -sleeveLen / 2, 0, topColor)
      cyl(grp, armR * 0.82, armR * 0.72, forearmLen, 0, -sleeveLen - forearmLen / 2, 0, skin)
    }
    const hand = new T.Mesh(new T.SphereGeometry(armR * 0.72, 10, 8), mat(skin))
    hand.position.set(0, -armLen - 0.025 * s, 0)
    hand.castShadow = true
    grp.add(hand)
    torso.add(grp)
  }

  // Neck + Head
  head.position.set(0, torsoH + 0.02 * s, 0)
  torso.add(head)
  cyl(head, 0.044 * s, 0.048 * s, 0.07 * s, 0, 0.02 * s, 0, skin)
  const skull = new T.Mesh(new T.SphereGeometry(0.102 * s, 16, 14), mat(skin))
  skull.scale.set(0.92, 1.06, 0.96)
  skull.position.set(0, 0.135 * s, 0)
  skull.castShadow = true
  head.add(skull)

  if (woman) {
    const hair = '#221d1a'
    const cap = new T.Mesh(new T.SphereGeometry(0.107 * s, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(hair))
    cap.position.set(0, 0.142 * s, -0.008 * s)
    head.add(cap)
    box(head, 0.16 * s, 0.07 * s, 0.05 * s, 0, 0.18 * s, 0.068 * s, hair, 0.25)
    cyl(head, 0.038 * s, 0.024 * s, 0.15 * s, 0, 0.095 * s, -0.115 * s, hair).rotation.x = 0.35
  } else {
    // Clean short dark hair without any cap
    const hair = '#1a1919'
    const crown = new T.Mesh(new T.SphereGeometry(0.108 * s, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), mat(hair))
    crown.position.set(0, 0.142 * s, -0.006 * s)
    crown.castShadow = true
    head.add(crown)
    box(head, 0.165 * s, 0.065 * s, 0.05 * s, 0, 0.184 * s, 0.065 * s, hair, 0.28)
    box(head, 0.145 * s, 0.06 * s, 0.04 * s, 0, 0.125 * s, -0.088 * s, hair, -0.12)
  }

  // Contact shadow disc under feet
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.22 * s, 18),
    new T.MeshBasicMaterial({ color: 0x202835, opacity: 0.18, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.006
  root.add(shadow)

  root.visible = false
  return { root, hips, torso, head, leftArm, rightArm, leftLeg, rightLeg, leftShin, rightShin, height, hipY }
}

function makeHeartMesh() {
  const shape = new T.Shape()
  shape.moveTo(0, 0.025)
  shape.bezierCurveTo(0, 0.055, -0.05, 0.055, -0.05, 0.02)
  shape.bezierCurveTo(-0.05, -0.015, 0, -0.035, 0, -0.055)
  shape.bezierCurveTo(0, -0.035, 0.05, -0.015, 0.05, 0.02)
  shape.bezierCurveTo(0.05, 0.055, 0, 0.055, 0, 0.025)
  const geo = new T.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005 })
  geo.center()
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.4,
      roughness: 0.35,
      transparent: true,
      opacity: 0,
    }),
  )
  mesh.visible = false
  return mesh
}

function makeBabyRig(): BabyRig {
  const root = new T.Group()
  const mat = (color: string, roughness = 0.78) =>
    new T.MeshStandardMaterial({ color, roughness, metalness: 0.02 })
  const nest = new T.Mesh(new T.BoxGeometry(0.42, 0.036, 0.62), mat('#fdf2f4', 0.88))
  nest.position.set(0, 0.018, 0)
  nest.receiveShadow = true
  nest.castShadow = true
  root.add(nest)

  // Raised quilted bumper around the baby nest
  for (const [bx, bz, bw, bd] of [
    [-0.195, 0, 0.055, 0.62],
    [0.195, 0, 0.055, 0.62],
    [0, -0.29, 0.42, 0.055],
    [0, 0.29, 0.42, 0.055],
  ] as [number, number, number, number][]) {
    const rim = new T.Mesh(new T.BoxGeometry(bw, 0.075, bd), mat('#fae3e9', 0.88))
    rim.position.set(bx, 0.048, bz)
    rim.castShadow = true
    rim.receiveShadow = true
    root.add(rim)
  }

  // Soft tiny head pillow near -Z (headboard side)
  const pillow = new T.Mesh(new T.BoxGeometry(0.24, 0.028, 0.14), mat('#ffffff', 0.85))
  pillow.position.set(0, 0.044, -0.17)
  root.add(pillow)

  const body = new T.Group()
  body.position.set(0, 0.042, 0)
  root.add(body)

  // Newborn head, cozy dark hair tuft, and rosy cheeks
  const head = new T.Mesh(new T.SphereGeometry(0.072, 16, 14), mat('#f2cfb6', 0.68))
  head.scale.set(0.95, 0.88, 1.02)
  head.position.set(0, 0.068, -0.15)
  head.castShadow = true
  body.add(head)

  const hair = new T.Mesh(new T.SphereGeometry(0.074, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), mat('#2a221d', 0.78))
  hair.position.set(0, 0.074, -0.156)
  body.add(hair)

  for (const cx of [-0.036, 0.036]) {
    const cheek = new T.Mesh(new T.SphereGeometry(0.015, 8, 8), mat('#fda4af', 0.65))
    cheek.position.set(cx, 0.088, -0.095)
    body.add(cheek)
  }

  // Swaddled blanket torso + mint trim band
  const swaddle = new T.Mesh(new T.BoxGeometry(0.18, 0.09, 0.31), mat('#fef3c7', 0.86))
  swaddle.position.set(0, 0.048, 0.05)
  swaddle.castShadow = true
  body.add(swaddle)

  const trim = new T.Mesh(new T.BoxGeometry(0.186, 0.094, 0.055), mat('#d1fae5', 0.84))
  trim.position.set(0, 0.049, -0.05)
  body.add(trim)

  const makeArm = (sx: number) => {
    const arm = new T.Mesh(new T.SphereGeometry(0.032, 10, 8), mat('#f2cfb6', 0.68))
    arm.scale.set(0.85, 0.78, 1.3)
    arm.position.set(sx * 0.11, 0.068, -0.02)
    arm.castShadow = true
    body.add(arm)
    return arm
  }
  const leftArm = makeArm(-1)
  const rightArm = makeArm(1)

  root.visible = false
  return { root, body, leftArm, rightArm }
}

export class ResidentSim {
  group = new T.Group()
  private house!: House
  private items: Item[] = []
  private cells = new Map<string, Point>()
  private roomCells = new Map<string, Point[]>()
  private hooks: ResidentHooks
  private agents: Record<ResidentId, AgentState>
  private babyRig = makeBabyRig()
  private babyBed: Item | null = null
  private babyPhase = 0
  private kissCooldownMs = 9500
  private kissHeart = makeHeartMesh()
  private kissHeartAge = 0
  private kissHeartActive = false

  constructor(hooks: ResidentHooks = {}) {
    this.hooks = hooks
    this.agents = {
      woman: {
        id: 'woman',
        active: false,
        pos: { x: 7200, y: 5800 },
        yaw: 0,
        path: [],
        goal: null,
        action: { kind: 'idle', remainMs: 400 },
        phase: 0,
        sitBlend: 0,
        lastRoom: '',
        rig: makeRig('woman'),
      },
      man: {
        id: 'man',
        active: false,
        pos: { x: 4000, y: 6100 },
        yaw: 0,
        path: [],
        goal: null,
        action: { kind: 'idle', remainMs: 800 },
        phase: 1.5,
        sitBlend: 0,
        lastRoom: '',
        rig: makeRig('man'),
      },
    }
    this.group.add(this.agents.woman.rig.root, this.agents.man.rig.root, this.babyRig.root, this.kissHeart)
  }

  hasActive() {
    return this.agents.woman.active || this.agents.man.active
  }

  hasBabyOnBed() {
    return this.babyRig.root.visible
  }

  private syncBabyOnBed() {
    this.babyBed = this.items.find((f) => f.kind === 'homeBed' || f.kind === 'bed') ?? null
    if (!this.babyBed || !this.hasActive()) {
      this.babyRig.root.visible = false
      return
    }
    const bed = this.babyBed
    const center = offset(bed, bed.a, 0, -0.04 * bed.d)
    const topY = 0.015 + (itemZ(bed) + bed.h * 0.67) / 1000
    this.babyRig.root.position.set(center.x / 1000, topY, center.y / 1000)
    this.babyRig.root.rotation.y = -rad(bed.a)
    this.babyRig.root.visible = true
  }

  syncEnvironment(house: House, items: Item[]) {
    this.house = house
    this.items = items
    const grid = buildWalkGrid(house, items)
    this.cells = grid.cells
    this.roomCells = grid.roomCells
    this.syncBabyOnBed()
    for (const a of Object.values(this.agents)) {
      if (!walkable(a.pos, house, items)) {
        const fallback = this.nearestCell(a.pos)
        if (fallback) a.pos = { ...fallback }
        a.path = []
        a.goal = null
        a.sitBlend = 0
      }
    }
  }

  private releaseHeldObjects(a: AgentState) {
    if (a.action.kind === 'fridgeOpen' && a.action.opened) {
      this.hooks.setFridgeOpen?.(a.action.itemId, false)
    } else if (a.action.kind === 'bayOpen' && a.action.opened) {
      this.hooks.setBayCoverOpen?.(false)
    }
  }

  setActive(flags: { woman: boolean; man: boolean }) {
    for (const id of ['woman', 'man'] as const) {
      const a = this.agents[id]
      const next = flags[id]
      if (!next && a.active) {
        this.releaseHeldObjects(a)
        a.path = []
        a.goal = null
        a.action = { kind: 'idle', remainMs: 300 }
        a.sitBlend = 0
      } else if (next && !a.active && this.house) {
        if (!walkable(a.pos, this.house, this.items)) {
          const fallback = this.nearestCell({
            x: id === 'woman' ? this.house.w * 0.55 : this.house.w * 0.35,
            y: this.house.d * 0.6,
          })
          if (fallback) a.pos = { ...fallback }
        }
        a.path = []
        a.goal = null
        a.sitBlend = 0
        a.action = { kind: 'idle', remainMs: 250 }
      }
      a.active = next
      a.rig.root.visible = next
      a.rig.root.position.set(a.pos.x / 1000, 0.015, a.pos.y / 1000)
      a.rig.root.rotation.y = a.yaw
    }
    this.syncBabyOnBed()
    if (!this.agents.woman.active || !this.agents.man.active) {
      this.kissHeartActive = false
      this.kissHeart.visible = false
    }
  }

  private nearestCell(p: Point): Point | undefined {
    return nearestGridCell(this.cells, p)
  }

  private findPath(from: Point, to: Point): Point[] {
    return findGridPath(this.cells, from, to)
  }

  private isClaimed(kind: Goal['kind'], itemId?: string, selfId?: ResidentId) {
    for (const other of Object.values(this.agents)) {
      if (other.id === selfId || !other.active) continue
      if (other.goal?.kind === kind) {
        if (!itemId || ('itemId' in other.goal && other.goal.itemId === itemId)) return true
      }
      if (kind === 'fridge' && other.action.kind === 'fridgeOpen' && other.action.itemId === itemId) return true
      if (kind === 'bayCover' && other.action.kind === 'bayOpen') return true
    }
    return false
  }

  private tryScheduleKiss(): boolean {
    const w = this.agents.woman
    const m = this.agents.man
    if (!w.active || !m.active || !this.cells.size) return false
    if (w.goal?.kind === 'kiss' || m.goal?.kind === 'kiss') return false
    if (w.action.kind === 'sitting' || m.action.kind === 'sitting') return false

    const mid = { x: (w.pos.x + m.pos.x) / 2, y: (w.pos.y + m.pos.y) / 2 }
    const candidates = [...this.cells.values()]
      .filter((c) => {
        const right = this.cells.has(key(c.x + GRID * 2, c.y))
        const left = this.cells.has(key(c.x - GRID * 2, c.y))
        const down = this.cells.has(key(c.x, c.y + GRID * 2))
        const up = this.cells.has(key(c.x, c.y - GRID * 2))
        return (right && left) || (up && down)
      })
      .sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y))

    for (const center of candidates.slice(0, 12)) {
      const wTarget = { x: center.x - 165, y: center.y }
      const mTarget = { x: center.x + 165, y: center.y }
      if (!walkable(wTarget, this.house, this.items) || !walkable(mTarget, this.house, this.items)) continue
      const wp = this.findPath(w.pos, wTarget)
      const mp = this.findPath(m.pos, mTarget)
      if (!wp.length || !mp.length) continue
      wp[wp.length - 1] = wTarget
      mp[mp.length - 1] = mTarget
      this.releaseHeldObjects(w)
      this.releaseHeldObjects(m)
      w.path = wp
      m.path = mp
      w.goal = { kind: 'kiss', partnerTarget: mTarget, meetPoint: wTarget, facePoint: mTarget }
      m.goal = { kind: 'kiss', partnerTarget: wTarget, meetPoint: mTarget, facePoint: wTarget }
      w.action = { kind: 'none' }
      m.action = { kind: 'none' }
      return true
    }
    return false
  }

  private pickNextGoal(a: AgentState) {
    this.releaseHeldObjects(a)
    a.goal = null

    const interactive: (() => Goal | null)[] = []

    // Mother caring for the newborn baby lying on the bed
    if (a.id === 'woman' && this.babyBed) {
      interactive.push(() => {
        const bed = this.babyBed!
        const babyPos = offset(bed, bed.a, 0, -0.04 * bed.d)
        const candidates = [
          offset(bed, bed.a, -(bed.w / 2 + 230), -0.04 * bed.d),
          offset(bed, bed.a, bed.w / 2 + 230, -0.04 * bed.d),
          offset(bed, bed.a, 0, bed.d / 2 + 230),
        ]
        for (const p of candidates) {
          if (!walkable(p, this.house, this.items)) continue
          return {
            kind: 'babyCare',
            approach: p,
            faceYaw: Math.atan2(babyPos.x - p.x, babyPos.y - p.y),
          }
        }
        return null
      })
    }

    // Sofa seat option
    const sofas = this.items.filter((f) => f.kind === 'sofa' || f.kind === 'homeSofa')
    if (sofas.length && !this.isClaimed('sofa', undefined, a.id)) {
      interactive.push(() => {
        const sofa = sofas[Math.floor(Math.random() * sofas.length)]
        const seatOffX = (a.id === 'woman' ? -0.22 : 0.22) * sofa.w
        const approach = offset(sofa, sofa.a, seatOffX, sofa.d / 2 + 230)
        const seat = offset(sofa, sofa.a, seatOffX, 30)
        if (!walkable(approach, this.house, this.items)) return null
        const frontDir = offset({ x: 0, y: 0 }, sofa.a, 0, 1)
        return {
          kind: 'sofa',
          itemId: sofa.id,
          approach,
          seat,
          faceYaw: Math.atan2(frontDir.x, frontDir.y),
        }
      })
    }

    // Fridge inspect option
    const fridges = this.items.filter((f) => f.kind === 'homeFridge' || f.kind === 'homeMiniFridge')
    if (fridges.length) {
      interactive.push(() => {
        const fridge = fridges[Math.floor(Math.random() * fridges.length)]
        if (this.isClaimed('fridge', fridge.id, a.id)) return null
        const approach = offset(fridge, fridge.a, 0, fridge.d / 2 + 340)
        if (!walkable(approach, this.house, this.items)) return null
        const faceDir = offset({ x: 0, y: 0 }, fridge.a, 0, -1)
        return {
          kind: 'fridge',
          itemId: fridge.id,
          approach,
          faceYaw: Math.atan2(faceDir.x, faceDir.y),
        }
      })
    }

    // 3-tier recycling cabinet curtain check option
    if (this.house?.bayCover && !this.isClaimed('bayCover', undefined, a.id)) {
      interactive.push(() => {
        const bc = this.house.bayCover
        for (const sx of [420, -420]) {
          const p = { x: bc.x + sx, y: bc.y }
          if (walkable(p, this.house, this.items)) {
            return {
              kind: 'bayCover',
              approach: p,
              faceYaw: Math.atan2(bc.x - p.x, bc.y - p.y),
            }
          }
        }
        return null
      })
    }

    // ~42% chance to pick an interactive object goal when available
    if (interactive.length && Math.random() < 0.45) {
      const fn = interactive[Math.floor(Math.random() * interactive.length)]
      const goal = fn()
      if (goal && 'approach' in goal) {
        const path = this.findPath(a.pos, goal.approach)
        if (path.length) {
          path[path.length - 1] = goal.approach
          a.path = path
          a.goal = goal
          a.action = { kind: 'none' }
          return
        }
      }
    }

    // Otherwise freely roam to a different room anywhere in the apartment
    const allRooms = [...this.roomCells.keys()].filter((r) => (this.roomCells.get(r)?.length ?? 0) > 0)
    if (!allRooms.length) return
    const otherRooms = allRooms.filter((r) => r !== a.lastRoom)
    const pool = otherRooms.length ? otherRooms : allRooms
    const roomId = pool[Math.floor(Math.random() * pool.length)]
    const cells = this.roomCells.get(roomId)!
    const target = cells[Math.floor(Math.random() * cells.length)]
    const path = this.findPath(a.pos, target)
    if (path.length) {
      a.lastRoom = roomId
      a.path = path
      a.goal = { kind: 'roam', roomId, target }
      a.action = { kind: 'none' }
    }
  }

  private onArrive(a: AgentState) {
    const g = a.goal
    if (!g) {
      a.action = { kind: 'idle', remainMs: 1600 + Math.random() * 1400 }
      return
    }
    if (g.kind === 'sofa') {
      a.action = {
        kind: 'sitting',
        remainMs: 4400 + Math.random() * 1800,
        approach: g.approach,
        seat: g.seat,
        faceYaw: g.faceYaw,
        elapsedMs: 0,
      }
      return
    }
    if (g.kind === 'fridge') {
      this.hooks.setFridgeOpen?.(g.itemId, true)
      a.action = {
        kind: 'fridgeOpen',
        itemId: g.itemId,
        remainMs: 3200 + Math.random() * 900,
        faceYaw: g.faceYaw,
        opened: true,
      }
      return
    }
    if (g.kind === 'bayCover') {
      this.hooks.setBayCoverOpen?.(true)
      a.action = {
        kind: 'bayOpen',
        remainMs: 2900 + Math.random() * 900,
        faceYaw: g.faceYaw,
        opened: true,
      }
      return
    }
    if (g.kind === 'babyCare') {
      a.action = {
        kind: 'babyCare',
        remainMs: 4600 + Math.random() * 1600,
        faceYaw: g.faceYaw,
      }
      return
    }
    if (g.kind === 'kiss') {
      const other = this.agents[a.id === 'woman' ? 'man' : 'woman']
      const faceYaw = Math.atan2(g.facePoint.x - a.pos.x, g.facePoint.y - a.pos.y)
      if (other.action.kind === 'kissWait') {
        const otherYaw = Math.atan2(a.pos.x - other.pos.x, a.pos.y - other.pos.y)
        a.action = { kind: 'kissing', remainMs: 1850, faceYaw }
        other.action = { kind: 'kissing', remainMs: 1850, faceYaw: otherYaw }
        this.kissHeartActive = true
        this.kissHeartAge = 0
        const midX = (a.pos.x + other.pos.x) / 2000
        const midZ = (a.pos.y + other.pos.y) / 2000
        this.kissHeart.position.set(midX, 1.66, midZ)
        this.kissHeart.visible = true
      } else {
        a.action = { kind: 'kissWait', remainMs: 9000, faceYaw }
      }
      return
    }
    a.action = { kind: 'idle', remainMs: 1600 + Math.random() * 1400 }
  }

  private applyPose(a: AgentState, dt: number, walking: boolean) {
    const sb = a.sitBlend
    const hipStand = a.rig.hipY
    const hipSeat = 0.43
    const swing = walking ? Math.sin(a.phase) : 0

    // Relax posture smoothly when standing vs sitting vs kissing vs caring for baby
    let torsoLean = 0
    let torsoRoll = 0
    let headPitch = 0
    if (a.action.kind === 'kissing') {
      torsoLean = 0.14
      headPitch = a.id === 'woman' ? -0.18 : 0.14
    } else if (a.action.kind === 'babyCare') {
      torsoLean = 0.24
      torsoRoll = Math.sin(a.phase * 1.4) * 0.05
      headPitch = 0.28
    } else if (sb > 0.01) {
      torsoLean = -0.10 * sb
    }

    a.rig.torso.rotation.x += (torsoLean - a.rig.torso.rotation.x) * Math.min(1, dt * 10)
    a.rig.torso.rotation.z += (torsoRoll - a.rig.torso.rotation.z) * Math.min(1, dt * 8)
    a.rig.head.rotation.x += (headPitch - a.rig.head.rotation.x) * Math.min(1, dt * 10)

    if (sb > 0.01) {
      const thighSit = (-Math.PI / 2) * sb
      const shinSit = (Math.PI / 2) * sb
      a.rig.leftLeg.rotation.x = thighSit
      a.rig.rightLeg.rotation.x = thighSit
      a.rig.leftShin.rotation.x = shinSit
      a.rig.rightShin.rotation.x = shinSit
      a.rig.leftArm.rotation.x = -0.35 * sb
      a.rig.rightArm.rotation.x = -0.35 * sb
      a.rig.hips.position.y = hipStand + (hipSeat - hipStand) * sb
      a.rig.head.rotation.y = Math.sin(a.phase * 0.45) * 0.22 * sb
    } else if (walking) {
      a.rig.leftLeg.rotation.x = swing * 0.42
      a.rig.rightLeg.rotation.x = -swing * 0.42
      a.rig.leftShin.rotation.x = Math.max(0, -swing) * 0.34
      a.rig.rightShin.rotation.x = Math.max(0, swing) * 0.34
      a.rig.leftArm.rotation.x = -swing * 0.34
      a.rig.rightArm.rotation.x = swing * 0.34
      a.rig.head.rotation.y *= 0.9
      a.rig.hips.position.y = hipStand + Math.abs(swing) * 0.022
    } else {
      a.rig.leftLeg.rotation.x *= 0.84
      a.rig.rightLeg.rotation.x *= 0.84
      a.rig.leftShin.rotation.x *= 0.84
      a.rig.rightShin.rotation.x *= 0.84
      if (a.action.kind === 'kissing') {
        a.rig.leftArm.rotation.x += (-0.28 - a.rig.leftArm.rotation.x) * Math.min(1, dt * 8)
        a.rig.rightArm.rotation.x += (-0.28 - a.rig.rightArm.rotation.x) * Math.min(1, dt * 8)
        a.rig.head.rotation.y *= 0.8
      } else if (a.action.kind === 'babyCare') {
        // Gentle comforting patting arms while tending to newborn on the bed
        const pat = Math.sin(a.phase * 2.2) * 0.09
        a.rig.leftArm.rotation.x += (-0.78 + pat - a.rig.leftArm.rotation.x) * Math.min(1, dt * 8)
        a.rig.rightArm.rotation.x += (-0.82 - pat - a.rig.rightArm.rotation.x) * Math.min(1, dt * 8)
        a.rig.head.rotation.y = Math.sin(a.phase * 0.6) * 0.12
      } else {
        a.rig.leftArm.rotation.x = Math.sin(a.phase * 0.7) * 0.06
        a.rig.rightArm.rotation.x = -Math.sin(a.phase * 0.7) * 0.06
        a.rig.head.rotation.y = Math.sin(a.phase * 0.5) * 0.28
      }
      a.rig.hips.position.y = hipStand + Math.sin(a.phase) * 0.004
    }
  }

  update(dtMs: number) {
    if (!this.hasActive()) return false
    const dt = Math.min(0.05, dtMs / 1000)

    if (this.babyRig.root.visible) {
      const beingCared = this.agents.woman.active && this.agents.woman.action.kind === 'babyCare'
      this.babyPhase += dt * (beingCared ? 5.2 : 2.6)
      this.babyRig.body.position.y = 0.042 + Math.sin(this.babyPhase) * 0.003
      this.babyRig.leftArm.rotation.x = Math.sin(this.babyPhase * 1.3) * (beingCared ? 0.22 : 0.1)
      this.babyRig.rightArm.rotation.x = -Math.sin(this.babyPhase * 1.3) * (beingCared ? 0.22 : 0.1)
    }

    if (this.agents.woman.active && this.agents.man.active) {
      const inKiss =
        this.agents.woman.goal?.kind === 'kiss' || this.agents.man.goal?.kind === 'kiss'
      if (!inKiss) {
        this.kissCooldownMs -= dtMs
        if (this.kissCooldownMs <= 0) {
          this.tryScheduleKiss()
          this.kissCooldownMs = 22000 + Math.random() * 8000
        }
      }
    }

    if (this.kissHeartActive) {
      this.kissHeartAge += dt
      const dur = 1.85
      const u = Math.min(1, this.kissHeartAge / dur)
      this.kissHeart.position.y = 1.66 + u * 0.22
      this.kissHeart.rotation.y += dt * 1.4
      const mat = this.kissHeart.material as T.MeshStandardMaterial
      mat.opacity = u < 0.2 ? u / 0.2 : Math.max(0, 1 - (u - 0.2) / 0.8)
      if (u >= 1) {
        this.kissHeartActive = false
        this.kissHeart.visible = false
      }
    }

    for (const id of ['woman', 'man'] as const) {
      const a = this.agents[id]
      if (!a.active) continue
      const speed = id === 'woman' ? 880 : 950
      let walking = false

      if (a.path.length > 0) {
        walking = true
        const next = a.path[0]
        const dx = next.x - a.pos.x
        const dy = next.y - a.pos.y
        const dist = Math.hypot(dx, dy)
        const step = speed * dt
        if (dist <= step) {
          a.pos = { ...next }
          a.path.shift()
          if (a.path.length === 0) this.onArrive(a)
        } else {
          a.pos = { x: a.pos.x + (dx / dist) * step, y: a.pos.y + (dy / dist) * step }
          const targetYaw = Math.atan2(dx, dy)
          a.yaw += wrapAngle(targetYaw - a.yaw) * Math.min(1, dt * 10)
        }
        a.phase += dt * 8.2
      } else {
        a.phase += dt * 2.4
        const act = a.action
        if (act.kind === 'sitting') {
          act.remainMs -= dtMs
          act.elapsedMs += dtMs
          a.yaw += wrapAngle(act.faceYaw - a.yaw) * Math.min(1, dt * 10)
          if (act.remainMs > 450) {
            a.sitBlend = Math.min(1, a.sitBlend + dt * 3.4)
            const t = Math.min(1, act.elapsedMs / 350)
            a.pos = {
              x: act.approach.x + (act.seat.x - act.approach.x) * t,
              y: act.approach.y + (act.seat.y - act.approach.y) * t,
            }
          } else {
            a.sitBlend = Math.max(0, a.sitBlend - dt * 3.4)
            const t = Math.max(0, act.remainMs / 450)
            a.pos = {
              x: act.approach.x + (act.seat.x - act.approach.x) * t,
              y: act.approach.y + (act.seat.y - act.approach.y) * t,
            }
          }
          if (act.remainMs <= 0) {
            a.sitBlend = 0
            a.pos = { ...act.approach }
            this.pickNextGoal(a)
          }
        } else if (act.kind === 'fridgeOpen' || act.kind === 'bayOpen' || act.kind === 'babyCare') {
          act.remainMs -= dtMs
          a.yaw += wrapAngle(act.faceYaw - a.yaw) * Math.min(1, dt * 10)
          if (act.remainMs <= 0) this.pickNextGoal(a)
        } else if (act.kind === 'kissWait') {
          act.remainMs -= dtMs
          a.yaw += wrapAngle(act.faceYaw - a.yaw) * Math.min(1, dt * 10)
          if (act.remainMs <= 0) this.pickNextGoal(a)
        } else if (act.kind === 'kissing') {
          act.remainMs -= dtMs
          a.yaw += wrapAngle(act.faceYaw - a.yaw) * Math.min(1, dt * 12)
          if (act.remainMs <= 0) this.pickNextGoal(a)
        } else {
          if (act.kind === 'idle') act.remainMs -= dtMs
          if (act.kind !== 'idle' || act.remainMs <= 0) this.pickNextGoal(a)
        }
      }

      this.applyPose(a, dt, walking)
      a.rig.root.position.set(a.pos.x / 1000, 0.015, a.pos.y / 1000)
      a.rig.root.rotation.y = a.yaw
    }
    return true
  }
}
