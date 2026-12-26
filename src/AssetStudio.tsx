import { resolveLink } from './product-links.ts'
import { analyze, suggest } from './analysis.ts'
import { useState, useEffect, useRef } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { catalog, type Kind } from './project.ts'
import {
  draft,
  validateAsset,
  readListing,
  instantiate,
  axes,
  sources,
  assetKey,
  type Asset,
} from './assets.ts'
import { dispose, furniture } from './geometry.ts'
import './asset.css'

function Preview({ value }: { value: Asset }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<T.WebGLRenderer | null>(null)
  const envRT = useRef<T.WebGLRenderTarget | null>(null)
  useEffect(() => {
    const r = new T.WebGLRenderer({ canvas: ref.current!, antialias: true })
    r.setPixelRatio(Math.min(devicePixelRatio, 2))
    r.toneMapping = T.NeutralToneMapping
    r.toneMappingExposure = 0.94
    r.outputColorSpace = T.SRGBColorSpace
    try {
      const pmrem = new T.PMREMGenerator(r)
      envRT.current = pmrem.fromScene(new RoomEnvironment(), 0.04)
      pmrem.dispose()
    } catch {
      // Headless fallback
    }
    renderer.current = r
    r.setSize(480, 260, false)
    return () => {
      envRT.current?.dispose()
      envRT.current = null
      r.dispose()
      r.forceContextLoss()
      renderer.current = null
    }
  }, [])
  useEffect(() => {
    const r = renderer.current!
    const scene = new T.Scene()
    scene.background = new T.Color(0xf3f1ec)
    if (envRT.current) {
      scene.environment = envRT.current.texture
      scene.environmentIntensity = 0.36
    }
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 200)
    const obj = furniture({
      ...instantiate(draft(value.kind)),
      color: value.color,
      w: Math.min(20000, value.w || 1),
      h: Math.min(20000, value.h || 1),
      d: Math.min(20000, value.d || 1),
    })
    const bounds = new T.Box3().setFromObject(obj)
    obj.position.sub(bounds.getCenter(new T.Vector3()))
    const span = bounds.getSize(new T.Vector3()).length() * 0.55
    camera.left = (-span * 480) / 260
    camera.right = -camera.left
    camera.top = span
    camera.bottom = -span
    camera.position.set(35, 25, 55)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    const keyLight = new T.DirectionalLight(0xfffaf0, 1.95)
    keyLight.position.set(4, 7, 5)
    const rimLight = new T.DirectionalLight(0xeef4ff, 0.55)
    rimLight.position.set(-5, 3, -4)
    scene.add(obj, keyLight, rimLight, new T.HemisphereLight(0xffffff, 0xc7baa8, 1.15))
    r.render(scene, camera)
    return () => dispose(obj)
  }, [value.kind, value.w, value.h, value.d, value.color])
  return <canvas ref={ref} aria-label="제품 3D 미리보기" />
}
export function AssetStudio({
  assets,
  visible,
  save,
  place,
}: {
  assets: Asset[]
  visible: (a: Asset) => boolean
  save: (a: Asset[]) => void
  place: (a: Asset, register?: boolean) => void
}) {
  const [a, set] = useState<Asset | null>(null)
  const [error, report] = useState('')
  const [text, write] = useState('')
  const [copied, copy] = useState(false)
  async function copyPrompt() {
    const prompt =
      '첨부한 가구 자료를 분석해 JSON 객체 하나만 출력해 줘. name(제품명), brand, material, color(#RRGGBB), kind(가장 유사한 모델 키), w(폭), d(깊이), h(높이). 치수는 인쇄된 값만 mm 숫자로 변환하고 모르면 null. 모델 키 목록 ' +
      JSON.stringify(catalog.map(([k, n]) => [k, n]))
    try {
      await navigator.clipboard.writeText(prompt)
      copy(true)
    } catch {
      window.prompt('아래 내용을 복사하세요.', prompt)
    }
  }
  const [loading, wait] = useState(false)
  const [candidate, review] = useState<{
    next: Asset
    notes: string[]
    raw: string
    origin?: string
    reference?: string
  }>()
  const job = useRef(0)
  async function extract(mode: 'link' | 'vision' | 'ocr', input = text) {
    if (!a) return
    const ticket = ++job.current
    const url = mode === 'link' ? input.match(/https:\/\/[^\s]+/i)?.[0] || a.url : a.url
    wait(true)
    report('')
    review(undefined)
    try {
      const info =
        mode === 'link'
          ? await resolveLink(url, assets, (u) => analyze('link', u), input.replace(url, '').trim())
          : undefined
      const result = info ? info.data : await analyze(mode, a.image!)
      if (ticket !== job.current) return
      const proposal = suggest({ ...a, url: info?.url ?? url }, result)
      const raw = typeof result.text === 'string' ? result.text : ''
      if (mode === 'ocr' && !raw.trim())
        throw Error('문자를 찾지 못했어요. 규격 부분을 크게 캡처해 주세요.')
      review({ ...proposal, raw, origin: info?.origin, reference: info?.reference })
    } catch (e) {
      if (ticket === job.current) report((e as Error).message)
    } finally {
      if (ticket === job.current) wait(false)
    }
  }
  const patch = (p: Partial<Asset>) => set((old) => old && { ...old, ...p })
  const start = (v: Asset) => {
    job.current++
    wait(false)
    review(undefined)
    set(v)
    write('')
    report('')
  }
  const photo = async (file: File) => {
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12000000)
        throw Error()
      const img = await createImageBitmap(file)
      const scale = Math.min(1, 960 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = img.width * scale
      c.height = img.height * scale
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      img.close()
      patch({ image: c.toDataURL('image/jpeg', 0.86) })
      report('')
    } catch {
      report('12 MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.')
    }
  }
  function register(value = a!, andPlace = false) {
    try {
      const v = validateAsset(value)
      if (assets.some((b) => assetKey(b) === assetKey(v))) throw Error('이미 등록된 제품 버전이에요.')
      if (assets.length >= 100) throw Error('최대 100개까지 등록할 수 있어요.')
      if (andPlace) place(v, true)
      else save([v, ...assets])
      set(null)
    } catch (e) {
      report((e as Error).message)
    }
  }
  const list = assets.filter(visible)
  return (
    <section className="assetStudio">
      {!a ? (
        <button className="assetAction" onClick={() => start(draft('sofa'))}>
          ＋ 제품 등록
        </button>
      ) : (
        <div
          className="assetForm"
          onPaste={(e) => {
            const f = e.clipboardData.files[0]
            if (f) {
              e.preventDefault()
              void photo(f)
            }
          }}
        >
          <div className="line">
            <b>제품 등록 · v{a.version}</b>
            <button onClick={() => set(null)}>닫기</button>
          </div>
          <fieldset disabled={loading || !!candidate}>
            <textarea
              placeholder="제품명, 가로 × 깊이 × 높이, 링크 또는 제품 JSON"
              value={text}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text/plain').trim()
                if (
                  /^https:\/\/\S+$/i.test(pasted) &&
                  (!text ||
                    e.currentTarget.selectionEnd - e.currentTarget.selectionStart === text.length)
                ) {
                  e.preventDefault()
                  write(pasted)
                  void extract('link', pasted)
                }
              }}
              onChange={(e) => write(e.target.value)}
            />
            <button
              disabled={!text.trim()}
              onClick={() => {
                try {
                  if (text.trim().startsWith('{')) {
                    const parsed = JSON.parse(text)
                    if ('id' in parsed) start(validateAsset(parsed))
                    else review({ ...suggest(a, parsed), raw: text })
                  } else if (/^https:\/\/\S+$/i.test(text.trim())) void extract('link')
                  else start(readListing(text, a))
                } catch {
                  report('제품 JSON 형식과 규격을 확인해 주세요.')
                }
              }}
            >
              붙여넣은 정보 적용
            </button>
            <button disabled={!/https:\/\//i.test(text || a.url)} onClick={() => extract('link')}>
              제품 링크 분석
            </button>
            <details>
              <summary>ChatGPT에서 분석하기</summary>
              <p>
                아래 요청문과 사진을 ChatGPT에 보내고 받은 JSON을 위에 붙여넣으세요. 사진은 자동 전송되지
                않아요.
              </p>
              <button onClick={copyPrompt}>{copied ? '요청문 복사됨' : '분석 요청문 복사'}</button>
            </details>
            <p>사진의 규격은 문자 인식으로, 형태는 로컬 AI로 분석할 수 있어요.</p>
            <input
              type="file"
              aria-label="참고 사진"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void photo(f)
              }}
            />
            {a.image && (
              <>
                <img
                  className="photo"
                  style={{ cursor: 'crosshair' }}
                  src={a.image}
                  alt="참고 사진"
                  onClick={(e) => {
                    if (loading || candidate) return
                    const img = e.currentTarget,
                      r = img.getBoundingClientRect()
                    const c = document.createElement('canvas')
                    c.width = c.height = 1
                    const ctx = c.getContext('2d')!
                    ctx.drawImage(
                      img,
                      Math.floor(((e.clientX - r.left) * img.naturalWidth) / r.width),
                      Math.floor(((e.clientY - r.top) * img.naturalHeight) / r.height),
                      1,
                      1,
                      0,
                      0,
                      1,
                      1,
                    )
                    patch({
                      color:
                        '#' +
                        Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (v) =>
                          v.toString(16).padStart(2, '0'),
                        ).join(''),
                    })
                  }}
                />
                <small>사진에서 원하는 부분을 누르면 대표색으로 적용돼요.</small>
              </>
            )}
            {a.image && (
              <>
                <button onClick={() => extract('ocr')}>사진 규격 읽기</button>
                <button onClick={() => extract('vision')}>로컬 AI 모델 추천</button>
              </>
            )}
          </fieldset>
          {loading && <p role="status">제품 분석 중…</p>}
          {candidate && (
            <div className="reviewProduct">
              <b>{candidate.next.name}</b>
              {candidate.origin && (
                <p>
                  {candidate.origin}{' '}
                  {candidate.reference && (
                    <a target="_blank" rel="noreferrer" href={candidate.reference}>
                      규격 출처
                    </a>
                  )}
                </p>
              )}
              <Preview value={candidate.next} />
              <p>
                {candidate.next.brand} · {catalog.find(([k]) => k === candidate.next.kind)?.[1]} ·{' '}
                {candidate.next.material} {candidate.next.color}
              </p>
              {axes.map((k, i) => (
                <p key={k}>
                  {['가로', '깊이', '높이'][i]} {a[k]} → {candidate.next[k]} mm ·{' '}
                  {candidate.next.sources[k]}
                </p>
              ))}
              {candidate.raw && (
                <details>
                  <summary>읽은 원문</summary>
                  <pre>{candidate.raw}</pre>
                </details>
              )}
              <p>바뀌지 않은 값은 기존값일 수 있어요. {candidate.notes.join(' · ')}</p>
              <button className="assetAction" onClick={() => register(candidate.next, true)}>
                검토 후 저장·배치
              </button>
              <button onClick={() => start(candidate.next)}>검토 후 적용</button>
              <button onClick={() => review(undefined)}>취소</button>
            </div>
          )}
          <fieldset disabled={loading || !!candidate}>
            <label>
              모델
              <select
                value={a.kind}
                onChange={(e) => {
                  const next = draft(e.target.value as Kind)
                  set({
                    ...a,
                    kind: next.kind,
                    name: a.name === draft(a.kind).name ? next.name : a.name,
                    brand: a.brand,
                    url: a.url,
                    image: a.image,
                  })
                }}
              >
                {catalog.map(([k, n]) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {!candidate && <Preview value={a} />}
            {(['name', 'brand', 'url', 'material', 'color'] as const).map((k, i) => (
              <label key={k}>
                {['제품명', '브랜드', '링크', '소재', '대표색'][i]}
                <input
                  type={k === 'color' ? 'color' : 'text'}
                  value={a[k]}
                  onChange={(e) => patch({ [k]: e.target.value })}
                />
              </label>
            ))}
            <p>치수와 출처 · mm</p>
            {axes.map((k, i) => (
              <div key={k} className="assetAxis">
                <label>
                  {['가로', '깊이', '높이'][i]}
                  <input
                    type="number"
                    min="1"
                    max="20000"
                    value={a[k] || ''}
                    onChange={(e) =>
                      patch({
                        [k]: Math.min(20000, Math.max(0, +e.target.value)),
                        sources: { ...a.sources, [k]: '미확인' },
                      })
                    }
                  />
                </label>
                <select
                  aria-label={k + ' 출처'}
                  value={a.sources[k]}
                  onChange={(e) => patch({ sources: { ...a.sources, [k]: e.target.value } })}
                >
                  {sources.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            ))}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <button className="assetAction" disabled={loading || !!candidate} onClick={() => register()}>
            내 제품에 저장
          </button>
        </div>
      )}
      {!!list.length && (
        <h3 className="catalogTitle">
          내 제품 <small>{list.length}개</small>
        </h3>
      )}
      {list.map((v) => (
        <div key={assetKey(v)} className="assetRow">
          <button
            draggable
            onDragStart={(e) => e.dataTransfer.setData('text/plain', assetKey(v))}
            onClick={() => place(v)}
          >
            {v.image ? <img src={v.image} alt="" /> : <i style={{ background: v.color }} />}
            <span>
              {v.name} · v{v.version}
              <small>
                {v.w} × {v.d} × {v.h}
              </small>
            </span>
          </button>
          <button
            onClick={() =>
              start({
                ...v,
                version: 1 + Math.max(...assets.filter((b) => b.id === v.id).map((b) => b.version)),
              })
            }
          >
            새 버전
          </button>
          <button
            aria-label={v.name + ' 등록 해제'}
            onClick={() => {
              if (confirm('목록에서만 지울까요? 배치된 가구는 유지돼요.'))
                save(assets.filter((b) => b !== v))
            }}
          >
            ×
          </button>
        </div>
      ))}
    </section>
  )
}
