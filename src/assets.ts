import { catalog, create, validUrl, type Kind } from './project.ts'

export const sources = ['미확인', '이미지 추정', '공식 규격', '실측'] as const
export const axes = ['w', 'd', 'h'] as const
export type Sources = Record<(typeof axes)[number], (typeof sources)[number]>
export type Asset = {
  id: string
  version: number
  kind: Kind
  name: string
  brand: string
  url: string
  material: string
  color: string
  w: number
  d: number
  h: number
  sources: Sources
  image?: string
}
export const unknownSizes = (): Sources => ({ w: '미확인', d: '미확인', h: '미확인' })
export const assetKey = (a: Asset) => a.id + '@' + a.version
export function draft(kind: Kind): Asset {
  const { id, name, brand, url, material, color, w, d, h } = create(kind)
  return { id, kind, name, brand, url, material, color, w, d, h, version: 1, sources: unknownSizes() }
}
export function validSources(s: Sources) {
  return !!s && axes.every((k) => sources.includes(s[k]))
}
export function validateAsset(a: Asset): Asset {
  if (
    !a ||
    typeof a.id !== 'string' ||
    !/^[\w-]{1,80}$/.test(a.id) ||
    !Number.isSafeInteger(a.version) ||
    a.version < 1 ||
    !catalog.some(([k]) => k === a.kind) ||
    ![a.name, a.brand, a.url, a.material, a.color].every((v) => typeof v === 'string' && v.length < 4096) ||
    !a.name.trim() ||
    !/^#[\da-f]{6}$/i.test(a.color) ||
    !validSources(a.sources) ||
    !axes.every((k) => Number.isFinite(a[k]) && a[k] >= 1 && a[k] <= 20000) ||
    (a.url && !validUrl(a.url)) ||
    (a.image !== undefined &&
      (typeof a.image !== 'string' ||
        a.image.length > 4000000 ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(a.image)))
  )
    throw Error('제품명, 링크, 사진과 치수(1~20,000 mm)를 확인해 주세요.')
  const { id, version, kind, name, brand, url, material, color, w, d, h, image, sources: s } = a
  return {
    id,
    version,
    kind,
    name,
    brand,
    url,
    material,
    color,
    w,
    d,
    h,
    image,
    sources: { w: s.w, d: s.d, h: s.h },
  }
}
export function instantiate(input: Asset) {
  const { id, version, sources, ...props } = validateAsset(input)
  return { ...create(props.kind), ...props, product: { id, version, sources } }
}
// Only accept a complete, ordered triplet. Never promote copied text to verified sizes.
export function readListing(text: string, base: Asset) {
  const url = text.match(/https?:\/\/\S+/i)?.[0]
  const body = text
    .replace(url || '', '')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .trim()
  const match = body.match(
    /(?<![\d.])(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?(?![a-z\d.])/i,
  )
  const factor = ({ cm: 10, m: 1000 } as Record<string, number>)[match?.[4]?.toLowerCase() || 'mm'] || 1
  const title = body
    .replace(match?.[0] || '', ' ')
    .trim()
    .split('\n')[0]
  const template = [...catalog].sort((a, b) => b[1].length - a[1].length).find(([, n]) => title.includes(n))
  const kind =
    template?.[0] ?? (/소파|쇼파/.test(title) ? 'sofa' : /냉장고/.test(title) ? 'fridge' : base.kind)
  const next = { ...base, kind, name: title || base.name, url: url || base.url, sources: { ...base.sources } }
  if (match)
    for (const [i, k] of axes.entries()) {
      if (base.sources[k] === '실측' || base.sources[k] === '공식 규격') continue
      next[k] = Number(match[i + 1]) * factor
      next.sources[k] = '미확인'
    }
  return validateAsset(next)
}
