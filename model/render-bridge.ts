import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'
import { catalog, parse } from '../src/project.ts'
import { revision, zones as allZones, stationIds, isStation, stationIdsFor, stationRoom, tourStations, type Zone, type StationId, type TourCamera } from '../src/tour-data.ts'

import type { MapPlan } from '../src/map-data.ts'

const execFileAsync = promisify(execFile)

function findBlender(): string | null {
  const candidates = [
    process.env.BLENDER_PATH,
    '/Applications/Blender.app/Contents/MacOS/Blender',
    '/usr/local/bin/blender',
    '/usr/bin/blender',
    '/opt/homebrew/bin/blender',
  ].filter(Boolean) as string[]
  for (const c of candidates) if (existsSync(c)) return c
  return null
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = []
    let bytes = 0
    req.on('data', (c: Buffer) => {
      bytes += c.length
      if (bytes > 16 * 1024 * 1024) {
        reject(new Error('요청 크기가 너무 큽니다.'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>)
      } catch {
        reject(new Error('올바르지 않은 JSON 요청입니다.'))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

async function pngToJpegBase64(pngPath: string, jpgPath: string, q = 93): Promise<string> {
  if (existsSync(jpgPath) && existsSync(pngPath) && statSync(jpgPath).mtimeMs >= statSync(pngPath).mtimeMs) {
    return 'data:image/jpeg;base64,' + readFileSync(jpgPath).toString('base64')
  }
  if (process.platform === 'darwin' && existsSync('/usr/bin/sips')) {
    await execFileAsync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), pngPath, '--out', jpgPath])
    return 'data:image/jpeg;base64,' + readFileSync(jpgPath).toString('base64')
  }
  await execFileAsync('python3', [
    '-c',
    `from PIL import Image; Image.open(${JSON.stringify(pngPath)}).convert('RGB').save(${JSON.stringify(jpgPath)}, quality=${q})`,
  ])
  return 'data:image/jpeg;base64,' + readFileSync(jpgPath).toString('base64')
}
function runBlender(blenderPath: string, envVars: Record<string, string>) {
  return new Promise<void>((resolveRender, rejectRender) => {
    const child = spawn(
      blenderPath,
      ['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'model/tour.py'],
      { env: { ...process.env, ...envVars } },
    )
    child.stdout?.resume()
    let stderr = ''
    child.stderr?.on('data', (d) => {
      stderr += String(d)
    })
    child.on('error', rejectRender)
    child.on('exit', (code) => {
      if (code === 0) resolveRender()
      else rejectRender(new Error(`Blender 렌더 실패 (${code}): ${stderr.slice(-240)}`))
    })
  })
}
type RenderCapture={revision:string;camera:TourCamera;plan:MapPlan;file:string;sha256:string}
function verifiedCapture(dir:string,id:StationId) {
  try {
    const capture=JSON.parse(readFileSync(resolve(dir,id+'-capture.json'),'utf8')) as RenderCapture
    if(![id+'.png',id+'-window.png'].includes(capture.file)||capture.camera.id!==id||!capture.revision||!Number.isFinite(capture.camera.x)||!Number.isFinite(capture.camera.y)||!Number.isFinite(capture.camera.height)||!Number.isFinite(capture.camera.yaw)||!Array.isArray(capture.plan.rooms)||!Array.isArray(capture.plan.parts)||!Number.isFinite(capture.plan.w)||!Number.isFinite(capture.plan.d))return undefined
    const path=resolve(dir,capture.file)
    if(createHash('sha256').update(readFileSync(path)).digest('hex')!==capture.sha256)return undefined
    return {capture,path}
  }catch{return undefined}
}
const WINDOW_ROOMS = new Set<Zone>(['living', 'kitchen', 'master', 'west', 'east'])

export function tourRenderBridge(): Plugin {
  let analyzing = false
  let busy = false
  let progress = { done: 0, total: 0, currentZone: '' }

  const attach = (middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) => {
    middlewares.use(async (req, res, next) => {
      const url = (req.url ?? '').split('?')[0]
      if (url === '/api/analyze' && req.method === 'POST') {
        if (
          !req.headers['content-type']?.startsWith('application/json') ||
          !['http://' + req.headers.host, 'https://' + req.headers.host].includes(req.headers.origin ?? '')
        )
          return sendJson(res, 403, { error: '로컬 편집기에서만 이용할 수 있어요.' })
        if (analyzing) return sendJson(res, 409, { error: '다른 분석이 끝난 뒤 다시 시도하세요.' })
        analyzing = true
        let error = 'Python, Pillow, Tesseract 설치와 이미지 형식을 확인하세요.'
        try {
          const { mode, url: link, image } = await readJsonBody(req)
          if (mode === 'link') {
            error = '공개 HTTPS 제품 정보를 읽지 못했어요. 상세 정보나 사진을 붙여넣으세요.'
            if (typeof link !== 'string' || link.length > 4096) throw Error()
          } else if (mode === 'vision') {
            error = '로컬 Ollama와 STUDIO_VISION_MODEL 설정을 확인하세요.'
            if (!process.env.STUDIO_VISION_MODEL) throw Error()
          } else if (mode !== 'plan' && mode !== 'ocr') throw Error()
          const output = await new Promise<string>((resolve, reject) => {
            const child = execFile(
              process.env.STUDIO_PYTHON || 'python3',
              ['tools/analyze.py'],
              { timeout: mode === 'vision' ? 90000 : 45000 },
              (e, out) => (e ? reject(e) : resolve(out)),
            )
            child.stdin?.on('error', reject)
            child.stdin?.end(JSON.stringify({ mode, url: link, image, kinds: catalog.map(([k]) => k) }))
          })
          const result = JSON.parse(output)
          if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error()
          sendJson(res, 200, result)
        } catch {
          sendJson(res, 400, { error })
        } finally {
          analyzing = false
        }
        return
      }
      if (url === '/api/plan-preview' && req.method === 'POST') {
        if (
          !req.headers['content-type']?.startsWith('application/json') ||
          !['http://' + req.headers.host, 'https://' + req.headers.host].includes(req.headers.origin ?? '')
        ) {
          return sendJson(res, 403, { error: '로컬 편집기에서 실행하세요.' })
        }
        const blender = findBlender()
        if (!blender || busy)
          return sendJson(res, 409, {
            error: busy ? '렌더링이 진행 중이에요.' : 'Blender 설치를 확인해 주세요.',
          })
        busy = true
        let dir = ''
        try {
          const { drawing, station } = await readJsonBody(req)
          if (!Number.isInteger(station) || Number(station) < 0 || Number(station) > 599) throw Error()
          dir = mkdtempSync(resolve(tmpdir(), 'home-preview-'))
          const input = resolve(dir, 'plan.json')
          writeFileSync(input, JSON.stringify(drawing))
          await execFileAsync(process.execPath, ['tools/plan.ts', input, '--vr'], {
            env: {
              ...process.env,
              PLAN_TEMP: dir,
              PLAN_STATION: String(station),
              BLENDER_PATH: blender,
              WIDTH: '2048',
              SAMPLES: '16',
              EYE_MM: '1600',
            },
            maxBuffer: 8 * 1024 * 1024,
          })
          const data = readFileSync(resolve(dir, 'floor-' + station + '-1600-2048.jpg'))
          sendJson(res, 200, { photo: 'data:image/jpeg;base64,' + data.toString('base64') })
        } catch {
          sendJson(res, 400, { error: '촬영에 실패했어요. 바닥과 카메라 위치, Blender 설정을 확인하세요.' })
        } finally {
          busy = false
          if (dir) rmSync(dir, { recursive: true, force: true })
        }
        return
      }
      if (url === '/api/render-tour/status' && req.method === 'GET') {
        const blenderPath = findBlender()
        sendJson(res, 200, { available: !!blenderPath, busy, ...progress })
        return
      }
      if (url === '/api/render-tour/artifacts' && req.method === 'GET') {
        try {
          const tourDir=resolve('artifacts/tour')
          const results:{id:StationId;width:number;dataUrl:string;capture:RenderCapture}[]=[]
          // Legacy images stay on disk; without per-image metadata they cannot safely be auto-linked.
          const pins=existsSync(tourDir)?readdirSync(tourDir)
            .filter(file=>file.includes('-pin-')&&file.endsWith('-capture.json'))
            .map(file=>file.slice(0,-'-capture.json'.length)).filter(isStation):[]
          for(const id of [...stationIds,...pins]){
            const verified=verifiedCapture(tourDir,id)
            if(!verified)continue
            try {
              const jpg=resolve(tourDir,id+'-map-verified.jpg')
              const dataUrl=await pngToJpegBase64(verified.path,jpg,93)
              results.push({id,width:0,dataUrl,capture:verified.capture})
            }catch{/* Keep other validated rooms available. */}
          }
          sendJson(res,200,{ok:results.length>0,results})
        }catch{sendJson(res,200,{ok:false,results:[]})}
        return
      }
      if (url === '/api/render-tour' && req.method === 'POST') {
        const blenderPath = findBlender()
        if (!blenderPath) {
          sendJson(res, 503, { ok: false, error: '이 PC에서 Blender를 찾을 수 없어요.' })
          return
        }
        if (busy) {
          sendJson(res, 409, { ok: false, error: '이미 Blender 렌더링이 진행 중이에요.' })
          return
        }
        busy = true
        let scratch: string | undefined
        try {
          const payload = await readJsonBody(req)
          const project = parse(JSON.stringify(payload.project))
          const validSet = new Set<string>(stationIdsFor(project))
          if(payload.zones!==undefined&&(!Array.isArray(payload.zones)||!payload.zones.length||payload.zones.some(z=>!validSet.has(z))))throw Error('촬영 지점을 확인하세요.')
          const requestedZones = Array.isArray(payload.zones)
            ? payload.zones.filter((z): z is StationId => typeof z === 'string' && validSet.has(z))
            : [...allZones]
          const targetZones:StationId[] = requestedZones.length ? [...new Set(requestedZones)] : [...allZones]
          const height = Math.max(400, Math.min(project.config.height - 60, Number(payload.height) || 1600))
          const quality = payload.quality === '2k' ? '2k' : payload.quality === '8k' ? '8k' : '4k'
          if (quality === '8k' && targetZones.length !== 1)
            throw new Error('8K 최종 렌더는 한 번에 한 공간씩 진행해 주세요.')
          const available=new Set(tourStations(project,height).map(c=>c.id))
          if(targetZones.some(z=>!available.has(z)))throw Error('일부 촬영 지점을 안전하게 배치할 수 없어요.')
          const width = quality === '8k' ? 8192 : quality === '4k' ? 4096 : 2048
          const samples = quality === '8k' ? 256 : quality === '4k' ? 128 : 32

          // Background previews must never delete the manually produced station files.
          if(payload.decorPreview===true) scratch=mkdtempSync(resolve(tmpdir(),'home-decor-'))
          const tourDir = scratch ?? resolve('artifacts/tour')
          mkdirSync(tourDir, { recursive: true })
          const reqPath = resolve(tourDir, 'live-request.json')
          writeFileSync(reqPath, JSON.stringify(project))

          for (const z of targetZones) {
            for (const suffix of ['.png', '.jpg', '-window.png', '-tour.jpg', '-capture.json', '-map-verified.jpg']) {
              const p = resolve(tourDir, `${z}${suffix}`)
              if (existsSync(p)) rmSync(p, { force: true })
            }
          }

          progress = { done: 0, total: targetZones.length, currentZone: targetZones[0] }
          await execFileAsync(process.execPath, ['--experimental-strip-types', 'model/tour.ts', reqPath, String(height), targetZones.join(',')], {env:{...process.env,STUDIO_TOUR_OUTPUT:tourDir}})

          const poll = setInterval(() => {
            const doneCount = targetZones.filter((z) => existsSync(resolve(tourDir, `${z}.png`))).length
            const nextZone = targetZones.find((z) => !existsSync(resolve(tourDir, `${z}.png`))) ?? targetZones.at(-1) ?? ''
            progress = { done: doneCount, total: targetZones.length, currentZone: nextZone }
          }, 500)

          try {
            await runBlender(blenderPath, {
              STUDIO_TOUR_OUTPUT: tourDir,
              WIDTH: String(width),
              SAMPLES: String(samples),
              DENOISE: '1',
              ROOMS: targetZones.join(','),
            })
          } finally {
            clearInterval(poll)
          }

          const results: { id: StationId; width: number; dataUrl: string; capture:RenderCapture }[] = []
          for (const z of targetZones) {
            const pngPath = resolve(tourDir, `${z}.png`)
            const tourJpg = resolve(tourDir, `${z}-tour.jpg`)
            if (!existsSync(pngPath)) continue
            let dataUrl = await pngToJpegBase64(pngPath, tourJpg, 93)
            if (process.env.FORCE_OUTLOOK === '1' && WINDOW_ROOMS.has(stationRoom(z))) {
              progress = { done: results.length, total: targetZones.length, currentZone: z }
              await runBlender(blenderPath, {
                STUDIO_TOUR_OUTPUT: tourDir,
                WIDTH: String(width),
                ROOM: z,
                OUTLOOK: '1',
              })
              const winPng = resolve(tourDir, `${z}-window.png`)
              if (existsSync(winPng)) dataUrl = await pngToJpegBase64(winPng, tourJpg, 93)
            }
            const verified=verifiedCapture(tourDir,z)
            if(!verified||verified.capture.revision!==revision(project))throw new Error('촬영 위치 정보가 일치하지 않아요.')
            results.push({ id: z, width, dataUrl, capture:verified.capture })
          }
          if (results.length !== targetZones.length) throw new Error('일부 공간의 렌더 결과가 누락됐어요.')
          const audit = JSON.parse(readFileSync(resolve(tourDir, 'asset-audit.json'), 'utf8'))
          const count = project.layouts[project.active].items.length
          if (audit.revision !== revision(project) || audit.expected !== count || audit.rendered !== count)
            throw new Error('현재 시안과 렌더링 가구 데이터가 일치하지 않아요.')
          sendJson(res, 200, { ok: true, results, audit })
        } catch (err) {
          sendJson(res, 500, { ok: false, error: (err as Error).message || '렌더링 중 오류가 발생했어요.' })
        } finally {
          busy = false
          if(scratch)rmSync(scratch,{recursive:true,force:true})
          progress = { done: 0, total: 0, currentZone: '' }
        }
        return
      }
      next()
    })
  }

  return {
    name: 'tour-render-bridge',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}
