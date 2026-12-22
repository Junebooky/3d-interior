import { catalog } from './project.ts'
import { axes, draft, validateAsset, type Asset } from './assets.ts'
export type Label = { mm: number; x: number; y: number; score: number }
export type Result = {
  labels?: Label[]
  text?: string
  description?: string
  name?: string
  sku?: string
  brand?: string
  material?: string
  color?: string
  kind?: string
  w?: number
  d?: number
  h?: number
}

export async function analyze(
  mode: 'link' | 'plan' | 'vision' | 'ocr',
  source: string,
): Promise<Result> {
  const r = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mode === 'link' ? { mode, url: source } : { mode, image: source }),
  })
  if (!r.headers.get('content-type')?.includes('application/json'))
    throw Error('npm run dev 로 실행한 로컬 편집기에서 이용해 주세요.')
  const result = await r.json()
  if (!r.ok) throw Error(result.error || '분석할 수 없어요.')
  return result
}

export function suggest(a: Asset, data: Result) {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 180) : '')
  const title = str(data.name)
  const text = [title, str(data.description), typeof data.text === 'string' ? data.text : '']
    .join('\n')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
  const aliases = [
    [/올리브.*(나무|화분)|olive tree/i, 'oliveTree'],
    [/화분|극락조|potted plant/i, 'strelitzia'],
    [/화병|꽃병|vase/i, 'budVase'],
    [/산수화|풍경화/, 'mistPrint'],
    [/액자|미술작품|framed art/i, 'archPrint'],
    [/원형 거울|round mirror/i, 'haloMirror'],
    [/중문|sliding door/i, 'entrySlider'],
    [/루버|파티션|room divider/i, 'oakScreen'],
    [/소파|쇼파|sofa|couch/i, 'sofa'],
    [/냉장고|fridge|refrigerator/i, 'fridge'],
    [/옷장|wardrobe/i, 'closet'],
    [/(?:철제|프레임|사무용 컴퓨터|steel|frame).*?(?:책상|desk)/i, 'frameDesk'],
    [/책상|desk/i, 'desk'],
    [/침대|\bbed\b/i, 'bed'],
    [/의자|chair/i, 'chair'],
    [/식탁|dining table/i, 'dining'],
  ] as const
  const detected =
    catalog.find(([k]) => k === data.kind)?.[0] ?? aliases.find(([re]) => re.test(text))?.[1]
  const kind = detected ?? a.kind
  const template = draft(kind)
  const next = {
    ...a,
    kind,
    sources: { ...a.sources },
    name: title || (kind !== a.kind && a.name === draft(a.kind).name ? template.name : a.name),
    brand: str(data.brand) || a.brand,
    material: str(data.material) || a.material,
    color: /^#[a-f0-9]{6}$/i.test(str(data.color)) ? str(data.color) : a.color,
  }
  if (kind !== a.kind) {
    for (const k of axes) if (a.sources[k] === '미확인') next[k] = template[k]
    if (!str(data.material)) next.material = template.material
    if (!/^#[a-f0-9]{6}$/i.test(str(data.color))) next.color = template.color
  }
  if (!/^#[a-f0-9]{6}$/i.test(str(data.color))) {
    const shades = [
      ['화이트|white', '#f3f3ef'],
      ['블랙|black', '#292a2d'],
      ['그레이|grey|gray', '#909192'],
      ['베이지|beige', '#d1c1a9'],
    ].filter(([re]) => new RegExp(re, 'i').test(text))
    if (shades.length === 1) next.color = shades[0][1]
  }
  const matches = [
    ...text.matchAll(
      /(?<![\d.])(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?(?![a-z\d.])/gi,
    ),
  ]
  const unique = new Map(matches.map((v) => [v.slice(1).join('|'), v]))
  const m = unique.size === 1 ? matches[0] : undefined
  const unit = m?.[4]?.toLowerCase()
  const notes: string[] = []
  if (!detected && title)
    notes.push('유형을 식별하지 못해 선택 중인 모델을 유지했어요. 모델을 확인하세요.')
  const missing: string[] = []
  for (const [i, k] of axes.entries()) {
    const label = ['가로|폭|너비|width', '깊이|세로|depth', '높이|height'][i]
    const explicit = [
      ...text.matchAll(
        new RegExp('(?:' + label + ')\\s*[:：]?\\s*(\\d+(?:\\.\\d+)?)\\s*(mm|cm|m)(?![a-z])', 'gi'),
      ),
    ]
    const sizes = [
      ...new Set(
        explicit.map((v) => Number(v[1]) * ({ mm: 1, cm: 10, m: 1000 }[v[2].toLowerCase()] ?? 1)),
      ),
    ]
    const v =
      data[k] ??
      (sizes.length === 1 ? sizes[0] : undefined) ??
      (m ? Number(m[i + 1]) * (unit === 'cm' ? 10 : unit === 'm' ? 1000 : 1) : undefined)
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 1 || v > 20000) {
      if (next.sources[k] === '미확인') missing.push(['가로', '깊이', '높이'][i])
      continue
    }
    if (['실측', '공식 규격'].includes(a.sources[k])) {
      if (v !== a[k]) notes.push(['가로', '깊이', '높이'][i] + ' ' + v + ' mm 후보와 달라 기존 값 유지')
      continue
    }
    next[k] = Math.round(v * 100) / 100
    next.sources[k] = '미확인'
  }
  if (missing.length) notes.push(missing.join('·') + ' 정보가 없어 기본값 또는 기존값을 유지했어요.')
  if (unique.size > 1) notes.push('규격이 여러 개예요. 옵션을 확인하세요.')
  if (m) notes.push('가로 × 깊이 × 높이 순서를 확인하세요.')
  return { next: validateAsset(next), notes }
}
