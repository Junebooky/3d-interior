import { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Copy,
  RotateCw,
  Trash2,
  Upload,
  TriangleAlert,
  Sofa,
  BedDouble,
  Refrigerator,
  Table2,
  Armchair,
  PanelsTopLeft,
  Tv,
  Monitor,
  WashingMachine,
  AirVent,
  DoorClosed,
  Archive,
  RectangleHorizontal,
  Lamp,
  PanelLeftClose,
  SquareDashed,
  Box,
} from 'lucide-react'
import { defaults, limits, doorNames, type DoorWidths, type Config, type House } from './architecture.ts'
import { inspect, inside } from './checks.ts'
import { catalog, validUrl, type Item, type Kind } from './project.ts'
import { readModel, dispose } from './geometry.ts'
export function Field({
  label,
  value,
  onChange,
  min = 1,
  max = 20000,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
}) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        aria-label={label}
        defaultValue={value}
        key={value}
        min={min}
        max={max}
        step="any"
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = String(value)
            e.currentTarget.blur()
          }
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber
          if (Number.isFinite(n) && n >= min && n <= max && n !== value) onChange(n)
          else e.currentTarget.value = String(value)
        }}
      />
    </label>
  )
}
export function TextField({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (v: string) => void
}) {
  return (
    <label className="field">
      {label}
      <input
        aria-label={label}
        maxLength={4000}
        defaultValue={value}
        key={value}
        onBlur={(e) => {
          if (e.target.value !== value) change(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Swatch({ name, value, set }: { name: string; value: string; set: (v: string) => void }) {
  return (
    <label className="line">
      {name}
      <input aria-label={name} type="color" value={value} onChange={(e) => set(e.target.value)} />
    </label>
  )
}
const icons = [
  Sofa,
  BedDouble,
  Refrigerator,
  Table2,
  Armchair,
  PanelsTopLeft,
  Monitor,
  Tv,
  WashingMachine,
  AirVent,
  DoorClosed,
  Archive,
  RectangleHorizontal,
  Lamp,
  PanelLeftClose,
  SquareDashed,
  Box,
]
export function Library({ add }: { add: (k: Kind) => void }) {
  const [query, search] = useState('')
  return (
    <>
      <p>눌러서 추가하거나 원하는 곳에 끌어 놓으세요.</p>
      <input
        type="search"
        placeholder="가구 검색"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="catalog">
        {catalog.map(([k, name, w, d], i) => {
          const Icon = icons[i]
          return !name.includes(query) ? null : (
            <button
              key={k}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', k)
                e.dataTransfer.effectAllowed = 'copy'
              }}
              onClick={() => add(k)}
            >
              <Icon size={28} strokeWidth={1.45} />
              <b>{name}</b>
              <small>
                {w} × {d}
              </small>
            </button>
          )
        })}
      </div>
    </>
  )
}
export function Architecture({
  house,
  save,
}: {
  house: House
  save: (v: Config, w: DoorWidths) => void
}) {
  const [c, edit] = useState(house.config)
  const [widthsByDoor, setDoors] = useState(house.widths)
  const keys = Object.keys(limits) as (keyof Config)[]
  const widths = [
    c.west - (c.outside + c.inside) / 2,
    c.east - c.inside,
    c.living - c.inside,
    c.master - (c.inside + c.outside) / 2,
  ]
  return (
    <>
      <p>도면 숫자는 벽 중심선 간 거리로 가정했어요. 모든 시안에 공통으로 적용돼요.</p>
      <section>
        <h3>실측한 안쪽 폭 · mm</h3>
        <p>양쪽 벽의 안쪽 면 사이를 재서 입력하세요. 벽 두께를 더해 아래 기준선 간격도 조정해요.</p>
        <div className="columns two">
          {(['west', 'east', 'living', 'master'] as const).map((k, i) => (
            <Field
              key={k}
              label={['침실 1', '침실 2', '거실', '안방'][i] + ' 안쪽'}
              value={widths[i]}
              onChange={(v) => {
                const next = Math.round(v + c[k] - widths[i])
                edit({
                  ...c,
                  [k]: next,
                  ...(k === 'living' ? { kitchen: c.kitchen + next - c.living } : {}),
                })
              }}
            />
          ))}
        </div>
      </section>
      <section>
        <h3>기준선과 높이 · mm</h3>
        <div className="columns two">
          {keys.map((k) => {
            const [name, min, max] = limits[k]
            return (
              <div key={k}>
                <Field
                  label={name}
                  value={c[k]}
                  min={min}
                  max={max}
                  onChange={(v) => edit({ ...c, [k]: v })}
                />
                <small>
                  {c[k] !== defaults[k] ? '직접 변경' : keys.indexOf(k) < 11 ? '도면 표기' : '추정값'} ·{' '}
                  {min}~{max}
                </small>
              </div>
            )
          })}
        </div>
      </section>
      <section>
        <h3>문틀 사이 폭 · mm</h3>
        <p>경첩 위치는 고정돼요. 직접 입력한 문은 방 크기를 바꿔도 폭을 유지해요.</p>
        <div className="columns two">
          {house.doors.map((d) => (
            <div key={d.id}>
              <Field
                label={doorNames[d.id] + ' 문'}
                value={widthsByDoor[d.id] ?? Math.round(d.r - 40)}
                min={400}
                max={1250}
                onChange={(v) => setDoors({ ...widthsByDoor, [d.id]: v })}
              />
              <small>{widthsByDoor[d.id] ? '직접 변경' : '추정값'}</small>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3>모델 안쪽 폭 · mm</h3>
        {widths.map((v, i) => (
          <div className="line" key={i}>
            {['침실 1', '침실 2', '거실', '안방'][i]}
            <b>{v}</b>
          </div>
        ))}
        <p>가장 긴 벽 구간을 기준으로 계산해요. 걸레받이와 창틀, 시공 오차는 현장에서 확인하세요.</p>
      </section>
      <div className="actions sticky">
        <button
          onClick={() => {
            edit(defaults)
            setDoors({})
          }}
        >
          기본값
        </button>
        <button className="primary" onClick={() => save(c, widthsByDoor)}>
          치수 적용
        </button>
      </div>
    </>
  )
}
async function toData(file: File) {
  if (file.size > 12 * 1024 * 1024) throw Error('12 MB 이하 파일을 선택해 주세요.')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
export function Detail({
  f,
  items,
  house,
  update,
  copy,
  remove,
  alert,
}: {
  f: Item
  items: Item[]
  house: House
  update: (v: Partial<Item>) => void
  copy: () => void
  remove: () => void
  alert: (m: string) => void
}) {
  const { issues, gaps } = inspect(f, items, house)
  const center = () => {
    const d = (gaps[1] - gaps[0]) / 2,
      a = (f.a * Math.PI) / 180
    update({
      x: Math.round((f.x + d * Math.cos(a)) * 100) / 100,
      y: Math.round((f.y + d * Math.sin(a)) * 100) / 100,
    })
  }
  const room = house.rooms.find((r) => inside(f, r))
  const fields = (list: [keyof Item, string][], min = 0, max = 20000) => (
    <div className={'columns ' + (list.length % 3 === 0 ? 'three' : 'two')}>
      {list.map(([key, label]) => (
        <Field
          key={key}
          label={label}
          value={f[key] as number}
          min={min}
          max={max}
          onChange={(v) => update({ [key]: v })}
        />
      ))}
    </div>
  )
  const importAsset = async (file: File, model: boolean) => {
    try {
      const data = await toData(file)
      if (!model) {
        if (!/^data:image\/(jpeg|webp|png);/.test(data))
          throw Error('PNG, JPG 또는 WebP 파일을 선택해 주세요.')
        update({ image: data })
        return
      }
      const src = data.replace(/^data:.*?;base64,/, 'data:application/octet-stream;base64,')
      const { scene, size } = await readModel(src)
      dispose(scene)
      update({ model: src })
      alert('모델 불러옴 · 원본 폭 ' + Math.round(size.x * 1000) + ' mm')
    } catch (e) {
      alert(e instanceof Error ? e.message : '파일을 읽지 못했어요.')
    }
  }
  return (
    <>
      <div className="line">
        <b>{room?.name ?? '도면 밖'}</b>
        <small>단위 mm</small>
      </div>
      <div className={'result ' + (issues.length ? 'warn' : '')} role="status">
        {issues.length ? <TriangleAlert /> : <Check />}
        <div>{issues.length ? issues.map((x) => <div key={x}>{x}</div>) : '모델상 간섭 없음'}</div>
      </div>
      <TextField label="제품명" value={f.name} change={(v) => update({ name: v.trim() || f.name })} />
      {fields(
        [
          ['w', '가로'],
          ['d', '깊이'],
          ['h', '높이'],
        ],
        1,
      )}
      {fields(
        [
          ['x', '중심 X'],
          ['y', '중심 Y'],
          ['a', '회전 °'],
        ],
        -30000,
        30000,
      )}
      <div className="actions">
        <button onClick={() => update({ a: (f.a + 90) % 360 })}>
          <RotateCw />
          90°
        </button>
        <button onClick={copy}>
          <Copy />
          복제
        </button>
        <button onClick={remove}>
          <Trash2 />
          삭제
        </button>
      </div>
      <section>
        <h3>방향별 여유 · mm</h3>
        <div className="gaps">
          {gaps.map((v, i) => (
            <div key={i}>
              <small>{['왼쪽', '오른쪽', '뒤', '앞'][i]}</small>
              <b>{Number.isFinite(v) ? v.toLocaleString() : '—'}</b>
            </div>
          ))}
        </div>
        <p>삼각형이 가구 앞쪽이에요. 각 방향으로 첫 장애물까지 움직일 수 있는 거리예요.</p>
        <button
          className="wide"
          disabled={!Number.isFinite(gaps[0] + gaps[1]) || gaps[0] + gaps[1] < 1}
          onClick={center}
        >
          좌우 여유 같게 맞추기
        </button>
      </section>
      <section>
        <h3>제품별 설치 여유 · mm</h3>
        {fields(
          [
            ['side', '양옆 각각'],
            ['back', '뒤쪽'],
            ['front', '앞쪽'],
            ['top', '위쪽'],
            ['open', f.kind === 'fridge' ? '양문 반경' : '개폐 깊이'],
          ],
          0,
          10000,
        )}
        <p>
          0은 검사할 여유를 지정하지 않은 값이에요.{' '}
          {f.kind === 'fridge' ? '양문이 각각 90° 열리는 것으로 계산해요. ' : ''}제품 설명서의 필요
          공간을 입력하세요.
        </p>
      </section>
      <section>
        <h3>마감</h3>
        <Swatch name="색상" value={f.color} set={(color) => update({ color })} />
        <div className="actions">
          {['패브릭', '우드', '금속'].map((material) => (
            <button
              key={material}
              className={f.material === material ? 'on' : ''}
              onClick={() => update({ material })}
            >
              {material}
            </button>
          ))}
        </div>
      </section>
      <details>
        <summary>제품 정보와 3D 파일</summary>
        <TextField label="브랜드" value={f.brand} change={(brand) => update({ brand })} />
        <Field
          label="가격 (원)"
          value={f.price}
          min={0}
          max={1e13}
          onChange={(price) => update({ price })}
        />
        <TextField label="구매 링크" value={f.url} change={(url) => update({ url })} />
        {validUrl(f.url) && (
          <a href={f.url} target="_blank" rel="noopener noreferrer">
            제품 보기 <ArrowUpRight size={13} />
          </a>
        )}
        {f.image && <img className="photo" src={f.image} alt="등록한 제품" />}
        {['제품 사진', 'GLB · glTF'].map((t, i) => (
          <label key={t} className="upload">
            <Upload />
            {t}
            <input
              type="file"
              hidden
              accept={i ? '.glb,.gltf' : 'image/png,image/jpeg,image/webp'}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void importAsset(file, !!i)
                e.target.value = ''
              }}
            />
          </label>
        ))}
        {f.model && <button onClick={() => update({ model: undefined })}>기본 모델 복원</button>}
        <p>
          12 MB 이하, 모든 자료가 내장된 파일만 지원해요. 외부 모델은 원본 비율과 마감을 유지하며 입력한
          치수 안에 맞춰져요. 간섭은 입력한 외곽 치수를 기준으로 확인해요.
        </p>
      </details>
    </>
  )
}
