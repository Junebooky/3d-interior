import { materialCatalog } from './materialCatalog.ts'
import { analyze } from './analysis.ts'
import { productUrl } from './product-links.ts'
import { useRef, useState } from 'react'
import { type Sample, targets, targetNames, validSample, validLink } from './samples.ts'
import type { Project } from './project.ts'

const tileOptions: Sample['size'][] = ['300x300', '300x600', '600x600', '600x1200']
function blank(): Sample {
  return {
    id: crypto.randomUUID(),
    target: 'wall',
    name: '',
    sku: '',
    url: '',
    image: '',
    size: '600x600',
    color: '#dedad4',
    rate: '',
  }
}
export function SampleLibrary({
  protect,
  project,
  apply,
  remove,
  read,
}: {
  protect?: Project
  project: Project
  apply: (v: Sample, add: boolean) => void
  remove: (id: string) => void
  read: (f: File) => Promise<string>
}) {
  const [draft, set] = useState(blank),
    [err, error] = useState(''),
    [busy, wait] = useState(false)
  const [query, search] = useState('')
  const form = useRef<HTMLHeadingElement>(null)
  const samples = project.samples ?? [],
    layout = project.layouts[project.active]
  const fileRef = useRef<HTMLInputElement>(null)
  const patch = (v: Partial<Sample>) => {
    error('')
    set((old) => ({ ...old, ...v }))
  }
  async function upload(file?: File) {
    if (!file) return
    patch({ image: '' })
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 20000000)
      return error('20 MB 이하 JPG, PNG, WebP 파일을 선택하세요.')
    wait(true)
    try {
      const image = await read(file)
      const img = new Image()
      img.src = image
      await img.decode()
      const c = document.createElement('canvas')
      c.width = c.height = 1
      const ctx = c.getContext('2d')!
      ctx.drawImage(img, 0, 0, 1, 1)
      const color =
        '#' +
        Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (v) =>
          v.toString(16).padStart(2, '0'),
        ).join('')
      patch({ image, color })
    } catch {
      error('사진을 읽지 못했어요. 다른 파일로 시도하세요.')
    } finally {
      wait(false)
    }
  }
  const [notice, notify] = useState('')
  async function lookup() {
    wait(true)
    error('')
    notify('')
    try {
      const data = await analyze('link', productUrl(draft.url))
      if (typeof data.name !== 'string' || !data.name.trim()) throw Error()
      const specs = [data.name, data.text].join('\n')
      const matches = [
        ...specs.matchAll(/(?<![.\d×x*])([0-9]+)\s*[×x*]\s*([0-9]+)\s*(mm|cm)?(?![.\d]|\s*[×x*])/gi),
      ]
      const sizes = new Set(
        matches.map((m) => {
          const scale = m[3]?.toLowerCase() === 'cm' ? 10 : 1
          return Number(m[1]) * scale + 'x' + Number(m[2]) * scale
        }),
      )
      const size = tileOptions.find((v) => sizes.size === 1 && sizes.has(v))
      set((old) =>
        old.url !== draft.url
          ? old
          : {
              ...old,
              name: old.name || data.name!.trim().slice(0, 120),
              sku: old.sku || (typeof data.sku === 'string' ? data.sku.slice(0, 80) : ''),
              size: old.target !== 'paper' && old.size === draft.size && size ? size : old.size,
            },
      )
      notify(
        '빈 이름과 코드만 채웠어요. ' +
          (draft.target === 'paper'
            ? ''
            : size
              ? '규격 후보 ' + size + ' mm. '
              : '규격을 직접 확인하세요. ') +
          '등록 전 판매 옵션을 확인하세요.',
      )
    } catch {
      error('자재 정보를 읽지 못했어요. 제품명과 규격을 직접 입력하세요.')
    } finally {
      wait(false)
    }
  }
  function register() {
    notify('')
    const item = { ...draft, name: draft.name.trim(), sku: draft.sku.trim(), url: draft.url.trim() }
    if (samples.length >= 100) return error('등록 한도 100개에 도달했어요.')
    if (!validLink(item.url)) return error('http 또는 https 제품 링크를 확인하세요.')
    if (!validSample(item)) return error('자재 이름과 등록 정보를 확인하세요.')
    apply(item, true)
    search('')
    set(blank())
    error('')
    if (fileRef.current) fileRef.current.value = ''
  }
  return (
    <div className="finish-sheet samples">
      <h3>내 자재 · 사진과 제품 등록 ({samples.length})</h3>
      {samples.length > 0 && (
        <input
          aria-label="내 자재 검색"
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="제품명 · 코드 · 적용 위치 검색"
        />
      )}
      <div className="sample-list">
        {samples
          .filter((v) =>
            [v.name, v.sku, targetNames[v.target]]
              .join(' ')
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          )
          .map((v) => {
            const active = layout.assigned?.[v.target] === v.id
            const used = protect?.samples?.some(s=>s.id===v.id) || project.layouts.some((l) => l.assigned?.[v.target] === v.id)
            return (
              <div className="sample-row" key={v.id}>
                <button
                  className={active ? 'on' : ''}
                  aria-pressed={active}
                  onClick={() => apply(v, false)}
                >
                  {v.image ? <img src={v.image} alt="" /> : <i style={{ background: v.color }} />}
                  <span>
                    {v.name} {v.sku}
                    <br />
                    {targetNames[v.target]} {v.target !== 'paper' && v.size} ·{' '}
                    {active ? '적용 중' : '적용'}
                  </span>
                </button>
                {v.url && (
                  <a href={v.url} target="_blank" rel="noreferrer">
                    제품
                  </a>
                )}
                <button
                  disabled={busy}
                  title="새 자재로 복사"
                  onClick={() => {
                    set({ ...v, id: crypto.randomUUID() })
                    if (fileRef.current) fileRef.current.value = ''
                    error('')
                    form.current?.scrollIntoView({ block: 'nearest' })
                  }}
                >
                  복사
                </button>
                <button
                  disabled={used}
                  title={protect && used ? "비교를 마친 뒤 자재를 삭제하세요." : used ? '사용 중인 시안에서 다른 마감을 선택한 뒤 삭제하세요.' : '자재 삭제'}
                  onClick={() => remove(v.id)}
                >
                  삭제
                </button>
              </div>
            )
          })}
      </div>
      <h3 ref={form}>새 자재</h3>
      <div className="chip-grid">
        {targets.map((target) => (
          <button
            key={target}
            className={draft.target === target ? 'on' : ''}
            onClick={() => patch({ target })}
          >
            {targetNames[target]}
          </button>
        ))}
      </div>
      <details className="productLibrary">
        <summary>{targetNames[draft.target]} 제품 목록</summary>
        <p>
          색상은 근사치예요. 제품 선택 후 실물 사진과 단가를 보완하세요. 타일은 시공 부위 적합성을
          확인하세요.
        </p>
        {materialCatalog
          .filter((v) => v.target === draft.target)
          .map((v) => (
            <div key={v.sku}>
              <button
                disabled={busy}
                aria-pressed={draft.sku === v.sku}
                onClick={() => {
                  set({ ...blank(), ...v })
                  error('')
                  notify('자재 정보를 채웠어요. 등록 전 규격과 색상을 확인하세요.')
                  if (fileRef.current) fileRef.current.value = ''
                }}
              >
                <i style={{ background: v.color }} />
                <span>
                  {v.name}
                  <small>
                    {v.sku} {v.target !== 'paper' && v.size + ' mm'}
                  </small>
                </span>
              </button>
              <a href={v.url} target="_blank" rel="noopener noreferrer">
                출처
              </a>
            </div>
          ))}
      </details>
      <label>
        자재 이름
        <input
          maxLength={120}
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
          placeholder="브랜드와 제품명"
        />
      </label>
      <label>
        제품 코드
        <input maxLength={80} value={draft.sku} onChange={(e) => patch({ sku: e.target.value })} />
      </label>
      <label>
        제품 링크
        <input
          type="url"
          disabled={busy}
          maxLength={1500}
          placeholder="https://"
          value={draft.url}
          onChange={(e) => {
            notify('')
            patch({ url: e.target.value })
          }}
        />
      </label>
      <button disabled={busy || !draft.url.trim()} onClick={lookup}>
        자재 링크 분석
      </button>
      {notice && <p role="status">{notice}</p>}
      <p>
        링크는 상담표에 저장돼요. 무늬를 보려면 타일 한 장 또는 벽지 패턴만 잘라 올리세요. 사진이 없으면
        지정 색상으로 표시해요.
      </p>
      <label>
        자재 사진
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </label>
      {draft.image ? (
        <div className="sample-row">
          <img src={draft.image} alt="자재 미리보기" />
          <button
            onClick={() => {
              patch({ image: '' })
              if (fileRef.current) fileRef.current.value = ''
            }}
          >
            사진 제거
          </button>
        </div>
      ) : (
        <label>
          자재 색상
          <input type="color" value={draft.color} onChange={(e) => patch({ color: e.target.value })} />
        </label>
      )}
      {draft.target !== 'paper' ? (
        <>
          <label>
            타일 규격 (mm)
            <select
              value={draft.size}
              onChange={(e) => patch({ size: e.target.value as Sample['size'] })}
            >
              {tileOptions.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            자재 단가 (원/㎡)
            <input
              inputMode="numeric"
              maxLength={9}
              value={draft.rate}
              onChange={(e) => patch({ rate: e.target.value.replace(/\D/g, '') })}
            />
          </label>
        </>
      ) : (
        <p>일반 벽의 부분 벽지를 모두 통일해요. 사진은 1,400 × 1,400 mm로 반복해요.</p>
      )}
      {err && <p role="alert">{err}</p>}
      <button className="wide primary" disabled={busy} onClick={register}>
        {busy ? '처리 중' : '등록하고 적용'}
      </button>
    </div>
  )
}
