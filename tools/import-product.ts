import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolveLink } from '../src/product-links.ts'
import { draft, assetKey } from '../src/assets.ts'
import { suggest } from '../src/analysis.ts'

const [url, description] = process.argv.slice(2)
if (!url) throw Error('npm run asset:import -- https://… [상품설명.txt]')
const info = await resolveLink(
  url,
  [],
  async (link) => {
    try {
      return JSON.parse(
        execFileSync(process.env.STUDIO_PYTHON || 'python3', ['tools/analyze.py'], {
          input: JSON.stringify({ mode: 'link', url: link }),
          encoding: 'utf8',
          timeout: 30000,
          stdio: ['pipe', 'pipe', 'pipe'],
        }),
      )
    } catch {
      throw Error('상품 정보를 읽지 못했어요. 두 번째 인수에 상품 설명 텍스트 파일을 지정하세요.')
    }
  },
  description ? readFileSync(description, 'utf8') : '',
)
const { next, notes } = suggest({ ...draft('custom'), url: info.url }, info.data)
const dir = 'artifacts/products/' + assetKey(next)
mkdirSync(dir, { recursive: true })
writeFileSync(dir + '/product.json', JSON.stringify(next, null, 2))
writeFileSync(
  dir + '/review.json',
  JSON.stringify({ origin: info.origin, reference: info.reference, notes }, null, 2),
)
console.log(dir, info.origin, notes)
execFileSync(process.execPath, ['tools/product.ts', dir + '/product.json'], { stdio: 'inherit' })
