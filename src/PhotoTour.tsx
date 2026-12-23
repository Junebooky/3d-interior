import {PanoramaSplit} from './PanoramaSplit.tsx'
import {useTourCloud} from './useTourCloud.tsx'
import { isDecor } from './decor.ts'
import { TourPosition } from './TourPosition.tsx'
import { capture360, reference } from './tour-reference.ts'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Viewer, EquirectangularAdapter } from '@photo-sphere-viewer/core'
import '@photo-sphere-viewer/core/index.css'
import { decorKey, readTour, saveTour } from './store.ts'
import {
  ArrowLeft,
  ArrowUp,
  Download,
  Expand,
  Glasses,
  Map as MapIcon,
  Settings2,
  X,
  RefreshCw,
  Move3d,
  Check,
  Upload,
  Eye,
  EyeOff,
  Shrink,
  Sparkles,
  Columns2,
} from 'lucide-react'
import { build, type House } from './architecture.ts'
import { initial, type Project } from './project.ts'
import { tourShot, tourStations, stationIdsFor, sideStations, stationRoom, stationName, stationLabel, isStation, comparableViews, revision, zones, zoneNames, type Zone, type StationId, type TourCamera } from './tour-data.ts'
import living from './panoramas/living.jpg?inline'
import kitchen from './panoramas/kitchen.jpg?inline'
import base from './panoramas/base.json'
import { NavigationMap } from './NavigationMap.tsx'
import { sameMapGeometry, type MapPlan } from './map-data.ts'
import './tour.css'

const original: Partial<Record<StationId, string>> = { living, kitchen }
const rad = Math.PI / 180
type Camera = TourCamera
type RenderCapture={revision:string;camera:Camera;plan:MapPlan}
export type RenderResult={id:StationId;width:number;dataUrl:string;capture:RenderCapture}
function floorPlan(h: House) {
  return {
    w: h.w,
    d: h.d,
    rooms: h.rooms,
    parts: h.parts.filter((p) => p.role === 'wall' || p.role === 'frame'),
  }
}
export type Capture = {
  plan: ReturnType<typeof floorPlan>
  camera: Camera
  rev: string
  image: Blob
  width: number
  other: Camera
  thumbnail: string
  source?: 'imported' | 'blender' | 'live3d' | 'legacy'
}
type Entry = { current?: Capture; previous?: Capture; candidate?: Capture }

// Older records had no provenance: automatic Blender renders and user uploads
// shared the same slot. Preserve them for review, but prefer the bundled original
// where available until the user explicitly approves a replacement.
function approvedCapture(entry: Entry | undefined, zone: StationId) {
  const current = entry?.current
  return current && (current.source === 'imported' || current.source === 'blender' || current.source === 'legacy' || !original[zone])
    ? current
    : undefined
}
const template = initial()
const baseline = floorPlan(build(template.config, template.doorWidths, template.mirrored))
const camera = (id: StationId, proj: Project) => {
  const fromBase = (base.cameras as Camera[]).find((c) => c.id === id)
  if (fromBase) return fromBase
  return tourShot(proj, id, 1600)
}
function thumbnail(img: HTMLImageElement, yaw: number) {
  const c = document.createElement('canvas')
  c.width = 200
  c.height = 126
  const ctx = c.getContext('2d')!
  const w = img.width * 0.24,
    h = (w * c.height) / c.width
  for (const dx of [-1, 0, 1])
    ctx.drawImage(
      img,
      (dx + 0.5 + yaw / 360) * img.width - w / 2,
      img.height * 0.55 - h / 2,
      w,
      h,
      0,
      0,
      c.width,
      c.height,
    )
  return c.toDataURL('image/jpeg', 0.82)
}
export function dataUrlToBlob(dataUrl: string) {
  const [header, body] = dataUrl.split(',')
  const mime = header.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg'
  const bin = atob(body)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
export async function blobToCapture(
  blob: Blob,
  width: number,
  project: Project,
  point: Camera,
  meta?: RenderCapture,
  verify4k=false,
): Promise<Capture> {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if(verify4k && (img.naturalWidth!==4096||img.naturalHeight!==2048))throw Error("4K 파노라마 규격을 확인하세요.")
    return {
      plan: meta?.plan ?? floorPlan(
        build(
          project.config,
          project.doorWidths,
          project.mirrored,
          project.layouts[project.active].builtIns,
        ),
      ),
      camera: point,
      rev: meta?.revision ?? revision(project),
      image: blob,
      width: width || img.naturalWidth,
      other: point,
      thumbnail: thumbnail(img, point.yaw),
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
async function photo(file: File, project: Project, id: StationId, height: number): Promise<Capture> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 48 * 1024 ** 2)
    throw Error('48MB 이하의 JPG, PNG, WebP를 선택해 주세요.')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (img.width !== 2 * img.height || img.width > 8192 || img.width < 1024)
      throw Error('가로 1,024~8,192px의 2:1 파노라마만 등록할 수 있어요.')
    const point = tourShot(project, id, height)
    return {
      plan: floorPlan(
        build(
          project.config,
          project.doorWidths,
          project.mirrored,
          project.layouts[project.active].builtIns,
        ),
      ),
      camera: point,
      rev: revision(project),
      source: 'imported',
      image: new Blob([await file.arrayBuffer()], { type: file.type }),
      width: img.width,
      other: point,
      thumbnail: thumbnail(img, point.yaw),
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
function useImage(url?: string, photo?: Capture) {
  const src = useMemo(() => (photo ? URL.createObjectURL(photo.image) : (url ?? '')), [photo, url])
  useEffect(
    () => () => {
      if (src.startsWith('blob:')) URL.revokeObjectURL(src)
    },
    [src],
  )
  return src
}
function PhotoNavigationMap({viewer,point,plan,cameras,onSelect,disabled,stale}:{viewer:RefObject<Viewer|null>;point:Camera;plan:ReturnType<typeof floorPlan>;cameras:Camera[];onSelect:(id:StationId)=>void;disabled:boolean;stale:boolean}) {
  const [yaw,setYaw]=useState(point.yaw*rad)
  useEffect(()=>{
    const v=viewer.current
    if(!v)return
    setYaw(point.yaw*rad)
    let last=NaN
    const draw=()=>{
      if(disabled)return
      const next=v.getPosition().yaw
      if(!Number.isFinite(next)||Math.abs(next-last)<.005)return
      last=next
      setYaw(next)
    }
    draw()
    v.addEventListener('render',draw)
    return ()=>v.removeEventListener('render',draw)
  },[viewer,point,disabled])
  return <NavigationMap className="photo-navigation-map" house={plan} selected={stationRoom(point.id)} activeStation={point.id}
    pose={{x:point.x,y:point.y,yaw,walk:true,fov:point.fov}} stations={cameras.map(c=>({...c,label:stationName(c.id)}))}
    allowed={zones} disabled={disabled} onSelect={id=>{if(isStation(id))onSelect(id)}}
    label={stationName(point.id)} note={stale?'촬영 당시 도면':'촬영 지점 이동'} />
}
export function PhotoTour({
  cloudOwner,
  decorJob,
  project,
  pin,
  close,
  live,
}: {
  project: Project
  cloudOwner?:string
  decorJob:{generation:number;status:string}
  pin:(point:{room:string;x:number;y:number})=>void
  close: () => void
  live: (id: Zone, headset: boolean, station?: {x:number;y:number;yaw:number}) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    host = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null)
  const markers = useRef<Partial<Record<StationId, HTMLButtonElement | null>>>({})
  const [id, room] = useState<StationId>('living'),
    [settings, edit] = useState(false),
    [map, showMap] = useState(true)
  const [positioning,position]=useState(false)
  const [request,ask]=useState<StationId>()
  const [loaded, found] = useState(false)
  const [failedLive,setFailedLive]=useState('')
  const [compareMode,setCompareMode]=useState<'candidate'|'previous'|'layout'|''>('')
  const [otherLayout,compareLayout]=useState<{name:string;cap:Capture}>()
  const [compareSide,setCompareSide]=useState<'before'|'after'|'split'>('before')
  const preserveView=useRef<{yaw:number;pitch:number;zoom:number}|null>(null)
  const [entries, update] = useState<Partial<Record<StationId, Entry>>>({}),
    [artifactShots, setArtifactShots] = useState<Partial<Record<StationId, Capture>>>({}),
    [artifactsChecked, setArtifactsChecked] = useState(false),
    [liveShots, setLiveShots] = useState<Record<string, Capture>>({}),
    [draft, preview] = useState<Capture>()
  const [broken, fail] = useState(false),
    [notice, warn] = useState(''),
    [height, eye] = useState(1600),
    [full, fullscreen] = useState(false)
  const [immersive, hide] = useState(false),
    [loading, wait] = useState(true),
    [saving, busy] = useState(false)
  const [blenderOk, setBlenderOk] = useState(false),
    [blenderBusy, setBlenderBusy] = useState(false),
    [renderMsg, setRenderMsg] = useState('')
  const layout = project.layouts[project.active],
    key = (z: StationId) => {
      const pin=z.includes('-pin-')?layout.vrPins?.[Number(z.split('-')[2])-1]:undefined
      return 'studio-vr-v1:' + layout.id + ':' + z + (pin?':'+pin.x+':'+pin.y:'')
    }
  const rev = useMemo(() => revision(project), [project])
  const stationIds=useMemo(()=>stationIdsFor(project),[project])
  const detail=(z:StationId)=>z.includes('-pin-') || sideStations.some(v=>v===z)
  const liveKey = `${rev}:${id}:${height}`
  const liveCap = liveShots[liveKey]
  const entry = entries[id]
  const approved = approvedCapture(entry, id)
  const candidateFor=(z:StationId)=>{
    const cap=entries[z]?.candidate
    return detail(z)&&cap?.rev===rev&&cap.source==='blender'?cap:undefined
  }
  const [decorShots, setDecorShots] = useState<Partial<Record<StationId,Capture>>>({})
  const decorShot=decorShots[id]?.rev===rev?decorShots[id]:undefined
  useEffect(()=>{
    if(!layout.items.some(f=>isDecor(f.kind)))return
    let active=true
    Promise.all(zones.map(async z=>[z,await readTour<Capture>(decorKey(layout.id ?? String(project.active),z))] as const))
      .then(rows=>{if(active)setDecorShots(Object.fromEntries(rows.filter(([,c])=>c?.rev===rev)))})
      .catch(()=>{})
    return ()=>{active=false}
  },[layout,rev,decorJob.generation])
  const artifactFor = (z:StationId) => candidateFor(z)
    ?? (artifactShots[z]?.rev===rev && (rev!==base.revision||!original[z]) ? artifactShots[z] : undefined)
    ?? (decorShots[z]?.rev===rev ? decorShots[z] : undefined)
    ?? ((rev!==base.revision||!original[z]) ? artifactShots[z] : undefined)
  const remote = useTourCloud(cloudOwner,project,id,rev,approved,blobToCapture,c=>{preview(c);edit(false);warn('')})
  const localArtifact = remote.image ?? artifactFor(id)
  // Revision changes mark a photograph stale; they must never replace an approved image.
  const activeCapture = draft ?? approved ?? localArtifact ?? (original[id] ? undefined : liveCap)
  const usingLocalArtifact = !draft && !approved && !!localArtifact
  const usingLiveCapture = !draft && !approved && !localArtifact && !original[id] && !!liveCap
  const stale = (activeCapture?.rev ?? base.revision) !== rev
  const currentPlan = useMemo(()=>floorPlan(build(project.config,project.doorWidths,project.mirrored,layout.builtIns)),[project.config,project.doorWidths,project.mirrored,layout.builtIns])
  const planned=useMemo(()=>tourStations(project,height),[project,height])
  const destinations = useMemo(()=>stationIds.map(z=>{
    const saved=approvedCapture(entries[z],z)??artifactFor(z)??(original[z]?undefined:liveShots[`${rev}:${z}:${height}`])
    if(saved)return {camera:saved.camera,plan:saved.plan}
    if(original[z])return {camera:camera(z,project),plan:baseline}
    const cam=planned.find(c=>c.id===z)
    return cam?{camera:cam,plan:currentPlan}:undefined
  }).filter((v):v is {camera:Camera;plan:ReturnType<typeof floorPlan>}=>!!v),[entries,decorShots,artifactShots,liveShots,project,rev,height,currentPlan,planned])
  const point = activeCapture?.camera ?? destinations.find(v=>v.camera.id===id)?.camera ?? camera(stationRoom(id),project)
  const primaryLink = point.links[0] ?? (id === 'living' ? 'kitchen' : 'living')
  const plan = activeCapture?.plan ?? (original[id] ? baseline : currentPlan)
  // Never overlay a station computed for a different floor-plan revision.
  const allCameras=useMemo(()=>destinations.filter(v=>sameMapGeometry(v.plan,plan)).map(v=>v.camera),[destinations,plan])
  const roomId=stationRoom(id)
  const matches=(c:Camera)=>planned.some(v=>v.id===c.id&&v.x===c.x&&v.y===c.y&&v.height===c.height)
  const missing=planned.filter(c=>stationRoom(c.id)===roomId&&detail(c.id)&&!approvedCapture(entries[c.id],c.id)&&!candidateFor(c.id)&&!artifactShots[c.id]&&!remote.available(c.id)).map(c=>c.id)
  const roomStations=destinations.filter(v=>stationRoom(v.camera.id)===roomId)
  const hotspotIds=[...new Set([...point.links,...allCameras.filter(c=>c.id!==id&&stationRoom(c.id)===roomId).map(c=>c.id)])].filter(link=>link!==id&&allCameras.some(c=>c.id===link)&&(!detail(link)||!!approvedCapture(entries[link],link)||!!artifactShots[link]||!!candidateFor(link)||remote.available(link)))
  const alternative=compareMode==='layout'?otherLayout?.cap:compareMode==='candidate'?entry?.candidate:compareMode==='previous'?entry?.previous:undefined
  const canCompare=(c?:Capture)=>!!c&&c.image!==activeCapture?.image&&!!(activeCapture||original[id])&&comparableViews(point,c.camera)&&sameMapGeometry(plan,c.plan)
  const compared=canCompare(alternative)?alternative:undefined
  const shownCapture=compareSide==='after'&&compared?compared:activeCapture
  const shownPoint=shownCapture?.camera??point
  const src = useImage(original[id], shownCapture)
  const adjKey = `${rev}:${primaryLink}:${height}`
  const adjCap =
    approvedCapture(entries[primaryLink], primaryLink) ??
    artifactFor(primaryLink) ??
    (original[primaryLink] ? undefined : liveShots[adjKey])
  const adjacent = useImage(original[primaryLink], adjCap)
  const needAutoLive =
    loaded &&
    artifactsChecked &&
    !draft &&
    !approved &&
    !localArtifact &&
    !original[id] &&
    !liveCap && failedLive!==liveKey

  // Retain the last requested destination while the panorama is crossfading.
  const queued = useRef<StationId | null>(null)
  const go = (next: StationId, previewOnly=false) => {
    if (saving || blenderBusy || draft) return
    if(!destinations.some(v=>v.camera.id===next))return
    if (loading) {
      queued.current = next
      return
    }
    if (next!==id && detail(next) && !previewOnly && !approvedCapture(entries[next],next) && !candidateFor(next) && !artifactShots[next] && !remote.available(next)){
      warn('')
      ask(next)
      return
    }
    if (next === id) {
      if(broken&&!activeCapture&&!original[id]){setFailedLive('');wait(true);return}
      viewer.current?.rotate({ yaw: point.yaw * rad, pitch: point.pitch * rad })
      return
    }
    setCompareMode('');setCompareSide('before')
    const v=viewer.current
    preserveView.current=next.includes('-pin-')&&stationRoom(next)===roomId&&v?{...v.getPosition(),zoom:v.getZoomLevel()}:null
    edit(false)
    warn('')
    wait(true)
    room(next)
  }
  useEffect(() => {
    if (loading || !queued.current) return
    const next = queued.current
    queued.current = null
    go(next)
  }, [loading])
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    const change = () => fullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    let active = true
    Promise.all(stationIds.map(async (z) => [z, await readTour<Entry>(key(z))] as const))
      .then((data) => {
        if (active) update(Object.fromEntries(data))
      })
      .catch(() => {
        if (active) warn('저장한 이미지를 열 수 없어 기본 시안을 표시합니다.')
      })
      .finally(() => {
        if (active) found(true)
      })
    fetch('/api/render-tour/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { available?: boolean } | null) => {
        if (active && data?.available) setBlenderOk(true)
      })
      .catch(() => {})
    return () => {
      active = false
      d.close()
      document.removeEventListener('fullscreenchange', change)
    }
  }, [])
  useEffect(() => {
    let active = true
    setArtifactsChecked(false)
    fetch('/api/render-tour/artifacts')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        async (
          data: {
            ok?: boolean
            revision?: string
            results?: RenderResult[]
          } | null,
        ) => {
          if (!active || !data?.ok || !data.results?.length) return
          const ordered = [...data.results].sort((a, b) => (a.id === id ? -1 : b.id === id ? 1 : 0))
          const loadedCaps: Partial<Record<StationId, Capture>> = {}
          let released = false
          for (const item of ordered) {
            try {
              if(!isStation(item.id)||!item.capture?.camera)continue
              if(detail(item.id)&&(!matches(item.capture.camera)||!sameMapGeometry(item.capture.plan,currentPlan)))continue
              const blob = dataUrlToBlob(item.dataUrl)
              if(!item.capture||item.capture.camera.id!==item.id)continue
              const cap = await blobToCapture(blob, item.width, project, item.capture.camera,item.capture)
              loadedCaps[item.id] = { ...cap, source: 'blender' }
              if (active && ordered.length > 7 && item.id === id && !released) {
                released = true
                setArtifactShots({ ...loadedCaps })
                setArtifactsChecked(true)
              }
            } catch {
              // Skip invalid room artifact while preserving valid rooms.
            }
          }
          if (active) setArtifactShots({ ...loadedCaps })
        },
      )
      .catch(() => {})
      .finally(() => {
        if (active) setArtifactsChecked(true)
      })
    return () => {
      active = false
    }
  }, [rev])
  useEffect(() => {
    const root = host.current!
    const v = (viewer.current = new Viewer({
      container: root,
      navbar: false,
      mousewheel: false,
      keyboard: false,
      adapter: [EquirectangularAdapter, { useXmpData: false, resolution: 128 }],
      minFov: 29,
      maxFov: 90,
      loadingTxt: '공간을 불러오는 중',
      defaultZoomLvl: 36,
    }))
    const zoom = (e: WheelEvent) => {
      e.preventDefault()
      v.zoom(Math.max(0, Math.min(100, v.getZoomLevel() + e.deltaY * (e.deltaMode ? 2 : 0.065))))
    }
    root.addEventListener('wheel', zoom, { passive: false })
    return () => {
      viewer.current = null
      root.removeEventListener('wheel', zoom)
      v.destroy()
    }
  }, [])
  // A temporary live capture is only allowed when no photograph is available.
  useEffect(() => {
    if (!needAutoLive) return
    let active = true
    wait(true)
    capture360(project, id, height)
      .then(async (cap) => {
        if (!active) return
        const fullCap = await blobToCapture(cap.blob, cap.width, project, cap.camera)
        if (!active) return
        setLiveShots((prev) => ({ ...prev, [liveKey]: { ...fullCap, source: 'live3d' } }))
      })
      .catch(() => {
        if (active) {
          fail(true)
          setFailedLive(liveKey)
          warn('실시간 360° 파노라마를 생성하지 못했어요. 다른 지점을 선택해 주세요.')
          wait(false)
        }
      })
    return () => {
      active = false
    }
  }, [needAutoLive, liveKey, project, id, height])
  const readyToDisplay = loaded && (!!approved || !!draft || (rev === base.revision && !!original[id]) || artifactsChecked)
  useEffect(() => {
    if (!readyToDisplay || !src) return
    const v = viewer.current!
    let active = true
    wait(true)
    fail(false)
    const keep=preserveView.current
    preserveView.current=null
    v.setPanorama(src, {
      position: keep?{yaw:keep.yaw,pitch:keep.pitch}:{ yaw: shownPoint.yaw * rad, pitch: shownPoint.pitch * rad },
      zoom: keep?.zoom??Math.round(((90 - shownPoint.fov) / 61) * 100),
      transition: { speed: 520, rotation: false },
      showLoader: false,
    })
      .then((ok) => {
        if (active && ok) wait(false)
      })
      .catch(() => {
        if (active) {
          fail(true)
          warn('파노라마를 열 수 없어요. 다른 이미지로 교체해 주세요.')
          wait(false)
        }
      })
    return () => {
      active = false
    }
  }, [src, shownPoint, readyToDisplay])
  useEffect(() => {
    if (loading || !adjacent) return
    if ((adjCap?.width ?? 4096) > 4096 && window.innerWidth < 800) return
    const img = new Image()
    img.src = adjacent
    img.decode().catch(() => {})
    return () => {
      img.removeAttribute('src')
    }
  }, [loading, adjacent])
  useEffect(() => {
    const v = viewer.current!
    const draw = () => {
      const p = v.getPosition()
      for (const linkId of hotspotIds) {
        const el = markers.current[linkId]
        const target = allCameras.find((c) => c.id === linkId)
        if (!el || !target) continue
        const shotAngle = Math.atan2(target.x - point.x, point.y - target.y)
        const pitch = -Math.atan2(point.height, Math.hypot(point.x - target.x, point.y - target.y))
        const dot =
          Math.cos(shotAngle - p.yaw) * Math.cos(pitch) * Math.cos(p.pitch) +
          Math.sin(pitch) * Math.sin(p.pitch)
        const xy = v.dataHelper.sphericalCoordsToViewerCoords({ yaw: shotAngle, pitch })
        el.style.visibility =
          dot > 0.01 && xy.x > 30 && xy.x < innerWidth - 30 && xy.y > 40 && xy.y < innerHeight - 15
            ? 'visible'
            : 'hidden'
        el.style.left = xy.x + 'px'
        el.style.top = xy.y + 'px'
      }
    }
    if (!loading) draw()
    v.addEventListener('render', draw)
    return () => v.removeEventListener('render', draw)
  }, [point, allCameras, loading, settings, map, immersive, draft,compareMode,hotspotIds.join(',')])
  async function save(change: Entry, targetZone: StationId = id) {
    busy(true)
    try {
      await saveTour(key(targetZone), change)
      if(remote.auto && draft && change.current===draft && draft.rev===rev && (draft.source==='blender'||draft.source==='imported'))void remote.upload(draft)
      update((prev) => ({ ...prev, [targetZone]: change }))
      if (targetZone === id) {
        preview(undefined)
        warn('')
        edit(false)
      }
    } catch {
      warn('저장 공간이 부족하거나 브라우저가 저장을 차단했어요.')
    } finally {
      busy(false)
    }
  }
  async function runBlenderRender(targetZones: StationId[], quality: '2k' | '4k' | '8k') {
    if (!targetZones.length || !loaded || !blenderOk || blenderBusy || saving || draft || compareMode) return
    setBlenderBusy(true)
    warn('')
    setRenderMsg(`Blender Cycles 준비 중 (${targetZones.length}개 공간)...`)
    const poll = window.setInterval(async () => {
      try {
        const st = (await fetch('/api/render-tour/status').then((r) => r.json())) as {
          done?: number
          total?: number
          currentZone?: StationId
        }
        if (st.total) {
          const zLabel = st.currentZone&&isStation(st.currentZone) ? stationName(st.currentZone) : ''
          setRenderMsg(`Blender 참고 렌더링 중 · ${st.done ?? 0}/${st.total} (${zLabel})`)
        }
      } catch {
        // Ignore transient poll errors while Blender runs.
      }
    }, 900)
    try {
      const resp = await fetch('/api/render-tour', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: { ...project, assets: undefined }, zones: targetZones, height, quality }),
      })
      const json = (await resp.json()) as {
        ok?: boolean
        error?: string
        results?: RenderResult[]
      }
      if (!resp.ok || !json.ok || !json.results?.length) {
        throw new Error(json.error || 'Blender 렌더링 결과를 받지 못했어요.')
      }
      if(json.results.length!==targetZones.length||!targetZones.every(z=>json.results!.some(r=>r.id===z&&r.capture?.camera.id===z&&r.capture.revision===rev&&(!detail(z)||matches(r.capture.camera)))))throw Error('요청한 시점과 렌더링 결과가 달라 저장하지 않았어요.')
      const nextEntries: Partial<Record<StationId, Entry>> = { ...entries }
      const nextArtifacts: Partial<Record<StationId, Capture>> = { ...artifactShots }
      for (const item of json.results) {
        const blob = dataUrlToBlob(item.dataUrl)
        if(!item.capture||item.capture.camera.id!==item.id||item.capture.revision!==rev)throw Error('촬영 위치 정보가 일치하지 않아요.')
        const cap = await blobToCapture(blob, item.width, project, item.capture.camera,item.capture)
        const nextEntry: Entry = { ...nextEntries[item.id], candidate: { ...cap, source: 'blender' } }
        await saveTour(key(item.id), nextEntry)
        nextEntries[item.id] = nextEntry
        nextArtifacts[item.id] = { ...cap, source: 'blender' }
      }
      update(nextEntries)
      setArtifactShots(nextArtifacts)
      if(request && targetZones.includes(request)){
        wait(true)
        const v=viewer.current
        if(request.includes('-pin-')&&v)preserveView.current={...v.getPosition(),zoom:v.getZoomLevel()}
        room(request)
        ask(undefined)
        edit(false)
      }else edit(true)
      preview(undefined)
      warn('참고 렌더를 저장했어요. 기존 VR 이미지는 그대로 유지됩니다.')
    } catch (err) {
      warn((err as Error).message || 'Blender 렌더링에 실패했어요.')
    } finally {
      window.clearInterval(poll)
      setBlenderBusy(false)
      setRenderMsg('')
    }
  }
  const switchComparison=(side:'before'|'after'|'split')=>{
    if(loading||!compared||side===compareSide)return
    const v=viewer.current
    if(v&&(side==='after'||compareSide==='after')){const p=v.getPosition();preserveView.current={yaw:p.yaw,pitch:p.pitch,zoom:v.getZoomLevel()}}
    setCompareSide(side)
  }
  const toLive=(headset:boolean)=>{
    const station=!broken&&sameMapGeometry(plan,currentPlan)?{x:point.x,y:point.y,yaw:viewer.current?.getPosition().yaw??point.yaw*rad}:undefined
    live(roomId,headset,station)
  }
  const exit = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    close()
  }
  const reset = () => {
    setCompareMode('');setCompareSide('before');preserveView.current=null
    preview(undefined)
    edit(false)
    warn('')
  }
  function download() {
    if (!src) return
    const link = document.createElement('a')
    link.download =
      stationName(id) +
      '-360vr.' +
      (shownCapture?.image.type === 'image/png'
        ? 'png'
        : shownCapture?.image.type === 'image/webp'
          ? 'webp'
          : 'jpg')
    link.href = src
    link.click()
  }
  const headingStatus = compareMode ? (compareSide==='before'?'기준 이미지 · 동일 시점 비교':'비교 이미지 · 동일 시점 비교') : broken ? '이미지를 열 수 없어요' : draft
    ? '검수 대기'
    : approved
      ? (approved.source === 'blender' ? '등록 이미지 · Blender' : approved.source === 'imported' ? '등록 이미지 · 사용자 승인' : '등록 이미지 · 출처 미확인') +
        (stale ? ' · 갱신 필요' : ' · ' + layout.name)
      : usingLocalArtifact
        ? remote.image ? '클라우드 원본 · ' + layout.name : 'Blender Cycles · ' + layout.name + (stale ? ' · 갱신 필요' : '')
        : usingLiveCapture
          ? '실시간 360° · 임시 3D'
          : 'Blender · 기본 시안 A' + (stale ? ' · 갱신 필요' : '')
  return (
    <dialog
      className="photoTour"
      ref={dialog}
      aria-label="실사 VR"
      onCancel={(e) => {
        e.preventDefault()
        if(positioning||request){position(false);ask(undefined)}
        else if (settings || draft || compareMode) reset()
        else exit()
      }}
    >
      <div className="tourFrame" aria-busy={loading || needAutoLive}>
        <div className="tourImage" ref={host} />
        {compared&&compareSide==='split'&&!loading&&<PanoramaSplit primary={viewer} image={compared.image}/>}
        {positioning && (
          <div className="tourPinShade">
            <TourPosition
              project={project}
              start={planned.find((c) => c.id === id) ?? tourShot(project, roomId, height)}
              cameras={planned}
              close={() => position(false)}
              save={(pt) => {
                const next = roomId + '-pin-' + ((layout.vrPins?.length ?? 0) + 1)
                if (!isStation(next)) return
                pin({ ...pt, room: roomId })
                position(false)
                ask(next)
              }}
            />
          </div>
        )}
        {request && (
          <div className="tourPinShade">
            <section className="tourPinCard tourGlass" aria-label="새 시점 보기">
              <header>
                <strong>{stationName(request)}</strong>
                <button aria-label="새 시점 닫기" onClick={() => ask(undefined)}>
                  <X />
                </button>
              </header>
              <p>아직 이 위치의 실사 이미지가 없어요. 현재 시안의 가구와 마감을 그대로 촬영해요.</p>
              {blenderOk ? (
                <>
                  {(['4k', '8k'] as const).map((q) => (
                    <button
                      key={q}
                      className={q === '4k' ? 'pinPrimary' : ''}
                      disabled={blenderBusy}
                      onClick={() => void runBlenderRender([request], q)}
                    >
                      Blender 실사 렌더 · {q.toUpperCase()}
                    </button>
                  ))}
                </>
              ) : (
                <p>
                  실사 촬영은 Blender가 설치된 로컬 편집기에서 가능해요. 미리보기의 이미지 관리에서
                  파노라마를 직접 등록할 수도 있어요.
                </p>
              )}
              <button
                disabled={blenderBusy}
                onClick={() => {
                  ask(undefined)
                  go(request, true)
                }}
              >
                임시 3D로 위치 확인
              </button>
              <p role="status">{renderMsg || notice}</p>
            </section>
          </div>
        )}
        {!loading &&
          !broken &&
          !draft &&
          !immersive &&
          !compareMode && hotspotIds.map((linkId) => (
            <button
              key={linkId}
              ref={(el) => {
                markers.current[linkId] = el
              }}
              className="tourSpot"
              aria-label={stationName(linkId) + ' 이동'}
              onClick={() => go(linkId)}
            >
              <ArrowUp />
              <span>{stationName(linkId)}</span>
            </button>
          ))}
        {!immersive && (
          <>
            <div className="tourHeading">
              <button className="tourGlass" title="VR 나가기" aria-label="VR 나가기" onClick={exit}>
                <ArrowLeft /> 편집기
              </button>
              <div>
                <strong>{stationName(id)}</strong>
                <span>{renderMsg || (remote.working?'클라우드 원본 처리 중':remote.message && !settings ? remote.message : '') || (decorShot && approved && stale ? '소품 4K 준비 완료 · 이미지 관리에서 검토' : decorJob.status && !decorShot && !compareMode && !draft && !decorJob.status.endsWith('완료') ? decorJob.status : headingStatus)}</span>
              </div>
            </div>
            <div className="tourTools tourGlass">
              {blenderOk && (
                <button
                  disabled={!loaded || blenderBusy || saving || !!draft || !!compareMode || !planned.some(c=>c.id===id)}
                  aria-label="Blender 참고 렌더"
                  title="현재 방 Blender 참고 렌더 (4K)"
                  onClick={() => runBlenderRender([id], '4k')}
                >
                  <Sparkles />
                </button>
              )}
              <button
                aria-label="미니 평면도"
                aria-pressed={map}
                title="미니 평면도"
                onClick={() => showMap(!map)}
              >
                <MapIcon />
              </button>
              <button title="360° VR 저장" aria-label="360° VR 저장" disabled={loading||!src} onClick={download}>
                <Download />
              </button>
              <button
                title="이미지 관리"
                aria-label="이미지 관리"
                aria-pressed={settings}
                onClick={() => {setCompareMode('');setCompareSide('before');edit(!settings)}}
              >
                <Settings2 />
              </button>
              {document.fullscreenEnabled && (
                <button
                  aria-label="전체화면"
                  title="전체화면"
                  onClick={async () => {
                    try {
                      if (full) await document.exitFullscreen()
                      else await host.current!.parentElement!.requestFullscreen()
                    } catch {
                      warn('전체화면을 열 수 없어요.')
                    }
                  }}
                >
                  {full ? <Shrink /> : <Expand />}
                </button>
              )}
            </div>
            {map && !settings && !draft && !compareMode && (
              <PhotoNavigationMap viewer={viewer} point={point} plan={plan} cameras={allCameras}
                onSelect={go} disabled={loading||saving||blenderBusy||!loaded} stale={stale}/>
            )}
            {!draft&&!settings&&!compareMode&&roomStations.length>0&&<div className="tourStations tourGlass" role="group" aria-label="공간 내 촬영 지점">
              <button disabled={loading||saving||blenderBusy||!loaded||!planned.some(c=>c.id===roomId)} onClick={()=>{warn('');position(true)}}>＋ 시점 추가<small>5 cm 단위</small></button>
              {roomStations.map(({camera:c})=><button key={c.id} type="button" disabled={loading||saving||blenderBusy} aria-pressed={id===c.id} onClick={()=>go(c.id)}>{stationLabel(c.id)}<small>{approvedCapture(entries[c.id],c.id)?'등록 이미지':remote.available(c.id)?'클라우드':artifactFor(c.id)?'Blender':original[c.id]?'등록 이미지':detail(c.id)?'촬영 가능':'3D 미리보기'}</small></button>)}
            </div>}
            {!draft&&!settings&&compareMode&&compared&&<div className="tourCompare tourGlass" role="group" aria-label="동일 시점 비교">
              <button disabled={loading} aria-pressed={compareSide==='before'} onClick={()=>switchComparison('before')}>기준 이미지</button>
              <button disabled={loading} aria-pressed={compareSide==='after'} onClick={()=>switchComparison('after')}>{compareMode==='layout'?otherLayout?.name:compareMode==='previous'?'이전 이미지':'참고 렌더'}</button>
              <button disabled={loading} aria-pressed={compareSide==='split'} onClick={()=>switchComparison('split')}>좌우 분할</button>
              <button disabled={loading} aria-label="비교 닫기" onClick={()=>{switchComparison('before');setCompareMode('')}}><X/></button>
            </div>}
            {!draft && !compareMode && (
              <div className="tourNav vr-bar tourGlass">
                <div className="vr-rooms">
                  {zones.map((z) => {
                    const thumb =
                      approvedCapture(entries[z], z)?.thumbnail ??
                      artifactFor(z)?.thumbnail ??
                      original[z] ?? artifactShots[z]?.thumbnail ??
                      liveShots[`${rev}:${z}:${height}`]?.thumbnail
                    return (
                      <button key={z} aria-pressed={roomId === z} onClick={() => go(z)}>
                        {thumb ? (
                          <img
                            src={thumb}
                            alt=""
                            style={{ objectPosition: z === 'living' ? '93% center' : '47% center' }}
                          />
                        ) : (
                          <span className="tourThumbFallback" aria-hidden="true">
                            {zoneNames[z]}
                          </span>
                        )}
                        {zoneNames[z]}
                      </button>
                    )
                  })}
                </div>
                <button title="실시간 3D" aria-label="실시간 3D" disabled={loading||saving||blenderBusy} onClick={() => toLive(false)}>
                  <Move3d />
                </button>
                <button title="WebXR 헤드셋" aria-label="WebXR 헤드셋" disabled={loading||saving||blenderBusy} onClick={() => toLive(true)}>
                  <Glasses />
                </button>
              </div>
            )}
            {settings && (
              <section className="tourSettings tourGlass">
                <div>
                  <strong>{stationName(id)} 파노라마</strong>
                  <button aria-label="닫기" onClick={() => edit(false)}>
                    <X />
                  </button>
                </div>
                {remote.panel}
                {!!(activeCapture||original[id])&&remote.comparisons.map(({name,load,key})=>
                  <button key={key} disabled={loading||saving||blenderBusy||remote.working} onClick={async()=>{
                    const cap=await load()
                    if(!cap)return
                    if(!canCompare(cap)){warn('도면이나 시점이 달라 비교할 수 없어요.');return}
                    compareLayout({name,cap});setCompareMode('layout');setCompareSide('split');edit(false)
                  }}>{name} · 같은 위치에서 비교</button>)}
                <p>
                  {usingLiveCapture
                    ? '등록 이미지가 없어 임시 3D 화면을 표시해요. 실사 파노라마를 등록해 주세요.'
                    : stale
                      ? '현재 배치와 다를 수 있어요. 기존 이미지는 유지하며 새 파노라마는 직접 승인할 때만 교체합니다.'
                      : '현재 시안과 연결된 이미지예요. 새 참고 렌더가 자동으로 교체하지 않아요.'}
                </p>
                <small>
                  {activeCapture?.width ?? 4096} × {(activeCapture?.width ?? 4096) / 2} px · 눈높이 {point.height} mm
                </small>
                <label>
                  새 촬영 높이 (mm)
                  <input
                    type="number"
                    step="50"
                    min="400"
                    max={project.config.height - 51}
                    value={height}
                    onChange={(e) => eye(e.target.valueAsNumber || 0)}
                  />
                </label>
                {(canCompare(entry?.candidate)||canCompare(entry?.previous))&&<button disabled={loading||saving||blenderBusy} onClick={()=>{setCompareMode(canCompare(entry?.candidate)?'candidate':'previous');setCompareSide('before');edit(false)}}><Columns2/> 동일 시점 비교</button>}
                {(entry?.candidate||entry?.previous)&&!canCompare(entry?.candidate)&&!canCompare(entry?.previous)&&<small>촬영 위치나 도면이 달라 직접 비교할 수 없어요.</small>}
                {blenderOk && (
                  <>
                    <button
                      disabled={saving || blenderBusy || !planned.some(c=>c.id===id)}
                      onClick={() => runBlenderRender([id], '2k')}
                    >
                      <Sparkles />
                      현재 방 Blender 참고 렌더 (2K)
                    </button>
                    <button
                      disabled={saving || blenderBusy}
                      onClick={() => runBlenderRender([id], '4k')}
                    >
                      <Sparkles />
                      현재 방 Blender 참고 렌더 (4K)
                    </button>
                    <button
                      disabled={saving || blenderBusy}
                      onClick={() => runBlenderRender([id], '8k')}
                    >
                      <Sparkles />
                      현재 방 Blender 최종 렌더 (8K)
                    </button>
                    <button
                      disabled={saving || blenderBusy}
                      onClick={() => runBlenderRender([...zones], '4k')}
                    >
                      <Sparkles />
                      기본 7개 공간 Blender 참고 렌더 (4K)
                    </button>
                    {missing.length > 0 && (
                      <button disabled={saving || blenderBusy} onClick={() => runBlenderRender(missing, '4k')}>
                        <Sparkles /> 새 시점만 실사 렌더 (4K) · {missing.length}곳
                      </button>
                    )}
                    {planned.filter(c=>stationRoom(c.id)===roomId).length>1&&<button disabled={saving||blenderBusy} onClick={()=>runBlenderRender(planned.filter(c=>stationRoom(c.id)===roomId).map(c=>c.id),'4k')}><Sparkles/> 이 공간의 촬영 지점 렌더 (4K)</button>}
                  </>
                )}
                <p>
                  도면 위쪽을 정면으로 렌더링한 2:1 이미지를 선택하세요. 등록 전 구조와 이음새를 확인할
                  수 있어요.
                </p>
                <button
                  disabled={saving || blenderBusy}
                  onClick={() => {
                    const link = document.createElement('a')
                    try {
                      tourShot(project, id, height)
                      link.href = URL.createObjectURL(
                        new Blob([JSON.stringify(project)], { type: 'application/json' }),
                      )
                      link.download = 'studio-' + height + '.json'
                      link.click()
                      setTimeout(() => URL.revokeObjectURL(link.href), 1500)
                    } catch {
                      warn('촬영 위치나 높이를 확인해 주세요.')
                    }
                  }}
                >
                  <Download />
                  렌더링용 시안 저장
                </button>
                <button
                  disabled={saving || blenderBusy}
                  onClick={async () => {
                    busy(true)
                    try {
                      const link = document.createElement('a')
                      link.download = id + '-3d.png'
                      link.href = await reference(project, id, height)
                      link.click()
                    } catch {
                      warn('촬영 위치와 브라우저의 그래픽 설정을 확인해 주세요.')
                    } finally {
                      busy(false)
                    }
                  }}
                >
                  <Download />
                  현재 3D 참조 이미지 저장
                </button>
                <label className="tourUpload">
                  <Upload />
                  파노라마 교체
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={saving || blenderBusy}
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      e.target.value = ''
                      busy(true)
                      try {
                        preview(await photo(file, project, id, height))
                        warn('')
                        edit(false)
                      } catch (err) {
                        warn(err instanceof Error ? err.message : '이미지를 읽을 수 없어요.')
                      } finally {
                        busy(false)
                      }
                    }}
                  />
                </label>
                {decorShot && (
                  <button disabled={saving||blenderBusy} onClick={()=>{preview(decorShot);edit(false);warn('')}}>
                    <Sparkles/> 소품 반영본 검토 (4K)
                  </button>
                )}
                {entry?.candidate && (
                  <button
                    disabled={saving || blenderBusy}
                    onClick={() => { preview(entry.candidate); edit(false); warn('') }}
                  >
                    <Eye /> Blender 참고 이미지 검토
                  </button>
                )}
                {entry?.current && !approved && (
                  <button
                    disabled={saving || blenderBusy}
                    onClick={() => { preview({ ...entry.current!, source: 'legacy' }); edit(false); warn('') }}
                  >
                    <Eye /> 기존 등록 이미지 검토
                  </button>
                )}
                {entry?.current && (
                  <button
                    disabled={saving || blenderBusy}
                    onClick={() => save({ ...entry, current: entry.previous ? { ...entry.previous, source: entry.previous.source ?? 'legacy' } : undefined, previous: entry.current })}
                  >
                    <RefreshCw />
                    {entry.previous ? '이전 이미지 복원' : '기본 이미지 복원'}
                  </button>
                )}
                {!entry?.current && entry?.previous && (
                  <button
                    disabled={saving || blenderBusy}
                    onClick={() => save({ ...entry, current: { ...entry.previous!, source: entry.previous!.source ?? 'legacy' }, previous: undefined })}
                  >
                    등록 이미지 복원
                  </button>
                )}
                <small>{cloudOwner?'이 기기의 승인본은 클라우드 원본보다 먼저 표시돼요.':'이 브라우저에 저장돼요. 기기 간 공유는 저장 메뉴에서 시안을 먼저 동기화하세요.'}</small>
              </section>
            )}
            {draft && (
              <div className="tourReview tourGlass">
                {cloudOwner&&draft.rev===rev&&(draft.source==='blender'||draft.source==='imported')&&<label className="tourAuto"><input type="checkbox" checked={!!remote.auto} onChange={e=>remote.toggle(e.target.checked)}/>원본 동기화</label>}
                <button disabled={saving} onClick={reset}>
                  취소
                </button>
                <button
                  disabled={saving || loading || broken || remote.working}
                  onClick={() => save({ ...entry, current: draft, previous: draft.image === entry?.current?.image ? entry?.previous : entry?.current, candidate: draft.image === entry?.candidate?.image ? undefined : entry?.candidate })}
                >
                  <Check />
                  현재 시안으로 등록
                </button>
              </div>
            )}
          </>
        )}
        {!draft && (
          <button
            className="tourHide tourGlass"
            title="화면 도구 전환"
            aria-label="화면 도구 전환"
            onClick={() => {setCompareMode('');setCompareSide('before');hide(!immersive)}}
          >
            {immersive ? <Eye /> : <EyeOff />}
          </button>
        )}
        {notice && (
          <div className="tourNotice tourGlass" role="alert">
            {notice}
            <button onClick={() => warn('')}>
              <X />
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}
