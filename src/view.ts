import {frame,axes,type Face} from './focus.ts'
import { isOutside,type SnapLine } from './arrange.ts'
import { lightingProfile } from './lighting.ts'
import * as T from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import {
  distance,
  doorNames,
  offset,
  corners,
  rad,
  rect,
  type Point,
  type House,
  type Swing,
  type Part,
} from './architecture.ts'
import {
  calcDrumDoorMaxAngle,
  inside,
  intersects,
  envelope,
  fridgeDoors,
  inspect,
  opening,
  sweep,
  walkableCamera,
} from './checks.ts'
import {
  animateSpeakerWaves,
  applyCover,
  applyDoor,
  applyFridgeDoors,
  canLoadCatalogGlb,
  createBathDetails,
  createBayCover,
  createDoors,
  createInteriorLights,
  dispose,
  furniture,
  loadCatalogGlb,
  shell,
  readModel,
  type DoorRig,
  type Mode,
} from './geometry.ts'
import { hasLampLight, hasSpeakerAudio, hasWasherDoors, isFridge, isRug, itemZ, type Item, type Layout } from './project.ts'
import { ResidentSim } from './residents.ts'
import type { MapPose } from './map-data.ts'
export type ViewState = {
  snapLines?:SnapLine[]
  dots?:Point[]
  previewColor?:string
  house: House
  focus?: string
  face?: Face
  layout: Layout
  beforeFinish?: Layout
  mode: Mode
  cut: number
  lid: boolean
  labels: boolean
  selection?: string[]
  hidden?: string[]
  selected: string
  selectedBuiltIn: string
  guide?: import('./routes.ts').Guide
  dimensionGroup: string
  measuring: boolean
  points: Point[]
  residents?: { woman: boolean; man: boolean }
}
const cameraPoint = (p: Point, z = 0) => new T.Vector3(p.x / 1000, z / 1000, p.y / 1000)
const flat = new T.Plane(new T.Vector3(0, 1, 0), 0)
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))

function createDaylightApartmentEnv(): T.Scene {
  const env = new T.Scene()
  const box = new T.BoxGeometry(1, 1, 1)
  const addPanel = (
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    hex: string,
    emissiveIntensity = 0,
  ) => {
    const mat =
      emissiveIntensity > 0
        ? new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(emissiveIntensity) })
        : new T.MeshLambertMaterial({ color: hex })
    const m = new T.Mesh(box, mat)
    m.position.set(x, y, z)
    m.scale.set(sx, sy, sz)
    env.add(m)
  }
  const skyLight = new T.HemisphereLight(0xf3f7fd, 0xc7ac8b, 1.8)
  env.add(skyLight)
  // Warm oak floor bounce + soft ivory ceiling & plaster walls
  addPanel(0, -3.2, 0, 18, 0.2, 18, '#c8aa86')
  addPanel(0, 4.5, 0, 18, 0.2, 18, '#fffaf1', 1.15)
  addPanel(0, 0.8, -8.5, 18, 8, 0.2, '#f2ede4')
  addPanel(-8.5, 0.8, 0, 0.2, 8, 18, '#efe9df')
  // Large sunlit south & west apartment window portals + cool sky north fill
  addPanel(1.5, 1.8, 8.2, 8.5, 4.2, 0.15, '#fff6e6', 3.4)
  addPanel(8.2, 2.0, 1.2, 0.15, 4.0, 7.2, '#fff2dc', 2.6)
  addPanel(-3.5, 2.2, -8.1, 6.0, 3.2, 0.15, '#dceaf9', 1.5)
  return env
}

export class View {
  host: HTMLDivElement
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  overlay = document.createElement('canvas')
  scene = new T.Scene()
  ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
  persp = new T.PerspectiveCamera(34, 1, 0.35, 85)
  walk = new T.PerspectiveCamera(68, 1, 0.025, 70)
  sun = new T.DirectionalLight(0xfff8ec, 2)
  hemi = new T.HemisphereLight(0xf6f8fc, 0xc8b8a4, 1.7)
  camera: T.Camera = this.persp
  software = false
  composer: EffectComposer | null = null
  renderPass: RenderPass | null = null
  gtaoPass: GTAOPass | null = null
  state!: ViewState
  house = new T.Group()
  bathGroup = new T.Group()
  interiorLightsGroup = new T.Group()
  envRT: T.WebGLRenderTarget | null = null
  bayCoverGroup = new T.Group()
  bayCoverState = { current: 0, target: 0 }
  doorsGroup = new T.Group()
  doorRigs = new Map<string, DoorRig>()
  doorStates = new Map<string, { current: number; target: number }>()
  fridgeStates = new Map<string, { current: number; target: number; maxRad?: number }>()
  speakerAudio: HTMLAudioElement | null = null
  residentsSim = new ResidentSim({
    setFridgeOpen: (id, open) => this.setFridgeOpen(id, open),
    setBayCoverOpen: (open) => this.setBayCoverOpen(open),
  })
  activeDoor = ''
  private poseListeners = new Set<(p:MapPose)=>void>()
  private lastPose = ''
  private roomMotion?: {from:Point;to:Point;fromScale:number;toScale:number;start:number}
  private cutMotion?: {from:number;to:number;start:number}
  private visibleCut = 0
  subscribePose(fn:(p:MapPose)=>void) {
    this.poseListeners.add(fn)
    if(this.state) fn(this.pose())
    return ()=>{this.poseListeners.delete(fn)}
  }
  private pose() {
    const walk=this.state.mode==='walk'
    const fov=walk?2*Math.atan(Math.tan(this.walk.getEffectiveFOV()*Math.PI/360)*this.walk.aspect)*180/Math.PI:undefined
    return {...(walk?this.eye:this.target),yaw:this.yaw,walk,fov}
  }
  private emitPose() {
    if(!this.poseListeners.size)return
    const p=this.pose(),key=[p.walk,Math.round(p.x),Math.round(p.y),p.yaw.toFixed(3),p.fov?.toFixed(1)].join(':')
    if(key===this.lastPose)return
    this.lastPose=key
    for(const listener of this.poseListeners)listener(p)
  }
  focusRoom(id?:string) {
    if(!this.state)return false
    const from={...this.target},fromScale=this.scale
    if(!this.reset(id))return false
    if(this.state.mode!=='walk'&&!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.roomMotion={from,to:{...this.target},fromScale,toScale:this.scale,start:performance.now()}
      this.target=from
      this.scale=fromScale
      this.request()
    } else if(this.state.mode==='walk'&&!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Walking through a wall would be misleading. Jump to the validated viewpoint and fade in.
      this.renderer.domElement.getAnimations().forEach(a=>a.cancel())
      this.renderer.domElement.animate([{opacity:.35},{opacity:1}],{duration:220,easing:'ease-out'})
    }
    return true
  }
  focusStation(id:string,point:{x:number;y:number;yaw:number}) {
    const r=this.state?.house.rooms.find(r=>r.id===id)
    if(this.state?.mode!=='walk'||!r||!Number.isFinite(point.x)||!Number.isFinite(point.y)||!Number.isFinite(point.yaw)||Math.abs(point.x-r.x)>=r.w/2||Math.abs(point.y-r.y)>=r.d/2||!walkableCamera(point,this.state.house))return this.focusRoom(id)
    this.roomMotion=undefined
    this.eye={x:point.x,y:point.y}
    this.yaw=point.yaw
    this.pitch=-.12
    this.walk.zoom=1
    this.request()
    return true
  }
  private elevationZ=0
  private roomPlanes:T.Plane[]=[]
  private shown=(hit:T.Intersection)=>this.roomPlanes.every(p=>p.distanceToPoint(hit.point)>=-0.00001)
  private updateCut(now:number) {
    if(!this.cutMotion)return false
    const m=this.cutMotion,t=Math.min(1,(now-m.start)/260),ease=t*t*(3-2*t)
    this.visibleCut=m.from+(m.to-m.from)*ease
    this.renderer.clippingPlanes=[...this.roomPlanes,new T.Plane(new T.Vector3(0,-1,0),(this.visibleCut+2)/1000)]
    if(t>=1) {
      this.cutMotion=undefined
      if(!this.state.cut)this.renderer.clippingPlanes=this.roomPlanes
      // Restore exact capped geometry at the end of the visual transition.
      this.sync(this.state,true)
    }
    return t<1
  }
  models = new Map<string, { group: T.Group; signature: string; ready?: Promise<unknown> }>()
  lastTick = 0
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
    this.renderer.toneMapping = T.NeutralToneMapping
    this.renderer.toneMappingExposure = 0.90
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap
    this.renderer.xr.enabled = true
    try {
      const pmrem = new T.PMREMGenerator(this.renderer)
      const envScene = createDaylightApartmentEnv()
      this.envRT = pmrem.fromScene(envScene, 0.035)
      pmrem.dispose()
      dispose(envScene)
      this.scene.environment = this.envRT.texture
      this.scene.environmentIntensity = 0.42
    } catch {
      // Fallback gracefully when headless context omits float/PMREM extensions.
    }
    this.sun.castShadow = true
    const gl = this.renderer.getContext()
    const dbg = gl?.getExtension?.('WEBGL_debug_renderer_info')
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : ''
    const software = /swiftshader|llvmpipe|software/i.test(gpu)
    this.software = software
    const shadowRes = software ? 1024 : Math.min(3072, this.renderer.capabilities.maxTextureSize || 2048)
    this.sun.shadow.mapSize.set(shadowRes, shadowRes)
    this.sun.shadow.radius = software ? 1 : 2.0
    Object.assign(this.sun.shadow.camera, {
      left: -8.2,
      right: 8.2,
      top: 8.2,
      bottom: -8.2,
      near: 1,
      far: 42,
    })
    this.sun.shadow.bias = -0.00025
    this.sun.shadow.normalBias = 0.014
    if (!software) {
      try {
        const rt = new T.WebGLRenderTarget(256, 256, {
          type: T.HalfFloatType,
          samples: 4,
        })
        const composer = new EffectComposer(this.renderer, rt)
        const renderPass = new RenderPass(this.scene, this.persp)
        renderPass.clearAlpha = 0
        const gtaoPass = new GTAOPass(this.scene, this.persp, 256, 256)
        gtaoPass.blendIntensity = 0.62
        gtaoPass.updateGtaoMaterial({
          radius: 0.36,
          distanceExponent: 1.4,
          thickness: 0.72,
          scale: 0.95,
          samples: 16,
          distanceFallOff: 1.0,
        })
        gtaoPass.updatePdMaterial({
          lumaPhi: 10,
          depthPhi: 2,
          normalPhi: 3,
          radius: 7,
          rings: 2,
          samples: 12,
        })
        // Exclude transparent glass & floor contact shadow decals from GTAO depth/normal buffer
        const gtaoInternal = gtaoPass as unknown as {
          _visibilityCache: T.Object3D[]
          _overrideVisibility: () => void
        }
        gtaoInternal._overrideVisibility = () => {
          const cache = gtaoInternal._visibilityCache
          this.scene.traverse((obj) => {
            if (!obj.visible) return
            const nonMesh = (obj as T.Points).isPoints || (obj as T.Line).isLine
            let transparentMesh = false
            if (obj instanceof T.Mesh) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
              transparentMesh = mats.some(
                (m) => m && (m.transparent && (!m.depthWrite || m.opacity < 0.85)),
              )
            }
            if (nonMesh || transparentMesh) {
              obj.visible = false
              cache.push(obj)
            }
          })
        }
        const outputPass = new OutputPass()
        composer.addPass(renderPass)
        composer.addPass(gtaoPass)
        composer.addPass(outputPass)
        this.composer = composer
        this.renderPass = renderPass
        this.gtaoPass = gtaoPass
      } catch {
        this.composer = null
      }
    }
    this.scene.add(this.hemi, this.sun, this.sun.target, this.residentsSim.group)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
  }
  resize() {
    this.width = this.host.clientWidth
    this.height = this.host.clientHeight
    if (!this.width || !this.height) return
    this.renderer.setSize(this.width, this.height, false)
    if (this.composer && this.gtaoPass) {
      const pr = this.renderer.getPixelRatio()
      this.composer.setPixelRatio(pr)
      this.composer.setSize(this.width, this.height)
      this.gtaoPass.setSize(Math.max(1, Math.round(this.width * pr)), Math.max(1, Math.round(this.height * pr)))
    }
    this.overlay.width = this.width * 2
    this.overlay.height = this.height * 2
    this.request()
  }
  reset(room?: string) {
    this.roomMotion=undefined
    const { house: h } = this.state
    const r = h.rooms.find((r) => r.id === (this.state.focus || room))
    this.elevationZ = h.config.height/2
    this.target = r ? { x: r.x, y: r.y } : { x: h.w / 2, y: h.d / 2 }
    this.scale = r ? Math.min(3.8, h.w / (Math.max(r.w, r.d) * 1.25)) : 1
    if(this.state.focus)this.scale=1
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
            walkableCamera(pt, h)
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
  sync(next: ViewState, rebuildCut = false) {
    const prev = this.state
    this.state = next
    const { house: h, layout: l, mode } = next
    if (
      !prev ||
      prev.mode !== mode ||
      prev.focus !== next.focus || prev.face !== next.face ||
      prev.house.config !== h.config ||
      prev.house.widths !== h.widths ||
      prev.house.mirrored !== h.mirrored ||
      (next.guide && prev.guide !== next.guide) ||
      prev.dimensionGroup !== next.dimensionGroup
    )
      this.reset()
    if (this.original && (prev.beforeFinish !== next.beforeFinish || prev.mode !== mode ||
      prev.house !== h || prev.cut !== next.cut || prev.lid !== next.lid || rebuildCut)) {
      dispose(this.original.root)
      this.original = undefined
    }
    if (!next.beforeFinish) this.beforeRatio = 0
    const room=h.rooms.find(r=>r.id===next.focus)
    this.roomPlanes=[]
    if(room){
      const {x0,x1,y0,y1}=frame(room,next.face)
      this.roomPlanes=[new T.Plane(new T.Vector3(1,0,0),-x0/1000),new T.Plane(new T.Vector3(-1,0,0),x1/1000),
        new T.Plane(new T.Vector3(0,0,1),-y0/1000),new T.Plane(new T.Vector3(0,0,-1),y1/1000)]
    }
    const cutActive=mode==='3D'&&!next.lid&&next.face===undefined
    const desired=next.cut||h.config.height+100
    if(cutActive&&prev?.mode==='3D'&&!prev.lid&&prev.house.config===h.config&&prev.cut!==next.cut&&!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const from=this.cutMotion?this.visibleCut:(prev.cut||h.config.height+100)
      this.cutMotion={from,to:desired,start:performance.now()}
      this.visibleCut=from
    } else if(!cutActive||!this.cutMotion||prev?.cut!==next.cut) {
      this.cutMotion=undefined
      this.visibleCut=desired
    }
    this.renderer.clippingPlanes=cutActive&&(next.cut>0||this.cutMotion)
      ?[...this.roomPlanes,new T.Plane(new T.Vector3(0,-1,0),(this.visibleCut+2)/1000)]:this.roomPlanes
    if (
      !prev ||
      prev.mode !== mode ||
      prev.house !== h ||
      !!prev.layout.style.lighting !== !!l.style.lighting ||
      prev.layout.style.wall !== l.style.wall ||
      prev.layout.style.oak !== l.style.oak ||
      prev.layout.style.ceiling !== l.style.ceiling ||
      prev.layout.style.overrides !== l.style.overrides ||
      prev.layout.style.wallFinish !== l.style.wallFinish ||
      prev.layout.style.wallImage !== l.style.wallImage ||
      prev.layout.style.surfaces !== l.style.surfaces ||
      prev.layout.style.bath !== l.style.bath ||
      prev.layout.style.photoreal !== l.style.photoreal ||
      prev.cut !== next.cut ||
      prev.lid !== next.lid || rebuildCut
    ) {
      const maxCut=this.cutMotion?Math.max(this.cutMotion.from,this.cutMotion.to):next.cut
      const geometryCut=maxCut>=h.config.height?0:maxCut
      dispose(this.house)
      this.house = shell(h, l.style, mode, geometryCut, next.lid, () => this.request(), this.software)
      this.scene.add(this.house)
      dispose(this.bathGroup)
      this.bathGroup = createBathDetails(h, l.style, mode, geometryCut, next.lid, () => this.request())
      this.scene.add(this.bathGroup)
      dispose(this.interiorLightsGroup)
      this.interiorLightsGroup = createInteriorLights(h, l.style, mode, this.software)
      this.scene.add(this.interiorLightsGroup)
      dispose(this.bayCoverGroup)
      this.bayCoverGroup = createBayCover(h.bayCover, mode)
      applyCover(this.bayCoverGroup, this.bayCoverState.current)
      this.scene.add(this.bayCoverGroup)
      dispose(this.doorsGroup)
      const builtDoors = createDoors(h, l.style, mode, geometryCut, next.lid)
      this.doorsGroup = builtDoors.group
      this.doorRigs = builtDoors.rigs
      for (const [id, rig] of this.doorRigs) {
        if (!this.doorStates.has(id)) this.doorStates.set(id, { current: 1, target: 1 })
        applyDoor(rig, this.doorStates.get(id)!.current)
      }
      this.scene.add(this.doorsGroup)
    }
    this.applyLighting()
    for (const [id, m] of this.models)
      if (!l.items.some((f) => f.id === id)) {
        dispose(m.group)
        this.models.delete(id)
        this.fridgeStates.delete(id)
      }
    this.syncSpeakerAudio()
    for (const f of l.items) {
      const sig = JSON.stringify([f.kind, f.w, f.d, f.h, f.color, f.material]) + (f.model ?? '')
      const maxRad = hasWasherDoors(f.kind) ? rad(calcDrumDoorMaxAngle(f, h, l.items)) : undefined
      let m = this.models.get(f.id)
      if (!m || m.signature !== sig) {
        if (m) dispose(m.group)
        const g = furniture(f)
        const fs = this.fridgeStates.get(f.id)
        if (fs && maxRad !== undefined) fs.maxRad = maxRad
        applyFridgeDoors(g, fs?.current ?? 0, maxRad)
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
        else if (!this.software && l.style.photoreal !== false && canLoadCatalogGlb(f))
          m.ready = loadCatalogGlb(f)
            .then((glbRoot) => {
              if (this.models.get(f.id)?.group !== g) {
                dispose(glbRoot)
                return
              }
              for (const child of [...g.children]) dispose(child)
              for (const child of [...glbRoot.children]) g.add(child)
              this.request()
            })
            .catch(() => {
              // Keep high-craft procedural PBR model if GLB unavailable
            })
      } else if (maxRad !== undefined) {
        const fs = this.fridgeStates.get(f.id)
        if (fs) {
          fs.maxRad = maxRad
          applyFridgeDoors(m.group, fs.current, maxRad)
        }
      }
      if (hasLampLight(f.kind) && (prev?.layout.style.lighting !== l.style.lighting || !prev || prev.layout.id !== l.id || !this.fridgeStates.has(f.id))) {
        const level = (l.style.lighting?.lamp ?? 0)/100
        if (l.style.lighting || prev?.layout.style.lighting) {
          this.fridgeStates.set(f.id,{current:level,target:level})
          applyFridgeDoors(m.group,level)
        }
      }
      m.group.visible = !next.hidden?.includes(f.id)
      m.group.scale.x = Math.abs(m.group.scale.x) * (f.flipped ? -1 : 1)
      m.group.position.set(
        f.x / 1000,
        isRug(f.kind) ? 0.002 : 0.015 + itemZ(f) / 1000,
        f.y / 1000,
      )
      m.group.rotation.y = -rad(f.a)
    }
    if (!prev || prev.house !== h || prev.layout.items !== l.items) this.residentsSim.syncEnvironment(h, l.items)
    this.residentsSim.setActive(next.residents ?? { woman: false, man: false })
    if (mode === 'walk' && !walkableCamera(this.eye, h)) {
      if (!this.reset()) for (const r of h.rooms) if (this.reset(r.id)) break
    }
    if (this.width && this.height) {
      this.orient()
      this.positionElevate()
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
        room=h.rooms.find(r=>r.id===this.state.focus),
        face=this.state.face,
        az = face!==undefined ? -face*Math.PI/2 : plan ? 0 : this.az,
        el = face!==undefined ? 0 : plan ? Math.PI / 2 - 0.00001 : this.el
      this.camera = c
      const edge = Math.min(100, this.width * 0.14)
      const span = room ? face!==undefined ? (face%2?room.d:room.w) : plan?room.w:Math.hypot(room.w,room.d) : 0
      const rise = room ? face!==undefined ? h.config.height : plan?room.d:span*Math.sin(el)+(this.state.cut||h.config.height)*Math.cos(el) : 0
      const size = room ? Math.max(span/0.78, rise*ratio/0.58)/1000/this.scale :
        Math.max(
          ((h.w / 1000 + (plan ? 1.6 : 2.65)) * this.width) / (this.width - edge * 1.65),
          ((h.d / 1000 + (plan ? 1.48 : 3.35)) * ratio * this.height) /
            Math.max(this.height - (plan ? 165 : 118), 140),
        ) / this.scale
      c.left = -size / 2
      c.right = size / 2
      c.top = size / (2 * ratio)
      c.bottom = -c.top
      const mid = cameraPoint(this.target, face!==undefined ? this.elevationZ : plan ? 0 : room ? (this.state.cut||h.config.height)/2 : 540)
      const viewDir = new T.Vector3(
        Math.cos(el) * Math.sin(az),
        Math.sin(el),
        Math.cos(el) * Math.cos(az),
      )
      if (!plan && face === undefined) {
        const p = this.persp
        this.camera = p
        p.aspect = ratio
        const halfH = size / (2 * ratio)
        const dist = Math.max(1.4, halfH / Math.tan(rad(p.fov / 2)))
        p.near = Math.max(0.2, dist - 14)
        p.far = dist + 20
        p.position.copy(mid).addScaledVector(viewDir, dist)
        p.lookAt(mid)
        p.updateProjectionMatrix()
      } else {
        this.camera = c
        c.position.copy(mid).addScaledVector(viewDir, 24)
        c.lookAt(mid)
        c.updateProjectionMatrix()
      }
    }
    const zoom = (mode==='walk'?this.walk.zoom:this.scale).toFixed(4)
    if (this.host.dataset.zoom !== zoom) this.host.dataset.zoom = zoom
    this.camera.updateMatrixWorld()
  }
  move(dx: number, dy: number, pan: boolean) {
    this.roomMotion=undefined
    if (this.state.mode === 'walk') {
      this.yaw += dx * 0.005
      this.pitch = clamp(this.pitch - dy * 0.005, -1.35, 1.35)
    } else if (this.state.face!==undefined) {
      const n=axes[this.state.face], k=this.mmPerPixel()
      this.target={x:this.target.x+dx*k*n.y,y:this.target.y-dx*k*n.x}
      this.elevationZ+=dy*k
    } else if (pan) {
      const k = ((this.ortho.right - this.ortho.left) * 1000) / this.width
      const az = this.state.mode === '2D' ? 0 : this.az
      const el = this.state.mode === '2D' ? Math.PI / 2 : this.el
      this.target = offset(this.target, (-az * 180) / Math.PI, -dx * k, (-dy * k) / Math.sin(el))
    } else if (this.state.mode === '3D') {
      this.az -= dx * 0.006
      this.el = clamp(this.el + dy * 0.005, 0.2, 1.55)
    }
    this.request()
  }
  pinch(mult:number, x:number, y:number, nextX:number, nextY:number) {
    if (this.state.mode === 'walk') return this.zoom(mult)
    const bounds = this.host.getBoundingClientRect()
    const old = this.scale
    this.orient()
    this.zoom(mult)
    // Keep the point under the two fingers stationary even at the zoom limits.
    const ratio = old / this.scale
    this.move((nextX-bounds.left-bounds.width/2)*ratio-(x-bounds.left-bounds.width/2),
              (nextY-bounds.top-bounds.height/2)*ratio-(y-bounds.top-bounds.height/2), true)
  }
  zoom(mult: number) {
    this.roomMotion=undefined
    if (this.state.mode === 'walk') this.walk.zoom = clamp(this.walk.zoom * mult, 0.6, 3)
    else this.scale = clamp(this.scale * mult, 0.48, 7)
    this.request()
  }
  reveal(item: Item) {
    if (!this.state || this.state.mode === 'walk' || !this.width || !this.height) return
    this.roomMotion = undefined
    const baseZ = isRug(item.kind) ? 0 : itemZ(item)
    const samplePts = [
      ...corners(item).map((p) => this.project(p, baseZ)),
      ...corners(item).map((p) => this.project(p, baseZ + item.h)),
    ]
    const padL = 72,
      padT = 86,
      padB = 82,
      padR = Math.min(340, this.width * 0.28)
    const minX = Math.min(...samplePts.map((p) => p.x)),
      maxX = Math.max(...samplePts.map((p) => p.x))
    const minY = Math.min(...samplePts.map((p) => p.y)),
      maxY = Math.max(...samplePts.map((p) => p.y))
    if (
      minX >= padL &&
      maxX <= this.width - padR &&
      minY >= padT &&
      maxY <= this.height - padB
    )
      return
    const allPts = [
      { x: 0, y: 0 },
      { x: this.state.house.w, y: 0 },
      { x: this.state.house.w, y: this.state.house.d },
      { x: 0, y: this.state.house.d },
      ...corners(item),
    ]
    const cx = (Math.min(...allPts.map((p) => p.x)) + Math.max(...allPts.map((p) => p.x))) / 2
    const cy = (Math.min(...allPts.map((p) => p.y)) + Math.max(...allPts.map((p) => p.y))) / 2
    this.target = { x: cx, y: cy }
    const availW = Math.max(200, this.width - padL - padR)
    const availH = Math.max(200, this.height - padT - padB)
    for (let step = 0; step < 8; step++) {
      this.orient()
      const cur = [
        ...corners(item).map((p) => this.project(p, baseZ)),
        ...corners(item).map((p) => this.project(p, baseZ + item.h)),
      ]
      const w = Math.max(...cur.map((p) => p.x)) - Math.min(...cur.map((p) => p.x))
      const h = Math.max(...cur.map((p) => p.y)) - Math.min(...cur.map((p) => p.y))
      const out =
        Math.min(...cur.map((p) => p.x)) < 24 ||
        Math.max(...cur.map((p) => p.x)) > this.width - 24 ||
        Math.min(...cur.map((p) => p.y)) < 24 ||
        Math.max(...cur.map((p) => p.y)) > this.height - 24
      if (!out && w <= availW && h <= availH) break
      const nextScale = Math.max(0.48, this.scale * 0.85)
      if (nextScale === this.scale) break
      this.scale = nextScale
    }
    this.orient()
    this.request()
  }
  private beforeRatio = 0
  private original?: {root:T.Group; lights:T.Group; doors:ReturnType<typeof createDoors>}
  compareFinishes(ratio:number) {
    this.beforeRatio = clamp(ratio,0,1)
    this.request()
  }

  // Both passes use the same camera, animated furniture, shadows and room clipping.
  // Only the finish-dependent geometry is cached separately for the original.
  private drawFinishes() {
    const {beforeFinish,house,mode,cut,lid,layout}=this.state
    const width = Math.round(this.width*this.beforeRatio)
    const renderer = this.renderer
    if (!beforeFinish || !width || renderer.xr.isPresenting) {
      const useAO =
        !!this.composer &&
        !!this.renderPass &&
        !!this.gtaoPass &&
        mode !== '2D' &&
        layout.style.photoreal !== false &&
        !renderer.xr.isPresenting &&
        (this.camera as T.PerspectiveCamera).isPerspectiveCamera
      if (useAO && this.composer && this.renderPass && this.gtaoPass) {
        this.renderPass.camera = this.camera
        this.gtaoPass.camera = this.camera
        this.composer.render()
      } else {
        renderer.render(this.scene,this.camera)
      }
      return
    }
    if (!this.original) {
      const root = new T.Group()
      const style=beforeFinish.style
      const doors=createDoors(house,style,mode,cut,lid)
      const lights=createInteriorLights(house,style,mode,this.software)
      root.add(shell(house,style,mode,cut,lid,()=>this.request(),this.software),
        createBathDetails(house,style,mode,cut,lid,()=>this.request()),lights,doors.group)
      root.visible=false
      this.scene.add(root)
      this.original={root,lights,doors}
    }
    const {root,lights,doors}=this.original
    const changed=[this.house,this.bathGroup,this.doorsGroup,this.interiorLightsGroup]
    const previousScissor=renderer.getScissor(new T.Vector4())
    const wasScissored=renderer.getScissorTest()
    try {
      renderer.setScissorTest(true)
      if(width<this.width){
        renderer.setScissor(width,0,this.width-width,this.height)
        renderer.render(this.scene,this.camera)
      }
      for(const [id,rig] of doors.rigs)applyDoor(rig,this.doorStates.get(id)?.current??1)
      for(const g of changed)g.visible=false
      root.visible=true
      this.applyLighting(beforeFinish,lights)
      renderer.setScissor(0,0,width,this.height)
      renderer.render(this.scene,this.camera)
    } finally {
      renderer.setScissor(previousScissor)
      renderer.setScissorTest(wasScissored)
      root.visible=false
      for(const g of changed)g.visible=true
      this.applyLighting()
    }
  }
  applyLighting(layout?:Layout,lights=this.interiorLightsGroup) {
    if (!this.state) return
    const { house: h, mode } = this.state
    const l=layout??this.state.layout
    const st = l.style
    const theta = rad(st.sun)
    let lampLevel = 0
    for (const f of l.items) {
      if (!hasLampLight(f.kind)) continue
      const fs = this.fridgeStates.get(f.id)
      if (fs && fs.current > lampLevel) lampLevel = fs.current
    }
    lampLevel = clamp(lampLevel, 0, 1)
    this.sun.target.position.set(h.w / 2000, 0, h.d / 2000)
    this.sun.position
      .copy(this.sun.target.position)
      .add(new T.Vector3(7 * Math.sin(theta), 14, -7 * Math.cos(theta)))
    const preset = lightingProfile(st)
    if(preset && mode!=='2D'){
      const altitude=rad(preset.elevation)
      this.sun.position.copy(this.sun.target.position).add(new T.Vector3(
        Math.sin(theta)*Math.cos(altitude), Math.sin(altitude), -Math.cos(theta)*Math.cos(altitude)
      ).multiplyScalar(16))
      this.sun.color.set(preset.tint)
      this.sun.intensity=1.42*st.light*preset.beam
      this.hemi.color.set(preset.tint).lerp(new T.Color(preset.bulb),preset.ceiling*0.55)
      this.hemi.intensity=(mode==='walk'?1.38:1.02)*st.light*(preset.sky+0.32*preset.ceiling)
      this.scene.environmentIntensity=st.photoreal===false?0:0.42*preset.sky
      for(const child of lights.children){
        if(child instanceof T.PointLight){
          child.color.set(preset.bulb)
          child.intensity=child.userData.baseIntensity*st.light*preset.ceiling*3
        }
      }
      this.scene.background=new T.Color(preset.outside)
      return
    }
    const sunCol = new T.Color(0xffffff).lerp(new T.Color(0xffbe78), st.warm)
    if (lampLevel > 0) sunCol.lerp(new T.Color(0x47546b), lampLevel * 0.78)
    this.sun.color.copy(sunCol)
    this.hemi.color.copy(sunCol)
    this.hemi.intensity = (mode === 'walk' ? 1.38 : 1.02) * st.light * (1 - 0.78 * lampLevel)
    this.sun.intensity = 1.46 * st.light * (1 - 0.86 * lampLevel)
    this.scene.environmentIntensity = st.photoreal === false ? 0 : 0.42 * (1 - 0.72 * lampLevel)
    const warmLightCol = new T.Color('#fff4e4').lerp(new T.Color('#ffd399'), st.warm)
    for (const child of lights.children) {
      if (child instanceof T.PointLight) {
        const base = (child.userData.baseIntensity as number | undefined) ?? 1.1
        child.color.copy(warmLightCol)
        child.intensity = base * st.light * (1 - 0.8 * lampLevel)
      }
    }
    this.scene.background =
      mode === 'walk'
        ? new T.Color(0xe5eff9).lerp(new T.Color(0x181f2c), lampLevel)
        : lampLevel > 0.01
          ? new T.Color(0xf2f4f7).lerp(new T.Color(0x141b26), lampLevel * 0.82)
          : null
  }
  async enterVR(): Promise<{ ok: boolean; reason?: string }> {
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr
    if (!xr) return { ok: false, reason: '이 브라우저는 WebXR VR을 지원하지 않아요. 360° VR 이미지 저장을 사용해 보세요.' }
    try {
      const supported = await xr.isSessionSupported('immersive-vr')
      if (!supported)
        return { ok: false, reason: '연결된 VR 헤드셋을 찾지 못했어요. Quest / Vision Pro 브라우저에서 열어주세요.' }
      const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] })
      await this.renderer.xr.setSession(session)
      const xrOrigin = cameraPoint(this.eye, 0)
      this.renderer.xr.getCamera().position.set(xrOrigin.x, 0, xrOrigin.z)
      this.renderer.setAnimationLoop(() => {
        this.residentsSim.update(16)
        this.renderer.render(this.scene, this.walk)
      })
      session.addEventListener('end', () => {
        this.renderer.setAnimationLoop(null)
        this.request()
      })
      return { ok: true }
    } catch (e) {
      return { ok: false, reason: (e as Error).message || 'VR 세션을 시작할 수 없어요.' }
    }
  }
  panorama360(eyeHeight = 1550, width?: number): string {
    if (!this.state) return ''
    const gl = this.renderer.getContext()
    const isSoft = /swiftshader|llvmpipe/i.test(String(gl.getParameter(gl.RENDERER) ?? ''))
    const cubeSize = isSoft ? 512 : 1024
    const w = width ?? (isSoft ? 1536 : 4096)
    const h = Math.round(w / 2)
    const cubeRT = new T.WebGLCubeRenderTarget(cubeSize, {
      type: isSoft ? T.UnsignedByteType : T.HalfFloatType,
      generateMipmaps: false,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    })
    const cubeCam = new T.CubeCamera(0.03, 60, cubeRT)
    cubeCam.position.copy(cameraPoint(this.eye, eyeHeight))
    const prevTarget = this.renderer.getRenderTarget()
    const prevClip = this.renderer.clippingPlanes
    this.renderer.clippingPlanes = []
    cubeCam.update(this.renderer, this.scene)
    const outRT = new T.WebGLRenderTarget(w, h)
    const quadScene = new T.Scene()
    const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const mat = new T.ShaderMaterial({
      uniforms: {
        tCube: { value: cubeRT.texture },
        exposure: { value: this.renderer.toneMappingExposure },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform samplerCube tCube;
        uniform float exposure;
        varying vec2 vUv;
        const float PI = 3.14159265359;
        vec3 pbrNeutral(vec3 color) {
          const float startCompression = 0.8 - 0.04;
          const float desaturation = 0.15;
          float x = min(color.r, min(color.g, color.b));
          float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
          color -= offset;
          float peak = max(color.r, max(color.g, color.b));
          if (peak < startCompression) return color;
          const float d = 1.0 - startCompression;
          float newPeak = 1.0 - d * d / (peak + d - startCompression);
          color *= newPeak / peak;
          float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
          return mix(color, vec3(newPeak), g);
        }
        vec3 toSrgb(vec3 c) {
          vec3 lo = c * 12.92;
          vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
          return mix(hi, lo, lessThanEqual(c, vec3(0.0031308)));
        }
        void main() {
          float lon = (vUv.x - 0.5) * 2.0 * PI;
          float lat = (vUv.y - 0.5) * PI;
          vec3 dir = vec3(cos(lat) * sin(lon), sin(lat), -cos(lat) * cos(lon));
          vec4 sampleCol = textureCube(tCube, dir);
          vec3 col = toSrgb(pbrNeutral(max(sampleCol.rgb * exposure, vec3(0.0))));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
    quadScene.add(quad)
    this.renderer.setRenderTarget(outRT)
    this.renderer.render(quadScene, quadCam)
    const pixels = new Uint8Array(w * h * 4)
    this.renderer.readRenderTargetPixels(outRT, 0, 0, w, h, pixels)
    this.renderer.setRenderTarget(prevTarget)
    this.renderer.clippingPlanes = prevClip
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    const img = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const srcRow = (h - 1 - y) * w * 4
      const dstRow = y * w * 4
      img.data.set(pixels.subarray(srcRow, srcRow + w * 4), dstRow)
    }
    ctx.putImageData(img, 0, 0)
    quad.geometry.dispose()
    mat.dispose()
    cubeRT.dispose()
    outRT.dispose()
    return canvas.toDataURL('image/jpeg', 0.95)
  }
  step(x: number, y: number) {
    const h = this.state.house
    const delta = offset({ x: 0, y: 0 }, (this.yaw * 180) / Math.PI, x * 30, y * 30)
    for (let i = 0; i < 6; i++) {
      const full = { x: this.eye.x + delta.x, y: this.eye.y + delta.y }
      if (walkableCamera(full, h)) this.eye = full
      else {
        const slideX = { x: this.eye.x + delta.x, y: this.eye.y }
        const slideY = { x: this.eye.x, y: this.eye.y + delta.y }
        if (walkableCamera(slideX, h)) this.eye = slideX
        else if (walkableCamera(slideY, h)) this.eye = slideY
      }
    }
    this.request()
  }
  screenRight(): Point {
    if(this.state.face!==undefined){const n=axes[this.state.face];return {x:-n.y,y:n.x}}
    const az = this.state?.mode === '2D' ? 0 : this.az
    const v = offset({ x: 0, y: 0 }, (-az * 180) / Math.PI, 1, 0)
    return Math.abs(v.x) >= Math.abs(v.y) ? { x: Math.sign(v.x) || 1, y: 0 } : { x: 0, y: Math.sign(v.y) || 1 }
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
  mmPerPixel(){ return (this.ortho.right-this.ortho.left)*1000/this.width }
  ground(x: number, y: number) {
    if(this.state.face!==undefined){
      const n=axes[this.state.face]
      const ray=this.ray(x,y).ray
      const r=this.state.house.rooms.find(r=>r.id===this.state.focus)!
      return {x:n.x?r.x+n.x*r.w/2:ray.origin.x*1000,y:n.y?r.y+n.y*r.d/2:ray.origin.z*1000}
    }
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
    return this.ray(x, y).intersectObjects([...this.house.children, ...this.doorsGroup.children]).find(this.shown)?.object
      .userData.part as Part | undefined
  }
  pickInteractive(x: number, y: number): { kind: 'bayCover' } | { kind: 'door'; id: string } | null {
    const ray = this.ray(x, y)
    const hits = ray.intersectObjects([...this.bayCoverGroup.children, ...this.doorsGroup.children], true)
    const nearestInteractive = hits.find(this.shown)
    if (nearestInteractive) {
      let bestFurn = Infinity
      for (const { group } of this.models.values()) {
        if (!group.visible) continue
        const fh = ray
          .intersectObject(group)
          .find((o) => this.shown(o) && !(o.object instanceof T.Mesh && o.object.geometry.type === 'PlaneGeometry'))
        if (fh && fh.distance < bestFurn) bestFurn = fh.distance
      }
      if (nearestInteractive.distance <= bestFurn + 0.005) {
        const obj = nearestInteractive.object
        if (obj.userData.bayCover) return { kind: 'bayCover' }
        const doorId = obj.userData.doorId as string | undefined
        if (doorId) return { kind: 'door', id: doorId }
      }
    }
    if (this.state.mode === '2D') {
      const foot = this.ground(x, y)
      if (!this.roomPlanes.every(p=>p.distanceToPoint(cameraPoint(foot))>=0))return null
      for (const d of this.state.house.doors) {
        const angle = this.doorAngle(d.id, d)
        const mid = offset(d, angle, d.r / 2, 0)
        if (inside(foot, rect(mid.x, mid.y, d.r + 60, 140, angle))) return { kind: 'door', id: d.id }
      }
      const c = this.state.house.bayCover
      if (inside(foot, rect(c.x, c.y, 120, c.width, 0)) && !this.pick(x, y)) return { kind: 'bayCover' }
    }
    return null
  }
  pickBuiltIn(x: number, y: number) {
    const hit = this.part(x, y)
    if (hit?.owner) return hit.owner
    if (this.state.face===undefined && (!hit || hit.role === 'floor')) {
      const foot = this.ground(x, y)
      if(!this.roomPlanes.every(p=>p.distanceToPoint(cameraPoint(foot))>=0))return ''
      const match = this.state.house.builtIns.find((b) => !b.hidden && inside(foot, b))
      if (match) return match.id
    }
    return ''
  }
  pick(x: number, y: number) {
    const ray = this.ray(x, y)
    let best = Infinity,
      id = ''
    for (const [key, { group }] of this.models) {
      if (!group.visible) continue
      const hit = ray
        .intersectObject(group)
        .find((o) => this.shown(o) && !(o.object instanceof T.Mesh && o.object.geometry.type === 'PlaneGeometry'))
      if (hit && hit.distance < best) {
        best = hit.distance
        id = key
      }
    }
    if (!id && this.state.face===undefined) {
      const foot = this.ground(x, y)
      const match = this.state.layout.items.filter((f) => !this.state.hidden?.includes(f.id) && inside(foot, f)).sort((a, b) => b.h - a.h)[0]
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
  isBayCoverOpen() {
    return this.bayCoverState.target > 0.5
  }
  setBayCoverOpen(open: boolean) {
    this.bayCoverState.target = open ? 1 : 0
    this.lastTick = performance.now()
    this.request()
    return open
  }
  toggleBayCover() {
    return this.setBayCoverOpen(!(this.bayCoverState.target > 0.5))
  }
  isDoorOpen(id: string) {
    return (this.doorStates.get(id)?.target ?? 1) > 0.5
  }
  doorAngle(id: string, swing?: Swing) {
    const s = swing ?? this.state.house.doors.find((d) => d.id === id)
    if (!s) return 0
    const t = this.doorStates.get(id)?.current ?? 1
    const eased = t * t * (3 - 2 * t)
    return s.start + (s.end - s.start) * eased
  }
  private doorCollisionItems(id: string) {
    if (!this.state) return []
    const s = this.state.house.doors.find((d) => d.id === id)
    if (!s) return []
    const angle = this.doorAngle(id, s)
    const p = offset(s, angle, s.r / 2, 0)
    const leaf = rect(p.x, p.y, s.r - 12, 38, angle)
    return this.state.layout.items
      .filter((f) => !isRug(f.kind) && (sweep(f, s) || intersects(leaf, f)))
  }
  doorCollisions(id:string) {
    return this.doorCollisionItems(id).map(f=>f.name)
  }
  toggleDoor(id: string) {
    this.activeDoor = id
    const prev = this.doorStates.get(id) ?? { current: 1, target: 1 }
    const next = prev.target > 0.5 ? 0 : 1
    this.doorStates.set(id, { current: prev.current, target: next })
    this.lastTick = performance.now()
    this.request()
    return {
      name: (doorNames[id] ?? id) + ' 문',
      open: next > 0.5,
      collisions: this.doorCollisions(id),
    }
  }
  isFridgeOpen(id: string) {
    return (this.fridgeStates.get(id)?.target ?? 0) > 0.5
  }
  setFridgeOpen(id: string, open: boolean) {
    const prev = this.fridgeStates.get(id) ?? { current: 0, target: 0 }
    const next = open ? 1 : 0
    const item = this.state?.layout.items.find((f) => f.id === id)
    const deg =
      item && hasWasherDoors(item.kind) ? calcDrumDoorMaxAngle(item, this.state.house, this.state.layout.items) : undefined
    const maxRad = deg !== undefined ? rad(deg) : prev.maxRad
    this.fridgeStates.set(id, { current: prev.current, target: next, maxRad })
    this.syncSpeakerAudio()
    this.lastTick = performance.now()
    this.request()
    return { open, deg }
  }
  syncSpeakerAudio() {
    if (typeof Audio === 'undefined' || !this.state) return
    const playing = this.state.layout.items.some(
      (f) => hasSpeakerAudio(f.kind) && (this.fridgeStates.get(f.id)?.target ?? 0) > 0.5,
    )
    if (playing) {
      if (!this.speakerAudio) {
        this.speakerAudio = new Audio('./audio/I-found-love.mp4')
        this.speakerAudio.loop = true
      }
      void this.speakerAudio.play().catch(() => {})
    } else if (this.speakerAudio) {
      this.speakerAudio.pause()
      this.speakerAudio.currentTime = 0
    }
  }
  toggleFridge(id: string) {
    return this.setFridgeOpen(id, !this.isFridgeOpen(id))
  }
  render() {
    if (!this.state || !this.width || !this.height) return
    const now = performance.now()
    const dt = this.lastTick ? Math.min(64, now - this.lastTick) : 16
    this.lastTick = now
    let animating = this.updateCut(now)
    if(this.roomMotion) {
      const m=this.roomMotion,t=Math.min(1,(now-m.start)/340),e=t*t*(3-2*t)
      this.target={x:m.from.x+(m.to.x-m.from.x)*e,y:m.from.y+(m.to.y-m.from.y)*e}
      this.scale=m.fromScale+(m.toScale-m.fromScale)*e
      if(t>=1)this.roomMotion=undefined
      else animating=true
    }
    if (this.bayCoverState.current !== this.bayCoverState.target) {
      const step = dt / 420
      this.bayCoverState.current =
        this.bayCoverState.current < this.bayCoverState.target
          ? Math.min(this.bayCoverState.target, this.bayCoverState.current + step)
          : Math.max(this.bayCoverState.target, this.bayCoverState.current - step)
      applyCover(this.bayCoverGroup, this.bayCoverState.current)
      if (this.bayCoverState.current !== this.bayCoverState.target) animating = true
    }
    for (const [id, rig] of this.doorRigs) {
      const d = this.doorStates.get(id)
      if (d && d.current !== d.target) {
        const step = dt / 380
        d.current =
          d.current < d.target ? Math.min(d.target, d.current + step) : Math.max(d.target, d.current - step)
        applyDoor(rig, d.current)
        if (d.current !== d.target) animating = true
      }
      const hit = this.doorCollisions(id).length > 0
      rig.leafMat.color.set(hit ? '#d74134' : rig.baseColor)
    }
    for (const [id, fs] of this.fridgeStates) {
      const m = this.models.get(id)
      const item = this.state.layout.items.find((f) => f.id === id)
      if (fs.current !== fs.target) {
        const step = dt / 420
        fs.current =
          fs.current < fs.target ? Math.min(fs.target, fs.current + step) : Math.max(fs.target, fs.current - step)
        if (m) applyFridgeDoors(m.group, fs.current, fs.maxRad)
        if (fs.current !== fs.target) animating = true
      }
      if (m && item && hasSpeakerAudio(item.kind) && fs.current > 0.01) {
        animateSpeakerWaves(m.group, now, fs.current)
        if (fs.target > 0.5) animating = true
      }
    }
    this.applyLighting()
    if (this.residentsSim.update(dt)) animating = true
    this.orient()
    this.drawFinishes()
    this.annotate()
    this.positionElevate()
    this.emitPose()
    if (animating) this.request()
  }
  positionElevate() {
    const el = this.host.parentElement?.querySelector<HTMLElement>('.elevate')
    if (!el || !this.state || !this.width || !this.height) return
    const { mode, layout, selected, cut, lid } = this.state
    const f = layout.items.find((item) => item.id === selected)
    if (!f || mode === 'walk') return
    const topZ = itemZ(f) + f.h
    const shownZ = mode === '3D' && cut > 0 && !lid ? Math.min(topZ, cut) : topZ
    const pt = this.project(f, mode === '2D' ? 5 : shownZ + 60)
    const half = Math.min(this.width / 2, el.offsetWidth / 2 + 8)
    const x = clamp(pt.x, half, this.width - half)
    const y = clamp(pt.y - 34, el.offsetHeight + 12, Math.max(el.offsetHeight + 12, this.height - 90))
    el.style.left = Math.round(x) + 'px'
    el.style.top = Math.round(y) + 'px'
    el.style.opacity = '1'
  }
  gapTags: { x:number; y:number; side:number; mm:number }[] = []
  annotate() {
    this.gapTags = []
    const ctx = this.overlay.getContext('2d')!,
      { mode, layout, selected, selectedBuiltIn, points, house, labels, cut, lid } = this.state
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, this.width, this.height)
    if (mode === 'walk') return
    if(this.state.face!==undefined){
      const f=layout.items.find(i=>i.id===selected)
      if(f){
        const xs=corners(f).map(p=>this.project(p).x)
        const y=this.project(f,itemZ(f)+f.h).y
        ctx.strokeStyle='#2365ef'
        ctx.lineWidth=1.5
        ctx.strokeRect(Math.min(...xs),y,Math.max(...xs)-Math.min(...xs),f.h/this.mmPerPixel())
      }
      return
    }
    const ink = '#324256',
      blue = '#2365ef',
      red = '#d74134'
    const tag = (p: Point, text: string, bg: string, color: string, size = 12, border = '', z = 5) => {
      const { x, y } = this.project(p, z)
      ctx.font = '600 ' + size + 'px -apple-system, "Noto Sans CJK KR", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const w = ctx.measureText(text).width + 16
      ctx.beginPath()
      ctx.roundRect(x - w / 2, y - 12, w, 24, 7)
      ctx.fillStyle = bg
      ctx.fill()
      if (border) {
        ctx.strokeStyle = border
        ctx.lineWidth = 1
        ctx.stroke()
      }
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
    for(const pt of this.state.dots??[]){
      const v=this.project(pt)
      ctx.beginPath()
      ctx.arc(v.x,v.y,3,0,Math.PI*2)
      ctx.fillStyle='#009367aa'
      ctx.fill()
    }
    for(const line of this.state.snapLines??[])dims(line.p,line.q,line.label,'#087f74')
    for (const item of layout.items) {
      if(item.id!==selected && this.state.selection?.includes(item.id) && !this.state.hidden?.includes(item.id)){
        const outline=corners(item)
        path([...outline,outline[0]],blue,blue+'24',true)
      }
    }
    const collisionItems=new Set<string>()
    for (const door of house.doors) {
      if(this.state.focus && !this.roomPlanes.every(p=>p.distanceToPoint(cameraPoint(door))>=-0.01))continue
      const hits=this.doorCollisionItems(door.id)
      const hit=hits.length>0
      if (mode === '2D' || selected || selectedBuiltIn || hit || this.activeDoor === door.id)
        arc(door, hit ? red : '#866c48')
      if(hit)for(const f of hits)collisionItems.add(f.id)
    }
    const stagedItems = layout.items.filter(
      (f) => !this.state.hidden?.includes(f.id) && isOutside(f, house),
    )
    if (stagedItems.length > 0 && !this.state.guide) {
      const allStagedCorners = stagedItems.flatMap((f) => corners(f))
      const pad = 180
      const sx0 = Math.min(...allStagedCorners.map((p) => p.x)) - pad
      const sx1 = Math.max(...allStagedCorners.map((p) => p.x)) + pad
      const sy0 = Math.min(...allStagedCorners.map((p) => p.y)) - pad
      const sy1 = Math.max(...allStagedCorners.map((p) => p.y)) + pad
      path(
        [
          { x: sx0, y: sy0 },
          { x: sx1, y: sy0 },
          { x: sx1, y: sy1 },
          { x: sx0, y: sy1 },
          { x: sx0, y: sy0 },
        ],
        '#64748b',
        '#e2e8f028',
        true,
      )
      tag({ x: (sx0 + sx1) / 2, y: sy0 - 110 }, '배치 대기 · 도면 밖', '#334155', '#fffffff0', 11, '#cbd5e1')
    }
    for(const f of layout.items.filter(f=>collisionItems.has(f.id) && !this.state.hidden?.includes(f.id))) {
      const outline=corners(f)
      path([...outline,outline[0]],red,red+'10',true)
    }
    if (mode === '2D' && this.state.dimensionGroup) {
      for (const d of house.dimensions.filter((d) => d.group === this.state.dimensionGroup))
        dims(d.p, d.q, d.mm.toLocaleString('ko-KR'), blue)
      return
    }
    if (mode === '2D' && !this.state.focus) {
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
        color = this.state.previewColor ?? (issues.length ? red : blue)
      const baseZ = itemZ(f)
      const polyAt = (pts: Point[], z: number, stroke: string, fill = '', dash = false) => {
        ctx.beginPath()
        ctx.setLineDash(dash ? [4, 4] : [])
        ctx.strokeStyle = stroke
        ctx.lineWidth = dash ? 1.2 : 1.7
        for (const [i, p] of pts.entries()) {
          const v = this.project(p, z)
          if (i) ctx.lineTo(v.x, v.y)
          else ctx.moveTo(v.x, v.y)
        }
        if (fill) {
          ctx.closePath()
          ctx.fillStyle = fill
          ctx.fill()
        } else {
          ctx.closePath()
        }
        ctx.stroke()
        ctx.setLineDash([])
      }
      if (f.side || f.front || f.back) path(corners(envelope(f)), blue, '#2664ff0e', true)
      if (isFridge(f.kind) && f.open) fridgeDoors(f).forEach((s) => arc(s, '#c27916'))
      else if (f.open) path(corners(opening(f)), '#c27916', '#c2791620', true)
      if (mode === '3D') {
        if (baseZ > 0) {
          polyAt(corners(f), 5, color + '70', '', true)
          const floorC = this.project(f, 5),
            baseC = this.project(f, baseZ)
          ctx.beginPath()
          ctx.setLineDash([4, 4])
          ctx.strokeStyle = color
          ctx.lineWidth = 1.4
          ctx.moveTo(floorC.x, floorC.y)
          ctx.lineTo(baseC.x, baseC.y)
          ctx.stroke()
          ctx.setLineDash([])
        }
        polyAt(corners(f), Math.max(5, baseZ), color, color + '13')
        const topH = cut > 0 && !lid ? Math.min(baseZ + f.h, cut) : baseZ + f.h
        polyAt(corners(f), topH, color, '', false)
      } else {
        path(corners(f), color, color + '13')
      }
      const tip = offset(f, f.a, 0, f.d / 2)
      polyAt(
        [offset(tip, f.a, -71, 45), offset(tip, f.a, 71, 45), offset(tip, f.a, 0, 155)],
        mode === '3D' ? Math.max(5, baseZ) : 5,
        color,
        color,
      )
      if (!issues.some((x) => x.includes('겹침')))
        gaps.forEach((g, i) => {
          if (!Number.isFinite(g) || g < 1) return
          const a = f.a + [180, 0, 270, 90][i],
            p = offset(f, a, (i < 2 ? f.w : f.d) / 2, 0)
          dims(p, offset(p, a, g, 0), String(g), color)
          this.gapTags.push({...this.project(offset(p,a,g/2,0)),side:i,mm:g})
        })
    }
    const builtIn = house.builtIns.find((item) => item.id === selectedBuiltIn)
    if (builtIn && !builtIn.hidden) {
      path(corners(builtIn), blue, blue + '18')
      if (mode === '3D') {
        const topH = cut > 0 && !lid ? Math.min(builtIn.h, cut) : builtIn.h
        const upper = corners(builtIn).map((p) => this.project(p, topH))
        ctx.beginPath()
        for (const v of upper) ctx.lineTo(v.x, v.y)
        ctx.closePath()
        ctx.strokeStyle = blue
        ctx.lineWidth = 1.4
        ctx.stroke()
      }
      if (builtIn.kind === 'fixture') {
        const tip = offset(builtIn, builtIn.a, 0, builtIn.d / 2)
        path(
          [offset(tip, builtIn.a, -60, 35), offset(tip, builtIn.a, 60, 35), offset(tip, builtIn.a, 0, 130)],
          blue,
          blue,
        )
      }
    }
    if (points.length === 2)
      dims(
        points[0],
        points[1],
        Math.round(distance(points[0], points[1])).toLocaleString() + ' mm',
        blue,
      )
    else if (points[0]) tag(points[0], '시작', blue, 'white')
    const guide = this.state.guide
    if (mode === '2D' && guide) {
      const color = guide.warning ? red : blue
      if (guide.path.length > 1) {
        path(guide.path, color, '', guide.warning)
        tag(guide.path[0], '현관', ink, 'white')
      }
      for (const item of guide.targets) {
        const points = corners(item)
        path([...points, points[0]], red, red + '36')
      }
      const end = guide.path.at(-1) ?? guide.targets[0]
      if (end) tag(end, guide.label, color, 'white')
      return
    }
    if (!this.state.focus && labels && !this.state.measuring && this.width > 520) {
      for (const r of house.rooms) {
        if (
          ['hall', 'niche', 'storage', 'pantry', 'utilityNorth', 'closet', 'dress', 'balcony'].includes(
            r.id,
          )
        )
          continue
        if (this.scale < 0.79 || (this.width < 850 && r.w < 2500)) continue
        const p = { x: r.x, y: r.y + (r.id === 'kitchen' ? 505 : 0) }
        tag(p, r.name, '#fffffff0', ink, 12, '#cfd8e4')
      }
    }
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
    this.poseListeners.clear()
    this.renderer.setAnimationLoop(null)
    this.speakerAudio?.pause()
    this.speakerAudio = null
    this.envRT?.dispose()
    this.envRT = null
    this.gtaoPass?.dispose()
    this.gtaoPass = null
    this.composer?.dispose()
    this.composer = null
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    dispose(this.scene)
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.overlay.remove()
  }
}
