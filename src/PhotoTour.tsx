import { capture360, reference } from './tour-reference.ts'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Viewer, EquirectangularAdapter } from '@photo-sphere-viewer/core'
import '@photo-sphere-viewer/core/index.css'
import { readTour, saveTour } from './store.ts'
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
} from 'lucide-react'
import { build, type House } from './architecture.ts'
import { initial, type Project } from './project.ts'
import { shot, revision, zones, zoneNames, type Zone } from './tour-data.ts'
import living from './panoramas/living.jpg?inline'
import kitchen from './panoramas/kitchen.jpg?inline'
import base from './panoramas/base.json'
import { NavigationMap } from './NavigationMap.tsx'
import { sameMapGeometry, type MapPlan } from './map-data.ts'
import './tour.css'

const original: Partial<Record<Zone, string>> = { living, kitchen }
const rad = Math.PI / 180
type Camera = ReturnType<typeof shot>
type RenderCapture={revision:string;camera:Camera;plan:MapPlan}
type RenderResult={id:Zone;width:number;dataUrl:string;capture:RenderCapture}
function floorPlan(h: House) {
  return {
    w: h.w,
    d: h.d,
    rooms: h.rooms,
    parts: h.parts.filter((p) => p.role === 'wall' || p.role === 'frame'),
  }
}
type Capture = {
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
function approvedCapture(entry: Entry | undefined, zone: Zone) {
  const current = entry?.current
  return current && (current.source === 'imported' || current.source === 'blender' || current.source === 'legacy' || !original[zone])
    ? current
    : undefined
}
const template = initial()
const baseline = floorPlan(build(template.config, template.doorWidths, template.mirrored))
const camera = (id: Zone, proj: Project) => {
  const fromBase = (base.cameras as Camera[]).find((c) => c.id === id)
  if (fromBase) return fromBase
  return shot(proj, id, 1600)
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
function dataUrlToBlob(dataUrl: string) {
  const [header, body] = dataUrl.split(',')
  const mime = header.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg'
  const bin = atob(body)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
async function blobToCapture(
  blob: Blob,
  width: number,
  project: Project,
  id: Zone,
  point: Camera,
  meta?: RenderCapture,
): Promise<Capture> {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const nextZone = point.links[0] ?? (id === 'living' ? 'kitchen' : 'living')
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
      other: meta ? point : shot(project, nextZone, point.height),
      thumbnail: thumbnail(img, point.yaw),
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
async function photo(file: File, project: Project, id: Zone, height: number): Promise<Capture> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 48 * 1024 ** 2)
    throw Error('48MB 이하의 JPG, PNG, WebP를 선택해 주세요.')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (img.width !== 2 * img.height || img.width > 8192 || img.width < 1024)
      throw Error('가로 1,024~8,192px의 2:1 파노라마만 등록할 수 있어요.')
    const point = shot(project, id, height)
    const nextZone = point.links[0] ?? (id === 'living' ? 'kitchen' : 'living')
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
      other: shot(project, nextZone, height),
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
function PhotoNavigationMap({viewer,point,plan,cameras,onSelect,disabled,stale}:{viewer:RefObject<Viewer|null>;point:Camera;plan:ReturnType<typeof floorPlan>;cameras:Camera[];onSelect:(id:Zone)=>void;disabled:boolean;stale:boolean}) {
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
  return <NavigationMap className="photo-navigation-map" house={plan} selected={point.id}
    pose={{x:point.x,y:point.y,yaw,walk:true,fov:point.fov}} stations={cameras}
    allowed={zones} disabled={disabled} onSelect={id=>{if(zones.includes(id as Zone))onSelect(id as Zone)}}
    label={zoneNames[point.id]} note={stale?'촬영 당시 도면':'촬영 지점 이동'} />
}
export function PhotoTour({
  project,
  close,
  live,
}: {
  project: Project
  close: () => void
  live: (id: Zone, headset: boolean, station?: {x:number;y:number;yaw:number}) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    host = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null)
  const markers = useRef<Partial<Record<Zone, HTMLButtonElement | null>>>({})
  const [id, room] = useState<Zone>('living'),
    [settings, edit] = useState(false),
    [map, showMap] = useState(true)
  const [loaded, found] = useState(false)
  const [entries, update] = useState<Partial<Record<Zone, Entry>>>({}),
    [artifactShots, setArtifactShots] = useState<Partial<Record<Zone, Capture>>>({}),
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
    key = (z: Zone) => 'studio-vr-v1:' + layout.id + ':' + z
  const rev = useMemo(() => revision(project), [project])
  const liveKey = `${rev}:${id}:${height}`
  const liveCap = liveShots[liveKey]
  const entry = entries[id]
  const approved = approvedCapture(entry, id)
  const localArtifact = rev !== base.revision ? artifactShots[id] : undefined
  // Revision changes mark a photograph stale; they must never replace an approved image.
  const activeCapture = draft ?? approved ?? localArtifact ?? (original[id] ? undefined : liveCap)
  const usingLocalArtifact = !draft && !approved && !!localArtifact
  const usingLiveCapture = !draft && !approved && !localArtifact && !original[id] && !!liveCap
  const stale = (activeCapture?.rev ?? base.revision) !== rev
  const currentPlan = useMemo(()=>floorPlan(build(project.config,project.doorWidths,project.mirrored,layout.builtIns)),[project.config,project.doorWidths,project.mirrored,layout.builtIns])
  const destinations = useMemo(()=>zones.map(z=>{
    const saved=approvedCapture(entries[z],z)??(rev!==base.revision?artifactShots[z]:undefined)??(original[z]?undefined:liveShots[`${rev}:${z}:${height}`])
    if(saved)return {camera:saved.camera,plan:saved.plan}
    if(original[z])return {camera:camera(z,project),plan:baseline}
    try{return {camera:shot(project,z,height),plan:currentPlan}}catch{return undefined}
  }).filter((v):v is {camera:Camera;plan:ReturnType<typeof floorPlan>}=>!!v),[entries,artifactShots,liveShots,project,rev,height,currentPlan])
  const point = activeCapture?.camera ?? destinations.find(v=>v.camera.id===id)?.camera ?? camera(id,project)
  const primaryLink = point.links[0] ?? (id === 'living' ? 'kitchen' : 'living')
  const plan = activeCapture?.plan ?? (original[id] ? baseline : currentPlan)
  // Never overlay a station computed for a different floor-plan revision.
  const allCameras=useMemo(()=>destinations.filter(v=>sameMapGeometry(v.plan,plan)).map(v=>v.camera),[destinations,plan])
  const src = useImage(original[id], activeCapture)
  const adjKey = `${rev}:${primaryLink}:${height}`
  const adjCap =
    approvedCapture(entries[primaryLink], primaryLink) ??
    (rev !== base.revision ? artifactShots[primaryLink] : undefined) ??
    (original[primaryLink] ? undefined : liveShots[adjKey])
  const adjacent = useImage(original[primaryLink], adjCap)
  const needAutoLive =
    loaded &&
    (rev === base.revision || artifactsChecked) &&
    !draft &&
    !approved &&
    !localArtifact &&
    !original[id] &&
    !liveCap

  // Retain the last requested destination while the panorama is crossfading.
  const queued = useRef<Zone | null>(null)
  const go = (next: Zone) => {
    if (saving || blenderBusy || draft) return
    if (loading) {
      queued.current = next
      return
    }
    if (next === id) {
      viewer.current?.rotate({ yaw: point.yaw * rad, pitch: point.pitch * rad })
      return
    }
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
    Promise.all(zones.map(async (z) => [z, await readTour<Entry>(key(z))] as const))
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
    if (rev === base.revision) {
      setArtifactsChecked(true)
      return
    }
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
          const loadedCaps: Partial<Record<Zone, Capture>> = {}
          for (const item of data.results) {
            try {
              const blob = dataUrlToBlob(item.dataUrl)
              if(!item.capture||item.capture.camera.id!==item.id)continue
              const cap = await blobToCapture(blob, item.width, project, item.id, item.capture.camera,item.capture)
              loadedCaps[item.id] = { ...cap, source: 'blender' }
            } catch {
              // Skip invalid room artifact while preserving valid rooms.
            }
          }
          if (active) setArtifactShots(loadedCaps)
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
        const fullCap = await blobToCapture(cap.blob, cap.width, project, id, cap.camera)
        if (!active) return
        setLiveShots((prev) => ({ ...prev, [liveKey]: { ...fullCap, source: 'live3d' } }))
      })
      .catch(() => {
        if (active) {
          fail(true)
          warn('실시간 360° 파노라마를 생성하지 못했어요.')
          wait(false)
        }
      })
    return () => {
      active = false
    }
  }, [needAutoLive, liveKey, project, id, height])
  const readyToDisplay = loaded && (!!approved || !!draft || artifactsChecked)
  useEffect(() => {
    if (!readyToDisplay || !src) return
    const v = viewer.current!
    let active = true
    wait(true)
    fail(false)
    v.setPanorama(src, {
      position: { yaw: point.yaw * rad, pitch: point.pitch * rad },
      zoom: Math.round(((90 - point.fov) / 61) * 100),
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
  }, [src, point, readyToDisplay])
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
      for (const linkId of point.links) {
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
  }, [point, allCameras, loading, settings, map, immersive, draft])
  async function save(change: Entry, targetZone: Zone = id) {
    busy(true)
    try {
      await saveTour(key(targetZone), change)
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
  async function runBlenderRender(targetZones: Zone[], quality: '2k' | '4k' | '8k') {
    if (!loaded || !blenderOk || blenderBusy || saving || draft) return
    setBlenderBusy(true)
    warn('')
    setRenderMsg(`Blender Cycles 준비 중 (${targetZones.length}개 공간)...`)
    const poll = window.setInterval(async () => {
      try {
        const st = (await fetch('/api/render-tour/status').then((r) => r.json())) as {
          done?: number
          total?: number
          currentZone?: Zone
        }
        if (st.total) {
          const zLabel = st.currentZone ? zoneNames[st.currentZone] : ''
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
      const nextEntries: Partial<Record<Zone, Entry>> = { ...entries }
      const nextArtifacts: Partial<Record<Zone, Capture>> = { ...artifactShots }
      for (const item of json.results) {
        const blob = dataUrlToBlob(item.dataUrl)
        if(!item.capture||item.capture.camera.id!==item.id||item.capture.revision!==rev)throw Error('촬영 위치 정보가 일치하지 않아요.')
        const cap = await blobToCapture(blob, item.width, project, item.id, item.capture.camera,item.capture)
        const nextEntry: Entry = { ...nextEntries[item.id], candidate: { ...cap, source: 'blender' } }
        await saveTour(key(item.id), nextEntry)
        nextEntries[item.id] = nextEntry
        nextArtifacts[item.id] = { ...cap, source: 'blender' }
      }
      update(nextEntries)
      setArtifactShots(nextArtifacts)
      edit(true)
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
  const toLive=(headset:boolean)=>{
    const station=sameMapGeometry(plan,currentPlan)?{x:point.x,y:point.y,yaw:viewer.current?.getPosition().yaw??point.yaw*rad}:undefined
    live(id,headset,station)
  }
  const exit = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    close()
  }
  const reset = () => {
    preview(undefined)
    edit(false)
    warn('')
  }
  function download() {
    if (!src) return
    const link = document.createElement('a')
    link.download =
      zoneNames[id] +
      '-360vr.' +
      (activeCapture?.image.type === 'image/png'
        ? 'png'
        : activeCapture?.image.type === 'image/webp'
          ? 'webp'
          : 'jpg')
    link.href = src
    link.click()
  }
  const headingStatus = draft
    ? '검수 대기'
    : approved
      ? (approved.source === 'blender' ? '등록 이미지 · Blender' : approved.source === 'imported' ? '등록 이미지 · 사용자 승인' : '등록 이미지 · 출처 미확인') +
        (stale ? ' · 갱신 필요' : ' · ' + layout.name)
      : usingLocalArtifact
        ? 'Blender Cycles · ' + layout.name + (stale ? ' · 갱신 필요' : '')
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
        if (settings || draft) reset()
        else exit()
      }}
    >
      <div className="tourFrame" aria-busy={loading || needAutoLive}>
        <div className="tourImage" ref={host} />

        {!loading &&
          !broken &&
          !draft &&
          !immersive &&
          point.links.filter(linkId=>allCameras.some(c=>c.id===linkId)).map((linkId) => (
            <button
              key={linkId}
              ref={(el) => {
                markers.current[linkId] = el
              }}
              className="tourSpot"
              aria-label={zoneNames[linkId] + ' 이동'}
              onClick={() => go(linkId)}
            >
              <ArrowUp />
              <span>{zoneNames[linkId]}</span>
            </button>
          ))}
        {!immersive && (
          <>
            <div className="tourHeading">
              <button className="tourGlass" title="VR 나가기" aria-label="VR 나가기" onClick={exit}>
                <ArrowLeft /> 편집기
              </button>
              <div>
                <strong>{zoneNames[id]}</strong>
                <span>{renderMsg || headingStatus}</span>
              </div>
            </div>
            <div className="tourTools tourGlass">
              {blenderOk && (
                <button
                  disabled={!loaded || blenderBusy || saving || !!draft}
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
              <button title="360° VR 저장" aria-label="360° VR 저장" onClick={download}>
                <Download />
              </button>
              <button
                title="이미지 관리"
                aria-label="이미지 관리"
                aria-pressed={settings}
                onClick={() => edit(!settings)}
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
            {map && !settings && !draft && (
              <PhotoNavigationMap viewer={viewer} point={point} plan={plan} cameras={allCameras}
                onSelect={go} disabled={loading||saving||blenderBusy||!loaded} stale={stale}/>
            )}
            {!draft && (
              <div className="tourNav vr-bar tourGlass">
                <div className="vr-rooms">
                  {zones.map((z) => {
                    const thumb =
                      approvedCapture(entries[z], z)?.thumbnail ??
                      (rev !== base.revision ? artifactShots[z]?.thumbnail : undefined) ??
                      original[z] ??
                      liveShots[`${rev}:${z}:${height}`]?.thumbnail
                    return (
                      <button key={z} aria-pressed={id === z} onClick={() => go(z)}>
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
                  <strong>{zoneNames[id]} 파노라마</strong>
                  <button aria-label="닫기" onClick={() => edit(false)}>
                    <X />
                  </button>
                </div>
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
                {blenderOk && (
                  <>
                    <button
                      disabled={saving || blenderBusy}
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
                      전 공간(7개) Blender 참고 렌더 (4K)
                    </button>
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
                      shot(project, id, height)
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
                <small>등록 이미지는 이 브라우저에 저장됩니다.</small>
              </section>
            )}
            {draft && (
              <div className="tourReview tourGlass">
                <button disabled={saving} onClick={reset}>
                  취소
                </button>
                <button
                  disabled={saving || loading || broken}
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
            onClick={() => hide(!immersive)}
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
