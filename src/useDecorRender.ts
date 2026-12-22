import { useEffect, useRef, useState } from 'react'
import type { House } from './architecture.ts'
import { isDecor } from './decor.ts'
import { roomAt } from './map-data.ts'
import type { Project } from './project.ts'
import { revision, zoneNames, zones, type Zone } from './tour-data.ts'
import { decorKey, readTour, saveTour } from './store.ts'
import { blobToCapture, dataUrlToBlob, type Capture, type RenderResult } from './PhotoTour.tsx'

// The background job never writes the manual review queue or approved photographs.
export function useDecorRender(project: Project, house: House) {
  const layout = project.layouts[project.active]
  const [status, setStatus] = useState('')
  const [generation, refresh] = useState(0)
  const previous = useRef(layout)
  const pending = useRef(new Set<Zone>())
  useEffect(() => {
    const before = previous.current
    previous.current = layout
    const queue = pending.current
    if (before.id !== layout.id) {
      queue.clear()
      setStatus('')
      return
    }
    const decor = layout.items.filter((f) => isDecor(f.kind))
    if (!decor.length) {
      queue.clear()
      setStatus('')
      return
    }
    const changed = (a: typeof decor, b: typeof decor) =>
      a.filter(
        (f) =>
          isDecor(f.kind) && !b.some((g) => g.id === f.id && JSON.stringify(g) === JSON.stringify(f)),
      )
    for (const f of [...changed(decor, before.items), ...changed(before.items, decor)]) {
      const location = roomAt(house, f)?.id
      queue.add(zones.find((z) => z === location) ?? 'living')
    }
    if (!queue.size) {
      setStatus('')
      return
    }
    let active = true
    let timer: number
    const rev = revision(project)
    const start = async () => {
      try {
        const state = await fetch('/api/render-tour/status').then((r) =>
          r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null,
        )
        if (!active) return
        if (!state?.available) {
          setStatus('소품 자동 렌더 · 로컬 Blender 필요')
          queue.clear()
          return
        }
        if (state.busy) {
          timer = window.setTimeout(start, 4000)
          return
        }
        const targets = [...queue]
        const needed: Zone[] = []
        for (const zone of targets) {
          const cached = await readTour<Capture>(decorKey(layout.id ?? String(project.active), zone))
          if (cached?.rev !== rev) needed.push(zone)
        }
        if (!active) return
        if (needed.length) {
          setStatus(needed.map((z) => zoneNames[z]).join(' · ') + ' 소품 4K 렌더 중')
          const response = await fetch('/api/render-tour', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              project: { ...project, assets: undefined },
              zones: needed,
              height: 1600,
              quality: '4k',
              decorPreview: true,
            }),
          })
          if (!active) return
          if (response.status === 409) {
            timer = window.setTimeout(start, 4000)
            return
          }
          const data = await response.json()
          if (!response.ok || !data.ok || !Array.isArray(data.results)) throw Error()
          for (const z of needed) {
            const item: RenderResult | undefined = data.results.find((v: RenderResult) => v.id === z)
            if (
              !item ||
              item.width !== 4096 ||
              item.capture?.revision !== rev ||
              item.capture.camera.id !== z
            )
              throw Error()
            const cap = await blobToCapture(
              dataUrlToBlob(item.dataUrl),
              item.width,
              project,
              item.capture.camera,
              item.capture,
              true,
            )
            if (!active) return
            await saveTour(decorKey(layout.id ?? String(project.active), z), { ...cap, source: 'blender' })
          }
        }
        if (!active) return
        queue.clear()
        refresh((n) => n + 1)
        setStatus('소품 4K 준비 완료')
      } catch {
        if (active) {
          queue.clear()
          setStatus('소품 렌더 실패 · VR에서 다시 시도')
        }
      }
    }
    setStatus('소품 4K 렌더 대기')
    timer = window.setTimeout(start, 2500)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [project, house, layout])
  return { generation, status }
}
