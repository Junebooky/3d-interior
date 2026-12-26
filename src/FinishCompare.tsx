import { useState, useEffect, useLayoutEffect, type RefObject } from 'react'
import { Columns2, Eye, MoveHorizontal } from 'lucide-react'
import type { View } from './view.ts'

export function FinishCompare({ view }: { view: RefObject<View | null> }) {
  const [split, setSplit] = useState(false)
  const [position, setPosition] = useState(50)
  const [held, hold] = useState(false)
  const ratio = held ? 1 : split ? position / 100 : 0
  useLayoutEffect(() => {
    view.current?.compareFinishes(ratio)
  }, [ratio, view])
  useEffect(() => {
    const release = () => hold(false)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', release)
    return () => {
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', release)
    }
  }, [])
  return (
    <>
      <div className="finishControls glass" role="group" aria-label="마감 비교 방식">
        <button
          type="button"
          aria-pressed={held}
          title="누르고 있는 동안 변경 전 보기"
          onPointerDown={(e) => {
            if (e.button === 0) {
              e.currentTarget.setPointerCapture(e.pointerId)
              hold(true)
            }
          }}
          onPointerUp={() => hold(false)}
          onPointerCancel={() => hold(false)}
          onLostPointerCapture={() => hold(false)}
          onContextMenu={(e) => e.preventDefault()}
          onBlur={() => hold(false)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault()
              hold(true)
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') hold(false)
          }}
        >
          <Eye />
          원본 꾹 보기
        </button>
        <button type="button" aria-pressed={split} onClick={() => setSplit(!split)}>
          <Columns2 />
          {split ? '변경 후만' : '나눠 보기'}
        </button>
      </div>
      {split && !held && (
        <div className="finishWipe">
          <span>변경 전</span>
          <span>변경 후</span>
          <div className="finishLine" style={{ left: position + '%' }}>
            <div
              className="finishHandle"
              role="slider"
              aria-label="변경 전 표시 비율"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={position}
              tabIndex={0}
              onKeyDown={(e) => {
                const values: Record<string, number> = {
                  ArrowLeft: position - 1,
                  ArrowDown: position - 1,
                  ArrowRight: position + 1,
                  ArrowUp: position + 1,
                  Home: 0,
                  End: 100,
                }
                if (e.key in values) {
                  e.preventDefault()
                  e.stopPropagation()
                  setPosition(Math.max(0, Math.min(100, values[e.key])))
                }
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                e.currentTarget.focus()
              }}
              onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                const bounds = e.currentTarget.closest('.finishWipe')!.getBoundingClientRect()
                setPosition(
                  Math.max(
                    0,
                    Math.min(100, Math.round((100 * (e.clientX - bounds.left)) / bounds.width)),
                  ),
                )
              }}
            >
              <MoveHorizontal size={19} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
