import { useMemo, useState } from 'react'
import { ArrowUp, ArrowLeft, ArrowRight, ArrowDown, X } from 'lucide-react'
import { build, corners, type Point } from './architecture.ts'
import { canPlaceEye, stationRoom, zoneNames, type TourCamera } from './tour-data.ts'
import { isRug, type Project } from './project.ts'

export function TourPosition({
  project,
  start,
  cameras,
  save,
  close,
}: {
  project: Project
  start: TourCamera
  cameras: TourCamera[]
  save: (pt: Point) => void
  close: () => void
}) {
  const layout = project.layouts[project.active]
  const house = useMemo(
    () => build(project.config, project.doorWidths, project.mirrored, layout.builtIns),
    [project, layout],
  )
  const zone = stationRoom(start.id)
  const room = house.rooms.find((r) => r.id === zone)!
  const [pt, move] = useState<Point>({ x: start.x, y: start.y })
  const [step, stepBy] = useState(100)
  const valid = canPlaceEye(pt, zone, house, layout.items)
  const points = cameras.filter((c) => stationRoom(c.id) === zone)
  const duplicate = points.some((c) => Math.hypot(pt.x - c.x, pt.y - c.y) < 50)
  const limit = (layout.vrPins?.length ?? 0) >= 24
  const message = limit
    ? '시안당 24개까지 저장할 수 있어요.'
    : !valid
      ? '벽이나 가구를 피해 위치를 골라 주세요.'
      : duplicate
        ? '기존 촬영 지점에서 5cm 이상 옮겨 주세요.'
        : '현재 가구 배치에서 촬영할 수 있어요.'
  const shift = (dx: number, dy: number) => move({ x: pt.x + dx * step, y: pt.y + dy * step })
  return (
    <section className="tourPinCard tourGlass" aria-label="촬영 위치 조절">
      <header>
        <strong>{zoneNames[zone]} · 시점 추가</strong>
        <button aria-label="위치 조절 닫기" onClick={close}>
          <X />
        </button>
      </header>
      <svg
        aria-label="촬영 위치 선택"
        viewBox={[room.x - room.w / 2, room.y - room.d / 2, room.w, room.d].join(' ')}
        onClick={(e) => {
          const screen = e.currentTarget.getScreenCTM()
          if (!screen) return
          const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(screen.inverse())
          move({ x: Math.round(pos.x / 50) * 50, y: Math.round(pos.y / 50) * 50 })
        }}
      >
        <rect
          x={room.x - room.w / 2}
          y={room.y - room.d / 2}
          width={room.w}
          height={room.d}
          fill="#f8f5ee"
        />
        {[...house.solid, ...layout.items.filter((f) => !isRug(f.kind))].map((v, i) => (
          <polygon
            key={i}
            points={corners(v)
              .map((c) => c.x + ',' + c.y)
              .join(' ')}
            fill={'color' in v ? String(v.color) : '#a4adb8'}
            stroke="#87929c"
            strokeWidth="14"
          />
        ))}
        {points.map((c) => (
          <circle key={c.id} cx={c.x} cy={c.y} r={70} fill="#64758a" stroke="white" strokeWidth={20} />
        ))}
        <circle
          cx={pt.x}
          cy={pt.y}
          r={145}
          fill={valid ? '#2563eb' : '#bd4532'}
          stroke="#fff"
          strokeWidth={35}
        />
      </svg>
      <div className="pinSteps">
        {[50, 100, 250, 500].map((n) => (
          <button key={n} aria-pressed={step === n} onClick={() => stepBy(n)}>
            {n / 10} cm
          </button>
        ))}
      </div>
      <div className="pinSteps">
        {(
          [
            [-1, 0, '왼쪽', ArrowLeft],
            [0, -1, '위', ArrowUp],
            [0, 1, '아래', ArrowDown],
            [1, 0, '오른쪽', ArrowRight],
          ] as const
        ).map(([x, y, name, Icon]) => (
          <button
            key={name}
            aria-label={name + '으로 이동'}
            disabled={
              Math.abs(pt.x + x * step - room.x) > room.w / 2 ||
              Math.abs(pt.y + y * step - room.y) > room.d / 2
            }
            onClick={() => shift(x, y)}
          >
            <Icon />
          </button>
        ))}
      </div>
      <p>
        도면 기준 X {pt.x} · Y {pt.y} mm
      </p>
      <p role="status">{message}</p>
      <button className="pinPrimary" disabled={!valid || duplicate || limit} onClick={() => save(pt)}>
        이 위치 저장
      </button>
    </section>
  )
}
