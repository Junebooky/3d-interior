import { get, set, type UseStore } from 'idb-keyval'
import { initial, parse, type Project } from './project.ts'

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
export async function load() {
  try {
    const data = await get<string>(key, database)
    return data ? parse(data) : initial()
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
