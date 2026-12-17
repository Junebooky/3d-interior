import { fixtureName } from './fixture-options.ts'
import { type Sample, targets, targetNames } from './samples.ts'
import { createPortal } from 'react-dom'
import type { House } from './architecture.ts'
import { defaultBath, type Layout, type Brief } from './project.ts'
import { quantities } from './finishes.ts'
import './finish.css'

const fields: [keyof Brief, string][] = [
  ['paper', '도배 제품명 · 품번'],
  ['wall', '욕실 벽 제품명 · 품번'],
  ['floor', '욕실 바닥 제품명 · 품번'],
  ['extra', '여유율 (%)'],
  ['wallRate', '벽 타일 단가 (원/㎡)'],
  ['floorRate', '바닥 타일 단가 (원/㎡)'],
  ['note', '시공 요청 · 확인 사항'],
]
export function FinishSheet({
  samples = [],
  house,
  layout,
  save,
  labels,
}: {
  samples?: Sample[]
  house: House
  layout: Layout
  save: (v: Brief) => void
  labels: string[][]
}) {
  const { style: s, brief: b = {} } = layout
  const bath = s.bath ?? defaultBath()
  const name = (k: string) => labels.find(([id]) => id === k)?.[1] ?? k
  const rooms = quantities(house)
  const extra = b.extra || '10'
  const selected = samples.filter((v) => layout.assigned?.[v.target] === v.id)
  const rows = [
    ['시안', layout.name],
    ['기본 벽지', name(s.wallFinish ?? 'silk'), s.wall, b.paper || '품번 미정'],
    ['두 욕실 공통', '패턴', '모듈 (mm)', '색상', '제품명 · 품번'],
    ['벽', name(bath.wallTile), bath.wallTileSize, bath.wallColor, b.wall || '미정'],
    ['바닥', name(bath.floorTile), bath.floorTileSize, bath.floorColor, b.floor || '미정'],
    ...selected.filter((v) => v.url).map((v) => [targetNames[v.target] + ' 링크', v.url]),
    ['줄눈', bath.groutWidth + ' mm', bath.groutColor],
    [
      '설비',
      name(bath.hardware),
      name(bath.partition),
      '거울 LED ' + (bath.mirrorLed ? (bath.ledKelvin ?? 3000) + ' K' : '꺼짐'),
      bath.shelfDepth ? '선반 깊이 ' + bath.shelfDepth + ' mm' : '선반 없음',
    ],
    ...rooms.map((r) => {
      const common = r.id === 'bath'
      const prefix = common ? 'main-' : 'en-'
      const has = (kind: string) => house.builtIns.some((v) => v.id === prefix + kind && !v.hidden)
      return [
        r.name + ' 설비',
        has('basin')
          ? fixtureName('basin', bath.fixtures) + ' · ' + fixtureName('mirror', bath.fixtures)
          : '세면대 제외',
        has('wc') ? fixtureName('wc', bath.fixtures) : '변기 제외',
        common && has('tub') ? fixtureName('tub', bath.fixtures) : '욕조 없음',
        [
          has('basin') || has('tub') ? fixtureName('tap', bath.fixtures) : '',
          fixtureName('shower', bath.fixtures),
        ]
          .filter(Boolean)
          .join(' · '),
      ]
    }),
    ['공간', '폭 × 깊이 (mm)', '높이 (mm)', '벽 (㎡)', '바닥 (㎡)'],
    ...rooms.map((r) => [
      r.name,
      r.w + ' × ' + r.d,
      String(house.config.height),
      r.wall.toFixed(2),
      r.floor.toFixed(2),
    ]),
    ['재료비 추정', '여유 ' + extra + '% 포함', '단가 (원/㎡)', '금액 (원)'],
  ]
  let sum = 0
  for (const k of ['wall', 'floor'] as const) {
    const area = Math.ceil(rooms.reduce((a, r) => a + r[k], 0) * (100 + Number(extra))) / 100
    const rate = k === 'wall' ? b.wallRate : b.floorRate
    const amount = Math.round(area * Number(rate))
    sum += amount
    rows.push([
      k === 'wall' ? '벽' : '바닥',
      area.toFixed(2) + ' ㎡',
      rate || '미정',
      rate ? amount.toLocaleString('ko-KR') : '미정',
    ])
  }
  rows.push(
    ['타일 합계', b.wallRate && b.floorRate ? sum.toLocaleString('ko-KR') + ' 원' : '단가 입력 필요'],
    ['요청 사항', b.note || '—'],
  )
  const warning =
    '도면상 내측 직사각형 기준으로 문 면적을 뺀 추정치입니다. 파티션·설비·박스 단위·인건비는 제외됩니다. 부분 마감과 실측, 품번 및 실물 색상은 발주 전 확인하세요.'
  function csv() {
    const text = [...rows, [warning]]
      .map((row) =>
        row
          .map((v) => '"' + (/^\s*[=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"')
          .join(','),
      )
      .join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }))
    a.download = layout.name + '-마감표.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const table = (
    <table>
      <tbody>
        {rows.map(([key, ...cells], i) => (
          <tr key={i}>
            <th>{key}</th>
            {cells.map((v, j) => (
              <td key={j} colSpan={j === cells.length - 1 ? 5 - cells.length : 1}>
                {/^#[a-f0-9]{6}$/i.test(v) && <i style={{ background: v }} />}
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
  return (
    <details className="finish-sheet">
      <summary>시공 상담표 · 자재비</summary>
      <p>내 자재에서 적용한 제품명은 자동으로 채워져요. 단가는 이 시안에서 조정할 수 있어요.</p>
      {fields.map(([key, label]) => {
        const numeric = key === 'extra' || key.endsWith('Rate')
        return (
          <label key={key}>
            {label}
            <input
              readOnly={targets.some((k) => key === k && layout.assigned?.[k])}
              type="text"
              inputMode={numeric ? 'numeric' : 'text'}
              maxLength={numeric ? (key === 'extra' ? 2 : 9) : 500}
              placeholder={key === 'extra' ? '10' : '미정'}
              value={b[key] ?? ''}
              onChange={(e) =>
                save({ ...b, [key]: numeric ? e.target.value.replace(/\D/g, '') : e.target.value })
              }
            />
          </label>
        )
      })}
      {table}
      <p>{warning}</p>
      <div className="columns two">
        <button onClick={csv}>CSV 저장</button>
        <button onClick={() => window.print()}>인쇄 · PDF</button>
      </div>
      {createPortal(
        <article className="finish-print">
          <h1>인테리어 마감 상담표</h1>
          {selected
            .filter((v) => v.image)
            .map((v) => (
              <div className="sample-row" key={v.id}>
                <img alt="" src={v.image} />
                {targetNames[v.target]} · {v.name} {v.sku}
              </div>
            ))}
          {table}
          <p>{warning}</p>
        </article>,
        document.body,
      )}
    </details>
  )
}
