import { useMemo, useState } from 'react'
import type { House } from './architecture.ts'
import type { Item } from './project.ts'
import { routes, type Guide } from './routes.ts'

const labels = { open: '연결', fixed: '구조 확인', blocked: '가구 확인' }
export function RoutePanel({
  house,
  items,
  issues,
  mark,
  edit,
}: {
  house: House
  items: Item[]
  issues: ReturnType<typeof import('./routes.ts').auditItems>
  mark: (guide?: Guide) => void
  edit: (id: string) => void
}) {
  const [width, setWidth] = useState(600)
  const [active, setActive] = useState('')
  const paths = useMemo(() => routes(house, items, width), [house, items, width])
  const count = paths.filter((r) => r.status === 'open').length
  const selected = paths.find((r) => r.room.id === active)
  const reset = () => {
    setActive('')
    mark()
  }
  return (
    <details
      className="routeAudit"
      onToggle={(e) => {
        if (!e.currentTarget.open) reset()
      }}
    >
      <summary>
        집 전체 동선 · {count}/{paths.length} 연결
      </summary>
      <label className="line">
        통과 폭
        <select
          aria-label="통과 폭"
          value={width}
          onChange={(e) => {
            reset()
            setWidth(Number(e.target.value))
          }}
        >
          {[450, 600, 750, 900].map((n) => (
            <option key={n} value={n}>
              {n} mm
            </option>
          ))}
        </select>
      </label>
      <p>목적지를 누르면 현관에서 출발하는 경로가 2D 도면에 표시돼요.</p>
      <div className="routeGrid">
        {paths.map((r) => (
          <button
            key={r.room.id}
            aria-pressed={active === r.room.id}
            data-state={r.status}
            onClick={() => {
              setActive(r.room.id)
              mark({
                path: r.path.length ? r.path : [r.room],
                targets: r.blockers,
                warning: r.status !== 'open',
                label:
                  r.room.name +
                  ' · ' +
                  (r.status === 'open'
                    ? ((r.path.length - 1) * 0.05).toFixed(1) + ' m'
                    : labels[r.status]),
              })
            }}
          >
            {r.room.name}
            <span>{labels[r.status]}</span>
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {selected?.status === 'open' && (
          <p>
            {selected.room.name}까지 약 {((selected.path.length - 1) * 0.05).toFixed(1)} m · 파란 선을
            따라 이동할 수 있어요.
          </p>
        )}
        {selected?.status === 'fixed' && (
          <p>가구를 모두 빼도 경로가 잡히지 않아요. 통과 폭을 줄이거나 문과 고정 설비를 확인하세요.</p>
        )}
        {selected?.status === 'blocked' && (
          <>
            <p>붉은 점선은 가구를 뺀 경로예요. 이 경로에 걸리는 가구를 눌러 위치를 조정해 보세요.</p>
            {selected.blockers.map((f) => (
              <button className="routeEdit" key={f.id} onClick={() => edit(f.id)}>
                {f.name} 편집
              </button>
            ))}
          </>
        )}
      </div>
      <b>간섭·설치 여유 확인 · 가구 {issues.length}개</b>
      {issues.map(({ item, issues }) => (
        <div key={item.id} className="routeIssue">
          <button
            aria-pressed={active === item.id}
            onClick={() => {
              setActive(item.id)
              mark({ targets: [item], path: [], label: item.name, warning: true })
            }}
          >
            {item.name}
            <small>{issues.join(' · ')}</small>
          </button>
          <button className="routeEdit" onClick={() => edit(item.id)}>
            편집
          </button>
        </div>
      ))}
      {active && (
        <button className="routeEdit" onClick={reset}>
          도면 표시 지우기
        </button>
      )}
      <small>
        50 mm 격자에서 선택한 폭의 정사각형이 현관 안쪽부터 방 안의 빈 곳까지 이동하는지 추정해요. 문은
        열린 상태로 가정하고 러그와 바닥에서 1.8 m 이상 떠 있는 가구는 제외해요. 문 회전 간섭은 별도로
        표시해요. 실측이나 시공 기준과 다를 수 있어요.
      </small>
    </details>
  )
}
