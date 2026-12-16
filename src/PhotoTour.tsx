import { reference } from './tour-reference.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Viewer, EquirectangularAdapter } from '@photo-sphere-viewer/core'
import '@photo-sphere-viewer/core/index.css'
import { readTour, saveTour } from './store.ts'
import {
  ArrowLeft,
  ArrowUp,
  Download,
  Expand,
  Glasses,
  Map,
  Settings2,
  X,
  RefreshCw,
  Move3d,
  Check,
  Upload,
  Eye,
  EyeOff,
  Shrink,
} from 'lucide-react'
import { build, type House } from './architecture.ts'
import { initial, type Project } from './project.ts'
import { shot, revision, zones, type Zone } from './tour-data.ts'
import living from './panoramas/living.jpg?inline'
import kitchen from './panoramas/kitchen.jpg?inline'
import base from './panoramas/base.json'
import './tour.css'

const original = { living, kitchen }
const names = { living: '거실', kitchen: '주방' }
const rad = Math.PI / 180
type Camera = ReturnType<typeof shot>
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
}
type Entry = { current?: Capture; previous?: Capture }
const template = initial()
const baseline = floorPlan(build(template.config, template.doorWidths, template.mirrored))
const camera = (id: Zone) => base.cameras.find((c) => c.id === id)! as Camera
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
      image: new Blob([await file.arrayBuffer()], { type: file.type }),
      width: img.width,
      other: shot(project, id === 'living' ? 'kitchen' : 'living', height),
      thumbnail: thumbnail(img, point.yaw),
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
function useImage(url: string, photo?: Capture) {
  const src = useMemo(() => (photo ? URL.createObjectURL(photo.image) : url), [photo, url])
  useEffect(
    () => () => {
      if (src.startsWith('blob:')) URL.revokeObjectURL(src)
    },
    [src],
  )
  return src
}
export function PhotoTour({
  project,
  close,
  live,
}: {
  project: Project
  close: () => void
  live: (id: Zone, headset: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    host = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null)
  const marker = useRef<HTMLButtonElement>(null),
    cone = useRef<SVGGElement>(null)
  const [id, room] = useState<Zone>('living'),
    [settings, edit] = useState(false),
    [map, showMap] = useState(true)
  const [loaded, found] = useState(false)
  const [entries, update] = useState<Partial<Record<Zone, Entry>>>({}),
    [draft, preview] = useState<Capture>()
  const [broken, fail] = useState(false),
    [notice, warn] = useState(''),
    [height, eye] = useState(1600),
    [full, fullscreen] = useState(false)
  const [immersive, hide] = useState(false),
    [loading, wait] = useState(true),
    [saving, busy] = useState(false)
  const layout = project.layouts[project.active],
    key = (z: Zone) => 'studio-vr-v1:' + layout.id + ':' + z
  const other = id === 'living' ? 'kitchen' : 'living'
  const rev = useMemo(() => revision(project), [project])
  const entry = entries[id],
    current = draft ?? entry?.current
  const stale = (current?.rev ?? base.revision) !== rev
  const point = current?.camera ?? camera(id),
    target = current?.other ?? camera(other)
  const plan = current?.plan ?? baseline
  const src = useImage(original[id], current)
  const adjacent = useImage(original[other], entries[other]?.current)
  const shotAngle = Math.atan2(target.x - point.x, point.y - target.y)
  // Retain the last requested destination while the panorama is crossfading.
  const queued = useRef<Zone | null>(null)
  const go = (next: Zone) => {
    if (saving || draft) return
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
    return () => {
      active = false
      d.close()
      document.removeEventListener('fullscreenchange', change)
    }
  }, [])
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
  useEffect(() => {
    if (!loaded) return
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
  }, [src, point, loaded])
  useEffect(() => {
    if (loading) return
    if ((entries[other]?.current?.width ?? 4096) > 4096 && window.innerWidth < 800) return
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
      cone.current?.setAttribute(
        'transform',
        'rotate(' + p.yaw / rad + ' ' + point.x + ' ' + point.y + ')',
      )
      const el = marker.current
      if (!el) return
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
    if (!loading) draw()
    v.addEventListener('render', draw)
    return () => v.removeEventListener('render', draw)
  }, [point, target, loading, shotAngle, settings, map, immersive, draft])
  async function save(change: Entry) {
    busy(true)
    try {
      await saveTour(key(id), change)
      update({ ...entries, [id]: change })
      preview(undefined)
      warn('')
      edit(false)
    } catch {
      warn('저장 공간이 부족하거나 브라우저가 저장을 차단했어요.')
    } finally {
      busy(false)
    }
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
    const link = document.createElement('a')
    link.download =
      names[id] +
      '-360vr.' +
      (current?.image.type === 'image/png'
        ? 'png'
        : current?.image.type === 'image/webp'
          ? 'webp'
          : 'jpg')
    link.href = src
    link.click()
  }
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
      <div className="tourFrame" aria-busy={loading}>
        <div className="tourImage" ref={host} />

        {!loading && !broken && !draft && !immersive && (
          <button
            ref={marker}
            className="tourSpot"
            aria-label={names[other] + ' 이동'}
            onClick={() => go(other)}
          >
            <ArrowUp />
            <span>{names[other]}</span>
          </button>
        )}
        {!immersive && (
          <>
            <div className="tourHeading">
              <button className="tourGlass" title="VR 나가기" aria-label="VR 나가기" onClick={exit}>
                <ArrowLeft /> 편집기
              </button>
              <div>
                <strong>{names[id]}</strong>
                <span>
                  {draft
                    ? '검수 대기'
                    : stale
                      ? '갱신 필요 · ' + (current ? '이전 배치' : '기본 시안 A')
                      : current
                        ? '등록 이미지 · ' + layout.name
                        : 'Blender · ' + layout.name}
                </span>
              </div>
            </div>
            <div className="tourTools tourGlass">
              <button
                aria-label="미니 평면도"
                aria-pressed={map}
                title="미니 평면도"
                onClick={() => showMap(!map)}
              >
                <Map />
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
              <div className="tourPlan tourGlass">
                <svg
                  viewBox={[-400, -400, plan.w + 800, plan.d + 800].join(' ')}
                  aria-label="현재 위치와 시선 방향"
                >
                  {plan.rooms.map((r) => (
                    <rect
                      key={r.id}
                      x={r.x - r.w / 2}
                      y={r.y - r.d / 2}
                      width={r.w}
                      height={r.d}
                      fill="#ffffff32"
                    />
                  ))}
                  {plan.parts
                    .filter((p) => p.role === 'wall' || p.role === 'frame')
                    .map((p) => (
                      <rect
                        key={p.id}
                        x={p.x - p.w / 2}
                        y={p.y - p.d / 2}
                        width={p.w}
                        height={p.d}
                        fill="#ffffffde"
                      />
                    ))}
                  <g ref={cone}>
                    <path
                      d={`M${point.x},${point.y} l-1270,-1870 q1270,-690 2540,0Z`}
                      fill="#93cdffb0"
                    />
                  </g>
                  {[point, target].map((p) => (
                    <circle
                      key={p.id}
                      cx={p.x}
                      cy={p.y}
                      r={p === point ? 325 : 270}
                      fill={p === point ? '#207aff' : '#414b59'}
                      stroke="white"
                      strokeWidth="118"
                      onClick={() => go(p.id)}
                      style={{ cursor: 'pointer' }}
                    />
                  ))}
                </svg>
              </div>
            )}
            {!draft && (
              <div className="tourNav vr-bar tourGlass">
                <div className="vr-rooms">
                  {zones.map((z) => (
                    <button key={z} aria-pressed={id === z} onClick={() => go(z)}>
                      <img
                        src={entries[z]?.current?.thumbnail ?? original[z]}
                        alt=""
                        style={{ objectPosition: z === 'living' ? '93% center' : '47% center' }}
                      />
                      {names[z]}
                    </button>
                  ))}
                </div>
                <button title="실시간 3D" aria-label="실시간 3D" onClick={() => live(id, false)}>
                  <Move3d />
                </button>
                <button title="WebXR 헤드셋" aria-label="WebXR 헤드셋" onClick={() => live(id, true)}>
                  <Glasses />
                </button>
              </div>
            )}
            {settings && (
              <section className="tourSettings tourGlass">
                <div>
                  <strong>{names[id]} 파노라마</strong>
                  <button aria-label="닫기" onClick={() => edit(false)}>
                    <X />
                  </button>
                </div>
                <p>
                  {stale
                    ? '현재 시안과 배치가 달라요. 새 파노라마를 등록해 주세요.'
                    : '현재 시안과 연결된 이미지예요.'}
                </p>
                <small>
                  {current?.width ?? 4096} × {(current?.width ?? 4096) / 2} px · 눈높이 {point.height} mm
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
                <p>
                  도면 위쪽을 정면으로 렌더링한 2:1 이미지를 선택하세요. 등록 전 구조와 이음새를 확인할
                  수 있어요.
                </p>
                <button
                  disabled={saving}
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
                  disabled={saving}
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
                    disabled={saving}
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
                {entry?.current && (
                  <button
                    disabled={saving}
                    onClick={() => save({ current: entry.previous, previous: entry.current })}
                  >
                    <RefreshCw />
                    {entry.previous ? '이전 이미지 복원' : '기본 이미지 복원'}
                  </button>
                )}
                {!entry?.current && entry?.previous && (
                  <button disabled={saving} onClick={() => save({ current: entry.previous })}>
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
                  onClick={() => save({ current: draft, previous: entry?.current })}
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
