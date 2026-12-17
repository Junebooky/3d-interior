import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { planModel, cameras, checkDrawing } from '../src/plan.ts'
import { exportGLB } from './glb.ts'
const p = checkDrawing(JSON.parse(readFileSync(process.argv[2], 'utf8')))
const model = planModel(p, process.argv.includes('--vr'))
if (!model.children.length) throw Error('도면에 부재가 없어요.')
const dir =
  process.env.PLAN_TEMP ||
  'artifacts/plans/' +
    createHash('sha256')
      .update(JSON.stringify({ ...p, image: undefined }))
      .digest('hex')
      .slice(0, 16)
mkdirSync(dir, { recursive: true })
await exportGLB(model, dir + '/plan.glb')
console.log(dir)
if (process.argv.includes('--vr')) {
  const shots = cameras(p, Number(process.env.EYE_MM ?? 1600)).filter(
    (s) => !process.env.PLAN_STATION || s.id === Number(process.env.PLAN_STATION),
  )
  if (!shots.length) throw Error('촬영할 바닥 구역을 먼저 추가해 주세요.')
  writeFileSync(
    dir + '/capture.json',
    JSON.stringify({
      shots,
      finishes: p.blocks.map((b) => b.product?.material ?? ''),
      height: p.height,
      floors: p.blocks.filter((b) => b.type === '바닥'),
    }),
  )
  execFileSync(
    process.env.BLENDER_PATH || 'blender',
    ['-b', '--factory-startup', '-t', '4', '--python-exit-code', '1', '-P', 'tools/capture.py', '--', dir],
    { stdio: 'inherit' },
  )
}
