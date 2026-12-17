import type { Result } from './analysis.ts'
import type { Asset } from './assets.ts'

type Entry = { url: string; itemId: string; vendorItemId: string; data: Result; reference: string }
// Offline evidence, not live seller specifications. Keep option IDs separate from tracking parameters.
const references: Entry[] = [
  {
    url: 'https://www.coupang.com/vp/products/8837525213',
    itemId: '25754369484',
    vendorItemId: '92742613767',
    data: {
      name: '코멧 사무용 컴퓨터 책상 1200, 화이트',
      brand: '코멧',
      kind: 'frameDesk',
      color: '#f3f3ef',
      material: 'MDF · 철제 프레임',
      w: 1200,
      d: 600,
      h: 740,
    },
    reference: 'https://choicemon.com/computer-desk-recommend/',
  },
]

export function productUrl(raw: string) {
  const u = new URL(raw.trim())
  if (u.protocol !== 'https:' || u.username || u.password || u.port)
    throw Error('공개 HTTPS 상품 주소를 입력하세요.')
  if (['www.coupang.com', 'coupang.com', 'm.coupang.com'].includes(u.hostname)) {
    const match = u.pathname.match(/^\/(?:vp|vm)\/products\/(\d+)\/?$/)
    if (match) {
      const clean = new URL('https://www.coupang.com/vp/products/' + match[1])
      for (const key of ['itemId', 'vendorItemId']) {
        const values = u.searchParams.getAll(key)
        if (values.length > 1 || (values.length && !/^\d+$/.test(values[0])))
          throw Error('상품 옵션 번호를 확인하세요.')
        if (values.length) clean.searchParams.set(key, values[0])
      }
      return clean.href
    }
  }
  u.hash = ''
  return u.href
}
export function referenceFor(raw: string) {
  const u = new URL(productUrl(raw))
  return references.find(
    (v) =>
      v.url === u.origin + u.pathname &&
      ['itemId', 'vendorItemId'].every(
        (k) => !u.searchParams.has(k) || u.searchParams.get(k) === v[k as 'itemId' | 'vendorItemId'],
      ),
  )
}

export async function resolveLink(
  raw: string,
  assets: Asset[],
  read: (url: string) => Promise<Result>,
  copied = '',
) {
  const url = productUrl(raw)
  const existing = assets.find((v) => {
    try {
      return productUrl(v.url) === url
    } catch {
      return false
    }
  })
  const known = referenceFor(url)
  if (copied.trim()) {
    const body = copied.trim()
    return {
      url,
      data: { name: body.split('\n')[0].slice(0, 180), text: body.split('\n').slice(1).join('\n') },
      origin: '붙여넣은 상품 정보',
    }
  }
  if (existing)
    return { url, data: existing as Result, origin: '내 제품에 저장된 같은 링크의 값입니다.' }
  let data: Result
  try {
    data = await read(url)
    if (
      typeof data.name !== 'string' ||
      !data.name.trim() ||
      /access denied|captcha|robot check|just a moment|접근이 제한|로그인 필요|^쿠팡!?$/i.test(data.name)
    )
      throw Error('판매 페이지를 읽지 못했어요. 주소 아래에 상품명과 규격을 함께 붙여 넣으세요.')
  } catch (err) {
    if (!known) throw err
    return {
      url,
      data: known.data,
      origin: '판매 페이지 조회 실패 · 내장 상품 자료를 사용했어요. 비교 자료의 규격은 미확인 후보예요.',
      reference: known.reference,
    }
  }
  if (
    known &&
    /코멧/.test(data.name) &&
    /책상/.test(data.name) &&
    /1200/.test(data.name) &&
    !/블랙|black|우드/i.test(data.name)
  ) {
    const merged = {
      ...known.data,
      // Seller dimensions in tables/descriptions take priority over cached defaults.
      ...(/\d\s*(?:[×x*]|mm|cm)/i.test([data.name, data.text, data.description].join(' '))
        ? { w: undefined, d: undefined, h: undefined }
        : {}),
      ...Object.fromEntries(Object.entries(data).filter(([, v]) => v != null && v !== '')),
    }
    return {
      url,
      data: merged,
      origin: '판매 페이지와 내장 상품 자료를 결합했어요. 규격과 옵션을 확인하세요.',
      reference: known.reference,
    }
  }
  return { url, data, origin: '판매 페이지 공개 정보 · 규격을 확인하세요.' }
}
