import * as T from 'three'
import {
  distance,
  offset,
  corners,
  rad,
  type Point,
  type House,
  type Swing,
  type Part,
} from './architecture.ts'
import { inside, envelope, fridgeDoors, inspect, opening, walkable } from './checks.ts'
import { dispose, furniture, shell, readModel, type Mode } from './geometry.ts'
import type { Layout } from './project.ts'
export type ViewState = {
  house: House
  layout: Layout
  mode: Mode
  cut: number
  lid: boolean
  labels: boolean
  selected: string
  dimensionGroup: string
  measuring: boolean
  points: Point[]
}
const cameraPoint = (p: Point, z = 0) => new T.Vector3(p.x / 1000, z / 1000, p.y / 1000)
const flat = new T.Plane(new T.Vector3(0, 1, 0), 0)
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))

export class View {
  host: HTMLDivElement
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  overlay = document.createElement('canvas')
  scene = new T.Scene()
  ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
  walk = new T.PerspectiveCamera(68, 1, 0.025, 70)
  sun = new T.DirectionalLight(0xfff8ec, 2)
  hemi = new T.HemisphereLight(0xffffff, 0xede3d5, 1.9)
  camera: T.Camera = this.ortho
  state!: ViewState
  house = new T.Group()
  models = new Map<string, { group: T.Group; signature: string; ready?: Promise<unknown> }>()
  observer: ResizeObserver
  target = { x: 0, y: 0 }
  eye = { x: 0, y: 0 }
  az = 0.33
  el = 1.08
  scale = 1
  yaw = 0
  pitch = -0.12
  width = 0
  height = 0
  frame = 0
  constructor(host: HTMLDivElement) {
    this.host = host
    host.prepend(this.renderer.domElement, this.overlay)
    this.renderer.domElement.setAttribute('aria-label', '인테리어 편집 화면')
    this.overlay.className = 'overlay'
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    Object.assign(this.sun.shadow.camera, {
      left: -10,
      right: 10,
      top: 10,
      bottom: -10,
      near: 1,
      far: 45,
    })
    this.sun.shadow.bias = -0.00035
    this.sun.shadow.normalBias = 0.018
    this.scene.add(this.hemi, this.sun, this.sun.target)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
  }
  resize() {
    this.width = this.host.clientWidth
    this.height = this.host.clientHeight
    if (!this.width || !this.height) return
    this.renderer.setSize(this.width, this.height, false)
    this.overlay.width = this.width * 2
    this.overlay.height = this.height * 2
    this.request()
  }
  reset(room?: string) {
    const { house: h } = this.state
    const r = h.rooms.find((r) => r.id === room)
    this.target = r ? { x: r.x, y: r.y } : { x: h.w / 2, y: h.d / 2 }
    this.scale = r ? Math.min(3.8, h.w / (Math.max(r.w, r.d) * 1.25)) : 1
    if (this.state.dimensionGroup) {
      const ends = h.dimensions
        .filter((d) => d.group === this.state.dimensionGroup)
        .flatMap((d) => [d.p, d.q])
      const x = ends.map((p) => p.x),
        y = ends.map((p) => p.y)
      this.target = {
        x: (Math.max(...x) + Math.min(...x)) / 2,
        y: (Math.max(...y) + Math.min(...y)) / 2,
      }
      const ratio = this.width / Math.max(1, this.height)
      this.scale = clamp(
        Math.max(h.w + 1400, (h.d + 1480) * ratio) /
          Math.max(
            Math.max(...x) - Math.min(...x) + 2200,
            (Math.max(...y) - Math.min(...y) + 2000) * ratio,
          ),
        1,
        3.6,
      )
    }
    this.az = h.mirrored ? -0.33 : 0.33
    this.el = 1.08
    this.yaw = 0
    this.pitch = -0.12
    this.walk.zoom = 1
    if (this.state.mode === 'walk') {
      const place = r ?? h.rooms[0]
      for (let i = 0; i < 20; i++) {
        for (let j = 0; j < 15; j++) {
          const pt = {
            x: place.x + ((j + 1) >> 1) * 200 * (j % 2 ? 1 : -1),
            y: place.y + place.d * 0.34 - i * 200,
          }
          if (
            Math.abs(pt.x - place.x) < place.w / 2 &&
            Math.abs(pt.y - place.y) < place.d / 2 &&
            walkable(pt, h, this.state.layout.items)
          ) {
            this.eye = pt
            this.request()
            return true
          }
        }
      }
      return false
    }
    this.request()
    return true
  }
  sync(next: ViewState) {
    const prev = this.state
    this.state = next
    const { house: h, layout: l, mode } = next
    if (!prev || prev.mode !== mode || prev.house !== h || prev.dimensionGroup !== next.dimensionGroup)
      this.reset()
    if (
      !prev ||
      prev.mode !== mode ||
      prev.house !== h ||
      prev.layout.style.wall !== l.style.wall ||
      prev.layout.style.oak !== l.style.oak ||
      prev.layout.style.ceiling !== l.style.ceiling ||
      prev.layout.style.overrides !== l.style.overrides ||
      prev.cut !== next.cut ||
      prev.lid !== next.lid
    ) {
      dispose(this.house)
      this.house = shell(h, l.style, mode, next.cut, next.lid)
      this.scene.add(this.house)
    }
    const st = l.style,
      theta = rad(st.sun)
    this.sun.target.position.set(h.w / 2000, 0, h.d / 2000)
    this.sun.position
      .copy(this.sun.target.position)
      .add(new T.Vector3(7 * Math.sin(theta), 14, -7 * Math.cos(theta)))
    this.sun.color.set(0xffffff).lerp(new T.Color(0xffbe78), st.warm)
    this.hemi.color.copy(this.sun.color)
    this.hemi.intensity = (mode === 'walk' ? 2.55 : 1.93) * st.light
    this.sun.intensity = 1.75 * st.light
    this.scene.background = mode === 'walk' ? new T.Color(0xe5eff9) : null
    for (const [id, m] of this.models)
      if (!l.items.some((f) => f.id === id)) {
        dispose(m.group)
        this.models.delete(id)
      }
    for (const f of l.items) {
      const sig = JSON.stringify([f.kind, f.w, f.d, f.h, f.color, f.material]) + (f.model ?? '')
      let m = this.models.get(f.id)
      if (!m || m.signature !== sig) {
        if (m) dispose(m.group)
        const g = furniture(f)
        m = { group: g, signature: sig }
        this.models.set(f.id, m)
        this.scene.add(g)
        if (f.model)
          m.ready = readModel(f.model)
            .then(({ size, scene }) => {
              if (this.models.get(f.id)?.group !== g) {
                dispose(scene)
                return
              }
              for (const child of [...g.children]) dispose(child)
              scene.scale.multiplyScalar(Math.min(f.w / size.x, f.d / size.z, f.h / size.y) / 1000)
              // Center the scaled bounding box without distorting the source.
              const bound = new T.Box3().setFromObject(scene),
                mid = bound.getCenter(new T.Vector3())
              scene.position.sub(new T.Vector3(mid.x, bound.min.y, mid.z))
              g.add(scene)
              this.request()
            })
            .catch(() => this.host.dispatchEvent(new Event('badmodel')))
      }
      m.group.position.set(f.x / 1000, f.kind === 'rug' ? 0.002 : 0.015, f.y / 1000)
      m.group.rotation.y = -rad(f.a)
    }
    if (mode === 'walk' && !walkable(this.eye, h, l.items)) {
      if (!this.reset()) for (const r of h.rooms) if (this.reset(r.id)) break
    }
    this.request()
  }
  orient() {
    const { house: h, mode } = this.state,
      ratio = this.width / this.height
    if (mode === 'walk') {
      this.camera = this.walk
      this.walk.aspect = ratio
      this.walk.position.copy(cameraPoint(this.eye, 1550))
      this.walk.rotation.set(this.pitch, -this.yaw, 0, 'YXZ')
      this.walk.updateProjectionMatrix()
      const output = this.host.parentElement?.querySelector('output.walkZoom')
      if (output) output.textContent = Math.round(this.walk.zoom * 100) + '%'
    } else {
      const c = this.ortho,
        plan = mode === '2D',
        az = plan ? 0 : this.az,
        el = plan ? Math.PI / 2 - 0.00001 : this.el
      this.camera = c
      const edge = Math.min(100, this.width * 0.14)
      const size =
        Math.max(
          ((h.w / 1000 + (plan ? 1.6 : 2.65)) * this.width) / (this.width - edge * 1.65),
          ((h.d / 1000 + (plan ? 1.48 : 3.35)) * ratio * this.height) /
            Math.max(this.height - (plan ? 165 : 118), 140),
        ) / this.scale
      c.left = -size / 2
      c.right = size / 2
      c.top = size / (2 * ratio)
      c.bottom = -c.top
      const mid = cameraPoint(this.target, plan ? 0 : 540)
      c.position
        .copy(mid)
        .add(
          new T.Vector3(
            Math.cos(el) * Math.sin(az),
            Math.sin(el),
            Math.cos(el) * Math.cos(az),
          ).multiplyScalar(24),
        )
      c.lookAt(mid)
      c.updateProjectionMatrix()
    }
    this.camera.updateMatrixWorld()
  }
  move(dx: number, dy: number, pan: boolean) {
    if (this.state.mode === 'walk') {
      this.yaw += dx * 0.005
      this.pitch = clamp(this.pitch - dy * 0.005, -1.35, 1.35)
    } else if (pan || this.state.mode === '2D') {
      const k = ((this.ortho.right - this.ortho.left) * 1000) / this.width
      const az = this.state.mode === '2D' ? 0 : this.az
      this.target = offset(this.target, -az, -dx * k, (-dy * k) / (az ? Math.sin(this.el) : 1))
    } else {
      this.az -= dx * 0.006
      this.el = clamp(this.el + dy * 0.005, 0.2, 1.55)
    }
    this.request()
  }
  zoom(mult: number) {
    if (this.state.mode === 'walk') this.walk.zoom = clamp(this.walk.zoom * mult, 0.6, 3)
    else this.scale = clamp(this.scale * mult, 0.48, 7)
    this.request()
  }
  step(x: number, y: number) {
    for (let i = 0; i < 6; i++) {
      const pt = offset(this.eye, (this.yaw * 180) / Math.PI, x * 30, y * 30)
      if (walkable(pt, this.state.house, this.state.layout.items)) this.eye = pt
    }
    this.request()
  }
  ray(x: number, y: number) {
    const node = this.host.getBoundingClientRect(),
      ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(((x - node.left) / node.width) * 2 - 1, 1 - ((y - node.top) / node.height) * 2),
      this.camera,
    )
    return ray
  }
  ground(x: number, y: number) {
    const p = this.ray(x, y).ray.intersectPlane(flat, new T.Vector3())
    return { x: Math.round((p?.x ?? 0) * 1000), y: Math.round((p?.z ?? 0) * 1000) }
  }
  // The ruler latches onto finite edges, not their infinite extensions.
  snapMeasure(p: Point) {
    const threshold = Math.min(85, ((this.ortho.right - this.ortho.left) * 7000) / this.width)
    const q = { ...p }
    let bestX = threshold,
      bestY = threshold
    for (const b of [...this.state.house.solid, ...this.state.layout.items]) {
      const pts = corners(b)
      pts.forEach((a, i) => {
        const end = pts[(i + 1) % 4],
          dx = end.x - a.x,
          dy = end.y - a.y
        const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1)
        const x = a.x + t * dx,
          y = a.y + t * dy
        if (Math.hypot(x - p.x, y - p.y) > threshold) return
        if (Math.abs(dy) > 0.001 && Math.abs(x - p.x) < bestX) {
          q.x = Math.round(x)
          bestX = Math.abs(x - p.x)
        }
        if (Math.abs(dx) > 0.001 && Math.abs(y - p.y) < bestY) {
          q.y = Math.round(y)
          bestY = Math.abs(y - p.y)
        }
      })
    }
    return q
  }
  part(x: number, y: number) {
    return this.ray(x, y).intersectObjects(this.house.children)[0]?.object.userData.part as
      Part | undefined
  }
  pick(x: number, y: number) {
    const ray = this.ray(x, y)
    let best = Infinity,
      id = ''
    for (const [key, { group }] of this.models) {
      const hit = ray
        .intersectObject(group)
        .find((o) => !(o.object instanceof T.Mesh && o.object.geometry.type === 'PlaneGeometry'))
      if (hit && hit.distance < best) {
        best = hit.distance
        id = key
      }
    }
    if (!id) {
      const foot = this.ground(x, y)
      const match = this.state.layout.items.filter((f) => inside(foot, f)).sort((a, b) => b.h - a.h)[0]
      if (match) return match.id
    }
    return id
  }
  project(p: Point, z = 5) {
    const v = cameraPoint(p, z).project(this.camera)
    return { x: ((1 + v.x) * this.width) / 2, y: ((1 - v.y) * this.height) / 2 }
  }
  request() {
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        this.render()
      })
  }
  render() {
    if (!this.state || !this.width || !this.height) return
    this.orient()
    this.renderer.render(this.scene, this.camera)
    this.annotate()
  }
  annotate() {
    const ctx = this.overlay.getContext('2d')!,
      { mode, layout, selected, points, house, labels } = this.state
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, this.width, this.height)
    if (mode === 'walk') return
    const ink = '#324256',
      blue = '#2365ef',
      red = '#d74134'
    const tag = (p: Point, text: string, bg: string, color: string, size = 12) => {
      const { x, y } = this.project(p)
      ctx.font = '500 ' + size + 'px -apple-system, "Noto Sans CJK KR", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const w = ctx.measureText(text).width + 16
      ctx.beginPath()
      ctx.roundRect(x - w / 2, y - 12, w, 24, 7)
      ctx.fillStyle = bg
      ctx.fill()
      ctx.fillStyle = color
      ctx.fillText(text, x, y)
    }
    const path = (points: Point[], color: string, fill = '', dash = false) => {
      ctx.beginPath()
      ctx.setLineDash(dash ? [4, 4] : [])
      ctx.strokeStyle = color
      ctx.lineWidth = dash ? 1.2 : 1.8
      for (const [i, p] of points.entries()) {
        const { x, y } = this.project(p)
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      if (fill) {
        ctx.closePath()
        ctx.fillStyle = fill
        ctx.fill()
      }
      ctx.stroke()
      ctx.setLineDash([])
    }
    const arc = (s: Swing, color: string) => {
      path(
        [
          s,
          ...Array.from({ length: 29 }, (_, i) =>
            offset(s, s.start + ((s.end - s.start) * i) / 28, s.r, 0),
          ),
        ],
        color,
        color + '15',
        true,
      )
    }
    const dims = (p: Point, q: Point, text: string, color: string) => {
      path([p, q], color, '', true)
      for (const v of [p, q]) {
        const b = this.project(v)
        ctx.beginPath()
        ctx.arc(b.x, b.y, 3.4, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
      }
      tag({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, text, color, 'white')
    }
    if (mode === '2D' || selected) for (const door of house.doors) arc(door, '#866c48')
    if (mode === '2D' && this.state.dimensionGroup) {
      for (const d of house.dimensions.filter((d) => d.group === this.state.dimensionGroup))
        dims(d.p, d.q, d.mm.toLocaleString('ko-KR'), blue)
      return
    }
    if (labels && !selected && !this.state.measuring && this.width > 520) {
      for (const r of house.rooms) {
        if (
          ['hall', 'niche', 'storage', 'pantry', 'utilityNorth', 'closet', 'dress', 'balcony'].includes(
            r.id,
          )
        )
          continue
        if (this.scale < 0.79 || (this.width < 850 && r.w < 2500)) continue
        const p = { x: r.x, y: r.y + (r.id === 'kitchen' ? 505 : 0) }
        if (
          layout.items.some(
            (f) => Math.abs(f.x - p.x) < f.w * 0.5 + 350 && Math.abs(f.y - p.y) < f.d * 0.5 + 220,
          )
        )
          continue
        tag(p, r.name, '#ffffffcd', ink, 12)
      }
    }
    if (mode === '2D') {
      const c = house.config,
        y = house.d + 300
      let x = house.mirrored ? house.w : 0
      for (const width of [c.west, c.east, c.living, c.master]) {
        const x2 = x + (house.mirrored ? -width : width)
        dims({ x, y }, { x: x2, y }, String(width), ink)
        x = x2
      }
    }
    const f = layout.items.find((item) => item.id === selected)
    if (f) {
      const { issues, gaps } = inspect(f, layout.items, house),
        color = issues.length ? red : blue
      if (f.side || f.front || f.back) path(corners(envelope(f)), blue, '#2664ff0e', true)
      if (f.kind === 'fridge' && f.open) fridgeDoors(f).forEach((s) => arc(s, '#c27916'))
      else if (f.open) path(corners(opening(f)), '#c27916', '#c2791620', true)
      path(corners(f), color, color + '13')
      if (mode === '3D') {
        const upper = corners(f).map((p) => this.project(p, f.h))
        ctx.beginPath()
        for (const v of upper) ctx.lineTo(v.x, v.y)
        ctx.closePath()
        ctx.strokeStyle = color
        ctx.lineWidth = 1.4
        ctx.stroke()
      }
      const tip = offset(f, f.a, 0, f.d / 2)
      path([offset(tip, f.a, -71, 45), offset(tip, f.a, 71, 45), offset(tip, f.a, 0, 155)], color, color)
      if (!issues.some((x) => x.includes('겹침')))
        gaps.forEach((g, i) => {
          if (!Number.isFinite(g) || g < 1) return
          const a = f.a + [180, 0, 270, 90][i],
            p = offset(f, a, (i < 2 ? f.w : f.d) / 2, 0)
          dims(p, offset(p, a, g, 0), String(g), color)
        })
    }
    if (points.length === 2)
      dims(
        points[0],
        points[1],
        Math.round(distance(points[0], points[1])).toLocaleString() + ' mm',
        blue,
      )
    else if (points[0]) tag(points[0], '시작', blue, 'white')
  }
  image() {
    this.render()
    const canvas = document.createElement('canvas')
    canvas.width = this.renderer.domElement.width
    canvas.height = this.renderer.domElement.height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#f2f4f7'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    for (const source of [this.renderer.domElement, this.overlay])
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  }
  destroy() {
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    dispose(this.scene)
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.overlay.remove()
  }
}
