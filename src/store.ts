import { get, set, type UseStore } from 'idb-keyval'
import { build } from './architecture.ts'
import { inspect } from './checks.ts'
import { create, hasLampLight, initial, isFridge, parse, reflectItem, type Kind, type Project } from './project.ts'
import {
  SHOWCASE_HASH_KEY,
  fetchPublicShowcase,
  fingerprint,
  isUntouchedInitial,
  shouldUsePublicShowcase,
} from './studioSync.ts'

const key = 'home-studio:1'
let connection: Promise<IDBDatabase> | undefined
const database: UseStore = async (mode, callback) => {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('home-studio', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('projects')
      req.onerror = () => {
        connection = undefined
        reject(req.error)
      }
      req.onsuccess = () => {
        const db = req.result
        db.onclose = () => {
          connection = undefined
        }
        db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        resolve(db)
      }
    })
  const db = await connection
  const tx = db.transaction('projects', mode, {
    durability: mode === 'readwrite' ? 'strict' : 'default',
  })
  return callback(tx.objectStore('projects'))
}
// Keep image blobs in separate records so undo history and JSON exports stay small.
export const readTour = <T>(key: string) => get<T>(key, database)
export const saveTour = <T>(key: string, entry: T) => set(key, entry, database)
function upgradeHome(p: Project): Project {
  if (p.planRevision === '56A-4') return p
  return {
    ...p,
    planRevision: '56A-4',
    layouts: p.layouts.map((l) => {
      const h = build(p.config, p.doorWidths, p.mirrored, l.builtIns)
      const items = [...l.items]
      const place = (kind: Kind) => {
        const item = create(kind)
        return p.mirrored ? reflectItem(item, h.w) : item
      }
      if (!items.some((i) => isFridge(i.kind))) {
        const fridge = place('homeFridge')
        if (inspect(fridge, items, h).issues.length === 0) items.push(fridge)
      }
      if (!items.some((i) => i.kind === 'homeRecycleBin')) {
        const bin = place('homeRecycleBin')
        if (inspect(bin, items, h).issues.length === 0) items.push(bin)
      }
      if (!items.some((i) => ['washer', 'dryer', 'homeWasherTower'].includes(i.kind))) {
        const tower = place('homeWasherTower')
        if (inspect(tower, items, h).issues.length === 0) items.push(tower)
      }
      if (!items.some((i) => i.kind === 'homeUmbrellaStand')) {
        const stand = place('homeUmbrellaStand')
        if (inspect(stand, items, h).issues.length === 0) items.push(stand)
      }
      if (!items.some((i) => hasLampLight(i.kind))) {
        const lamp = place('homeFloorLamp')
        if (inspect(lamp, items, h).issues.length === 0) items.push(lamp)
      }
      return items.length === l.items.length ? l : { ...l, items }
    }),
  }
}
export async function load() {
  try {
    const data = await get<string>(key, database)
    const localProject = data ? upgradeHome(parse(data)) : undefined
    const hasAccount = typeof localStorage !== 'undefined' && !!localStorage.getItem('studio-sync-owner')
    if (shouldUsePublicShowcase() && !hasAccount) {
      let followShowcase = !localProject
      if (localProject) {
        if (isUntouchedInitial(localProject)) {
          followShowcase = true
        } else {
          const lastShowcaseHash = localStorage.getItem(SHOWCASE_HASH_KEY)
          if (lastShowcaseHash && (await fingerprint(localProject)) === lastShowcaseHash) {
            followShowcase = true
          }
        }
      }
      if (followShowcase) {
        const showcase = await fetchPublicShowcase()
        if (showcase) {
          try {
            localStorage.setItem(SHOWCASE_HASH_KEY, showcase.hash)
          } catch {}
          return showcase.project
        }
      }
    }
    return localProject ?? initial()
  } catch {
    throw Error('이 브라우저에서 기존 저장본을 열 수 없어요. JSON 백업을 사용해 주세요.')
  }
}
let queue = Promise.resolve()
export function persist(p: Project) {
  const write = queue.then(() => set(key, JSON.stringify(p), database))
  queue = write.catch(() => {})
  return write
}
export const decorKey = (layout: string, z: string) => 'studio-decor-v1:' + layout + ':' + z
