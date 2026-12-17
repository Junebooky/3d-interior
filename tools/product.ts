import { Box3, Vector3, Group } from 'three'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { assetKey, instantiate, validateAsset } from '../src/assets.ts'
import { furniture } from '../src/geometry.ts'
import { exportGLB } from './glb.ts'

const product = validateAsset(JSON.parse(readFileSync(process.argv[2], 'utf8')))
const item = instantiate(product)
const dir = resolve('artifacts/products', assetKey(product))
mkdirSync(dir, { recursive: true })
writeFileSync(dir + '/product.json', JSON.stringify(product, null, 2))
for (const renderDetail of [false, true]) {
  const obj = furniture(item, { renderDetail })
  const raw = new Box3().setFromObject(obj, true)
  const size = raw.getSize(new Vector3())
  if (![...size].every((v) => Number.isFinite(v) && v > 0)) throw Error('Invalid bounds')
  const center = raw.getCenter(new Vector3())
  obj.position.set(-center.x, -raw.min.y, -center.z)
  const root = new Group()
  root.add(obj)
  root.scale.set(item.w / 1000 / size.x, item.h / 1000 / size.y, item.d / 1000 / size.z)
  await exportGLB(root, dir + (renderDetail ? '/detail.glb' : '/editor.glb'))
}
execFileSync(
  'blender',
  ['-b', '--factory-startup', '-t', '4', '--python-exit-code', '1', '-P', 'tools/thumbnail.py', '--', dir],
  { stdio: 'inherit' },
)
console.log(dir)
