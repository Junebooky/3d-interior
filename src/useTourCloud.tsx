import { useState, useMemo, useEffect, useRef } from 'react'
import {
  MiB,
  overview,
  publish,
  sameShot,
  downloadOriginal,
  removeOriginal,
  type CloudRow,
} from './cloudTour.ts'
import { revision, tourShot, stationName, isStation, type StationId } from './tour-data.ts'
import type { Project } from './project.ts'
import type { Capture } from './PhotoTour.tsx'

type Decode = (blob: Blob, width: number, p: Project, c: Capture['camera']) => Promise<Capture>
export function useTourCloud(
  owner: string | undefined,
  p: Project,
  id: StationId,
  rev: string,
  approved: Capture | undefined,
  decode: Decode,
  review: (c: Capture) => void,
) {
  const [storage, set] = useState<{ owner: string; used: number; rows: CloudRow[] }>()
  const [message, info] = useState(''),
    [working, busy] = useState(false)
  const [auto, enable] = useState(() => localStorage.getItem('studio-vr-upload:' + owner) !== 'off')
  function toggle(value: boolean) {
    enable(value)
    if (owner) localStorage.setItem('studio-vr-upload:' + owner, value ? 'on' : 'off')
  }
  const [loaded, show] = useState<{ row: CloudRow; image: Capture }>()
  const [reload, refresh] = useState(0)
  const [confirm, ask] = useState<CloudRow>()
  const layout = p.layouts[p.active].id
  const ref = useRef({ owner, id, rev })
  ref.current = { owner, id, rev }
  const live = () => ref.current.owner === owner && ref.current.id === id && ref.current.rev === rev
  const list = useMemo(
    () =>
      storage?.owner === owner && storage
        ? storage.rows.filter((r) => r.layout_id === layout && isStation(r.station_id))
        : [],
    [storage, owner, layout],
  )
  const matching = useMemo(() => list.filter((r) => sameShot(r, p, rev)), [p, rev, list])
  const comparisons = useMemo(() => {
    if (!owner || storage?.owner !== owner) return []
    return p.layouts.flatMap((variant, active) => {
      if (active === p.active) return []
      const other = { ...p, active }
      const row = storage.rows.find(
        (r) => r.layout_id === variant.id && r.station_id === id && sameShot(r, other, revision(other)),
      )
      if (!row) return []
      return [
        {
          key: row.layout_id,
          name: variant.name,
          load: async () => {
            let result: Capture | undefined
            await run(async () => {
              const blob = await downloadOriginal(owner, row)
              const c = await decode(
                blob,
                row.capture.width,
                other,
                tourShot(other, id, row.capture.camera.height),
              )
              if (live()) result = { ...c, source: row.capture.source }
              return ''
            })
            return result
          },
        },
      ]
    })
  }, [storage, owner, p, id, working])
  const newest = matching.find((r) => r.station_id === id)
  const image = newest && loaded?.row === newest ? loaded.image : undefined
  const available = (z: StationId) => matching.some((r) => r.station_id === z)
  useEffect(() => {
    if (!owner) return
    let active = true
    overview(owner)
      .then((data) => {
        if (active) set({ owner, ...data })
      })
      .catch(() => {
        if (active) info('저장소를 확인하지 못했어요.')
      })
    return () => {
      active = false
    }
  }, [owner, reload])
  useEffect(() => {
    ask(undefined)
    info('')
  }, [id, owner, rev])
  async function read(row: CloudRow) {
    const blob = await downloadOriginal(owner!, row)
    const cap = await decode(blob, row.capture.width, p, tourShot(p, id, row.capture.camera.height))
    return { ...cap, source: row.capture.source }
  }
  useEffect(() => {
    if (!newest || approved) return
    let active = true
    read(newest)
      .then((cap) => {
        if (active) show({ row: newest, image: cap })
      })
      .catch(() => {
        if (active) info('클라우드 원본을 열지 못했어요. 기존 화면을 유지합니다.')
      })
    return () => {
      active = false
    }
  }, [newest, approved])
  async function run(task: () => Promise<string>) {
    if (!owner || working) return
    busy(true)
    try {
      const result = await task()
      if (live()) info(result)
    } catch (e) {
      if (live()) info(e instanceof Error ? e.message : '동기화에 실패했어요.')
    } finally {
      busy(false)
    }
  }
  function upload(cap: Capture) {
    return run(async () => {
      await publish(owner!, p, cap)
      refresh((v) => v + 1)
      return '원본 저장 완료'
    })
  }
  const panel = owner ? (
    <section className="tourCloud">
      <div>
        <b>비공개 VR 보관함</b>
        <button disabled={working} onClick={() => refresh((v) => v + 1)}>
          새로고침
        </button>
      </div>
      {storage?.owner === owner && (
        <>
          <progress value={storage.used / MiB} max={200} />
          <small>{(storage.used / MiB).toFixed(1)} / 200 MiB · 원본당 최대 20 MiB</small>
        </>
      )}
      <label>
        <input type="checkbox" checked={auto} onChange={(e) => toggle(e.target.checked)} />
        승인할 때 원본 동기화
      </label>
      {approved?.rev === rev && ['blender', 'imported'].includes(approved.source ?? '') && (
        <button disabled={working} onClick={() => upload(approved)}>
          현재 승인본 올리기
        </button>
      )}
      {list.length > 0 && (
        <details>
          <summary>이 시안의 원본 {list.length}장</summary>
          {list.map((r) => (
            <article key={r.station_id + r.render_revision}>
              <small>
                {stationName(r.station_id)} · {r.capture.width}px · {(r.bytes / MiB).toFixed(1)} MiB
                <br />
                {new Date(r.updated_at).toLocaleString('ko-KR')} ·{' '}
                {matching.includes(r) ? '배치 일치' : '이전 배치'}
              </small>
              <div>
                {matching.includes(r) && r.station_id === id && (
                  <button
                    disabled={working}
                    onClick={() =>
                      run(async () => {
                        const cap = await read(r)
                        if (live()) review(cap)
                        return ''
                      })
                    }
                  >
                    검토
                  </button>
                )}
                {confirm === r ? (
                  <>
                    <button
                      disabled={working}
                      onClick={() =>
                        run(async () => {
                          await removeOriginal(owner, r)
                          ask(undefined)
                          refresh((v) => v + 1)
                          return '클라우드에서만 삭제했어요.'
                        })
                      }
                    >
                      클라우드 삭제 확정
                    </button>
                    <button onClick={() => ask(undefined)}>취소</button>
                  </>
                ) : (
                  <button disabled={working} onClick={() => ask(r)}>
                    삭제
                  </button>
                )}
              </div>
            </article>
          ))}
        </details>
      )}
      <small role="status">{working ? '원본 처리 중…' : message}</small>
    </section>
  ) : null
  return { comparisons, panel, image, available, auto: owner && auto, toggle, upload, working, message }
}
