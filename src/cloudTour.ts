import { cloud } from './studioSync.ts'
import type { Capture } from './PhotoTour.tsx'
import { tourShot, revision, type StationId } from './tour-data.ts'
import type { Project } from './project.ts'

export const MiB = 1024 * 1024,
  budget = 200 * MiB
const bucket = cloud.storage.from('home-studio-private')
export type CloudRow = {
  layout_id: string
  station_id: StationId
  render_revision: string
  object_path: string
  bytes: number
  sha256: string
  updated_at: string
  capture: { rev: string; width: number; source: 'imported' | 'blender'; camera: Capture['camera'] }
}
export function checkSpace(used: number, size: number, reused = false) {
  if (!Number.isSafeInteger(size) || size <= 0 || size > 20 * MiB)
    throw Error('원본 한 장은 최대 20 MiB까지 저장할 수 있어요.')
  if (!Number.isSafeInteger(used) || used < 0 || (!reused && used + size > budget))
    throw Error('200 MiB 한도를 확인하고 이전 원본을 정리하세요.')
}
async function digest(blob: Blob) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
  return Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('')
}
function path(owner: string, sha: string) {
  if (!/^[a-f0-9]{64}$/.test(sha)) throw Error('파일 정보가 올바르지 않아요.')
  return owner + '/panoramas/' + sha
}
export async function overview(owner: string) {
  const [usage, list] = await Promise.all([
    cloud.rpc('storage_bytes'),
    cloud.from('panoramas').select('*').eq('user_id', owner).order('updated_at', { ascending: false }),
  ])
  if (usage.error || list.error || usage.data === null) throw Error('VR 저장소를 열 수 없어요.')
  return { used: Number(usage.data), rows: list.data as CloudRow[] }
}
export function sameShot(row: CloudRow, project: Project, rev: string) {
  if (row.layout_id !== project.layouts[project.active].id || row.capture?.rev !== rev) return false
  try {
    const c = row.capture.camera,
      expected = tourShot(project, row.station_id, c.height)
    return (
      c.id === expected.id &&
      c.x === expected.x &&
      c.y === expected.y &&
      c.height === expected.height &&
      c.yaw === expected.yaw
    )
  } catch {
    return false
  }
}
export async function publish(owner: string, project: Project, cap: Capture) {
  const layout = project.layouts[project.active].id
  if (
    !layout ||
    cap.rev !== revision(project) ||
    (cap.source !== 'blender' && cap.source !== 'imported')
  )
    throw Error('현재 배치와 일치하는 승인 원본만 저장할 수 있어요.')
  const { image, width, source, camera, rev } = cap
  const sha = await digest(image),
    object_path = path(owner, sha)
  const { used, rows } = await overview(owner)
  const row = {
    user_id: owner,
    layout_id: layout,
    station_id: camera.id,
    render_revision: rev + ':' + sha,
    object_path,
    bytes: image.size,
    sha256: sha,
    capture: { rev, width, source, camera },
    updated_at: new Date().toISOString(),
  }
  if (!sameShot(row, project, rev)) throw Error('촬영 위치가 변경됐어요. 다시 촬영하세요.')
  const exists = rows.some((r) => r.object_path === object_path)
  checkSpace(used, image.size, exists)
  if (!exists) {
    const { error } = await bucket.upload(object_path, image, { contentType: image.type, upsert: false })
    if (error && String((error as { statusCode?: string }).statusCode) !== '409')
      throw Error('원본 업로드 실패 · 로컬 승인본은 유지돼요.')
  }
  const { error } = await cloud
    .from('panoramas')
    .upsert(row, { onConflict: 'user_id,layout_id,station_id,render_revision' })
  if (error) throw Error('파일 연결 실패 · 같은 원본으로 다시 저장해 주세요.')
}
export async function downloadOriginal(owner: string, row: CloudRow) {
  if (row.object_path !== path(owner, row.sha256)) throw Error('원본 경로를 확인하세요.')
  const { data, error } = await bucket.download(row.object_path)
  if (error || !data || data.size !== row.bytes || (await digest(data)) !== row.sha256)
    throw Error('VR 원본이 일치하지 않아 표시하지 않았어요.')
  const img = await createImageBitmap(data)
  try {
    if (
      img.width !== row.capture.width ||
      img.width < 1024 ||
      img.width > 8192 ||
      img.width !== img.height * 2
    )
      throw Error('파노라마 크기를 확인하세요.')
  } finally {
    img.close()
  }
  return data
}
export async function removeOriginal(owner: string, row: CloudRow) {
  if (row.object_path !== path(owner, row.sha256)) throw Error('원본 경로를 확인하세요.')
  const { error } = await cloud
    .from('panoramas')
    .delete()
    .match({
      user_id: owner,
      layout_id: row.layout_id,
      station_id: row.station_id,
      render_revision: row.render_revision,
      object_path: row.object_path,
    })
  if (error) throw Error('삭제하지 못했어요.')
  const refs = await cloud
    .from('panoramas')
    .select('object_path')
    .eq('user_id', owner)
    .eq('object_path', row.object_path)
    .limit(1)
  if (refs.error) throw Error('공유 파일 연결을 확인하지 못했어요.')
  if (!refs.data.length) {
    const result = await bucket.remove([row.object_path])
    if (result.error) throw Error('저장소에서 파일을 정리하지 못했어요.')
  }
}
