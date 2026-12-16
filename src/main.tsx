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
import { build, distance, type Point } from './architecture.ts'
import { inspect, snap, inside } from './checks.ts'
import {
  flipProject,
  reflectItem,
  catalog,
  initial,
  create,
  uid,
  parse,
  style,
  presets,
  blank,
  type Kind,
  type Project,
  type Item,
  type Layout,
  type Style,
} from './project.ts'
import { View, type ViewState } from './view.ts'
import type { Mode } from './geometry.ts'
import { Architecture, Library, Detail, Swatch, TextField } from './panels.tsx'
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
function App({ start, problem }: { start: Project; problem: string }) {
  const [project, setProject] = useState(start),
    past = useRef<Project[]>([]),
    future = useRef<Project[]>([])
  const [tool, setTool] = useState<Tool>('select'),
    [selected, select] = useState(''),
    [mode, setMode] = useState<Mode>('3D')
  const [dimensionGroup, showDimensions] = useState('')
  const [points, mark] = useState<Point[]>([]),
    [snapSize, grid] = useState(10),
    [stick, magnet] = useState(true)
  const [labels, names] = useState(true),
    [cut, wall] = useState(1150),
    [lid, ceiling] = useState(false)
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
    () => build(config, project.doorWidths, project.mirrored),
    [config, project.doorWidths, project.mirrored],
  )
  const f = items.find((f) => f.id === selected)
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
    points,
    measuring: tool === 'meter',
    dimensionGroup: tool === 'config' ? dimensionGroup : '',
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
  function change(v: Partial<Style>) {
    commit(revise({ style: { ...st, ...v } }))
  }
  function edit(v: Partial<Item>, id = selected) {
    commit(revise({ items: items.map((i) => (i.id === id ? { ...i, ...v } : i)) }))
  }
  function choose(id = '') {
    select(id)
    showDimensions('')
    setTool(id ? 'detail' : 'select')
    mark([])
    paint('')
  }
  function open(t: Tool) {
    choose()
    if (t === tool) return
    if (mode === 'walk' && ['lib', 'meter', 'style'].includes(t)) setMode('3D')
    if (t === 'meter') {
      setMode('2D')
      toast('두 점을 누르세요. Shift는 직선, Alt는 벽 맞춤 해제예요.')
    }
    if (t === 'lib' || t === 'meter') ceiling(false)
    setTool(t)
  }
  function history(back: boolean) {
    const a = back ? past : future,
      b = back ? future : past,
      p = a.current.pop()
    if (!p) return
    b.current.push(project)
    setProject(p)
    if (p.mirrored !== project.mirrored) mark([])
    if (tool === 'config' || !p.layouts[p.active].items.some((i) => i.id === selected)) choose()
  }
  function add(k: Kind, p?: Point) {
    if (items.length >= 300) {
      toast('한 시안에 최대 300개까지 추가할 수 있어요.')
      return
    }
    let next = create(k)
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
    commit(revise({ items: [...items, next] }))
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
  })
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (targetField(e.target)) return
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
      if (!f) return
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
    const pan = e.button !== 0 || (e.shiftKey && tool !== 'meter')
    const itemId =
      mode === 'walk' || pan || tool === 'meter' || tool === 'style' ? '' : v.pick(start.x, start.y)
    const item = items.find((f) => f.id === itemId)
    drag.current = { start, ground, prev: start, base: project, item, moved: false, pan }
  }
  function move(e: PE<HTMLDivElement>) {
    const g = drag.current,
      v = view.current
    if (!v || !g || !e.isPrimary) return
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
    } else v.move(p.x - g.prev.x, p.y - g.prev.y, g.pan)
    g.prev = p
  }
  function up(e: PE<HTMLDivElement>) {
    const g = drag.current,
      v = view.current
    if (!v || !g || !e.isPrimary) return
    drag.current = null
    if (e.type === 'pointercancel') {
      if (g.item) setProject(g.base)
      return
    }
    if (g.item) {
      if (g.moved) {
        remember(g.base)
        save(project)
      }
      choose(g.item.id)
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
      } else if (tool === 'detail') choose()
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
      v.sync({ ...info, layout: l, selected: '', labels: false })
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
          className={'viewport ' + (tool === 'meter' ? 'cross' : '')}
          ref={host}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const k = catalog.find((c) => c[0] === e.dataTransfer.getData('text/plain'))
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
        {mode === 'walk' && (
          <div className="walkHint">휠 아래로 확대 · 위로 축소　|　드래그로 시선 변경 · WASD로 이동</div>
        )}
      </div>
      {panel && (
        <aside key={tool + (tool === 'detail' ? selected : '')}>
          <div className="panelTitle">
            <h2>{titles[tool]}</h2>
            <button title="패널 닫기" onClick={() => choose()}>
              <X />
            </button>
          </div>
          <div className="body">
            {tool === 'lib' && <Library add={add} />}
            {tool === 'detail' && f && (
              <Detail
                f={f}
                items={items}
                house={house}
                update={(v) => edit(v, f.id)}
                copy={duplicate}
                remove={remove}
                alert={toast}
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
              </>
            )}
            {tool === 'style' && (
              <>
                <h3>추천 스타일</h3>
                <div className="columns two">
                  {presets.map(([name, c1, c2], i) => (
                    <button
                      key={name}
                      className="sample"
                      onClick={() => commit(revise({ style: style(i) }))}
                    >
                      <span
                        style={{ background: 'linear-gradient(130deg,' + c1 + ' 50%,' + c2 + ' 50%)' }}
                      />
                      {name}
                    </button>
                  ))}
                </div>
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
                  <h3>부분 마감</h3>
                  <p>화면에서 바닥이나 벽, 고정 설비를 누르면 해당 부분만 색을 바꿀 수 있어요.</p>
                  {surface && (
                    <Swatch
                      name={house.rooms.find((r) => r.id === surface)?.name ?? '선택한 부분'}
                      value={st.overrides[surface] ?? '#f8f5ee'}
                      set={(v) => change({ overrides: { ...st.overrides, [surface]: v } })}
                    />
                  )}
                  <button className="wide" onClick={() => change({ overrides: {} })}>
                    부분 마감 초기화
                  </button>
                </section>
              </>
            )}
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
                              ? { ...layout, name: layout.name + ' 복사' }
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
                    빈 곳을 끌어 회전하고, 우클릭 드래그로 화면을 옮겨요. 휠은 확대·축소예요. 2D에서는
                    바로 끌어서 화면을 옮겨요. 1인칭은 휠을 아래로 돌리면 확대되고 위로 돌리면 축소돼요.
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
                l = layouts[n]
              return (
                <article key={i}>
                  <h2>{l.name}</h2>
                  <p>
                    가구 {l.items.length}개 · 입력 금액 {money(l)}
                  </p>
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
