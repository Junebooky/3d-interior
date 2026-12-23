import { useEffect, useRef, useState, type RefObject } from 'react'
import { Viewer, EquirectangularAdapter } from '@photo-sphere-viewer/core'

// Render a second sphere only while the user is comparing. Both cameras use the full viewport.
export function PanoramaSplit({ primary, image }: { primary: RefObject<Viewer | null>; image: Blob }) {
  const host = useRef<HTMLDivElement>(null)
  const [cut, slide] = useState(50)
  const [state, report] = useState<'loading' | 'ready' | 'failed'>('loading')
  useEffect(() => {
    const a = primary.current
    if (!host.current || !a) return
    const url = URL.createObjectURL(image)
    let b: Viewer | undefined,
      live = true
    const sync = () => {
      if (!b) return
      b.rotate(a.getPosition())
      b.zoom(a.getZoomLevel())
    }
    try {
      b = new Viewer({
        container: host.current,
        navbar: false,
        keyboard: false,
        mousemove: false,
        mousewheel: false,
        minFov: 29,
        maxFov: 90,
        adapter: [EquirectangularAdapter, { useXmpData: false, resolution: 128 }],
      })
      void b
        .setPanorama(url, { transition: false, showLoader: false })
        .then((ok) => {
          if (!live) return
          if (!ok) {
            report('failed')
            return
          }
          sync()
          a.addEventListener('render', sync)
          report('ready')
        })
        .catch(() => {
          if (live) report('failed')
        })
    } catch {
      report('failed')
    }
    return () => {
      live = false
      a.removeEventListener('render', sync)
      b?.destroy()
      URL.revokeObjectURL(url)
    }
  }, [primary, image])
  return (
    <>
      <div
        aria-hidden="true"
        ref={host}
        className="splitSphere"
        style={{ clipPath: 'inset(0 0 0 ' + cut + '%)', opacity: state === 'ready' ? 1 : 0 }}
      />
      {state === 'ready' && <div className="splitLine" style={{ left: cut + '%' }} />}
      <div className="splitRange tourGlass">
        {state === 'ready' ? (
          <>
            <span>기준</span>
            <input
              type="range"
              aria-label="비교 경계"
              min={0}
              max={100}
              value={cut}
              onChange={(e) => slide(e.target.valueAsNumber)}
            />
            <span>비교</span>
          </>
        ) : state === 'loading' ? (
          '비교 이미지 준비 중'
        ) : (
          '분할 화면을 열 수 없어요. 아래 버튼으로 전환하세요.'
        )}
      </div>
    </>
  )
}
