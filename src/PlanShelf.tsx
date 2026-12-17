import { useState, useEffect } from 'react'
import { createStore, keys, get, set, del } from 'idb-keyval'
import { checkDrawing, type Drawing } from './plan.ts'

let db: ReturnType<typeof createStore> | undefined
const storage = () => (db ??= createStore('studio-plan-library', 'snapshots'))

export function PlanShelf({ drawing, open }: { drawing: Drawing; open: (next: Drawing) => void }) {
  const [names, list] = useState<string[]>([])
  const [name, rename] = useState('')
  const [notice, notify] = useState('')
  async function run(action: () => Promise<string>) {
    try {
      const result = await action()
      list((await keys<string>(storage())).sort((a, b) => a.localeCompare(b, 'ko')))
      notify(result)
    } catch (e) {
      notify(
        e instanceof DOMException
          ? '브라우저 저장 공간을 확인하고 JSON으로 백업하세요.'
          : (e as Error).message,
      )
    }
  }
  useEffect(() => {
    void run(async () => '')
  }, [])
  const key = name.trim()
  return (
    <details className="planShelf">
      <summary>내 도면 · {names.length}개</summary>
      <input
        placeholder="도면 이름"
        aria-label="도면 이름"
        value={name}
        maxLength={80}
        onChange={(e) => rename(e.target.value)}
      />
      <button
        disabled={!key}
        onClick={() =>
          run(async () => {
            if (names.includes(key) && !confirm(key + ' 도면을 덮어쓸까요?')) return ''
            await set(key, checkDrawing(drawing), storage())
            return key + ' 저장됨'
          })
        }
      >
        이 브라우저에 저장
      </button>
      {notice && <p role="status">{notice}</p>}
      {names.map((n) => (
        <div className="line" key={n}>
          <button
            style={{ overflowWrap: 'anywhere' }}
            onClick={() =>
              run(async () => {
                if (
                  (drawing.blocks.length || drawing.image) &&
                  !confirm('작업 중인 도면을 바꿀까요? 저장하지 않은 수정은 사라져요.')
                )
                  return ''
                const p = await get<Drawing>(n, storage())
                if (!p) throw Error('저장본을 찾지 못했어요.')
                open(checkDrawing(p))
                rename(n)
                return n + ' 열림'
              })
            }
          >
            {n}
          </button>
          <button
            aria-label={n + ' 저장본 삭제'}
            onClick={() =>
              run(async () => {
                if (!confirm(n + ' 저장본을 삭제할까요?')) return ''
                await del(n, storage())
                return '저장본 삭제됨'
              })
            }
          >
            삭제
          </button>
        </div>
      ))}
    </details>
  )
}
