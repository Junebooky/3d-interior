import { useMemo, useState } from 'react'
import { categoryByKind } from './panels.tsx'
import { instantiate, type Asset } from './assets.ts'
import { catalog, create, type Item } from './project.ts'
import { fit, replacement } from './arrange.ts'
import type { House } from './architecture.ts'

export function Swap({
  original,
  items,
  assets,
  house,
  pick,
  model,
  center,
  onCenter,
}: {
  original: Item
  items: Item[]
  assets?: Asset[]
  house: House
  pick: (model?: Item) => void
  model?: Item
  center: boolean
  onCenter: (center: boolean) => void
}) {
  const [all, expand] = useState(false)
  const [query, search] = useState('')
  const models = useMemo(
    () =>
      [...(assets ?? []).map(instantiate), ...catalog.map(([k]) => create(k))].filter(
        (m) =>
          m.kind !== original.kind ||
          m.name !== original.name ||
          m.w !== original.w ||
          m.h !== original.h ||
          m.d !== original.d ||
          m.color !== original.color ||
          m.material !== original.material ||
          m.model !== original.model ||
          m.product?.id !== original.product?.id ||
          m.product?.version !== original.product?.version,
      ),
    [assets, original],
  )
  const candidates = useMemo(
    () => models.map((m) => ({ m, status: fit(replacement(original, m, house, center), items, house) })),
    [models, original, items, house, center],
  )
  const category = categoryByKind[original.kind]
  const list = candidates.filter(
    ({ m }) =>
      (all || categoryByKind[m.kind] === category) &&
      (m.name + m.brand).toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <section className="swap">
      <strong>
        {original.name} · {original.w} × {original.d} × {original.h} mm
      </strong>
      <div className="fineRow">
        <button aria-pressed={!all} onClick={() => expand(false)}>
          {category}
        </button>
        <button aria-pressed={all} onClick={() => expand(true)}>
          전체
        </button>
        <input
          type="search"
          placeholder="제품 검색"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="swapCards">
        <button aria-pressed={!model} onClick={() => pick()}>
          원본
        </button>
        {list.map(({ m, status }) => {
          const diff = m.w - original.w
          return (
            <button key={m.id} aria-pressed={model?.id === m.id} onClick={() => pick(m)}>
              <b>
                {m.image ? <img alt="" src={m.image} /> : <i style={{ background: m.color }} />}
                {m.name}
              </b>
              <span>
                {m.w} × {m.d} × {m.h} mm
              </span>
              <span>
                폭 {diff > 0 ? '+' : ''}
                {diff} mm · <strong style={{ color: status.color }}>{status.label}</strong>
              </span>
            </button>
          )
        })}
      </div>
      {!list.length && <p>후보가 없어요. 전체에서 다른 제품을 찾아보세요.</p>}
      <div className="fineRow">
        <button
          aria-pressed={!center}
          onClick={() => onCenter(false)}
          title="150 mm 이내의 가까운 벽·설비 기준"
        >
          벽 간격 유지
        </button>
        <button aria-pressed={center} onClick={() => onCenter(true)}>
          중심 고정
        </button>
      </div>
    </section>
  )
}
