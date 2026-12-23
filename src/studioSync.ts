import { createClient } from '@supabase/supabase-js'
import { initial, parse, type Project } from './project.ts'
import type { MapPlan } from './map-data.ts'
import type { StationId, TourCamera } from './tour-data.ts'

export const PUBLIC_VR_BUCKET = 'home-studio-public'
export const DEFAULT_SHOWCASE_SLUG = 'default'
export const SHOWCASE_HASH_KEY = 'studio-showcase-hash'

// Publishable browser key only. The authenticated user's RLS policies protect all rows.
export const cloud = createClient(
  'https://rvaowhriekibxtcpyalu.supabase.co',
  'sb_publishable_jp2Hg3tSAE4AO8KmYmtIaw_GnOZBY7G',
  {
    db: { schema: 'home_studio' },
    auth: { storageKey: 'home-studio-auth-v1', detectSessionInUrl: false },
  },
)
export function canonical(p: Project) {
  return JSON.stringify(p, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  )
}
export function structuralSignature(p: Project) {
  return JSON.stringify(p, (k, v) => {
    if (k === 'id') return undefined
    if (v && typeof v === 'object' && !Array.isArray(v))
      return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    return v
  })
}
let defaultSignature: string | undefined
export function isUntouchedInitial(p: Project) {
  if (!defaultSignature) defaultSignature = structuralSignature(initial())
  return structuralSignature(p) === defaultSignature
}
export function shouldUsePublicShowcase() {
  if (typeof window === 'undefined') return false
  try {
    const param = new URLSearchParams(window.location.search).get('showcase')
    if (param === '1') return true
    if (param === '0') return false
  } catch {}
  if (typeof navigator !== 'undefined' && navigator.webdriver) return false
  return true
}
export async function fingerprint(p: Project) {
  const bytes = new TextEncoder().encode(canonical(p))
  const sum = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(sum), (v) => v.toString(16).padStart(2, '0')).join('')
}
export type Base = { revision: number; hash: string }
export function decide(base: Base | undefined, hash: string, remote: number) {
  if (!base) return 'choose'
  if (base.revision === remote) return base.hash === hash ? 'clean' : 'push'
  if (base.hash === hash && remote > base.revision) return 'pull'
  return 'choose'
}
export async function push(user: string, project: Project, revision: number) {
  const table = cloud.from('projects')
  const op =
    revision === 0
      ? table.insert({ user_id: user, document: project })
      : table.update({ document: project }).eq('user_id', user).eq('revision', revision)
  const { data, error } = await op.select('revision').maybeSingle()
  if (error && error.code !== '23505') throw error
  return data?.revision as number | undefined
}
const INLINE_GLB_THRESHOLD = 256_000
export async function offloadLargeModels(userId: string, project: Project): Promise<Project> {
  const hasLarge = project.layouts.some((l) =>
    l.items.some((f) => f.model?.startsWith('data:application/octet-stream;base64,') && f.model.length > INLINE_GLB_THRESHOLD),
  )
  if (!hasLarge) return project
  let changed = false
  const cache = new Map<string, string>()
  const layouts = await Promise.all(
    project.layouts.map(async (l) => {
      let layoutChanged = false
      const items = await Promise.all(
        l.items.map(async (f) => {
          if (!f.model?.startsWith('data:application/octet-stream;base64,') || f.model.length <= INLINE_GLB_THRESHOLD) {
            return f
          }
          const cached = cache.get(f.model)
          if (cached) {
            layoutChanged = true
            changed = true
            return { ...f, model: cached }
          }
          try {
            const bin = atob(f.model.split(',')[1] ?? '')
            const bytes = new Uint8Array(bin.length)
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
            const digestBuf = await crypto.subtle.digest('SHA-256', bytes)
            const sha = Array.from(new Uint8Array(digestBuf), (v) => v.toString(16).padStart(2, '0')).join('')
            const objectPath = `${userId}/models/${sha}.glb`
            const { error } = await cloud.storage.from(PUBLIC_VR_BUCKET).upload(objectPath, new Blob([bytes], { type: 'model/gltf-binary' }), {
              upsert: true,
              contentType: 'model/gltf-binary',
              cacheControl: '31536000',
            })
            if (error) return f
            const url = cloud.storage.from(PUBLIC_VR_BUCKET).getPublicUrl(objectPath).data.publicUrl
            cache.set(f.model, url)
            layoutChanged = true
            changed = true
            return { ...f, model: url }
          } catch {
            return f
          }
        }),
      )
      return layoutChanged ? { ...l, items } : l
    }),
  )
  return changed ? { ...project, layouts } : project
}
export async function fetchProject(user: string, revision: number, history = false) {
  const { data, error } = await cloud
    .from(history ? 'project_history' : 'projects')
    .select('document')
    .eq('user_id', user)
    .eq('revision', revision)
    .single()
  if (error) throw error
  return parse(JSON.stringify(data.document))
}
// Factory layouts receive fresh UUIDs on each device. Ignore only those generated identifiers.
export function isStarter(p: Project) {
  function shape(v: Project) {
    return canonical({
      ...v,
      layouts: v.layouts.map((l) => ({ ...l, id: '', items: l.items.map((f) => ({ ...f, id: '' })) })),
    })
  }
  return shape(p) === shape(initial())
}
export type PublicShowcaseResult = {
  project: Project
  revision: number
  hash: string
  updatedAt: string
}
function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(() => reject(new Error('timeout')), ms)
    Promise.resolve(promise).then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}
export async function fetchPublicShowcase(
  slug = DEFAULT_SHOWCASE_SLUG,
  timeoutMs = 4000,
): Promise<PublicShowcaseResult | null> {
  try {
    const { data, error } = await withTimeout(
      cloud
        .from('public_showcase')
        .select('document, revision, updated_at')
        .eq('slug', slug)
        .eq('enabled', true)
        .maybeSingle(),
      timeoutMs,
    )
    if (error || !data?.document) return null
    const project = parse(JSON.stringify(data.document))
    const hash = await fingerprint(project)
    return {
      project,
      revision: Number(data.revision) || 1,
      hash,
      updatedAt: String(data.updated_at ?? ''),
    }
  } catch {
    return null
  }
}
export type PublicPanoramaCapture = {
  revision: string
  camera: TourCamera
  plan: MapPlan
}
export type PublicPanoramaEntry = {
  id: StationId
  url: string
  width: number
  bytes: number
  capture: PublicPanoramaCapture
  updatedAt: string
}
export async function fetchPublicPanoramas(
  slug = DEFAULT_SHOWCASE_SLUG,
  timeoutMs = 4500,
): Promise<PublicPanoramaEntry[]> {
  try {
    const { data, error } = await withTimeout(
      cloud
        .from('public_panoramas')
        .select('station_id, object_path, width, bytes, capture, updated_at')
        .eq('slug', slug),
      timeoutMs,
    )
    if (error || !Array.isArray(data)) return []
    return data
      .filter((row) => row?.station_id && row?.object_path && row?.capture?.camera)
      .map((row) => {
        const pub = cloud.storage.from(PUBLIC_VR_BUCKET).getPublicUrl(String(row.object_path))
        const sep = pub.data.publicUrl.includes('?') ? '&' : '?'
        const v = row.updated_at ? `${sep}v=${encodeURIComponent(String(row.updated_at))}` : ''
        return {
          id: row.station_id as StationId,
          url: pub.data.publicUrl + v,
          width: Number(row.width) || 4096,
          bytes: Number(row.bytes) || 0,
          capture: row.capture as PublicPanoramaCapture,
          updatedAt: String(row.updated_at ?? ''),
        }
      })
  } catch {
    return []
  }
}
export type ShowcaseOwnerStatus = {
  isOwner: boolean
  enabled: boolean
  revision: number
  panoCount: number
}
export async function fetchShowcaseOwnerStatus(
  userId: string,
  slug = DEFAULT_SHOWCASE_SLUG,
): Promise<ShowcaseOwnerStatus> {
  try {
    const [{ data: showcase }, { count }] = await Promise.all([
      cloud
        .from('public_showcase')
        .select('owner_id, enabled, revision')
        .eq('slug', slug)
        .maybeSingle(),
      cloud
        .from('public_panoramas')
        .select('station_id', { count: 'exact', head: true })
        .eq('slug', slug),
    ])
    const isOwner = !!showcase && showcase.owner_id === userId
    return {
      isOwner,
      enabled: !!showcase?.enabled,
      revision: Number(showcase?.revision) || 0,
      panoCount: count ?? 0,
    }
  } catch {
    return { isOwner: false, enabled: false, revision: 0, panoCount: 0 }
  }
}
export async function setShowcaseEnabled(
  userId: string,
  enabled: boolean,
  project: Project,
  slug = DEFAULT_SHOWCASE_SLUG,
) {
  const { data, error } = await cloud
    .from('public_showcase')
    .update({ enabled, document: project, updated_at: new Date().toISOString() })
    .eq('slug', slug)
    .eq('owner_id', userId)
    .select('enabled, revision')
    .single()
  if (error) throw error
  return { enabled: Boolean(data.enabled), revision: Number(data.revision) || 1 }
}
function dataUrlToJpegBlob(dataUrl: string): Blob {
  const [header, body] = dataUrl.split(',')
  const mime = header.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg'
  const bin = atob(body)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
async function normalizePanoramaForUpload(
  dataUrl: string,
  maxWidth = 4096,
): Promise<{ blob: Blob; width: number }> {
  const raw = dataUrlToJpegBlob(dataUrl)
  const url = URL.createObjectURL(raw)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (img.naturalWidth <= maxWidth && raw.type === 'image/jpeg') {
      return { blob: raw, width: img.naturalWidth }
    }
    const targetW = Math.min(maxWidth, img.naturalWidth)
    const targetH = Math.max(1, Math.round((img.naturalHeight * targetW) / img.naturalWidth))
    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, targetW, targetH)
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('이미지 압축에 실패했어요.'))),
        'image/jpeg',
        0.9,
      ),
    )
    return { blob, width: targetW }
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function uploadLocalPanoramasToPublic(
  userId: string,
  onProgress?: (done: number, total: number, stationId: string) => void,
  slug = DEFAULT_SHOWCASE_SLUG,
): Promise<{ uploaded: number; total: number; failed: string[] }> {
  const res = await fetch('/api/render-tour/artifacts')
  if (!res.ok) throw new Error('로컬 실사 VR 파일 목록을 불러올 수 없어요.')
  const payload = (await res.json()) as {
    ok?: boolean
    results?: { id: string; width: number; dataUrl: string; capture?: PublicPanoramaCapture }[]
  }
  const items = (payload.results ?? []).filter((r) => r.id && r.dataUrl && r.capture?.camera)
  if (!items.length) throw new Error('업로드할 로컬 4K 실사 VR 파일이 없어요.')
  let done = 0
  let uploaded = 0
  const failed: string[] = []
  const concurrency = 3
  let cursor = 0
  const worker = async () => {
    while (cursor < items.length) {
      const item = items[cursor++]
      onProgress?.(done, items.length, item.id)
      try {
        const { blob, width } = await normalizePanoramaForUpload(item.dataUrl, 4096)
        const objectPath = `${userId}/${slug}/${item.id}.jpg`
        const { error: upErr } = await cloud.storage
          .from(PUBLIC_VR_BUCKET)
          .upload(objectPath, blob, {
            upsert: true,
            contentType: 'image/jpeg',
            cacheControl: '31536000',
          })
        if (upErr) throw upErr
        const { error: dbErr } = await cloud.from('public_panoramas').upsert(
          {
            slug,
            station_id: item.id,
            owner_id: userId,
            object_path: objectPath,
            width,
            bytes: blob.size,
            capture: item.capture,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'slug,station_id' },
        )
        if (dbErr) throw dbErr
        uploaded++
      } catch {
        failed.push(item.id)
      } finally {
        done++
        onProgress?.(done, items.length, item.id)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()))
  return { uploaded, total: items.length, failed }
}
