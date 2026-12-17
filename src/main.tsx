import { fixtureKeys, fixtureTitles, fixtureOptions, fixtureName } from './fixture-options.ts'
import { SampleLibrary } from './SampleLibrary.tsx'
import { installSample, manualFinish, type Target } from './samples.ts'
import { FinishSheet } from './FinishSheet.tsx'
import { combinations, unify } from './finishes.ts'
import {PlanStudio} from './PlanStudio.tsx'
import {assetKey,axes,instantiate,type Asset} from './assets.ts'
import { PhotoTour } from './PhotoTour.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Armchair,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Camera,
  Check,
  ChevronDown,
  CloudCheck,
  Columns2,
  Copy,
  Download,
  Eye,
  FileJson,
  Focus,
  FlipHorizontal2,
  Footprints,
  Layers,
  Minus,
  MousePointer2,
  Palette,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Settings2,
  Sun,
  Trash2,
  Undo2,
  Upload,
  X,
  Map as Plan,
  TriangleAlert,
  Scan,
} from 'lucide-react'
import { build, distance, doorNames, type BuiltIn, type BuiltInEdit, type Point } from './architecture.ts'
import { inspect, snap, inside, supportHeight } from './checks.ts'
import {
  flipProject,
  reflectItem,
  catalog,
  initial,
  create,
  defaultBath,
  hasInteractiveModel,
  hasLampLight,
  hasLiftTop,
  hasSpeakerAudio,
  hasWardrobeDoors,
  itemZ,
  uid,
  parse,
  style,
  presets,
  blank,
  type BathPartition,
  type BathStyle,
  type HardwareFinish,
  type Kind,
  type Project,
  type Item,
  type Layout,
  type Style,
  type TilePattern,
  type TileSize,
  type WallpaperPattern,
} from './project.ts'
import { View, type ViewState } from './view.ts'
import type { Mode } from './geometry.ts'
import { Architecture, BuiltInDetail, Library, Detail, Swatch, TextField } from './panels.tsx'
import { load, persist } from './store.ts'
import './style.css'

const referenceHome = build()
const tools = [
  ['select', '선택', MousePointer2],
  ['lib', '가구', Armchair],
  ['meter', '측정', Ruler],
  ['style', '마감', Palette],
  ['light', '조명', Sun],
  ['space', '공간', Layers],
  ['config', '치수', Settings2],
] as const
const modes = [
  ['2D', '2D 평면', Plan],
  ['3D', '3D 공간', Box],
  ['walk', '1인칭', Footprints],
] as const
const titles = {
  select: '',
  lib: '가구 둘러보기',
  meter: '',
  style: '인테리어 마감',
  light: '조명',
  space: '공간 설정',
  config: '건축 치수',
  detail: '가구 편집',
  builtIn: '기존 요소 편집',
  files: '저장 및 백업',
  layouts: '시안 관리',
}
type Tool = keyof typeof titles
type Drag = {
  start: Point
  ground: Point
  prev: Point
  base: Project
  item?: Item
  builtIn?: BuiltIn
  pendingBuiltIn?: string
  pendingBayCover?: boolean
  pendingDoor?: string
  pendingFridge?: Item
  moved: boolean
  pan: boolean
}
const money = (l: Layout) => l.items.reduce((n, i) => n + i.price, 0).toLocaleString() + '원'
const download = (url: string, name: string) => {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
const targetField = (t: EventTarget | null) =>
  t instanceof HTMLElement && !!t.closest('input,select,textarea,[contenteditable]')
const readImageDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const max = 512
        const s = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.width * s))
        c.height = Math.max(1, Math.round(img.height * s))
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        resolve(c.toDataURL('image/jpeg', 0.88))
      }
      img.onerror = () => reject(new Error('이미지를 불러올 수 없어요.'))
      img.src = String(reader.result)
    }
    reader.onerror = () => reject(new Error('파일을 읽을 수 없어요.'))
    reader.readAsDataURL(file)
  })
const wallpaperLabels: [WallpaperPattern, string][] = [
  ['silk', '실크 회벽'],
  ['linen', '린넨'],
  ['paint', '무광 페인트'],
  ['temba', '템바보드'],
  ['wainscot', '웨인스코팅'],
  ['concrete', '마이크로 시멘트'],
]
const tileLabels: [TilePattern, string][] = [
  ['porcelain', '포세린'],
  ['marble', '비앙코 마블'],
  ['terrazzo', '테라조'],
  ['subway', '서브웨이'],
  ['mosaic', '모자이크'],
]
const tileSizeLabels: [TileSize, string][] = [
  ['300x300', '300×300'],
  ['300x600', '300×600'],
  ['600x600', '600×600'],
  ['600x1200', '600×1200'],
]
const hardwareLabels: [HardwareFinish, string][] = [
  ['chrome', '크롬'],
  ['nickel', '무광 니켈'],
  ['black', '매트 블랙'],
  ['gold', '브러시드 골드'],
]
const partitionLabels: [BathPartition, string][] = [
  ['glass', '유리 파티션'],
  ['brick', '조적 하프월'],
  ['none', '없음'],
]
function App({ start, problem }: { start: Project; problem: string }) {
  const [project, setProject] = useState(start),
    past = useRef<Project[]>([]),
    future = useRef<Project[]>([])
  const [tool, setTool] = useState<Tool>('select'),
    [selected, select] = useState(''),
    [selectedBuiltIn, selectBuiltIn] = useState(''),
    [mode, setMode] = useState<Mode>('3D')
  const [dimensionGroup, showDimensions] = useState('')
  const [points, mark] = useState<Point[]>([]),
    [snapSize, grid] = useState(10),
    [stick, magnet] = useState(true)
  const [labels, names] = useState(true),
    [cut, wall] = useState(0),
    [lid, ceiling] = useState(false)
  const [panKey, setPanKey] = useState(false),
    [isPanning, setIsPanning] = useState(false),
    [, bumpCover] = useState(0),
    [vrMode, setVrMode] = useState(false),
    [photos, setPhotos] = useState(false),
    [residents, setResidents] = useState({ woman: false, man: false })
  const pendingRoom = useRef('')
  const saveRevision = useRef(0)
  const savedProject = useRef<Project | null>(null)
  const [status, setStatus] = useState(problem ? '저장 중지' : '자동 저장'),
    [msg, notify] = useState(problem),
    timer = useRef(0)
  const [canSave, enable] = useState(!problem),
    [renderError, fail] = useState(false)
  const [comparison, compare] = useState<string[]>([]),
    [other, versus] = useState(0),
    [surface, paint] = useState('')
  const host = useRef<HTMLDivElement>(null),
    view = useRef<View | null>(null),
    drag = useRef<Drag | null>(null)
  const { layouts, active, config } = project,
    layout = layouts[active],
    { items, style: st } = layout
  const house = useMemo(
    () => build(config, project.doorWidths, project.mirrored, layout.builtIns),
    [config, project.doorWidths, project.mirrored, layout.builtIns],
  )
  const f = items.find((f) => f.id === selected)
  const activeBuiltIn = house.builtIns.find((b) => b.id === selectedBuiltIn)
  const panel = !!titles[tool]
  const issues = useMemo(
    () => items.filter((f) => inspect(f, items, house).issues.length > 0),
    [items, house],
  )
  const info: ViewState = {
    house,
    mode,
    layout,
    cut,
    lid,
    labels,
    selected,
    selectedBuiltIn,
    points,
    measuring: tool === 'meter',
    dimensionGroup: tool === 'config' ? dimensionGroup : '',
    residents,
  }
  const toast = (s: string) => {
    notify(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 3200)
  }
  function remember(base: Project) {
    past.current = [...past.current.slice(-49), base]
    future.current = []
  }
  function commit(next: Project) {
    if (project === next) return
    remember(project)
    setProject(next)
  }
  function revise(l: Partial<Layout>, base = project) {
    return { ...base, layouts: base.layouts.map((r, i) => (i === base.active ? { ...r, ...l } : r)) }
  }
  function change(v: Partial<Style>, reset: Target[] = []) {
    commit(revise(manualFinish(layout, v, reset)))
  }
  function edit(v: Partial<Item>, id = selected) {
    const original=items.find(i=>i.id===id)
    if(original?.product && axes.some(k=>v[k]!==undefined&&v[k]!==original[k])){
      const sources={...original.product.sources}
      for(const k of axes)if(v[k]!==undefined&&v[k]!==original[k])sources[k]='미확인'
      v={...v,product:{...original.product,sources}}
    }
    commit(revise({ items: items.map((i) => (i.id === id ? { ...i, ...v } : i)) }))
  }
  function shiftZ(item: Item, delta: number) {
    const maxZ = Math.max(0, house.config.height - item.h)
    const nextZ = Math.max(0, Math.min(maxZ, itemZ(item) + delta))
    edit({ z: nextZ || undefined }, item.id)
  }
  function shiftXY(item: Item, dir: number) {
    const v = view.current?.screenRight() ?? { x: 1, y: 0 }
    edit({ x: Math.round(item.x + v.x * dir * 100), y: Math.round(item.y + v.y * dir * 100) }, item.id)
  }
  function editBuiltIn(id: string, patch: Partial<BuiltInEdit>) {
    const prev = layout.builtIns ?? {}
    commit(revise({ builtIns: { ...prev, [id]: { ...prev[id], ...patch } } }))
  }
  function resetBuiltIn(id: string) {
    if (!layout.builtIns?.[id]) return
    const next = { ...layout.builtIns }
    delete next[id]
    commit(revise({ builtIns: Object.keys(next).length ? next : undefined }))
  }
  function choose(id = '', builtInId = '') {
    select(id)
    selectBuiltIn(builtInId)
    showDimensions('')
    setTool(id ? 'detail' : builtInId ? 'builtIn' : 'select')
    mark([])
    paint('')
  }
  function open(t: Tool) {
    choose()
    if (t === tool) return
    if (mode === 'walk' && ['lib', 'meter'].includes(t)) setMode('3D')
    if (t === 'meter') {
      setVrMode(false)
      setMode('2D')
      toast('두 점을 누르세요. Shift는 직선, Alt는 벽 맞춤 해제예요.')
    }
    if (t === 'lib' || t === 'meter') ceiling(false)
    setTool(t)
  }
  function toggleVrMode(force?: boolean) {
    const next = force ?? !vrMode
    setVrMode(next)
    if (next) {
      choose()
      wall(0)
      ceiling(true)
      setMode('walk')
      if (st.photoreal === false) change({ photoreal: true })
      toast('실사 VR 체험 모드예요. 방 이동 칩이나 360° VR 저장을 이용해 보세요.')
    } else {
      ceiling(false)
      setMode('3D')
    }
  }
  function history(back: boolean) {
    const a = back ? past : future,
      b = back ? future : past,
      p = a.current.pop()
    if (!p) return
    b.current.push(project)
    setProject(p)
    if (p.mirrored !== project.mirrored) mark([])
    if (
      tool === 'config' ||
      (tool !== 'style' && tool !== 'builtIn' && !p.layouts[p.active].items.some((i) => i.id === selected))
    )
      choose()
  }
  function add(k: Kind, p?: Point,asset?:Asset,register=false) {
    if (items.length >= 300) {
      toast('한 시안에 최대 300개까지 추가할 수 있어요.')
      return
    }
    let next = asset?instantiate(asset):create(k)
    const original = referenceHome.rooms.find((r) => inside(next, r))
    if (project.mirrored) next = reflectItem(next, referenceHome.w)
    if (p) next = snap({ ...next, ...p }, snapSize, house, stick)
    else {
      const old = items.filter((it) => it.kind === k).length
      const dest = house.rooms.find((r) => r.id === original?.id)
      if (dest && original) {
        next.x += dest.x - (project.mirrored ? referenceHome.w - original.x : original.x)
        next.y += dest.y - original.y
      }
      next.x += old * (project.mirrored ? -130 : 130)
      next.y += old * 130
    }
    const placed=revise({ items: [...items, next] })
    if(register&&asset)placed.assets=[asset,...(project.assets??[])]
    commit(placed)
    choose(next.id)
    ceiling(false)
  }
  function duplicate() {
    if (!f || items.length >= 300) return
    const copy = { ...f, id: uid(), x: f.x + 160, y: f.y + 160, name: f.name + ' 복사' }
    commit(revise({ items: [...items, copy] }))
    choose(copy.id)
  }
  function remove() {
    if (f) {
      commit(revise({ items: items.filter((v) => v.id !== f.id) }))
      choose()
    }
  }
  function switchTo(n: number) {
    if (n !== active) commit({ ...project, active: n })
    choose()
    compare([])
  }
  function modeTo(m: Mode) {
    setMode(m)
    if (m !== 'walk') setVrMode(false)
    if (m === 'walk' || tool !== 'detail') choose()
    ceiling(false)
  }
  function save(p: Project, manual = false) {
    if (!canSave && !manual) return
    const revision = ++saveRevision.current
    setStatus('저장 중')
    persist(p)
      .then(() => {
        if (revision !== saveRevision.current) return
        savedProject.current = p
        setStatus('저장됨')
        if (manual) toast('이 브라우저에 저장했어요.')
      })
      .catch(() => {
        if (revision !== saveRevision.current) return
        setStatus('저장 실패')
        toast('저장 공간을 확인하고 JSON 백업을 내려받으세요.')
      })
  }
  useLayoutEffect(() => {
    if (!drag.current?.moved) save(project)
  }, [project, canSave])
  useLayoutEffect(() => {
    const node = host.current!
    try {
      view.current = new View(node)
    } catch {
      fail(true)
      return
    }
    const v = view.current
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? node.clientHeight : 1)
      v.zoom(Math.exp(pixels * (v.state.mode === 'walk' ? 0.0013 : -0.0013)))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    node.addEventListener('badmodel', () => toast('모델을 열 수 없어 기본 형상으로 표시합니다.'))
    v.resize()
    return () => {
      v.destroy()
      node.removeEventListener('wheel', wheel)
    }
  }, [])
  useLayoutEffect(() => {
    view.current?.sync(info)
    if (mode === 'walk' && pendingRoom.current) {
      view.current?.reset(pendingRoom.current)
      pendingRoom.current = ''
    }
  })
  useEffect(() => {
    const downMod = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'Control') setPanKey(true)
    }
    const upMod = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'Control') setPanKey(false)
    }
    const resetMod = () => {
      setPanKey(false)
      setIsPanning(false)
      if (drag.current && !drag.current.item && !drag.current.builtIn) drag.current = null
    }
    const onVisibility = () => {
      if (document.hidden) resetMod()
    }
    window.addEventListener('keydown', downMod)
    window.addEventListener('keyup', upMod)
    window.addEventListener('blur', resetMod)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', downMod)
      window.removeEventListener('keyup', upMod)
      window.removeEventListener('blur', resetMod)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (photos || targetField(e.target)) return
      const k = e.key.toLowerCase(),
        cmd = e.ctrlKey || e.metaKey
      if (k === 'escape') {
        compare([])
        choose()
        return
      }
      if (comparison.length || drag.current) return
      if (cmd && ['z', 's', 'd', 'y'].includes(k)) {
        e.preventDefault()
        if (k === 's') save(project, true)
        else if (k === 'd') duplicate()
        else history(k === 'z' && !e.shiftKey)
        return
      }
      const delta: Record<string, [number, number]> = {
        arrowleft: [-1, 0],
        arrowright: [1, 0],
        arrowup: [0, -1],
        arrowdown: [0, 1],
        a: [-1, 0],
        d: [1, 0],
        w: [0, -1],
        s: [0, 1],
      }
      if (mode === 'walk' && delta[k]) {
        e.preventDefault()
        view.current?.step(...delta[k])
        return
      }
      if (f) {
        if (['delete', 'backspace'].includes(k)) {
          e.preventDefault()
          remove()
        }
        if (k === 'r') edit({ a: (f.a + 90) % 360 })
        if (k.startsWith('arrow') && delta[k]) {
          e.preventDefault()
          const n = e.altKey ? 1 : (snapSize || 1) * (e.shiftKey ? 10 : 1)
          edit({ x: f.x + n * delta[k][0], y: f.y + n * delta[k][1] })
        }
      } else if (activeBuiltIn) {
        if (['delete', 'backspace'].includes(k)) {
          e.preventDefault()
          editBuiltIn(
            activeBuiltIn.id,
            activeBuiltIn.kind === 'partition' ? { mode: 'open', hidden: true } : { hidden: true },
          )
        }
        if (k === 'r' && activeBuiltIn.kind === 'fixture') {
          editBuiltIn(activeBuiltIn.id, {
            a: ((Math.round(activeBuiltIn.a) + 90) % 360 + 360) % 360,
          })
        }
        if (k.startsWith('arrow') && delta[k]) {
          e.preventDefault()
          const n = e.altKey ? 1 : (snapSize || 1) * (e.shiftKey ? 10 : 1)
          editBuiltIn(activeBuiltIn.id, {
            dx: Math.round(activeBuiltIn.x - activeBuiltIn.baseX + n * delta[k][0]),
            dy: Math.round(activeBuiltIn.y - activeBuiltIn.baseY + n * delta[k][1]),
          })
        }
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  function down(e: PE<HTMLDivElement>) {
    const v = view.current
    if (!v || drag.current || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const start = { x: e.clientX, y: e.clientY },
      ground = v.ground(start.x, start.y)
    const pan = e.button !== 0 || e.metaKey || e.ctrlKey || (e.shiftKey && tool !== 'meter')
    setPanKey(e.metaKey || e.ctrlKey)
    if (pan) setIsPanning(true)
    const disabled = mode === 'walk' || pan || tool === 'meter' || tool === 'style'
    const interactive =
      !pan && tool !== 'meter' && tool !== 'style' ? v.pickInteractive(start.x, start.y) : null
    const itemId = disabled || interactive ? '' : v.pick(start.x, start.y)
    const item = items.find((f) => f.id === itemId)
    const hitBuiltIn = !disabled && !interactive && !item ? v.pickBuiltIn(start.x, start.y) : ''
    const builtIn =
      hitBuiltIn && hitBuiltIn === selectedBuiltIn
        ? house.builtIns.find((b) => b.id === hitBuiltIn)
        : undefined
    const walkItem =
      mode === 'walk' && !pan && !interactive && tool !== 'meter' && tool !== 'style'
        ? items.find((f) => f.id === v.pick(start.x, start.y) && hasInteractiveModel(f.kind))
        : undefined
    drag.current = {
      start,
      ground,
      prev: start,
      base: project,
      item,
      builtIn,
      pendingBuiltIn: builtIn ? '' : hitBuiltIn,
      pendingBayCover: interactive?.kind === 'bayCover',
      pendingDoor: interactive?.kind === 'door' ? interactive.id : '',
      pendingFridge: walkItem,
      moved: false,
      pan,
    }
  }
  function move(e: PE<HTMLDivElement>) {
    if (panKey && !e.metaKey && !e.ctrlKey) setPanKey(false)
    const g = drag.current,
      v = view.current
    if (!v || !g || !e.isPrimary) return
    if (e.buttons === 0) {
      up(e)
      return
    }
    const p = { x: e.clientX, y: e.clientY }
    if (distance(p, g.start) < 4 && !g.moved) return
    g.moved = true
    if (g.item) {
      const here = v.ground(p.x, p.y)
      const next = snap(
        { ...g.item, x: g.item.x + here.x - g.ground.x, y: g.item.y + here.y - g.ground.y },
        snapSize,
        house,
        stick,
      )
      if (Math.abs(next.x) < 30000 && Math.abs(next.y) < 30000) {
        select(next.id)
        setProject(
          revise(
            { items: g.base.layouts[g.base.active].items.map((i) => (i.id === next.id ? next : i)) },
            g.base,
          ),
        )
      }
    } else if (g.builtIn) {
      const here = v.ground(p.x, p.y)
      const round = (n: number) => Math.round(n / (snapSize || 1)) * (snapSize || 1)
      const b = g.builtIn
      const nx = round(b.x + here.x - g.ground.x)
      const ny = round(b.y + here.y - g.ground.y)
      if (Math.abs(nx) < 30000 && Math.abs(ny) < 30000) {
        const baseLayout = g.base.layouts[g.base.active]
        const prevEdit = baseLayout.builtIns?.[b.id] ?? {}
        setProject(
          revise(
            {
              builtIns: {
                ...baseLayout.builtIns,
                [b.id]: {
                  ...prevEdit,
                  dx: Math.round(nx - b.baseX),
                  dy: Math.round(ny - b.baseY),
                },
              },
            },
            g.base,
          ),
        )
      }
    } else v.move(p.x - g.prev.x, p.y - g.prev.y, g.pan)
    g.prev = p
  }
  function up(e: PE<HTMLDivElement>) {
    setIsPanning(false)
    setPanKey(e.metaKey || e.ctrlKey)
    const g = drag.current,
      v = view.current
    if (!v || !g || !e.isPrimary) return
    drag.current = null
    if (e.type === 'pointercancel') {
      if (g.item || g.builtIn) setProject(g.base)
      return
    }
    const interactiveMessage = (item: Item, res: { open: boolean; deg?: number }) => {
      if (hasLiftTop(item.kind)) return res.open ? '리프트업 상판을 올렸어요.' : '리프트업 상판을 내렸어요.'
      if (hasLampLight(item.kind))
        return res.open ? '거실 불을 끄고 간접조명을 켰어요.' : '간접조명을 끄고 거실 조명을 켰어요.'
      if (hasSpeakerAudio(item.kind))
        return res.open ? '스피커에서 I-found-love 노래를 재생해요.' : '스피커 음악을 정지했어요.'
      if (hasWardrobeDoors(item.kind)) return res.open ? '옷장 문을 열어 내부 옷을 표시했어요.' : '옷장 문을 닫았어요.'
      if (res.deg !== undefined)
        return res.open ? `${item.name} 문을 열었어요 (${res.deg}°)` : `${item.name} 문을 닫았어요.`
      return res.open ? `${item.name} 문을 열었어요.` : `${item.name} 문을 닫았어요.`
    }
    if (g.item) {
      if (g.moved) {
        remember(g.base)
        save(project)
      } else if (hasInteractiveModel(g.item.kind)) {
        const res = v.toggleFridge(g.item.id)
        bumpCover((n) => n + 1)
        toast(interactiveMessage(g.item, res))
      }
      choose(g.item.id)
    } else if (g.builtIn) {
      if (g.moved) {
        remember(g.base)
        save(project)
      }
      choose('', g.builtIn.id)
    } else if (!g.moved && !g.pan && g.pendingFridge) {
      const res = v.toggleFridge(g.pendingFridge.id)
      bumpCover((n) => n + 1)
      toast(interactiveMessage(g.pendingFridge, res))
    } else if (!g.moved && !g.pan && g.pendingBayCover) {
      const open = v.toggleBayCover()
      bumpCover((n) => n + 1)
      toast(open ? '분리수거장 가림막을 올렸어요.' : '분리수거장 가림막을 내렸어요.')
    } else if (!g.moved && !g.pan && g.pendingDoor) {
      const res = v.toggleDoor(g.pendingDoor)
      bumpCover((n) => n + 1)
      toast(
        `${res.name} ${res.open ? '열림' : '닫힘'} · ${res.collisions.length ? res.collisions.join(', ') + ' — 문과 부딪혀요!' : '간섭 없음'}`,
      )
    } else if (!g.moved && !g.pan && mode !== 'walk') {
      if (tool === 'meter') {
        const p = e.altKey ? g.ground : v.snapMeasure(g.ground)
        if (points.length === 1 && e.shiftKey) {
          if (Math.abs(p.x - points[0].x) < Math.abs(p.y - points[0].y)) p.x = points[0].x
          else p.y = points[0].y
        }
        mark(points.length === 1 ? [points[0], p] : [p])
      } else if (tool === 'style') {
        const part = v.part(e.clientX, e.clientY)
        paint(part?.id ?? '')
      } else if (g.pendingBuiltIn) choose('', g.pendingBuiltIn)
      else if (tool === 'detail' || tool === 'builtIn') choose()
      else if (tool === 'select') {
        const room = house.rooms.find((r) => inside(g.ground, r))
        if (room) toast(room.name + ' · 치수 메뉴에서 벽과 창의 길이를 확인하세요.')
      }
    }
  }
  async function showCompare() {
    const v = view.current
    if (!v) return
    const n = other === active || !layouts[other] ? (active === 0 ? 1 : 0) : other
    const snap = async (l: Layout) => {
      const h = build(config, project.doorWidths, project.mirrored, l.builtIns)
      v.sync({ ...info, house: h, layout: l, selected: '', selectedBuiltIn: '', labels: false })
      await Promise.all([...v.models.values()].map((m) => m.ready))
      return v.image()
    }
    const imgs = [await snap(layout), await snap(layouts[n])]
    versus(n)
    v.sync(info)
    compare(imgs)
  }
  const actionView = (n: number) => view.current?.zoom(n)
  const loadFile = async (file: File) => {
    try {
      if (file.size > 100 * 1024 * 1024) throw Error()
      const p = parse(await file.text())
      commit(p)
      enable(true)
      choose()
      toast('백업을 열었어요. 실행 취소로 되돌릴 수 있어요.')
    } catch {
      toast('백업 버전이나 파일 내용을 확인해 주세요.')
    }
  }
  return (
    <main className={panel ? 'with-panel' : ''}>
      {photos && (
        <PhotoTour
          project={project}
          close={() => setPhotos(false)}
          live={async (id, headset) => {
            setPhotos(false)
            if (!vrMode) toggleVrMode(true)
            const v = view.current
            if (!v) return
            v.sync({ ...info, mode: 'walk', cut: 0, lid: true })
            v.reset(id)
            if (headset) {
              const res = await v.enterVR()
              if (!res.ok && res.reason) toast(res.reason)
            }
          }}
        />
      )}
      <header>
        <div className="brand">
          <svg viewBox="0 0 36 36" width="33" height="33" fill="none">
            <path d="M18 2 33 10.5 18 19 3 10.5Z" fill="#719bff" />
            <path d="M3 13 16.8 21v13L3 26Z" fill="#3268eb" />
            <path d="M33 13 19.2 21v13L33 26Z" fill="#1946ae" />
            <path d="m9 10.5 9-5 9 5-9 5Z" fill="white" fillOpacity=".85" />
          </svg>
          Home Studio
        </div>
        <i />
        <button className="project" onClick={() => open('layouts')}>
          우리 집 <ChevronDown />
        </button>
        <div className="undo">
          <button title="실행 취소" disabled={!past.current.length} onClick={() => history(true)}>
            <Undo2 />
          </button>
          <button title="다시 실행" disabled={!future.current.length} onClick={() => history(false)}>
            <Redo2 />
          </button>
        </div>
        <span className="status">
          <CloudCheck />
          {status === '저장됨' && savedProject.current !== project ? '저장 중' : status}
        </span>
        <button className="save" title="저장 및 백업" onClick={() => open('files')}>
          <Download />
          저장
        </button>
      </header>
      <div className="stage">
        <div
          className={
            'viewport' +
            (tool === 'meter'
              ? ' cross'
              : isPanning
                ? ' panning'
                : panKey && mode !== 'walk'
                  ? ' pan'
                  : '')
          }
          ref={host}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={up}
          onContextMenu={(e) => e.preventDefault()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const k = catalog.find((c) => c[0] === e.dataTransfer.getData('text/plain'))
            const product=project.assets?.find(a=>assetKey(a)===e.dataTransfer.getData('text/plain'))
            if(product&&view.current)add(product.kind,view.current.ground(e.clientX,e.clientY),product)
            if (k && view.current) add(k[0], view.current.ground(e.clientX, e.clientY))
          }}
        />
        {renderError && (
          <div className="notice">
            3D 화면을 열 수 없어요. WebGL 2와 하드웨어 가속이 켜진 브라우저를 사용하세요.
          </div>
        )}
        <nav className="tools glass">
          {tools.map(([id, name, Icon]) => (
            <button
              key={id}
              className={tool === id || (tool === 'detail' && id === 'select') ? 'on' : ''}
              onClick={() => open(id)}
              title={name}
            >
              <Icon />
              {name}
            </button>
          ))}
        </nav>
        <div className="variants glass">
          <button onClick={() => open('layouts')}>
            <Layers />
            {layout.name.slice(0, 20)}
            <ChevronDown />
          </button>
          {layouts.length > 1 && (
            <>
              <i />
              <button title="시안 비교" onClick={showCompare}>
                <Columns2 />
                비교
              </button>
            </>
          )}
        </div>
        {mode !== 'walk' && (
          <div className="snap glass">
            <select
              aria-label="이동 간격"
              value={snapSize}
              onChange={(e) => grid(Number(e.target.value))}
            >
              {[0, 10, 50, 100].map((v) => (
                <option key={v} value={v}>
                  {v ? v + ' mm' : '자유 이동'}
                </option>
              ))}
            </select>
            <i />
            <button
              className={stick ? 'active' : ''}
              title="벽에 맞추기"
              aria-pressed={stick}
              onClick={() => magnet(!stick)}
            >
              <Scan />
            </button>
          </div>
        )}
        {mode === 'walk' ? (
          <div className="arrows glass">
            {[ArrowUp, ArrowLeft, ArrowDown, ArrowRight].map((Icon, i) => (
              <button
                key={i}
                aria-label={['앞', '왼쪽', '뒤', '오른쪽'][i]}
                onClick={() => view.current?.step([0, -1, 0, 1][i], [-1, 0, 1, 0][i])}
              >
                <Icon />
              </button>
            ))}
          </div>
        ) : (
          <button className="legend" onClick={() => open('config')}>
            <span />
            도면 기준 · 실측 전
          </button>
        )}
        {issues.length > 0 && (
          <button
            className="warnings"
            onClick={() => {
              if (mode === 'walk') setMode('3D')
              choose(issues[(issues.findIndex((i) => i.id === selected) + 1) % issues.length].id)
            }}
          >
            <TriangleAlert />
            간섭 {issues.length}개
          </button>
        )}
        {tool === 'meter' && (
          <div className="measure glass">
            {points.length === 2
              ? Math.round(distance(points[0], points[1])).toLocaleString() + ' mm'
              : points.length
                ? '끝점을 누르세요'
                : '시작점을 누르세요'}
            <button onClick={() => choose()}>
              <X />
            </button>
          </div>
        )}
        <div className="residentsPill glass">
          <button
            type="button"
            className={residents.woman || residents.man ? 'on' : ''}
            onClick={() => {
              const any = residents.woman || residents.man
              setResidents({ woman: !any, man: !any })
            }}
          >
            {residents.woman || residents.man ? '캐릭터 퇴장' : '캐릭터 입장'}
          </button>
          <button type="button" className={vrMode ? 'on' : ''} onClick={() => setPhotos(true)}>
            실사 VR
          </button>
        </div>
        <div className="modes glass">
          {modes.map(([id, name, Icon]) => (
            <button key={id} className={id === mode ? 'activeMode' : ''} onClick={() => modeTo(id)}>
              <Icon />
              {name}
            </button>
          ))}
        </div>
        <div className="zooms glass">
          <button title="축소" onClick={() => actionView(1 / 1.2)}>
            <Minus />
          </button>
          {mode === 'walk' && <output aria-label="1인칭 배율" className="walkZoom" />}
          <button title="확대" onClick={() => actionView(1.2)}>
            <Plus />
          </button>
          <i />
          <button
            title={mode === 'walk' ? '시점 초기화' : '전체 보기'}
            onClick={() => view.current?.reset()}
          >
            <Focus />
          </button>
        </div>
        {mode === 'walk' && !vrMode && (
          <div className="walkHint">휠 아래로 확대 · 위로 축소　|　드래그로 시선 변경 · WASD로 이동</div>
        )}
        {mode === 'walk' && vrMode && (
          <div className="vr-bar glass">
            <div className="vr-rooms">
              {[
                ['living', '거실'],
                ['kitchen', '주방'],
                ['master', '안방'],
                ['bath', '공용 욕실'],
                ['ensuite', '부부 욕실'],
                ['west', '침실 1'],
                ['east', '침실 2'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (!view.current?.reset(id)) toast('이 공간으로 이동할 수 없어요.')
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <i />
            <button
              type="button"
              onClick={async () => {
                const res = await view.current?.enterVR()
                if (res && !res.ok && res.reason) toast(res.reason)
              }}
            >
              WebXR 헤드셋
            </button>
            <button
              type="button"
              onClick={() => {
                const data = view.current?.panorama360()
                if (data) {
                  download(data, `${layout.name || '인테리어'}-360vr.jpg`)
                  toast('360° VR 파노라마 이미지를 저장했어요.')
                }
              }}
            >
              360° VR 저장
            </button>
            <button type="button" className="on" onClick={() => toggleVrMode(false)}>
              VR 나가기
            </button>
          </div>
        )}
        {f && mode !== 'walk' && (() => {
          const z = itemZ(f)
          const maxZ = Math.max(0, house.config.height - f.h)
          const supportZ = supportHeight(f, items, house)
          return (
            <div className="elevate glass" role="group" aria-label="위아래 이동">
              <button
                type="button"
                title="왼쪽으로 이동 (-100 mm)"
                aria-label="왼쪽으로 이동"
                onClick={() => shiftXY(f, -1)}
              >
                <ArrowLeft />
              </button>
              <button
                type="button"
                title="오른쪽으로 이동 (+100 mm)"
                aria-label="오른쪽으로 이동"
                onClick={() => shiftXY(f, 1)}
              >
                <ArrowRight />
              </button>
              {f.kind !== 'rug' && (
                <>
                  <i />
                  <button
                    type="button"
                    title="위로 올리기 (+100 mm)"
                    aria-label="위로 올리기"
                    disabled={z >= maxZ}
                    onClick={() => shiftZ(f, 100)}
                  >
                    <ArrowUp />
                  </button>
                  <output className="elevateVal" aria-label="현재 띄움 값">
                    {z} mm
                  </output>
                  <button
                    type="button"
                    title="아래로 내리기 (-100 mm)"
                    aria-label="아래로 내리기"
                    disabled={z <= 0}
                    onClick={() => shiftZ(f, -100)}
                  >
                    <ArrowDown />
                  </button>
                  {supportZ > 0 && z !== supportZ && (
                    <button
                      type="button"
                      className="elevateSnap"
                      title={`위 면에 맞추기 (${supportZ} mm)`}
                      onClick={() => edit({ z: supportZ }, f.id)}
                    >
                      {supportZ}↑
                    </button>
                  )}
                </>
              )}
              <i />
              <button
                type="button"
                title="90° 회전"
                aria-label="90도 회전"
                onClick={() => edit({ a: (f.a + 90) % 360 }, f.id)}
              >
                <RotateCw />
              </button>
            </div>
          )
        })()}
      </div>
      {panel && (
        <aside key={tool + (tool === 'detail' ? selected : tool === 'builtIn' ? selectedBuiltIn : '')}>
          <div className="panelTitle">
            <h2>{titles[tool]}</h2>
            <button title="패널 닫기" onClick={() => choose()}>
              <X />
            </button>
          </div>
          <div className="body">
            {tool === 'lib' && <Library add={add} assets={project.assets??[]} save={assets=>commit({...project,assets})} place={(a,register)=>add(a.kind,undefined,a,register)} />}
            {tool === 'detail' && f && (
              <Detail
                f={f}
                items={items}
                house={house}
                update={(v) => edit(v, f.id)}
                copy={duplicate}
                remove={remove}
                alert={toast}
                fridgeOpen={view.current?.isFridgeOpen(f.id) ?? false}
                toggleFridge={() => {
                  const res: { open: boolean; deg?: number } = view.current?.toggleFridge(f.id) ?? {
                    open: false,
                  }
                  bumpCover((n) => n + 1)
                  if (hasLiftTop(f.kind)) toast(res.open ? '리프트업 상판을 올렸어요.' : '리프트업 상판을 내렸어요.')
                  else if (hasLampLight(f.kind))
                    toast(res.open ? '거실 불을 끄고 간접조명을 켰어요.' : '간접조명을 끄고 거실 조명을 켰어요.')
                  else if (hasSpeakerAudio(f.kind))
                    toast(res.open ? '스피커에서 I-found-love 노래를 재생해요.' : '스피커 음악을 정지했어요.')
                  else if (hasWardrobeDoors(f.kind))
                    toast(res.open ? '옷장 문을 열어 내부 옷을 표시했어요.' : '옷장 문을 닫았어요.')
                  else if (res.deg !== undefined)
                    toast(res.open ? `${f.name} 문을 열었어요 (${res.deg}°)` : `${f.name} 문을 닫았어요.`)
                  else toast(res.open ? f.name + ' 문을 열었어요.' : f.name + ' 문을 닫았어요.')
                }}
              />
            )}
            {tool === 'builtIn' && activeBuiltIn && (
              <BuiltInDetail
                b={activeBuiltIn}
                house={house}
                update={(v) => editBuiltIn(activeBuiltIn.id, v)}
                reset={() => resetBuiltIn(activeBuiltIn.id)}
              />
            )}
            {tool === 'config' && (
              <Architecture
                house={house}
                group={dimensionGroup}
                highlight={(group) => {
                  setMode('2D')
                  ceiling(false)
                  showDimensions(group)
                }}
                save={(v, widths) => {
                  try {
                    build(v, widths)
                    commit({ ...project, config: v, doorWidths: widths })
                    toast('집과 간섭 검사를 새 치수로 갱신했어요.')
                  } catch (e) {
                    toast((e as Error).message)
                  }
                }}
              />
            )}
            {tool === 'space' && (
              <>
                <PlanStudio assets={project.assets ?? []} />
                <h3>평면 방향</h3>
                <button
                  className="wide"
                  aria-pressed={project.mirrored}
                  onClick={() => {
                    commit(flipProject(project))
                    mark([])
                    toast(project.mirrored ? '안방을 오른쪽으로 옮겼어요.' : '안방을 왼쪽으로 옮겼어요.')
                  }}
                >
                  <FlipHorizontal2 />
                  좌우 뒤집기
                </button>
                <p>
                  현재 안방은 {project.mirrored ? '왼쪽' : '오른쪽'}에 있어요. 뒤집으면 모든 시안의
                  가구와 문 열림 방향도 함께 바뀌어요.
                </p>
                <h3>벽 높이</h3>
                <div className="actions">
                  {[150, 1150, 0].map((n, i) => (
                    <button
                      key={n}
                      className={cut === n ? 'on' : ''}
                      onClick={() => {
                        wall(n)
                        setMode('3D')
                        ceiling(false)
                      }}
                    >
                      {['낮게', '절반', '전체'][i]}
                    </button>
                  ))}
                </div>
                <label className="line">
                  공간 이름
                  <input type="checkbox" checked={labels} onChange={() => names(!labels)} />
                </label>
                <label className="line">
                  여성 캐릭터 (163cm)
                  <input
                    type="checkbox"
                    checked={residents.woman}
                    onChange={(e) => setResidents((r) => ({ ...r, woman: e.target.checked }))}
                  />
                </label>
                <label className="line">
                  남성 캐릭터 (182cm)
                  <input
                    type="checkbox"
                    checked={residents.man}
                    onChange={(e) => setResidents((r) => ({ ...r, man: e.target.checked }))}
                  />
                </label>
                <label className="line">
                  천장 덮기
                  <input
                    type="checkbox"
                    checked={lid}
                    onChange={() => {
                      setMode('3D')
                      ceiling(!lid)
                    }}
                  />
                </label>
                <section>
                  <h3>공간으로 이동</h3>
                  {house.rooms
                    .filter((r) => !['niche', 'utilityNorth'].includes(r.id))
                    .map((r) => (
                      <button
                        className="line"
                        key={r.id}
                        onClick={() => {
                          if (!view.current?.reset(r.id)) toast('이 공간에 서 있을 자리가 부족해요.')
                        }}
                      >
                        {r.name}
                        <small>
                          {Math.round(r.w)} × {Math.round(r.d)}
                        </small>
                      </button>
                    ))}
                  <p>벽 중심선 기준 · mm</p>
                </section>
                <section>
                  <h3>분리수거장 · 방문 작동</h3>
                  <p>3D/2D 화면에서 수납장 가림막이나 각 방문을 직접 클릭해도 열고 닫을 수 있어요.</p>
                  <button
                    className="wide"
                    onClick={() => {
                      const open = view.current?.toggleBayCover() ?? false
                      bumpCover((n) => n + 1)
                      toast(open ? '분리수거장 가림막을 올렸어요.' : '분리수거장 가림막을 내렸어요.')
                    }}
                  >
                    {view.current?.isBayCoverOpen() ? '분리수거함 가림막 내리기' : '분리수거함 가림막 올리기'}
                  </button>
                  {house.doors.map((d) => {
                    const open = view.current?.isDoorOpen(d.id) ?? true
                    const hits = view.current?.doorCollisions(d.id) ?? []
                    return (
                      <button
                        className="line"
                        key={d.id}
                        onClick={() => {
                          const res = view.current?.toggleDoor(d.id)
                          bumpCover((n) => n + 1)
                          if (res)
                            toast(
                              `${res.name} ${res.open ? '열림' : '닫힘'} · ${res.collisions.length ? res.collisions.join(', ') + ' — 문과 부딪혀요!' : '간섭 없음'}`,
                            )
                        }}
                      >
                        {doorNames[d.id] ? doorNames[d.id] + ' 문' : d.id}
                        <small style={hits.length ? { color: '#d74134', fontWeight: 600 } : undefined}>
                          {hits.length ? `충돌 (${hits[0]})` : open ? '열림' : '닫힘'}
                        </small>
                      </button>
                    )
                  })}
                </section>
                <section>
                  <h3>기존 설비 · 유리벽 편집</h3>
                  <p>화면에서 변기, 화장대, 주방 상판, 유리벽을 직접 눌러도 편집할 수 있어요.</p>
                  {house.builtIns.map((b) => (
                    <button className="line" key={b.id} onClick={() => choose('', b.id)}>
                      {b.name}
                      <small>
                        {b.hidden
                          ? b.kind === 'partition'
                            ? '철거 · 개방'
                            : '숨김'
                          : b.mode === 'wall'
                            ? '일반 벽'
                            : b.edited
                              ? '수정됨'
                              : Math.round(b.w) + ' × ' + Math.round(b.d)}
                      </small>
                    </button>
                  ))}
                  {Object.keys(layout.builtIns ?? {}).length > 0 && (
                    <button className="wide" onClick={() => commit(revise({ builtIns: undefined }))}>
                      기존 요소 모두 원래대로
                    </button>
                  )}
                </section>
              </>
            )}
            {tool === 'style' && (() => {
              const bath: BathStyle = st.bath ?? defaultBath()
              const updateBath = (patch: Partial<BathStyle>) => {
                const reset = (['wall','floor'] as const).filter(k=>Object.keys(patch).some(key=>key.startsWith(k)))
                change({ bath: { ...bath, ...patch } },reset)
              }
              const sf = surface ? st.surfaces?.[surface] : undefined
              const updateSurface = (patch: Record<string, unknown>) => {
                if (!surface) return
                change({
                  surfaces: {
                    ...(st.surfaces ?? {}),
                    [surface]: { ...(sf ?? {}), ...patch },
                  },
                })
              }
              return (
                <>
                  <SampleLibrary project={project} read={readImageDataUrl}
                    apply={(v,add)=>{
                      const next=revise(installSample(layout,house,v,defaultBath()))
                      if(add) next.samples=[v,...(project.samples??[])]
                      commit(next)
                      toast(v.target==='paper'?'일반 벽에 적용했어요.':'두 욕실에 함께 적용했어요.')
                    }}
                    remove={id=>commit({...project,samples:project.samples?.filter(v=>v.id!==id)})}/>
                  <FinishSheet samples={project.samples} house={house} layout={layout} save={brief=>commit(revise({brief}))}
                    labels={[...wallpaperLabels,['custom','직접 등록'],...tileLabels,...hardwareLabels,...partitionLabels]} />
                  <h3>추천 스타일</h3>
                  <div className="columns two">
                    {presets.map(([name, c1, c2], i) => (
                      <button
                        key={name}
                        className="sample"
                        onClick={() => change({ ...style(i), overrides: st.overrides, wallFinish: 'silk', wallImage: undefined })}
                      >
                        <span
                          style={{ background: 'linear-gradient(130deg,' + c1 + ' 50%,' + c2 + ' 50%)' }}
                        />
                        {name}
                      </button>
                    ))}
                  </div>
                  <label className="line">
                    실사 PBR · 실내 조명
                    <input
                      type="checkbox"
                      checked={st.photoreal !== false}
                      onChange={(e) => change({ photoreal: e.target.checked })}
                    />
                  </label>
                  <section>
                    <h3>전체 색상</h3>
                    {(['wall', 'oak', 'ceiling'] as const).map((key, i) => (
                      <Swatch
                        key={key}
                        name={['벽지', '마루', '천장'][i]}
                        value={st[key]}
                        set={(v) => change({ [key]: v })}
                      />
                    ))}
                  </section>
                  <section>
                    <h3>벽지 질감 · 패턴</h3>
                    <button className="wide" onClick={()=>{change(unify(house,st));toast('부분 벽지를 기본 벽지로 통일했어요.')}}>모든 방 벽지 통일</button>
                    <p>기본 색상과 패턴으로 맞춰요. 타일·아트월과 바닥의 부분 설정은 유지해요.</p>
                    <div className="chip-grid">
                      {wallpaperLabels.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={(st.wallFinish ?? 'silk') === id ? 'on' : ''}
                          onClick={() => change({ wallFinish: id, wallImage: undefined })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <label className="wide upload-btn">
                      <Upload />내 패턴 사진 적용
                      <input
                        hidden
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (!file) return
                          try {
                            const url = await readImageDataUrl(file)
                            change({ wallFinish: 'custom', wallImage: url })
                            toast('업로드한 벽지 이미지를 적용했어요.')
                          } catch (err) {
                            toast((err as Error).message)
                          }
                        }}
                      />
                    </label>
                  </section>
                  <section>
                    <h3>화장실 인테리어</h3>
                    <p>공용·부부 욕실에 함께 적용돼요. 보기 버튼은 시점만 바꿔요.</p>
                    <div className="columns two">
                      {combinations.map(([name,v])=><button key={name} className="sample"
                        onClick={()=>updateBath({...v,partition:bath.partition,mirrorLed:bath.mirrorLed})}>
                        <span style={{background:'linear-gradient(130deg,'+v.wallColor+' 50%,'+v.floorColor+' 50%)'}}/>{name}
                      </button>)}
                    </div>
                    <div className="columns two">
                      <button
                        type="button"
                        onClick={() => {
                          if (mode === 'walk') view.current?.reset('bath')
                          else {
                            pendingRoom.current = 'bath'
                            setMode('walk')
                          }
                        }}
                      >
                        공용 욕실 보기
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (mode === 'walk') view.current?.reset('ensuite')
                          else {
                            pendingRoom.current = 'ensuite'
                            setMode('walk')
                          }
                        }}
                      >
                        부부 욕실 보기
                      </button>
                    </div>
                    <p>벽 타일</p>
                    <div className="chip-grid">
                      {tileLabels.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={bath.wallTile === id ? 'on' : ''}
                          onClick={() => updateBath({ wallTile: id })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p>벽 타일 규격 (mm)</p>
                    <div className="chip-grid">
                      {tileSizeLabels.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={bath.wallTileSize === id ? 'on' : ''}
                          onClick={() => updateBath({ wallTileSize: id })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <Swatch
                      name="욕실 벽 색상"
                      value={bath.wallColor}
                      set={(v) => updateBath({ wallColor: v })}
                    />
                    <p>바닥 타일</p>
                    <div className="chip-grid">
                      {tileLabels.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={bath.floorTile === id ? 'on' : ''}
                          onClick={() => updateBath({ floorTile: id })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p>바닥 타일 규격 (mm)</p>
                    <div className="chip-grid">
                      {tileSizeLabels.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={bath.floorTileSize === id ? 'on' : ''}
                          onClick={() => updateBath({ floorTileSize: id })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <Swatch
                      name="욕실 바닥 색상"
                      value={bath.floorColor}
                      set={(v) => updateBath({ floorColor: v })}
                    />
                    <Swatch
                      name="타일 줄눈 색상"
                      value={bath.groutColor}
                      set={(v) => updateBath({ groutColor: v })}
                    />
                    <label>
                      <div className="line">
                        줄눈 두께
                        <b>{bath.groutWidth.toFixed(1)} mm</b>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={4}
                        step={0.5}
                        value={bath.groutWidth}
                        onChange={(e) => updateBath({ groutWidth: +e.target.value })}
                      />
                    </label>
                    <h3>욕실 설비 디자인</h3>
                    <p>두 욕실에 함께 적용해요. 욕조는 공용 욕실에만 있어요. 설비 위치와 치수는 그대로 유지해요.</p>
                    {fixtureKeys.map(k=>(
                      <div key={k}>
                        <p>{fixtureTitles[k]}</p>
                        <div className="chip-grid">
                          {Object.entries(fixtureOptions[k]).map(([id,label])=>{
                            const active=(bath.fixtures?.[k]??'standard')===id
                            return <button key={id} aria-pressed={active} className={active?'on':''}
                              onClick={()=>updateBath({fixtures:{...bath.fixtures,[k]:id}})}>{label}</button>
                          })}
                        </div>
                      </div>
                    ))}
                    <button className="wide" onClick={()=>updateBath({fixtures:undefined})}>설비 디자인 초기화</button>
                    <p>수전 · 하드웨어</p>
                    <div className="chip-grid">
                      {hardwareLabels.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={bath.hardware === id ? 'on' : ''}
                          onClick={() => updateBath({ hardware: id })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p>샤워 파티션</p>
                    <div className="chip-grid">
                      {partitionLabels.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={bath.partition === id ? 'on' : ''}
                          onClick={() => updateBath({ partition: id })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <label className="line">
                      거울장 간접 LED
                      <input
                        type="checkbox"
                        checked={bath.mirrorLed}
                        onChange={(e) => updateBath({ mirrorLed: e.target.checked })}
                      />
                    </label>
                    {bath.mirrorLed && <div className="chip-grid">
                      {([3000,4000,6000] as const).map(v=><button key={v}
                        className={(bath.ledKelvin??3000)===v?'on':''}
                        onClick={()=>updateBath({ledKelvin:v})}>{v} K</button>)}
                    </div>}
                    <p>거울 아래 선반 · 깊이</p>
                    <div className="chip-grid">
                      {([0,100,150] as const).map(v=><button key={v}
                        className={(bath.shelfDepth??0)===v?'on':''}
                        onClick={()=>updateBath({shelfDepth:v})}>{v?v+' mm':'선반 없음'}</button>)}
                    </div>
                  </section>
                  <section>
                    <h3>부분 마감 (클릭 선택)</h3>
                    <p>3D/1인칭 화면에서 특정 벽면이나 바닥을 누르면 그 면만 벽지/타일을 바꿀 수 있어요.</p>
                    {surface === 'bath' || surface === 'ensuite' ? <p>욕실 바닥은 위의 공통 설정에서 변경해 주세요.</p> : surface && (
                      <>
                        <Swatch
                          name={house.rooms.find((r) => r.id === surface)?.name ?? '선택한 벽·바닥'}
                          value={sf?.color ?? st.overrides[surface] ?? st.wall}
                          set={(v) => {
                            change({
                              overrides: { ...st.overrides, [surface]: v },
                              surfaces: {
                                ...(st.surfaces ?? {}),
                                [surface]: { ...(sf ?? {}), color: v },
                              },
                            })
                          }}
                        />
                        <div className="chip-grid">
                          {(['silk', 'temba', 'wainscot', 'concrete'] as WallpaperPattern[]).map((wp) => (
                            <button
                              key={wp}
                              type="button"
                              className={sf?.wallpaper === wp && !sf?.tile ? 'on' : ''}
                              onClick={() => updateSurface({ wallpaper: wp, tile: undefined })}
                            >
                              {wallpaperLabels.find((x) => x[0] === wp)?.[1]}
                            </button>
                          ))}
                          {(['porcelain', 'marble', 'terrazzo'] as TilePattern[]).map((tl) => (
                            <button
                              key={tl}
                              type="button"
                              className={sf?.tile === tl ? 'on' : ''}
                              onClick={() => updateSurface({ tile: tl })}
                            >
                              {tileLabels.find((x) => x[0] === tl)?.[1]}
                            </button>
                          ))}
                        </div>
                        <label className="wide upload-btn">
                          <Upload />이 면에 사진 입히기
                          <input
                            hidden
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0]
                              e.target.value = ''
                              if (!file) return
                              try {
                                const url = await readImageDataUrl(file)
                                updateSurface({ wallpaper: 'custom', image: url, tile: undefined })
                                toast('선택한 면에 이미지를 입혔어요.')
                              } catch (err) {
                                toast((err as Error).message)
                              }
                            }}
                          />
                        </label>
                      </>
                    )}
                    <button
                      className="wide"
                      onClick={() => change({ overrides: {}, surfaces: undefined })}
                    >
                      부분 마감 초기화
                    </button>
                  </section>
                </>
              )
            })()}
            {tool === 'light' && (
              <>
                {(['light', 'warm', 'sun'] as const).map((key, i) => (
                  <label key={key}>
                    <div className="line">
                      {['밝기', '따뜻함', '빛 방향'][i]}
                      <b>
                        {Math.round(st[key] * (i === 2 ? 1 : 100))}
                        {i === 2 ? '°' : '%'}
                      </b>
                    </div>
                    <input
                      type="range"
                      aria-label={key}
                      min={[0.35, 0, 0][i]}
                      max={[1.65, 1, 360][i]}
                      step={i === 2 ? 1 : 0.01}
                      value={st[key]}
                      onChange={(e) => change({ [key]: +e.target.value })}
                    />
                  </label>
                ))}
                <p>조명은 분위기 비교용이에요. 실제 일조량과 차이가 있어요.</p>
              </>
            )}
            {tool === 'layouts' && (
              <>
                {layouts.map((l, i) => (
                  <button
                    className={'line card ' + (i === active ? 'on' : '')}
                    key={i}
                    onClick={() => switchTo(i)}
                  >
                    <b>{l.name}</b>
                    <small>
                      {l.items.length}개 · {money(l)}
                    </small>
                  </button>
                ))}
                <TextField
                  label="현재 시안 이름"
                  value={layout.name}
                  change={(name) => commit(revise({ name: name.trim() || layout.name }))}
                />
                <div className="actions">
                  {['빈집 추가', '시안 복제'].map((name, i) => (
                    <button
                      disabled={layouts.length >= 50}
                      key={i}
                      onClick={() =>
                        commit({
                          ...project,
                          active: layouts.length,
                          layouts: [
                            ...layouts,
                            i
                              ? { ...layout, id: crypto.randomUUID(), name: layout.name + ' 복사' }
                              : blank('시안 ' + (layouts.length + 1)),
                          ],
                        })
                      }
                    >
                      {i ? <Copy /> : <Plus />}
                      {name}
                    </button>
                  ))}
                </div>
                {layouts.length > 1 && (
                  <section>
                    <h3>비교할 시안</h3>
                    <div className="actions">
                      <select
                        aria-label="비교할 시안"
                        value={active === other || !layouts[other] ? (active === 0 ? 1 : 0) : other}
                        onChange={(e) => versus(+e.target.value)}
                      >
                        {layouts.map(
                          (l, i) =>
                            i !== active && (
                              <option key={i} value={i}>
                                {l.name}
                              </option>
                            ),
                        )}
                      </select>
                      <button onClick={showCompare}>
                        <Columns2 />
                        비교
                      </button>
                    </div>
                    <button
                      className="danger"
                      onClick={() => {
                        commit({
                          ...project,
                          layouts: layouts.filter((_, i) => i !== active),
                          active: 0,
                        })
                        toast('시안을 지웠어요. 실행 취소로 복구할 수 있어요.')
                      }}
                    >
                      <Trash2 />
                      현재 시안 삭제
                    </button>
                  </section>
                )}
                <section>
                  <h3>배치한 가구 · {items.length}</h3>
                  {items.map((i) => (
                    <button
                      key={i.id}
                      className="line"
                      onClick={() => {
                        if (mode === 'walk') setMode('3D')
                        choose(i.id)
                      }}
                    >
                      {i.name}
                      <small>
                        {i.w} × {i.d}
                      </small>
                    </button>
                  ))}
                </section>
              </>
            )}
            {tool === 'files' && (
              <>
                <p>
                  현재 브라우저에 자동 저장돼요. 다른 기기에서 열거나 브라우저 데이터를 지우기 전에는
                  JSON으로 보관하세요.
                </p>
                <button
                  className="wide primary"
                  onClick={() => {
                    enable(true)
                    save(project, true)
                  }}
                >
                  <Check />이 브라우저에 저장
                </button>
                <button
                  className="wide"
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob([JSON.stringify(project)], { type: 'application/json' }),
                    )
                    download(url, 'HomeStudio.json')
                    setTimeout(() => URL.revokeObjectURL(url), 3000)
                  }}
                >
                  <FileJson />
                  모든 시안 내보내기
                </button>
                <label className="upload">
                  <Upload />
                  JSON 백업 열기
                  <input
                    type="file"
                    accept=".json"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void loadFile(f)
                      e.target.value = ''
                    }}
                  />
                </label>
                <button
                  className="wide"
                  onClick={() => {
                    if (view.current) download(view.current.image(), 'HomeStudio.png')
                  }}
                >
                  <Camera />
                  현재 화면 저장
                </button>
                <section>
                  <h3>빠른 조작</h3>
                  <p>
                    3D 빈 곳을 끌어 회전하고, ⌘ / Ctrl + 드래그 또는 우클릭 드래그로 화면을 옮겨요.
                    휠은 확대·축소예요. 1인칭은 휠을 아래로 돌리면 확대되고 위로 돌리면 축소돼요.
                  </p>
                  <p>
                    가구를 잡아 옮기고 R로 회전하세요. 방향키는 설정한 간격만큼, Alt와 함께 누르면 1 mm씩
                    이동해요. Esc로 선택을 해제해요.
                  </p>
                </section>
              </>
            )}
          </div>
        </aside>
      )}
      {comparison.length > 0 && (
        <div className="compare">
          <div className="panelTitle">
            <h2>시안 비교</h2>
            <button title="비교 닫기" onClick={() => compare([])}>
              <X />
            </button>
          </div>
          <div className="pair">
            {comparison.map((src, i) => {
              const n = i ? other : active,
                l = layouts[n],
                b = l.style.bath ?? defaultBath()
              return (
                <article key={i}>
                  <h2>{l.name}</h2>
                  <p>
                    가구 {l.items.length}개 · 입력 금액 {money(l)}
                  </p>
                  <p>
                    벽지 {wallpaperLabels.find(([id])=>id===(l.style.wallFinish??'silk'))?.[1]??'직접 등록'} {l.style.wall} ·
                    욕실 벽 {tileLabels.find(([id])=>id===b.wallTile)?.[1]} {b.wallTileSize} {b.wallColor} ·
                    바닥 {tileLabels.find(([id])=>id===b.floorTile)?.[1]} {b.floorTileSize} {b.floorColor}
                  </p>
                  <p>{fixtureKeys.map(k=>fixtureName(k,b.fixtures)).join(' · ')}</p>
                  {l.assigned && <p>{[l.brief?.paper,l.brief?.wall,l.brief?.floor].filter(Boolean).join(' / ')}</p>}
                  <img src={src} alt={l.name} />
                  <button className="primary" onClick={() => switchTo(n)}>
                    <Eye />이 시안 열기
                  </button>
                </article>
              )
            })}
          </div>
        </div>
      )}
      {msg && (
        <div className="toast" role="alert" onClick={() => notify('')}>
          {msg}
        </div>
      )}
    </main>
  )
}
const root = createRoot(document.getElementById('root')!)
load()
  .then((p) => root.render(<App start={p} problem="" />))
  .catch((e) => root.render(<App start={initial()} problem={e.message} />))
