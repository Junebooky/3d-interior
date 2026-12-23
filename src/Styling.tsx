import { RoutePanel } from './RoutePanel.tsx'
import type { auditItems, Guide } from './routes.ts'
import { useMemo, useState } from 'react'
import { ChevronRight, Check } from 'lucide-react'
import { roomList } from './map-data.ts'
import type { House } from './architecture.ts'
import type { Layout } from './project.ts'
import { materialIdeas, palettes, studyRoom, type Palette, type Scope } from './styling.ts'
import './styling.css'

export type TryStyle = { palette: Palette; scope: Scope }
export function Styling({
  layout,
  house,
  trial,
  audit,
  guide,
  show,
  save,
  focus,
  full,
}: {
  layout: Layout
  house: House
  audit: ReturnType<typeof auditItems>
  guide: (g?: Guide) => void
  trial?: TryStyle
  show: (trial?: TryStyle) => void
  save: () => void
  focus: (id: string) => void
  full: boolean
}) {
  const [zone, select] = useState('living')
  const [chosen, pick] = useState<Palette>()
  const [scope, toggle] = useState<Scope>({
    walls: !layout.assigned?.paper && !layout.style.wallImage,
    floor: true,
    light: true,
    bath: false,
  })
  const rooms = roomList(house)
  const room = rooms.find((v) => v.id === zone) ?? rooms[0]
  const report = useMemo(() => studyRoom(house, layout, room), [house, layout, room])
  const current = chosen ?? report.palette
  const canTry = Object.values(scope).some(Boolean)
  const sample = { palette: current, scope }
  return (
    <div className="stylist">
      <RoutePanel house={house} items={layout.items} issues={audit} mark={guide} edit={focus} />
      <label className="line">
        분석 공간
        <select
          aria-label="분석 공간"
          value={zone}
          onChange={(e) => {
            select(e.target.value)
            pick(undefined)
            show()
          }}
        >
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <div className="styleMetrics">
        <div>
          <small>배치 가구</small>
          <b>{report.items.length}개</b>
        </div>
        <div>
          <small>바닥 점유</small>
          <b>약 {Math.round(report.fraction * 100)}%</b>
        </div>
        <div>
          <small>간섭·여유</small>
          <b>{report.conflicts.length}건</b>
        </div>
      </div>
      {report.conflicts.length > 0 && (
        <details className="styleIssues" open>
          <summary>배치 확인</summary>
          {report.conflicts.map((f, i) => (
            <button key={i} onClick={() => focus(f.id)}>
              {f.name} · {f.issue}
              <ChevronRight size={15} />
            </button>
          ))}
        </details>
      )}
      {report.seatingGap !== undefined && (
        <div className="line">
          <span>소파와 테이블 최소 간격</span>
          <b>{report.seatingGap.toLocaleString()} mm</b>
        </div>
      )}
      <p>{report.tips[0][1]}</p>
      <details>
        <summary>공간별 제안과 계산 기준</summary>
        {report.tips.slice(1).map(([title, body]) => (
          <section key={title}>
            <b>{title}</b>
            <p>{body}</p>
          </section>
        ))}
        <small>
          도면상 {report.area.toFixed(2)} ㎡ 안에서 바닥에 놓인 가구를 5 cm 격자로 계산해요. 겹친 곳은 한
          번만 세고 러그와 고정 설비는 점유율에서 제외해요. 이동 구역은 32 cm 폭의 가상 카메라를 10 cm
          간격으로 검사한 추정치예요. 실제 통행 너비와 다를 수 있어요.
        </small>
      </details>
      <h3>우리 집에 어울리는 조합</h3>
      <p>
        가구와 기존 마감의 색을 기준으로 <b>{report.palette.name}</b>을 추천해요.
      </p>
      <details className="currentTones">
        <summary>추천에 사용한 현재 색상</summary>
        {report.tones.map(({ name, color }, i) => (
          <div key={i}>
            <i style={{ background: color }} />
            {name}
            <code>{color}</code>
          </div>
        ))}
        <small>
          마감 기본색과 바닥 면적이 큰 가구 최대 3개를 표시해요. 조명과 사진 질감은 제외해요.
        </small>
      </details>
      <div className="styleGrid">
        {palettes.map((p) => (
          <button
            key={p.name}
            aria-pressed={p === current}
            onClick={() => {
              pick(p)
              if (canTry) show({ palette: p, scope })
            }}
          >
            <span className="stySwatch">
              {[p.wall, p.oak, p.accent].map((color) => (
                <i key={color} style={{ background: color }} />
              ))}
            </span>
            <span>
              {p.name}
              {p === current && <Check size={14} />}
            </span>
          </button>
        ))}
      </div>
      <p>소품 제안 · {current.pair}</p>
      <details>
        <summary>어울리는 소재 {current.materials.length}가지</summary>
        {current.materials.map((name) => (
          <section key={name}>
            <b>{name}</b>
            <p>{materialIdeas[name]}</p>
          </section>
        ))}
      </details>
      <h3>집 전체에 적용할 항목</h3>
      <div className="styleChecks">
        {(
          [
            ['walls', '벽지·천장'],
            ['floor', '마루'],
            ['light', '조명'],
            ['bath', '욕실 2곳'],
          ] as const
        ).map(([key, title]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={scope[key]}
              onChange={() => {
                const next = { ...scope, [key]: !scope[key] }
                toggle(next)
                if (trial)
                  show(Object.values(next).some(Boolean) ? { palette: current, scope: next } : undefined)
              }}
            />
            {title}
          </label>
        ))}
      </div>
      <p>
        가구와 부분 마감은 유지해요.{' '}
        {scope.bath
          ? '두 욕실에 같은 타일과 수전 색을 적용하고 새 시안의 기존 타일 품목과 단가를 비워요.'
          : '욕실은 그대로 유지해요.'}
      </p>
      {scope.walls && (layout.assigned?.paper || layout.style.wallImage || layout.brief?.paper) && (
        <p>새 시안에서는 기존 벽지 사진과 품목 연결을 해제해요.</p>
      )}
      <div className="styleActions">
        <div>
          <button aria-pressed={!trial} onClick={() => show()}>
            원본
          </button>
          <button disabled={!canTry} aria-pressed={!!trial} onClick={() => show(sample)}>
            미리보기
          </button>
        </div>
        <button className="wide primary" disabled={!trial || full} onClick={save}>
          {full ? '시안 50개 한도 도달' : '새 시안으로 저장'}
        </button>
      </div>
    </div>
  )
}
