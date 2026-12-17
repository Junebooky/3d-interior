import { PlanShelf } from './PlanShelf.tsx'
import { analyze, type Label } from './analysis.ts'
import { Viewer } from '@photo-sphere-viewer/core'
import { cameras } from './plan.ts'
import { assetKey, type Asset } from './assets.ts'
import { clashes } from './plan.ts'
import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { dispose } from './geometry.ts'
import { block, checkDrawing, trace, types, planModel, type Block, type Drawing } from './plan.ts'
import './plan.css'

const empty: Drawing = { version: 1, image: '', width: 14000, depth: 10000, height: 2300, blocks: [] }
function Panorama({ photo }: { photo: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current!
    const viewer = new Viewer({
      container: root,
      panorama: photo,
      defaultPitch: -0.42,
      defaultZoomLvl: 12,
      navbar: false,
      mousewheel: false,
      keyboard: false,
    })
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      viewer.zoom(Math.max(0, Math.min(100, viewer.getZoomLevel() + event.deltaY * 0.07)))
    }
    root.addEventListener('wheel', wheel, { passive: false })
    return () => {
      root.removeEventListener('wheel', wheel)
      viewer.destroy()
    }
  }, [photo])
  return <div className="plan3d" ref={ref} />
}
function Model({ p }: { p: Drawing }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = host.current!
    const scene = new T.Scene(),
      model = planModel(p)
    const r = new T.WebGLRenderer({ antialias: true })
    root.append(r.domElement)
    scene.background = new T.Color(0xe3e8eb)
    const light = new T.DirectionalLight(0xffffff, 2)
    light.position.set(5, 10, 4)
    scene.add(model, light, new T.HemisphereLight(0xffffff, 0xaab5bf, 1.65))
    const camera = new T.PerspectiveCamera(40, 1, 0.01, 1500)
    const controls = new OrbitControls(camera, r.domElement)
    const bounds = new T.Box3().setFromObject(model)
    bounds.getCenter(controls.target)
    const render = () => r.render(scene, camera)
    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = root
      if (!w || !h) return
      r.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      camera.position
        .copy(controls.target)
        .addScaledVector(
          new T.Vector3(0.3, 1, 0.65),
          (bounds.getSize(new T.Vector3()).length() * 1.35) / Math.min(1, w / h),
        )
      controls.update()
      render()
    })
    resize.observe(root)
    controls.addEventListener('change', render)
    return () => {
      resize.disconnect()
      controls.dispose()
      dispose(model)
      r.dispose()
      r.forceContextLoss()
      r.domElement.remove()
    }
  }, [p])
  return <div ref={host} className="plan3d" />
}
export function PlanStudio({ assets }: { assets: Asset[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const [p, set] = useState(empty)
  const [mode, select] = useState<'선택' | '기준 거리' | (typeof types)[number]>('기준 거리')
  const [first, mark] = useState<number[]>()
  const [index, pick] = useState(-1)
  const [error, message] = useState('')
  const [view, show] = useState(false)
  const [threshold, tune] = useState(85)
  const [photo, display] = useState('')
  const [busy, wait] = useState(false)
  const job = useRef(0)
  const shots = view && p.height > 1650 ? cameras(p) : []
  function resetPreview() {
    job.current++
    display('')
    wait(false)
    show(false)
  }
  async function render(id: number) {
    const ticket = ++job.current
    wait(true)
    message('')
    try {
      const res = await fetch('/api/plan-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drawing: { ...p, image: '' }, station: id }),
      })
      const data = await res.json()
      if (ticket === job.current) {
        if (data.photo) display(data.photo)
        else message(data.error || '렌더링에 실패했어요.')
      }
    } catch {
      if (ticket === job.current) message('로컬 서버와 Blender를 실행해 주세요.')
    } finally {
      if (ticket === job.current) wait(false)
    }
  }
  const [labels, setLabels] = useState<Label[]>([])
  const [target, chooseLabel] = useState<Label>()
  const [reading, setReading] = useState(false)
  const scan = useRef(0)
  useEffect(() => {
    scan.current++
    setReading(false)
    setLabels([])
    chooseLabel(undefined)
  }, [p.image])
  async function recognize() {
    const ticket = ++scan.current
    setReading(true)
    message('')
    chooseLabel(undefined)
    try {
      const data = await analyze('plan', p.image)
      if (ticket !== scan.current) return
      const found = data.labels?.filter((l) => l.mm > 0 && l.score >= 30) ?? []
      setLabels(found)
      if (!found.length)
        message('숫자를 찾지 못했어요. 더 선명한 도면을 사용하거나 기준 거리를 직접 입력하세요.')
    } catch (e) {
      if (ticket === scan.current) message((e as Error).message)
    } finally {
      if (ticket === scan.current) setReading(false)
    }
  }
  const b = p.blocks[index]
  const conflicts = clashes(p)
  function addProduct(a: Asset) {
    if (p.blocks.length >= 600 || p.blocks.filter((v) => v.type === '제품').length >= 30) {
      message('도면의 부재 또는 제품 한도에 도달했어요.')
      return
    }
    const product = { ...a, image: undefined }
    const next: Block = {
      type: '제품',
      product,
      x: Math.max(0, Math.round((p.width - a.w) / 2)),
      y: Math.max(0, Math.round((p.depth - a.d) / 2)),
      w: a.w,
      d: a.d,
      z: 0,
      h: a.h,
    }
    select('선택')
    mark(undefined)
    pick(p.blocks.length)
    set({ ...p, blocks: [...p.blocks, next] })
  }
  function replace(next: Drawing) {
    set(next)
    pick(-1)
    mark(undefined)
    message('')
    show(false)
  }
  function guard(action: () => void) {
    try {
      message('')
      action()
    } catch (e) {
      message((e as Error).message)
    }
  }
  async function load(f: File) {
    try {
      if (f.size > 24000000) throw Error('24 MB 이하 파일을 선택해 주세요.')
      if (p.blocks.length && !confirm('현재 도면을 바꿀까요? 저장하지 않은 수정은 사라져요.')) return
      if (f.name.toLowerCase().endsWith('.json')) {
        replace(checkDrawing(JSON.parse(await f.text())))
        select('선택')
        return
      }
      const bitmap = await createImageBitmap(f)
      const c = document.createElement('canvas'),
        s = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
      c.width = bitmap.width * s
      c.height = bitmap.height * s
      c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height)
      bitmap.close()
      replace({
        ...empty,
        image: c.toDataURL('image/png'),
        depth: Math.round((empty.width * c.height) / c.width),
      })
      select('기준 거리')
    } catch (e) {
      message((e as Error).message)
    }
  }
  function click(x: number, y: number) {
    if (mode === '선택') {
      if (b?.type === '제품')
        set({
          ...p,
          blocks: p.blocks.map((v, j) =>
            j === index
              ? { ...v, x: Math.max(0, Math.round(x - v.w / 2)), y: Math.max(0, Math.round(y - v.d / 2)) }
              : v,
          ),
        })
      return
    }
    if (!first) {
      mark([x, y])
      return
    }
    mark(undefined)
    const [x0, y0] = first
    const w = Math.abs(x - x0),
      d = Math.abs(y - y0)
    if (mode === '기준 거리') {
      const axis = w > d ? 'width' : 'depth',
        delta = Math.max(w, d)
      if (!delta) return
      const mm = Number(prompt((w > d ? '가로' : '세로') + ' 실제 길이(mm)', target ? String(target.mm) : ''))
      if (!mm) return
      chooseLabel(undefined)
      const length = Math.round((p[axis] * mm) / delta)
      guard(() => replace(checkDrawing({ ...p, [axis]: length })))
    } else if (w && d && p.blocks.length < 600) {
      const next = block(mode, Math.min(x, x0), Math.min(y, y0), w, d, p.height)
      pick(p.blocks.length)
      set({ ...p, blocks: [...p.blocks, next] })
    }
  }
  function detect() {
    const image = img.current
    if (!image?.naturalWidth) return
    const c = document.createElement('canvas')
    c.width = image.naturalWidth
    c.height = image.naturalHeight
    const ctx = c.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const walls = trace(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, p, threshold)
    if (!walls.length) {
      message('긴 벽선을 찾지 못했어요. 감도 값을 높여 보세요.')
      return
    }
    if (p.blocks.length && !confirm('현재 부재를 감지 결과로 교체할까요?')) return
    replace({ ...p, blocks: walls })
    select('선택')
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(checkDrawing(p))], { type: 'application/json' }))
    a.download = 'HomeStudio-plan.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  }
  return (
    <>
      <button className="wide" onClick={() => dialog.current?.showModal()}>
        새 도면 검토 · 베타
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="planStudio"
          onKeyDown={(e) => e.stopPropagation()}
          onClose={resetPreview}
        >
          <header>
            <b>도면 검토 · {p.blocks.length}개 부재</b>
            <button onClick={() => guard(download)}>JSON 저장</button>
            <button
              disabled={!p.blocks.length}
              onClick={() =>
                guard(() => {
                  checkDrawing(p)
                  if (view) resetPreview()
                  else show(true)
                })
              }
            >
              {view ? '도면 편집' : '3D 검토'}
            </button>
            <button
              onClick={() => {
                if (!p.blocks.length || confirm('저장하지 않은 도면은 사라져요. 닫을까요?'))
                  dialog.current?.close()
              }}
            >
              닫기
            </button>
          </header>
          <div className="planLayout">
            {view ? (
              photo ? (
                <Panorama photo={photo} />
              ) : (
                <Model p={p} />
              )
            ) : (
              <div className="planWork">
                <div style={{ aspectRatio: p.width + '/' + p.depth, position: 'relative', width: '100%' }}>
                  {p.image && <img ref={img} src={p.image} alt="원본 도면" />}
                  <svg
                    viewBox={'0 0 ' + p.width + ' ' + p.depth}
                    preserveAspectRatio="none"
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      click(
                        Math.round(((e.clientX - r.left) * p.width) / r.width),
                        Math.round(((e.clientY - r.top) * p.depth) / r.height),
                      )
                    }}
                  >
                    {p.blocks.map((v, i) => (
                      <rect
                        key={i}
                        x={v.x}
                        y={v.y}
                        width={v.w}
                        height={v.d}
                        fillOpacity={i === index ? 0.72 : 0.38}
                        fill={
                          i === index
                            ? '#f36924'
                            : v.type === '제품'
                              ? '#a1478b'
                              : ['#ddad59', '#177282', '#5e57cc', '#29bfee'][types.indexOf(v.type)]
                        }
                        onClick={(e) => {
                          if (mode === '선택' && v.type !== '바닥') {
                            e.stopPropagation()
                            pick(i)
                          }
                        }}
                      />
                    ))}
                    {target && (
                      <circle
                        cx={target.x * p.width}
                        cy={target.y * p.depth}
                        r={p.width / 40}
                        fill="none"
                        stroke="#e36a28"
                        strokeWidth={p.width / 400}
                        pointerEvents="none"
                      />
                    )}
                    {first && <circle cx={first[0]} cy={first[1]} r={p.width / 160} fill="#f36924" />}
                  </svg>
                </div>
              </div>
            )}
            <section>
              {!!conflicts.length && <p role="alert">{conflicts.join(', ')}번 제품이 다른 부재와 겹쳐요.</p>}
              {error && <p role="alert">{error}</p>}
              {view ? (
                <>
                  <p>드래그로 회전하고 휠로 확대하세요. 이 도면은 기존 집과 별도로 관리돼요.</p>
                  <h3>실사 VR · 구조 검토용</h3>
                  <p>로컬 Blender로 바닥별 2K 미리보기를 만들어요. 눈높이는 1,600 mm예요.</p>
                  {!shots.length && <p>카메라를 놓을 빈 바닥 구역을 추가하세요.</p>}
                  {shots.map((s) => (
                    <button disabled={busy} key={s.id} onClick={() => render(s.id)}>
                      바닥 {s.id + 1} 촬영
                    </button>
                  ))}
                  {busy && <p role="status">촬영 중…</p>}
                  {photo && (
                    <>
                      <button onClick={() => display('')}>3D로 돌아가기</button>
                      <a download="plan-preview.jpg" href={photo}>
                        360° 저장
                      </a>
                    </>
                  )}
                </>
              ) : (
                <>
                  <PlanShelf
                    drawing={p}
                    open={(next) => {
                      replace(next)
                      select('선택')
                    }}
                  />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.json"
                    aria-label="도면 불러오기"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void load(f)
                      e.target.value = ''
                    }}
                  />
                  <p>
                    이미지나 저장한 JSON을 여세요. 가로와 세로 기준선의 양 끝을 각각 찍고 길이를 입력하세요.
                    기본 치수와 감지 결과는 추정값이에요.
                  </p>
                  {!!p.image && !p.blocks.length && (
                    <>
                      <button disabled={reading} onClick={recognize}>
                        {reading ? '도면 숫자 읽는 중…' : '도면 치수 읽기'}
                      </button>
                      {!!labels.length && (
                        <>
                          <p>
                            숫자를 선택해 원본 위치를 확인하고, 해당 치수선 양 끝을 누르세요. 단위는 mm예요.
                          </p>
                          <div style={{ maxHeight: 135, overflow: 'auto' }}>
                            {labels.map((l, i) => (
                              <button
                                key={i}
                                aria-pressed={target === l}
                                onClick={() => {
                                  chooseLabel(l)
                                  select('기준 거리')
                                  mark(undefined)
                                }}
                              >
                                {l.mm}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </>
                  )}
                  {(['width', 'depth', 'height'] as const).map((k, i) => (
                    <label key={k}>
                      {['이미지 전체 폭', '전체 깊이', '천장 높이'][i]}
                      <input
                        type="number"
                        disabled={!!p.blocks.length}
                        min={1}
                        max={100000}
                        value={p[k]}
                        onChange={(e) => set({ ...p, [k]: Math.max(1, Math.min(100000, +e.target.value)) })}
                      />
                    </label>
                  ))}
                  <label>
                    감도
                    <input
                      type="range"
                      min="20"
                      max="200"
                      value={threshold}
                      onChange={(e) => tune(+e.target.value)}
                    />
                  </label>
                  <button disabled={!p.image} onClick={() => guard(detect)}>
                    검은 벽선 감지
                  </button>
                  <p>
                    벽과 바닥은 사각형의 대각선 두 점을 찍으세요. 문과 창은 벽이 비어 있는 구간에 넣으세요.
                  </p>
                  {(['선택', '기준 거리', ...types] as const).map((t) => (
                    <button
                      key={t}
                      disabled={t === '기준 거리' && !!p.blocks.length}
                      aria-pressed={mode === t}
                      onClick={() => {
                        mark(undefined)
                        chooseLabel(undefined)
                        select(t)
                      }}
                    >
                      {t}
                    </button>
                  ))}
                  {!!assets.length && (
                    <select
                      aria-label="내 제품 가져오기"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) addProduct(assets[Number(e.target.value)])
                      }}
                    >
                      <option value="">내 제품 가져오기</option>
                      {assets.map((a, i) => (
                        <option key={assetKey(a)} value={i}>
                          {a.name} v{a.version}
                        </option>
                      ))}
                    </select>
                  )}
                  <select aria-label="부재 목록" value={index} onChange={(e) => pick(+e.target.value)}>
                    <option value={-1}>부재 선택</option>
                    {p.blocks.map((v, i) => (
                      <option key={i} value={i}>
                        {i + 1} · {v.type} {v.w} × {v.d}
                      </option>
                    ))}
                  </select>
                  {b && (
                    <>
                      {b.type === '제품' && (
                        <>
                          <p>{b.product?.name} · 바닥을 눌러 이동하세요.</p>
                          <button
                            onClick={() =>
                              set({
                                ...p,
                                blocks: p.blocks.map((v, j) =>
                                  j === index ? { ...v, w: v.d, d: v.w, turn: ((v.turn ?? 0) + 1) % 4 } : v,
                                ),
                              })
                            }
                          >
                            90° 회전
                          </button>
                        </>
                      )}
                      {(['x', 'y', 'w', 'd', 'z', 'h'] as const).map((k, i) => (
                        <label key={k}>
                          {['왼쪽 X', '위 Y', '가로', '깊이', '시작 높이', '높이'][i]}
                          <input
                            type="number"
                            value={b[k]}
                            disabled={
                              (k === 'z' && (b.type === '바닥' || b.type === '문')) ||
                              (b.type === '제품' && ['w', 'd', 'h'].includes(k))
                            }
                            onChange={(e) =>
                              set({
                                ...p,
                                blocks: p.blocks.map((v, j) =>
                                  j === index
                                    ? { ...v, [k]: Math.max(0, Math.min(100000, +e.target.value)) }
                                    : v,
                                ),
                              })
                            }
                          />
                        </label>
                      ))}
                      <button
                        onClick={() => replace({ ...p, blocks: p.blocks.filter((_, i) => i !== index) })}
                      >
                        선택 삭제
                      </button>
                    </>
                  )}
                  <p>단위 mm · 내 도면 또는 JSON으로 저장하세요.</p>
                </>
              )}
            </section>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  )
}
