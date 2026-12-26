import { FinishCompare } from './FinishCompare.tsx'
import { startTrial, acceptTrial, previewStep, undoPreview, type FinishTrial } from './finish-trial.ts'
import {axes as normals,faces,wallSlide,type Face} from './focus.ts'
import {roomList} from './map-data.ts'
import {bathBounds} from './finishes.ts'
import {Swap} from './Swap.tsx'
import { fit, replacement, type SnapLine, align, clearance, isOutside, members, stageOutside, transform } from './arrange.ts'
import { ArrowLeftRight, Lock, LockOpen, EyeOff, FlipHorizontal2, Group } from 'lucide-react'
import { LightingPanel } from './LightingPanel.tsx'
import { times } from './lighting.ts'
import {useStudioCloud} from './StudioCloud.tsx'
import {useDecorRender} from './useDecorRender.ts'
import { Styling, type TryStyle } from './Styling.tsx'
import { styledLayout } from './styling.ts'
import { Sparkles } from 'lucide-react'
import { FinishOption } from './FinishOption.tsx'
import { FinishNavigation, type FinishCategory, type BathCategory } from './FinishNavigation.tsx'
import { fixtureKeys, fixtureTitles, fixtureOptions, fixtureName, type FixtureKey } from './fixture-options.ts'
import { SampleLibrary } from './SampleLibrary.tsx'
import { installSample, manualFinish, type Target } from './samples.ts'
import { FinishSheet } from './FinishSheet.tsx'
import { combinations, unify } from './finishes.ts'
import { SpaceStudio, type SpaceTab } from './SpaceStudio.tsx'
import { WalkNavigationMap } from './NavigationMap.tsx'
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
import { build, distance, type BuiltIn, type BuiltInEdit, type Point } from './architecture.ts'
import { auditItems, type Guide } from "./routes.ts"
import { inside, supportHeight } from './checks.ts'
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
  isRug,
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
import './finish-compare.css'

const referenceHome = build()
const tools = [
  ['select', '선택', MousePointer2],
  ['lib', '가구', Armchair],
  ['meter', '측정', Ruler],
  ['style', '마감', Palette],
  ['styling','스타일링',Sparkles],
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
  styling:'우리 집 스타일링',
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
    [photoStation, setPhotoStation] = useState<import('./tour-data.ts').StationId | undefined>(undefined),
    [residents, setResidents] = useState({ woman: false, man: false })
  const [finishCategory, setFinishCategory] = useState<FinishCategory>('style')
  const [bathCategory, setBathCategory] = useState<BathCategory>('wall')
  const [openFixture, setOpenFixture] = useState<FixtureKey | null>('basin')
  const finishScroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (tool === 'style' && finishScroll.current) finishScroll.current.scrollTop = 0
  }, [tool, finishCategory, bathCategory])
  const [spaceTab,setSpaceTab]=useState<SpaceTab>('browse')
  const [spaceRoom,setSpaceRoom]=useState('')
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
  const [draft,setDraft] = useState<FinishTrial>()
  const preview = draft?.base===project ? draft : undefined
  const finishProject = preview?.current ?? project
  const { layouts, active, config } = project,
    layout = finishProject.layouts[active],
    { items, style: st } = layout
  const house = useMemo(
    () => build(config, project.doorWidths, project.mirrored, layout.builtIns),
    [config, project.doorWidths, project.mirrored, layout.builtIns],
  )
  const [focus,setFocus]=useState('')
  const [direction,setDirection]=useState<Face>()
  const room=mode==='walk'?undefined:house.rooms.find(r=>r.id===focus)
  const face=room&&mode==='3D'?direction:undefined
  const bathroom=room?.id==='bath'||room?.id==='ensuite'
  useEffect(()=>{
    if(mode==='walk')setFocus('')
    if(mode!=='3D')setDirection(undefined)
  },[mode])
  function focusOnly(id:string){
    setFocus(id)
    setDirection(undefined)
    ceiling(false)
    if(preview){paint('');return}
    if(tool==='style' && bathroom && (id==='bath'||id==='ensuite'))return
    choose()
  }
  const decorJob = useDecorRender(project,house)
  const f = items.find((f) => f.id === selected)
  const [gapTag, setGapTag] = useState<{ x: number; y: number; side: number; mm: number }>()
  useEffect(() => setGapTag(undefined), [selected, mode, tool, project])
  const [extra, setExtra] = useState<string[]>([])
  const [multi, setMulti] = useState(false)
  const [hidden, setHidden] = useState<string[]>([])
  useEffect(() => {
    setHidden([])
    setMulti(false)
    setExtra([])
  }, [layout.id])
  const batch = f ? members(items, f, extra) : []
  const locked = batch.some((i) => i.locked)
  const picked = batch.map((i) => i.id)
  function toggleExtra(i: Item) {
    const ids = members(items, i).map((x) => x.id)
    if (ids.includes(selected)) return
    setExtra((old) => (old.includes(i.id) ? old.filter((id) => !ids.includes(id)) : [...old, ...ids]))
  }
  function batchPatch(v: Partial<Item>) {
    commit(revise({ items: items.map((i) => (picked.includes(i.id) ? { ...i, ...v } : i)) }))
    if ('groupId' in v) {
      setMulti(false)
      setExtra([])
    }
  }
  const activeBuiltIn = house.builtIns.find((b) => b.id === selectedBuiltIn)
  const panel = !!titles[tool]
  const [guide, setGuide] = useState<Guide>()
  useEffect(()=>{setGuide(undefined)},[tool,house,items])
  const audit = useMemo(
    () => auditItems(house,items).filter((a) => !(a.issues.length === 1 && a.issues[0] === '집 경계를 벗어났어요' && isOutside(a.item, house))),
    [items, house],
  )
  const issues = audit.map(a=>a.item)
  const [trial,showTrial]=useState<TryStyle>()
  useEffect(()=>{showTrial(undefined)},[layout,tool])
  const [lighting, previewLight]=useState<Style>()
  useEffect(()=>previewLight(undefined),[layout,tool])
  const lightTrial=tool==='light' && lighting ? {...layout,style:lighting} : undefined
  const stylePreview=useMemo(()=>tool==='styling'&&trial?styledLayout(layout,trial.palette,trial.scope):undefined,[trial,layout,tool])
  const [fixed, fix] = useState<'x' | 'y'>()
  const [lines, showLines] = useState<SnapLine[]>([])
  const [ghost, enableGhost] = useState(false)
  const [center, setCenter] = useState(false)
  const [draftItem, setItem] = useState<{
    base: Project
    type: 'swap' | 'add'
    model?: Item
    asset?: Asset
  }>()
  const staging =
    draftItem?.base === project &&
    mode !== 'walk' &&
    face === undefined &&
    (draftItem.type === 'swap' ? tool === 'detail' && f && !locked : tool === 'lib')
      ? draftItem
      : undefined
  const swapping = staging?.type === 'swap'
  const pending = staging?.type === 'add' ? staging.model : undefined
  const candidate = useMemo(
    () =>
      pending ??
      (swapping && f && staging.model ? replacement(f, staging.model, house, center) : undefined),
    [pending, swapping, f, staging, house, center],
  )
  const fitStatus = candidate ? fit(candidate, items, house) : undefined
  const proposed = useMemo(
    () =>
      candidate
        ? {
            ...layout,
            items: pending
              ? [...items, candidate]
              : items.map((i) => (i.id === candidate.id ? candidate : i)),
          }
        : (lightTrial ?? stylePreview),
    [candidate, layout, pending, items, lightTrial, stylePreview],
  )
  const [mapOn, toggleMap] = useState(false)
  useEffect(() => {
    fix(undefined)
    toggleMap(false)
    showLines([])
  }, [selected, tool, focus, face])
  useEffect(() => {
    if (!staging) setItem(undefined)
  }, [staging])
  const target = pending ?? f
  const zone = room ?? house.rooms.find((r) => target && inside(target, r))
  const sample = useMemo(
    () => (mapOn && mode === '2D' && zone && target && !swapping ? { zone, target, items } : undefined),
    [mapOn, mode, zone, target, swapping, items],
  )
  const dots = useMemo(() => {
    if (!sample || drag.current?.moved) return []
    const { zone: r, target: t } = sample
    const points: Point[] = []
    const step = Math.max(250, Math.ceil(Math.sqrt((r.w * r.d) / 220)))
    for (let x = r.x - r.w / 2 + step / 2; x < r.x + r.w / 2; x += step)
      for (let y = r.y - r.d / 2 + step / 2; y < r.y + r.d / 2; y += step)
        if (!fit({ ...t, x, y }, sample.items, house).issues.length) points.push({ x, y })
    return points
  }, [sample, house, lines])
  function startSwap() {
    setCenter(false)
    setGapTag(undefined)
    setItem({ base: project, type: 'swap' })
  }
  function cancelItem() {
    setItem(undefined)
    showLines([])
    toggleMap(false)
  }
  function applyItem() {
    if (!candidate || !proposed || !staging || fitStatus?.blocked) return
    const next = revise({ items: proposed.items })
    if (staging.asset) next.assets = [staging.asset, ...(project.assets ?? [])]
    cancelItem()
    commit(next)
    choose(candidate.id)
    if (pending) ceiling(false)
  }
  function positionItem(p: Point, alt: boolean) {
    if (!pending || !staging) return
    const guides: SnapLine[] = []
    const model = align({ ...pending, x: p.x, y: p.y }, items, snapSize, house, stick && !alt, guides)
    showLines(guides)
    setItem({ ...staging, model })
  }
  const info: ViewState = {
    house,
    mode,
    layout:proposed??layout,
    beforeFinish:preview ? layouts[active] : undefined,
    focus:room?.id, face,
    cut:face===undefined?cut:0,
    lid:room?false:lid,
    labels,
    selected:pending?.id??selected,
    snapLines:lines, dots, previewColor:fitStatus?.color,
    selection:picked,
    hidden:mode==='walk'?[]:room?[...hidden,...items.filter(i=>!inside(i,room)).map(i=>i.id)]:hidden,
    selectedBuiltIn,
    points,
    guide: tool==='styling' && mode==='2D' ? guide : undefined,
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
  function updateFinish(next: Project) {
    if (!preview) return commit(next)
    // Ignore delayed upload completions from an expired comparison.
    setDraft(t=>t===preview ? previewStep(t,next) : t)
  }
  function change(v: Partial<Style>, reset: Target[] = []) {
    updateFinish(revise(manualFinish(layout, v, reset),finishProject))
  }
  function finish(copy:boolean) {
    if(!preview)return
    const next=acceptTrial(preview,project,copy)
    if(!next)return
    setDraft(undefined)
    commit(next)
    toast(copy ? next.layouts[next.active].name+' 시안으로 저장했어요.' : '현재 시안에 마감을 적용했어요.')
  }
  function cancelFinish() {
    setDraft(undefined)
    paint('')
    toast('비교를 종료하고 원본으로 돌아왔어요.')
  }
  useEffect(()=>{
    if(!preview || preview.current===project)return
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[preview,project])
  function clearSelection() {
    cancelItem()
    setExtra([])
    setMulti(false)
    select('')
    selectBuiltIn('')
    showDimensions('')
    mark([])
    paint('')
  }
  function edit(v: Partial<Item>, id = selected) {
    const original=items.find(i=>i.id===id)
    if(original?.product && axes.some(k=>v[k]!==undefined&&v[k]!==original[k])){
      const sources={...original.product.sources}
      for(const k of axes)if(v[k]!==undefined&&v[k]!==original[k])sources[k]='미확인'
      v={...v,product:{...original.product,sources}}
    }
    if(!original)return
    const next=transform(items,original,members(items,original,extra),v)
    if(!next){toast(locked?'위치 잠금을 먼저 해제하세요.':'이동 범위를 벗어났어요.');return}
    commit(revise({items:next}))
  }
  function shiftZ(item: Item, delta: number) {
    const maxZ = Math.max(0, house.config.height - item.h)
    const nextZ = Math.max(0, Math.min(maxZ, itemZ(item) + delta))
    edit({ z: nextZ || undefined }, item.id)
  }
  function moveSelection(item: Item, x: number, y: number) {
    const pin = batch.length === 1 ? fixed : undefined
    const next = { x: pin === 'x' ? item.x : x, y: pin === 'y' ? item.y : y }
    if (next.x !== item.x || next.y !== item.y) edit(next, item.id)
  }
  function shiftXY(item: Item, dir: number) {
    const v = view.current?.screenRight() ?? { x: 1, y: 0 }
    moveSelection(item, Math.round(item.x + v.x * dir * 100), Math.round(item.y + v.y * dir * 100))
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
    if(preview)return
    clearSelection()
    if(id)setHidden(old=>old.includes(id)?old.filter(x=>x!==id):old)
    select(id)
    selectBuiltIn(builtInId)
    setTool(id ? 'detail' : builtInId ? 'builtIn' : 'select')
  }
  function open(t: Tool) {
    if(preview)return
    if(['config','space','styling','files','layouts'].includes(t)) { setFocus('');setDirection(undefined) }
    if(t==='style'&&bathroom){setFinishCategory('bath');setBathCategory('wall')}
    choose()
    if (t === tool) return
    if (mode === 'walk' && ['lib', 'meter'].includes(t)) setMode('3D')
    if(t==='light' && mode==='2D')setMode('3D')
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
    if(preview){setDraft(undoPreview(preview,back));return}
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
    if (project.mirrored) next = reflectItem(next, referenceHome.w)
    if(room && face!==undefined){
      const n=normals[face]
      const {x0,x1,y0,y1}=bathBounds(house,room)
      const margin=next.d/2+15
      if(next.w>(n.x?y1-y0:x1-x0)||next.d+30>(n.x?x1-x0:y1-y0)||next.h>config.height){
        toast('이 벽면에 가구가 들어가지 않아요. 다른 벽을 선택하세요.')
        return
      }
      const within=(v:number,a:number,b:number)=>Math.round(Math.max(a+next.w/2,Math.min(b-next.w/2,v)))
      next={...next,a:face*90,
        x:n.x?Math.round(n.x>0?x1-margin:x0+margin):within(p?.x??room.x,x0,x1),
        y:n.y?Math.round(n.y>0?y1-margin:y0+margin):within(p?.y??room.y,y0,y1)}
    } else if(room){
      const point=p&&inside(p,room)?p:room
      next={...next,x:Math.round(point.x),y:Math.round(point.y)}
    } else if (p) next = align({ ...next, ...p },items,snapSize,house,stick)
    else next = stageOutside(next, items, house)
    if(ghost&&face===undefined&&mode!=='walk'){
      const point=p??room??house.rooms.find(r=>r.name==='거실')??house.rooms[0]
      setItem({base:project,type:'add',model:align({...next,x:point.x,y:point.y},items,snapSize,house,stick),asset:register?asset:undefined})
      ceiling(false)
      return
    }
    const placed=revise({ items: [...items, next] })
    if(register&&asset)placed.assets=[asset,...(project.assets??[])]
    commit(placed)
    choose(next.id)
    ceiling(false)
    if (!room && !p && mode !== 'walk') {
      requestAnimationFrame(() => view.current?.reveal(next))
      toast('도면 밖에 배치했어요. 클릭해서 집 안으로 옮기세요.')
    }
  }
  function duplicate() {
    if (!f) return
    if (items.length + batch.length > 300) return toast('한 시안에 최대 300개까지 추가할 수 있어요.')
    const groupId = batch.length > 1 ? uid() : undefined
    const copies = batch.map((i) => ({
      ...i,
      id: uid(),
      groupId,
      locked: undefined,
      x: i.x + 160,
      y: i.y + 160,
      name: i.name + ' 복사',
    }))
    if (copies.some((i) => i.x > 50000 || i.y > 30000)) return toast('복제 위치가 범위를 벗어났어요.')
    commit(revise({ items: [...items, ...copies] }))
    choose(copies[batch.indexOf(f)].id)
  }
  function remove() {
    if (!f) return
    if (locked) return toast('위치 잠금을 먼저 해제하세요.')
    if (batch.length > 1 && !confirm('선택한 가구 ' + batch.length + '개를 모두 삭제할까요?')) return
    commit(revise({ items: items.filter((i) => !picked.includes(i.id)) }))
    choose()
  }
  function switchTo(n: number) {
    if (n !== active) commit({ ...project, active: n })
    choose()
    compare([])
  }
  function modeTo(m: Mode) {
    setMode(m)
    setDirection(undefined)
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
      if(staging){
        if(k==='escape')cancelItem()
        if(cmd&&['s','d'].includes(k))e.preventDefault()
        return
      }
      if(preview && k==='escape'){cancelFinish();return}
      if(preview && cmd && (k==='s'||k==='d')){
        e.preventDefault()
        toast('비교 중에는 적용 또는 새 시안 저장을 선택하세요.')
        return
      }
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
          const n = e.altKey ? 1 : e.shiftKey ? 100 : 10
          const right = view.current?.screenRight() ?? { x: 1, y: 0 }
          const [dx,dy] = delta[k]
          if(face!==undefined){
            if(dy && batch.length===1 && f.kind!=='rug') shiftZ(f,-n*dy)
            if(dx)edit(wallSlide(f,face,n*dx))
            return
          }
          moveSelection(f,f.x + n * (right.x*dx-right.y*dy),f.y + n * (right.y*dx+right.x*dy))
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
  const touches = useRef(new Map<number, Point>())
  const pinching = useRef(false)
  function down(e: PE<HTMLDivElement>) {
    if (e.pointerType === 'touch') {
      e.currentTarget.setPointerCapture(e.pointerId)
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.current.size > 1 || pinching.current) {
        showLines([])
        pinching.current = true
        const pending = drag.current
        drag.current = null
        if (pending?.moved && (pending.item || pending.builtIn)) setProject(pending.base)
        setIsPanning(false)
        return
      }
    }
    const v = view.current
    if (!v || drag.current || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const start = { x: e.clientX, y: e.clientY },
      ground = v.ground(start.x, start.y)
    const pan = e.button !== 0 || e.metaKey || e.ctrlKey || (e.shiftKey && tool !== 'meter')
    setPanKey(e.metaKey || e.ctrlKey)
    if (pan) setIsPanning(true)
    const disabled = !!staging || mode === 'walk' || pan || tool === 'meter' || tool === 'style' || tool==='styling'
    const interactive =
      !staging && !pan && tool !== 'meter' && tool !== 'style' && tool!=='styling' ? v.pickInteractive(start.x, start.y) : null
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
    const fingers = touches.current
    if (fingers.has(e.pointerId)) {
      const before = [...fingers.values()]
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinching.current) {
        if (before.length === 2) {
          const [a,b] = fingers.values()
          const [c,d] = before
          const from = distance(c,d), to = distance(a,b)
          if (Math.min(from,to) >= 8)
            view.current?.pinch(to/from, (c.x+d.x)/2, (c.y+d.y)/2, (a.x+b.x)/2, (a.y+b.y)/2)
        }
        return
      }
    }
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
    if(pending&&!g.pan){positionItem(v.ground(p.x,p.y),e.altKey);return}
    if (g.item) {
      const here = v.ground(p.x, p.y)
      const baseItems = g.base.layouts[g.base.active].items
      const moving = members(baseItems, g.item, picked.includes(g.item.id) ? picked : [])
      if (moving.some((i) => i.locked)) return
      if(face!==undefined){
        const step=snapSize||1
        const mm=(px:number)=>Math.round(px*v.mmPerPixel()/step)*step
        const patch:Partial<Item>=wallSlide(g.item,face,mm(p.x-g.start.x))
        if(moving.length===1&&g.item.kind!=='rug') patch.z=Math.max(0,Math.min(config.height-g.item.h,itemZ(g.item)-mm(p.y-g.start.y)))
        const moved=transform(baseItems,g.item,moving,patch)
        if(moved)setProject(revise({items:moved},g.base))
        return
      }
      const pin=moving.length===1&&g.item.id===selected?fixed:undefined
      const guides:SnapLine[]=[]
      const next = align(
        { ...g.item, x: pin==='x'?g.item.x:g.item.x + here.x - g.ground.x, y: pin==='y'?g.item.y:g.item.y + here.y - g.ground.y },
        baseItems.filter((i) => !moving.includes(i)),
        snapSize,
        house,
        stick && !e.altKey,guides,pin,moving.length===1,
      )
      showLines(guides)
      const moved = transform(baseItems, g.item, moving, { x: next.x, y: next.y,a:next.a })
      if (moved) {
        if (!picked.includes(next.id)) {
          setExtra([])
          setMulti(false)
          select(next.id)
        }
        setProject(revise({ items: moved }, g.base))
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
    if (e.pointerType === 'touch') {
      if (!touches.current.delete(e.pointerId)) return
      if (pinching.current) {
        if (!touches.current.size) pinching.current = false
        return
      }
    }
    setIsPanning(false)
    setPanKey(e.metaKey || e.ctrlKey)
    const g = drag.current,
      v = view.current
    if (!v || !g || !e.isPrimary) return
    drag.current = null
    if (e.type === 'pointercancel') {
      showLines([])
      if (g.item || g.builtIn) setProject(g.base)
      return
    }
    if(staging){
      if(pending&&!g.pan)positionItem(v.ground(e.clientX,e.clientY),e.altKey)
      return
    }
    showLines([])
    if(!g.moved&&!g.pan&&f&&tool==='detail'&&mode!=='walk'&&!multi&&batch.length===1&&!locked){
      const bounds=e.currentTarget.getBoundingClientRect()
      const tag=v.gapTags.find(t=>Math.abs(e.clientX-bounds.left-t.x)<=18&&Math.abs(e.clientY-bounds.top-t.y)<=12)
      if(tag){setGapTag(tag);return}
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
      if(!g.moved && multi && f){toggleExtra(g.item);return}
      if (g.moved) {
        if(g.base===project){toast('잠금 또는 이동 범위를 확인하세요.');return}
        remember(g.base)
        save(project)
        if(multi)return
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
    } else if (!g.moved && !g.pan && tool === 'style') {
      if(bathroom){setFinishCategory('bath');setBathCategory(v.part(e.clientX,e.clientY)?.role==='floor'?'floor':'wall');return}
      const part = v.part(e.clientX, e.clientY)
      if (part && (part.role === 'wall' || part.role === 'floor')) {
        paint(part.id)
        setFinishCategory('partial')
      }
    } else if (!g.moved && !g.pan && mode !== 'walk') {
      if (tool === 'meter') {
        const p = e.altKey ? g.ground : v.snapMeasure(g.ground)
        if (points.length === 1 && e.shiftKey) {
          if (Math.abs(p.x - points[0].x) < Math.abs(p.y - points[0].y)) p.x = points[0].x
          else p.y = points[0].y
        }
        mark(points.length === 1 ? [points[0], p] : [p])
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
      v.sync({ ...info, house: h, layout: l, hidden:[],selection:[], selected: '', selectedBuiltIn: '', labels: false })
      await Promise.all([...v.models.values()].map((m) => m.ready))
      return v.image()
    }
    const imgs = [await snap(layout), await snap(layouts[n])]
    versus(n)
    v.sync(info)
    compare(imgs)
  }
  const sync = useStudioCloud({
    project, visible:tool==='files',touring:photos||!!preview||!!staging,
    apply:p=>{
      setDraft(undefined)
      commit(p)
      enable(true)
      choose()
      if(tool==='files')setTool('files')
      toast('클라우드 시안을 열었어요. 실행 취소로 이전 상태를 복구할 수 있어요.')
    }
  })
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
    <main className={preview ? 'with-panel finishTrial' : panel ? 'with-panel' : ''}>
      {photos && (
        <PhotoTour
          cloudOwner={sync.tourOwner}
          decorJob={decorJob}
          initialStation={photoStation}
          project={project}
          pin={pt=>commit(revise({vrPins:[...(layout.vrPins??[]),pt]}))}
          close={() => { setPhotos(false); setPhotoStation(undefined) }}
          live={async (id, headset, station) => {
            setPhotos(false)
            if (!vrMode) toggleVrMode(true)
            const v = view.current
            if (!v) return
            v.sync({ ...info, focus:undefined,face:undefined,hidden:[],mode: "walk", cut: 0, lid: true })
            if(!(station?v.focusStation(id,station):v.focusRoom(id)))toast('이 공간으로 이동할 수 없어요.')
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
          <button title="실행 취소" disabled={!(preview?.past??past.current).length} onClick={() => history(true)}>
            <Undo2 />
          </button>
          <button title="다시 실행" disabled={!(preview?.future??future.current).length} onClick={() => history(false)}>
            <Redo2 />
          </button>
        </div>
        <span className="status" title="이 기기의 브라우저 저장 상태">
          <CloudCheck />
          {status === '저장됨' && savedProject.current !== project ? '저장 중' : status}
        </span>
        <button className="save" aria-label={sync.label || '저장'} title="클라우드 동기화 및 백업" onClick={() => open('files')}>
          <Download />
          {sync.label || '저장 · 로그인'}
        </button>
      </header>
      <div className={room ? "stage focused" : "stage"}>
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
            if(preview||staging)return
            const k = catalog.find((c) => c[0] === e.dataTransfer.getData('text/plain'))
            const product=project.assets?.find(a=>assetKey(a)===e.dataTransfer.getData('text/plain'))
            if(product&&view.current)add(product.kind,view.current.ground(e.clientX,e.clientY),product)
            if (k && view.current) add(k[0], view.current.ground(e.clientX, e.clientY))
          }}
        />
        {preview && <FinishCompare view={view}/>}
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
          {!preview && layouts.length > 1 && (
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
              title="벽 밀착 · 평행 · 중심 · 끝선 · 균등 간격 (Alt로 잠시 끄기)"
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
          <button
            type="button"
            disabled={!!proposed||!!preview}
            title={staging?'먼저 가구를 확정하거나 취소하세요.':proposed ? '미리보기를 새 시안으로 저장하거나 원본을 선택하세요.' : decorJob.status || undefined}
            className={vrMode ? 'on' : ''}
            onClick={() => { setPhotoStation(undefined); setPhotos(true) }}
          >
            실사 VR
          </button>
        </div>
        {!photos && decorJob.progress.visible && (
          <div className={'renderProgress glass' + (decorJob.progress.failed ? ' fail' : '')} role="status" aria-live="polite">
            <div className="renderProgressTop">
              <span className="renderProgressLabel">{decorJob.progress.status}</span>
              {decorJob.progress.busy && <strong className="renderProgressPct">{decorJob.progress.percent}%</strong>}
              <div className="renderProgressActions">
                {decorJob.progress.completedZones.length > 0 && (
                  <button
                    type="button"
                    className="on"
                    onClick={() => {
                      setPhotoStation(decorJob.progress.completedZones.at(-1))
                      setPhotos(true)
                    }}
                  >
                    VR 보기
                  </button>
                )}
                {decorJob.progress.busy ? (
                  <button type="button" onClick={() => void decorJob.cancel()}>
                    취소
                  </button>
                ) : (
                  <button type="button" aria-label="렌더 알림 닫기" onClick={decorJob.dismiss}>
                    <X />
                  </button>
                )}
              </div>
            </div>
            {decorJob.progress.busy && (
              <div className="renderProgressTrack">
                <div
                  className="renderProgressFill"
                  style={{ width: `${Math.max(4, decorJob.progress.percent)}%` }}
                />
              </div>
            )}
          </div>
        )}
        <div className="modes glass">
          {modes.map(([id, name, Icon]) => (
            <button key={id} className={id === mode ? 'activeMode' : ''} onClick={() => modeTo(id)}>
              <Icon />
              {name}
            </button>
          ))}
        </div>
        {mode!=='walk' && !renderError && <div className="roomFocus glass" role="group" aria-label="방 집중 편집">
          <select aria-label="집중할 공간" value={room?.id??''} onChange={e=>focusOnly(e.target.value)}>
            <option value="">방 집중 보기</option>
            {roomList(house).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          {room && <>
            <select aria-label="벽면 정면 보기" value={face??''} onChange={e=>{
              if(tool!=='style')choose()
              if(e.target.value==='')setDirection(undefined)
              else {setMode('3D');setDirection(Number(e.target.value) as Face)}
            }}>
              <option value="">방 전체</option>
              {faces.map((label,i)=><option key={label} value={i}>{label} 벽</option>)}
            </select>
            <button onClick={()=>{open('style');setTool('style');setFinishCategory(bathroom?'bath':'wallpaper')}}>{bathroom?'욕실 마감':'벽지'}</button>
            <button aria-label="집중 보기 종료" onClick={()=>focusOnly('')}>×</button>
          </>}
        </div>}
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
            onClick={() => room ? focusOnly('') : view.current?.reset()}
          >
            <Focus />
          </button>
        </div>
        {mode==='walk'&&!renderError&&!(tool==='space'&&spaceTab==='browse')&&<WalkNavigationMap house={house} items={items} view={view}
          onSelect={id=>{if(!view.current?.focusRoom(id))toast('이 공간으로 이동할 수 없어요.')}}/>}
        {!preview && mode === 'walk' && vrMode && (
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
                    if (!view.current?.focusRoom(id)) toast('이 공간으로 이동할 수 없어요.')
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
        {gapTag && f && (
          <input
            className="gapTag"
            aria-label="도면 간격 mm"
            type="number"
            autoFocus
            min={0}
            step={1}
            defaultValue={gapTag.mm}
            style={{ left: gapTag.x, top: gapTag.y }}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                e.currentTarget.value = String(gapTag.mm)
                e.currentTarget.blur()
              }
            }}
            onBlur={(e) => {
              setGapTag(undefined)
              const mm = e.currentTarget.valueAsNumber
              if (mm === gapTag.mm) return
              const position = clearance(f, items, house, gapTag.side, mm)
              if (position) edit(position)
              else toast('입력한 간격으로 이동할 수 없어요. 반대쪽 여유와 입력값을 확인하세요.')
            }}
          />
        )}
        {hidden.length > 0 && mode !== 'walk' && (
          <button className="revealItems glass" onClick={() => setHidden([])}>
            <Eye />
            숨긴 가구 {hidden.length}개 표시
          </button>
        )}
        {f && !staging &&
          mode !== 'walk' &&
          (() => {
            const z = itemZ(f)
            const maxZ = Math.max(0, house.config.height - f.h)
            const supportZ = supportHeight(f, items, house)
            return (
              <div className="elevate glass" role="group" aria-label="위아래 이동">
                <button
                  type="button"
                  disabled={locked}
                  title="왼쪽으로 이동 (-100 mm)"
                  aria-label="왼쪽으로 이동"
                  onClick={() => shiftXY(f, -1)}
                >
                  <ArrowLeft />
                </button>
                <button
                  type="button"
                  disabled={locked}
                  title="오른쪽으로 이동 (+100 mm)"
                  aria-label="오른쪽으로 이동"
                  onClick={() => shiftXY(f, 1)}
                >
                  <ArrowRight />
                </button>
                {!isRug(f.kind) && (
                  <>
                    <i />
                    <button
                      type="button"
                      title="위로 올리기 (+100 mm)"
                      aria-label="위로 올리기"
                      disabled={locked || z >= maxZ}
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
                      disabled={locked || z <= 0}
                      onClick={() => shiftZ(f, -100)}
                    >
                      <ArrowDown />
                    </button>
                    {supportZ > 0 && z !== supportZ && (
                      <button
                        type="button"
                        className="elevateSnap"
                        disabled={locked}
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
                  disabled={locked}
                  title="90° 회전"
                  aria-label="90도 회전"
                  onClick={() => edit({ a: (f.a + 90) % 360 }, f.id)}
                >
                  <RotateCw />
                </button>
                {!multi&&tool==='detail'&&face===undefined&&<button title="가구 교체" disabled={locked} onClick={startSwap}><ArrowLeftRight/></button>}
                <button title="복제" aria-label="선택 복제" onClick={duplicate}>
                  <Copy />
                </button>
                <button
                  title="좌우 반전"
                  aria-label="좌우 반전"
                  disabled={locked}
                  aria-pressed={!!f.flipped}
                  onClick={() => edit({ flipped: !f.flipped })}
                >
                  <FlipHorizontal2 />
                </button>
                <button
                  title="색상과 재질"
                  aria-label="색상과 재질"
                  onClick={() => document.querySelector('.itemFinish')?.scrollIntoView({ block: 'center' })}
                >
                  <Palette />
                </button>
                <button
                  title={locked ? '위치 잠금 해제' : '위치 잠금'}
                  aria-pressed={locked}
                  onClick={() => batchPatch({ locked: !locked })}
                >
                  {locked ? <Lock /> : <LockOpen />}
                </button>
                <button
                  title="여러 가구 선택"
                  aria-pressed={multi}
                  onClick={() => {
                    setMulti(!multi)
                    setExtra([])
                  }}
                >
                  <Group />
                </button>
                <button
                  title="잠시 숨기기"
                  onClick={() => {
                    setHidden((old) => Array.from(new Set([...old, ...picked])))
                    choose()
                    toast('편집 화면에서만 숨겼어요. 간섭 검사와 VR에는 유지돼요.')
                  }}
                >
                  <EyeOff />
                </button>
                <button title="선택 삭제" disabled={locked} onClick={remove}>
                  <Trash2 />
                </button>
              </div>
            )
          })()}
      </div>
      {panel && (
        <aside key={tool + (tool === 'detail' ? selected : tool === 'builtIn' ? selectedBuiltIn : '')}>
          <div className="panelTitle">
            {preview ? <>
              <h2>마감 비교</h2>
              <button onClick={cancelFinish}>취소</button>
              <button className="copyFinish" onClick={()=>finish(true)} disabled={preview.current===project||layouts.length>=50}
                title={layouts.length>=50?'시안은 최대 50개까지 저장할 수 있어요.':'원본을 유지하고 새 시안으로 저장'}>새 시안 저장</button>
              <button className="primary" onClick={()=>finish(false)} disabled={preview.current===project}>적용</button>
            </> : <>
              <h2>{swapping?'가구 교체':pending?'배치 미리보기':titles[tool]}</h2>
              {tool==='detail'&&f&&!multi&&!staging&&mode!=='walk'&&face===undefined&&
                <button className="swapStart" disabled={locked} onClick={startSwap}>교체</button>}
              {tool==='style'&&!renderError&&<button className="startFinish" disabled={sync.working} title={sync.working?'동기화가 끝나면 비교할 수 있어요.':'현재 마감으로 비교 시작'} onClick={()=>{
                clearSelection()
                setDraft(startTrial(project))
                toast('원본은 그대로예요. 마감을 바꾼 뒤 비교해 보세요.')
              }}><Columns2/>전후 비교</button>}
              <button title="패널 닫기" onClick={() => choose()}>
                <X />
              </button>
            </>}
          </div>
          {tool === 'style' && <FinishNavigation category={finishCategory} bath={bathCategory} onCategory={setFinishCategory} onBath={setBathCategory} />}
          <div className={'body' + (tool === 'style' ? ' finish-body' : '')} ref={tool === 'style' ? finishScroll : undefined}>
            {tool === 'styling' && (
              <Styling
                key={layout.id}
                layout={layout}
                house={house}
                audit={audit}
                guide={g=>{
                  if(g){setVrMode(false);setMode('2D');ceiling(false)}
                  setGuide(g)
                }}
                trial={trial}
                show={showTrial}
                full={layouts.length >= 50}
                focus={(id) => choose(id)}
                save={() => {
                  if (!trial || !proposed || layouts.length >= 50) return
                  const name = trial.palette.name + ' · ' + (layouts.length + 1)
                  commit({
                    ...project,
                    active: layouts.length,
                    layouts: [...layouts, { ...proposed, id: crypto.randomUUID(), name }],
                  })
                  showTrial(undefined)
                  choose()
                  toast(name + ' 저장 완료 · 원본과 가구를 유지했어요.')
                }}
              />
            )}
            {tool==='lib'&&!pending&&face===undefined&&<div className="fineRow">
              <button aria-pressed={ghost} onClick={()=>enableGhost(!ghost)}>배치 미리보기 {ghost?'켜짐':'꺼짐'}</button>
            </div>}
            {swapping&&f&&<Swap original={f} house={house} items={items} assets={project.assets} center={center} onCenter={setCenter}
              model={staging.model} pick={model=>setItem({...staging,model})}/>}
            {pending&&staging&&<div className="fineRow"><span>도면을 눌러 위치를 지정하세요.</span>
              <button onClick={()=>{showLines([]);setItem({...staging,model:{...pending,a:(pending.a+90)%360}})}}>90° 회전</button></div>}
            {staging&&<div className="finePanel">
              <div className="fineRow"><span style={{color:fitStatus?.color}}>{candidate?candidate.name+' · '+fitStatus?.label:'교체할 가구를 선택하세요'}</span>
              <button onClick={cancelItem}>취소</button>
              <button className="primary" disabled={!candidate||fitStatus?.blocked} onClick={applyItem}>{pending?'배치 확정':'교체 확정'}</button></div>
              {fitStatus?.issues.join(' · ')}
            </div>}
            {!swapping&&face===undefined&&(pending||(tool==='detail'&&f&&!locked&&batch.length===1&&mode!=='walk'))&&
              <div className="fineRow">
                {!pending&&(['x','y'] as const).map(k=><button key={k} aria-pressed={fixed===k} title="드래그·방향키 이동 시 해당 좌표 유지"
                  onClick={()=>fix(fixed===k?undefined:k)}>{k==='x'?'X':'Y'} 고정</button>)}
                {mode==='2D'&&zone&&<button aria-pressed={mapOn} onClick={()=>toggleMap(!mapOn)}>가능 위치</button>}
              </div>}
            {sample&&<p>{zone?.name} · 초록 점은 간섭 없는 중심 위치 예시입니다.</p>}
            {tool === 'lib' && !pending && <Library add={add} assets={project.assets??[]} save={assets=>commit({...project,assets})} place={(a,register)=>add(a.kind,undefined,a,register)} />}
            {tool === 'detail' && f && !swapping && (multi || f.groupId || locked) && (
              <section className="batchPanel">
                <strong>
                  {locked ? '위치 잠김 · ' : ''}
                  {batch.length}개 선택
                </strong>
                {multi && (
                  <>
                    <p>도면이나 목록에서 함께 움직일 가구를 선택하세요.</p>
                    <div className="batchList">
                      {items
                        .filter((i) => !hidden.includes(i.id))
                        .map((i) => (
                          <label key={i.id}>
                            <input
                              type="checkbox"
                              checked={picked.includes(i.id)}
                              disabled={i === f || (!!f.groupId && i.groupId === f.groupId)}
                              onChange={() => toggleExtra(i)}
                            />
                            {i.name}
                          </label>
                        ))}
                    </div>
                    {batch.length > 1 && (
                      <button className="wide primary" onClick={() => batchPatch({ groupId: uid() })}>
                        선택한 가구 묶기
                      </button>
                    )}
                  </>
                )}
                {f.groupId && !extra.length && (
                  <button className="wide" onClick={() => batchPatch({ groupId: undefined })}>
                    그룹 해제
                  </button>
                )}
                {batch.length > 1 && (
                  <p>이동·회전·복제·삭제는 함께 적용해요. 높이·마감·좌우 반전은 기준 가구만 변경해요.</p>
                )}
              </section>
            )}
            {tool === 'detail' && f && !swapping && (
              <Detail
                locked={locked}
                combined={batch.length>1}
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
              <SpaceStudio house={house} items={items} assets={project.assets??[]} view={view}
                tab={spaceTab} setTab={setSpaceTab} room={spaceRoom} setRoom={setSpaceRoom}
                move={id=>{
                  if(!id)setSpaceRoom('')
                  if(!view.current?.focusRoom(id||undefined))toast('이 공간에 서 있을 자리가 부족해요.')
                }}
                cut={cut} setCut={n=>{wall(n);setVrMode(false);setMode('3D');ceiling(false)}}
                mirrored={project.mirrored} flip={()=>{
                  commit(flipProject(project));mark([])
                  toast(project.mirrored?'안방을 오른쪽으로 옮겼어요.':'안방을 왼쪽으로 옮겼어요.')
                }}
                labels={labels} setLabels={names} lid={lid} setLid={v=>{setVrMode(false);setMode('3D');ceiling(v)}}
                residents={residents} setResident={(key,v)=>setResidents(r=>({...r,[key]:v}))}
                toggleCover={()=>{
                  const open=view.current?.toggleBayCover()??false
                  bumpCover(n=>n+1)
                  toast(open?'분리수거장 가림막을 올렸어요.':'분리수거장 가림막을 내렸어요.')
                }}
                toggleDoor={id=>{
                  const res=view.current?.toggleDoor(id)
                  bumpCover(n=>n+1)
                  if(res)toast(res.name+' '+(res.open?'열림':'닫힘')+' · '+(res.collisions.length?res.collisions.join(', ')+' — 문과 부딪혀요!':'간섭 없음'))
                }}
                edit={id=>choose('',id)} hasEdits={Object.keys(layout.builtIns??{}).length>0}
                resetBuiltIns={()=>{if(confirm('이 시안의 기존 요소를 모두 원래대로 돌릴까요?'))commit(revise({builtIns:undefined}))}}
              />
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
                  <div className="finish-category-panel" hidden={finishCategory !== 'materials'}>
                  <SampleLibrary protect={preview?.base} project={finishProject} read={readImageDataUrl}
                    apply={(v,add)=>{
                      const next=revise(installSample(layout,house,v,defaultBath()),finishProject)
                      if(add) next.samples=[v,...(finishProject.samples??[])]
                      updateFinish(next)
                      toast(v.target==='paper'?'일반 벽에 적용했어요.':'두 욕실에 함께 적용했어요.')
                    }}
                    remove={id=>updateFinish({...finishProject,samples:finishProject.samples?.filter(v=>v.id!==id)})}/>
                  </div>
                  <div className="finish-category-panel" hidden={finishCategory !== 'sheet'}>
                  <FinishSheet samples={finishProject.samples} house={house} layout={layout} save={brief=>updateFinish(revise({brief},finishProject))}
                    labels={[...wallpaperLabels,['custom','직접 등록'],...tileLabels,...hardwareLabels,...partitionLabels]} />
                  </div>
                  {finishCategory === 'style' && <div className="finish-category-panel" aria-label="전체 스타일 설정">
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
                  </div>}
                  {finishCategory === 'wallpaper' && <div className="finish-category-panel" aria-label="벽지 설정">
                    <h3>벽지 색상</h3>
                    <Swatch
                      name="벽지 색상"
                      value={st.wall}
                      set={(v) => change({ wall: v })}
                    />
                    <div className="wallpaper-color-presets" role="group" aria-label="벽지 추천 색상">
                      {([
                        ['웜 화이트', '#f8f5ee'],
                        ['퓨어 화이트', '#f6f7f8'],
                        ['샌드 베이지', '#ede5d8'],
                        ['그레이지', '#ddd7ce'],
                        ['라이트 그레이', '#e5e7eb'],
                        ['세이지 민트', '#dde5de'],
                      ] as const).map(([label, hex]) => (
                        <button
                          key={hex}
                          type="button"
                          title={`${label} (${hex})`}
                          aria-pressed={st.wall.toLowerCase() === hex}
                          onClick={() => change({ wall: hex })}
                        >
                          <i style={{ background: hex }} />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                    <h3>벽지 질감 · 패턴</h3>
                    <button className="wide" onClick={()=>{change(unify(house,st));toast('부분 벽지를 기본 벽지로 통일했어요.')}}>모든 방 벽지 통일</button>
                    <p>기본 색상과 패턴으로 맞춰요. 타일·아트월과 바닥의 부분 설정은 유지해요.</p>
                    <div className="finish-option-grid">
                      {wallpaperLabels.map(([id, label]) => (
                        <FinishOption key={id} variant={id} label={label} active={(st.wallFinish ?? 'silk') === id}
                          kind="wallpaper" color={st.wall} onClick={() => change({ wallFinish: id, wallImage: undefined })} />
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
                  </div>}
                  {finishCategory === 'bath' && <div className="finish-category-panel finish-bath" aria-label="욕실 설정">
                    <h3>욕실 인테리어</h3>
                    <p>공용·부부 욕실에 함께 적용돼요. 보기 버튼은 시점만 바꿔요.</p>
                    <div className="columns two">
                      <button
                        type="button"
                        onClick={() => {
                          if(room)focusOnly('bath')
                          else if (mode === 'walk') view.current?.reset('bath')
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
                          if(room)focusOnly('ensuite')
                          else if (mode === 'walk') view.current?.reset('ensuite')
                          else {
                            pendingRoom.current = 'ensuite'
                            setMode('walk')
                          }
                        }}
                      >
                        부부 욕실 보기
                      </button>
                    </div>
                    {bathCategory === 'wall' && <div className="finish-bath-panel" aria-label="욕실 벽 설정">
                    <h3>벽 타일</h3>
                    <div className="finish-option-grid">
                      {tileLabels.map(([id, label]) => (
                        <FinishOption key={id} variant={id} label={label} active={bath.wallTile === id}
                          kind="tile" color={bath.wallColor} grout={bath.groutColor} groutWidth={bath.groutWidth} size={bath.wallTileSize} onClick={() => updateBath({ wallTile: id })} />
                      ))}
                    </div>
                    <p>벽 타일 규격 (mm)</p>
                    <div className="finish-option-grid two-up">
                      {tileSizeLabels.map(([id, label]) => (
                        <FinishOption key={id} variant={id} label={label} active={bath.wallTileSize === id}
                          kind="size" color={bath.wallColor} grout={bath.groutColor} onClick={() => updateBath({ wallTileSize: id })} />
                      ))}
                    </div>
                    <Swatch
                      name="욕실 벽 색상"
                      value={bath.wallColor}
                      set={(v) => updateBath({ wallColor: v })}
                    />
                    <section><h3>욕실 추천 조합</h3>
                    <div className="columns two">
                      {combinations.map(([name,v])=><button key={name} className="sample"
                        onClick={()=>updateBath({...v,partition:bath.partition,mirrorLed:bath.mirrorLed})}>
                        <span style={{background:'linear-gradient(130deg,'+v.wallColor+' 50%,'+v.floorColor+' 50%)'}}/>{name}
                      </button>)}
                    </div>
                    </section>
                    </div>}
                    {bathCategory === 'floor' && <div className="finish-bath-panel" aria-label="욕실 바닥 설정">
                    <h3>바닥 타일</h3>
                    <div className="finish-option-grid">
                      {tileLabels.map(([id, label]) => (
                        <FinishOption key={id} variant={id} label={label} active={bath.floorTile === id}
                          kind="tile" color={bath.floorColor} grout={bath.groutColor} groutWidth={bath.groutWidth} size={bath.floorTileSize} onClick={() => updateBath({ floorTile: id })} />
                      ))}
                    </div>
                    <p>바닥 타일 규격 (mm)</p>
                    <div className="finish-option-grid two-up">
                      {tileSizeLabels.map(([id, label]) => (
                        <FinishOption key={id} variant={id} label={label} active={bath.floorTileSize === id}
                          kind="size" color={bath.floorColor} grout={bath.groutColor} onClick={() => updateBath({ floorTileSize: id })} />
                      ))}
                    </div>
                    <Swatch
                      name="욕실 바닥 색상"
                      value={bath.floorColor}
                      set={(v) => updateBath({ floorColor: v })}
                    />
                    </div>}
                    {bathCategory === 'fixtures' && <div className="finish-bath-panel" aria-label="욕실 설비 설정">
                    <h3>욕실 설비 디자인</h3>
                    <p>두 욕실에 함께 적용해요. 욕조는 공용 욕실에만 있어요. 설비 위치와 치수는 그대로 유지해요. 기준 모델 이미지는 공용 욕실의 기본 치수와 니켈 수전을 기준으로 촬영해요.</p>
                    {fixtureKeys.map(k=>(
                      <div className="finish-fixture-section" key={k}>
                        <button className="finish-fixture-toggle" type="button"
                          aria-expanded={openFixture===k} aria-controls={'finish-fixture-'+k}
                          onClick={()=>setOpenFixture(v=>v===k?null:k)}>
                          <span>{fixtureTitles[k]}</span>
                          <small aria-hidden="true">{fixtureName(k,bath.fixtures)}</small>
                          <ChevronDown aria-hidden="true"/>
                        </button>
                        <div id={'finish-fixture-'+k} hidden={openFixture!==k}>
                          {openFixture===k&&<div className="finish-option-grid" role="group" aria-label={fixtureTitles[k]}>
                            {Object.entries(fixtureOptions[k]).map(([id,label])=>(
                              <FinishOption key={id} kind={k} variant={id} label={label}
                                active={(bath.fixtures?.[k]??'standard')===id} color={bath.hardware}
                                onClick={()=>updateBath({fixtures:{...bath.fixtures,[k]:id}})} />
                            ))}
                          </div>}
                        </div>
                      </div>
                    ))}
                    <button className="wide" onClick={()=>updateBath({fixtures:undefined})}>설비 디자인 초기화</button>
                    </div>}
                    {bathCategory === 'other' && <div className="finish-bath-panel" aria-label="욕실 기타 설정">
                    <h3>수전 · 하드웨어</h3>
                    <div className="finish-option-grid two-up">
                      {hardwareLabels.map(([id, label]) => (
                        <FinishOption key={id} variant={id} label={label} active={bath.hardware === id}
                          kind="hardware" onClick={() => updateBath({ hardware: id })} />
                      ))}
                    </div>
                    <p>샤워 파티션</p>
                    <div className="finish-option-grid">
                      {partitionLabels.map(([id, label]) => (
                        <FinishOption key={id} variant={id} label={label} active={bath.partition === id}
                          kind="partition" onClick={() => updateBath({ partition: id })} />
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
                    {bath.mirrorLed && (
                      <div className="finish-option-grid">
                        {([3000, 4000, 6000] as const).map((v) => (
                          <FinishOption
                            key={v}
                            kind="led"
                            variant={String(v)}
                            label={v + ' K'}
                            active={(bath.ledKelvin ?? 3000) === v}
                            onClick={() => updateBath({ ledKelvin: v })}
                          />
                        ))}
                      </div>
                    )}
                    <p>거울 아래 선반 · 깊이</p>
                    <div className="finish-option-grid">
                      {([0,100,150] as const).map(v=><FinishOption key={v} kind="shelf" variant={String(v)}
                        label={v?v+' mm':'선반 없음'} active={(bath.shelfDepth??0)===v}
                        onClick={()=>updateBath({shelfDepth:v})}/>)}
                    </div>
                    <section><h3>공통 줄눈</h3>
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
                    </section>
                    </div>}
                  </div>}
                  {finishCategory === 'partial' && <div className="finish-category-panel" aria-label="부분 마감 설정">
                    <h3>부분 마감</h3>
                    <p>3D/1인칭 화면에서 특정 벽면이나 바닥을 누르면 그 면만 벽지/타일을 바꿀 수 있어요.</p>
                    {!surface && <div className="finish-empty"><MousePointer2/><b>변경할 벽이나 바닥을 선택해 주세요.</b></div>}
                    {surface === 'bath' || surface === 'ensuite' ? <><p>욕실 바닥은 두 욕실에 함께 적용돼요.</p><button className="wide" onClick={()=>{setFinishCategory('bath');setBathCategory('floor')}}>욕실 바닥 설정 열기</button></> : surface && (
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
                        <div className="finish-option-grid">
                          {(['silk', 'temba', 'wainscot', 'concrete'] as WallpaperPattern[]).map((wp) => (
                            <FinishOption key={wp} kind="wallpaper" variant={wp}
                              color={sf?.color ?? st.overrides[surface] ?? st.wall}
                              label={wallpaperLabels.find((x) => x[0] === wp)?.[1] ?? wp}
                              active={sf?.wallpaper === wp && !sf?.tile}
                              onClick={() => updateSurface({ wallpaper: wp, tile: undefined })} />
                          ))}
                          {(['porcelain', 'marble', 'terrazzo'] as TilePattern[]).map((tl) => (
                            <FinishOption key={tl} kind="tile" variant={tl}
                              color={sf?.color ?? st.overrides[surface] ?? st.wall} size={sf?.tileSize} grout={sf?.groutColor??bath.groutColor} groutWidth={sf?.groutWidth??bath.groutWidth}
                              label={tileLabels.find((x) => x[0] === tl)?.[1] ?? tl}
                              active={sf?.tile === tl}
                              onClick={() => updateSurface({ tile: tl })} />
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
                  </div>}
                </>
              )
            })()}
            {tool === 'light' && (
              <>
                <LightingPanel layout={layout} preview={lighting} set={previewLight} full={layouts.length>=50} save={()=>{
                  if(!lightTrial || !lighting?.lighting || layouts.length>=50)return
                  const name = times[lighting.lighting.period].name+' · '+(layouts.length+1)
                  commit({...project,active:layouts.length,layouts:[...layouts,{...lightTrial,id:uid(),name}]})
                  previewLight(undefined)
                  toast(name+' 저장 완료 · 원본은 유지했어요.')
                }}/>
                {!lighting && !st.lighting && (['light', 'warm', 'sun'] as const).map((key, i) => (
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
            {sync.panel}
            {tool === 'files' && (
              <>
                <p>
                  브라우저에도 자동 저장돼요. JSON 백업은 별도로 보관할 수 있어요.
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
