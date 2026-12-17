import { catalog } from './project.ts'
import { axes, draft, validateAsset, type Asset } from './assets.ts'
export type Label = { mm: number; x: number; y: number; score: number }
export type Result = {
  labels?: Label[]
  text?: string
  description?: string
  name?: string
  brand?: string
  material?: string
  color?: string
  kind?: string
  w?: number
  d?: number
  h?: number
}

export async function analyze(mode: 'link' | 'plan' | 'vision' | 'ocr', source: string): Promise<Result> {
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
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
  const aliases = [
    [/소파|쇼파|sofa|couch/i, 'sofa'],
    [/냉장고|fridge|refrigerator/i, 'fridge'],
    [/옷장|wardrobe/i, 'closet'],
    [/책상|desk/i, 'desk'],
    [/침대|\bbed\b/i, 'bed'],
    [/의자|chair/i, 'chair'],
    [/식탁|dining table/i, 'dining'],
  ] as const
  const kind =
    catalog.find(([k]) => k === data.kind)?.[0] ?? aliases.find(([re]) => re.test(text))?.[1] ?? a.kind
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
  const matches = [
    ...text.matchAll(
      /(?<![\d.])(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?(?![a-z\d.])/gi,
    ),
  ]
  const m = matches.length === 1 ? matches[0] : undefined
  const unit = m?.[4]?.toLowerCase()
  const notes: string[] = []
  for (const [i, k] of axes.entries()) {
    const v = data[k] ?? (m ? Number(m[i + 1]) * (unit === 'cm' ? 10 : unit === 'm' ? 1000 : 1) : undefined)
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 1 || v > 20000) continue
    if (['실측', '공식 규격'].includes(a.sources[k])) {
      if (v !== a[k]) notes.push(['가로', '깊이', '높이'][i] + ' ' + v + ' mm 후보와 달라 기존 값 유지')
      continue
    }
    next[k] = Math.round(v * 100) / 100
    next.sources[k] = '미확인'
  }
  if (matches.length > 1) notes.push('규격이 여러 개예요. 옵션을 확인하세요.')
  if (m) notes.push('가로 × 깊이 × 높이 순서를 확인하세요.')
  return { next: validateAsset(next), notes }
}
