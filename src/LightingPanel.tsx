import { bulbs, lightingPreset, times, type Period, type Lighting } from './lighting.ts'
import { hasLampLight, type Layout, type Style } from './project.ts'

export function LightingPanel({
  layout,
  preview,
  set,
  save,
  full,
}: {
  layout: Layout
  preview?: Style
  set: (s?: Style) => void
  save: () => void
  full: boolean
}) {
  const s = preview ?? layout.style
  const l = s.lighting
  const update = (patch: Partial<Lighting>) => {
    if (l) set({ ...s, lighting: { ...l, ...patch } })
  }
  const hasLamp = layout.items.some((f) => hasLampLight(f.kind))
  return (
    <section className="daylight">
      <h3>시간대 미리보기</h3>
      <div className="timeOptions">
        {(Object.keys(times) as Period[]).map((k) => (
          <button
            key={k}
            aria-pressed={l?.period === k}
            onClick={() => set({ ...s, sun: times[k].sun, lighting: lightingPreset(k) })}
          >
            <i
              style={{
                background: 'linear-gradient(140deg,' + times[k].outside + ',' + times[k].tint + ')',
              }}
            />
            {times[k].name}
          </button>
        ))}
      </div>
      {l && (
        <>
          <h3>천장등 색온도</h3>
          <div className="timeOptions">
            {([3000, 4000, 6500] as const).map((n) => (
              <button
                key={n}
                aria-pressed={l.kelvin === n}
                onClick={() => update({ kelvin: n, ceiling: l.ceiling || 50 })}
              >
                {bulbs[n].name}
                <small>{n} K</small>
              </button>
            ))}
          </div>
          {(['ceiling', 'lamp'] as const).map((key, i) => {
            const label = i ? '스탠드 간접조명' : '천장등'
            return (
              <label key={key}>
                <span className="line">
                  {label}
                  <b>{i && !hasLamp ? '스탠드 없음' : l[key] + '%'}</b>
                </span>
                <input
                  type="range"
                  aria-label={label}
                  disabled={!!i && !hasLamp}
                  min={0}
                  max={100}
                  value={l[key]}
                  onChange={(e) => update({ [key]: e.target.valueAsNumber })}
                />
              </label>
            )
          })}
          <label>
            <span className="line">
              빛 방향<b>{s.sun}°</b>
            </span>
            <input
              type="range"
              aria-label="빛 방향"
              min={0}
              max={360}
              disabled={l.period === 'night'}
              value={s.sun}
              onChange={(e) => set({ ...s, sun: e.target.valueAsNumber })}
            />
          </label>
          <p>실제 일조량과 다를 수 있어요. 실사 VR은 새 시안 저장 후 별도 렌더가 필요해요.</p>
          {preview && (
            <div className="actions">
              <button onClick={() => set()}>원본 보기</button>
              <button className="primary" disabled={full} onClick={save}>
                새 조명 시안 저장
              </button>
            </div>
          )}
          {full && <small>시안이 50개라 추가 저장할 수 없어요.</small>}
        </>
      )}
    </section>
  )
}
