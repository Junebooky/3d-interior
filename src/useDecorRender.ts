import { useCallback, useEffect, useRef, useState } from 'react'
import type { House } from './architecture.ts'
import { isDecor } from './decor.ts'
import { decorStationsFor, formatRemaining } from './decor-stations.ts'
import type { Project } from './project.ts'
import { isStation, revision, stationName, type StationId } from './tour-data.ts'
import { decorKey, readTour, saveTour } from './store.ts'
import { blobToCapture, dataUrlToBlob, type Capture, type RenderResult } from './PhotoTour.tsx'
export { decorStationsFor, formatRemaining } from './decor-stations.ts'

export type ServerRenderStatus = {
  available?: boolean
  busy?: boolean
  done?: number
  total?: number
  currentZone?: string
  stage?: '' | 'preparing' | 'rendering' | 'encoding'
  sample?: number
  totalSamples?: number
  percent?: number
  remainingSec?: number | null
  quality?: string
  source?: '' | 'manual' | 'decor'
}

export type DecorProgress = {
  visible: boolean
  busy: boolean
  waiting: boolean
  failed: boolean
  percent: number
  done: number
  total: number
  currentZone: string
  stage: string
  sample: number
  totalSamples: number
  remainingSec: number | null
  completedZones: StationId[]
  status: string
}

const idleProgress: DecorProgress = {
  visible: false,
  busy: false,
  waiting: false,
  failed: false,
  percent: 0,
  done: 0,
  total: 0,
  currentZone: '',
  stage: '',
  sample: 0,
  totalSamples: 0,
  remainingSec: null,
  completedZones: [],
  status: '',
}

// The background job never writes the manual review queue or approved photographs.
export function useDecorRender(project: Project, house: House) {
  const layout = project.layouts[project.active]
  const [status, setStatus] = useState('')
  const [progress, setProgress] = useState<DecorProgress>(idleProgress)
  const [generation, refresh] = useState(0)
  const previous = useRef(layout)
  const pending = useRef(new Set<StationId>())
  const backfilledRev = useRef('')
  const cancelledRef = useRef(false)

  const cancel = useCallback(async () => {
    cancelledRef.current = true
    pending.current.clear()
    try {
      await fetch('/api/render-tour/cancel', { method: 'POST' })
    } catch {}
    setStatus('소품 4K 렌더를 취소했어요.')
    setProgress({ ...idleProgress, visible: true, status: '소품 4K 렌더를 취소했어요.' })
  }, [])

  const dismiss = useCallback(() => {
    setProgress((p) => ({ ...p, visible: false }))
  }, [])

  useEffect(() => {
    const before = previous.current
    previous.current = layout
    const queue = pending.current
    const rev = revision(project)
    const layoutKey = layout.id ?? String(project.active)
    if (before.id !== layout.id) {
      queue.clear()
      backfilledRev.current = ''
      setStatus('')
      setProgress(idleProgress)
      return
    }
    const decor = layout.items.filter((f) => isDecor(f.kind))
    if (!decor.length) {
      queue.clear()
      backfilledRev.current = ''
      setStatus('')
      setProgress(idleProgress)
      return
    }
    const renderKey = ({locked: _lock, groupId: _group, ...item}: (typeof decor)[number]) =>
      JSON.stringify(item)
    const changed = (a: typeof decor, b: typeof decor) =>
      a.filter(
        (f) =>
          isDecor(f.kind) && !b.some((g) => g.id === f.id && renderKey(g) === renderKey(f)),
      )
    const delta = [...changed(decor, before.items), ...changed(before.items, decor)]
    for (const f of delta) {
      for (const st of decorStationsFor(house, project, f)) queue.add(st)
    }
    const revKey = `${layoutKey}:${rev}`
    const shouldBackfill = !delta.length && !queue.size && backfilledRev.current !== revKey
    if (shouldBackfill) {
      backfilledRev.current = revKey
      for (const f of decor) {
        for (const st of decorStationsFor(house, project, f)) queue.add(st)
      }
    }
    if (!queue.size) {
      return
    }
    cancelledRef.current = false
    let active = true
    let timer = 0
    let pollTimer = 0

    const stopPoll = () => {
      if (pollTimer) {
        window.clearInterval(pollTimer)
        pollTimer = 0
      }
    }

    const start = async () => {
      if (!active || cancelledRef.current) return
      try {
        const state = (await fetch('/api/render-tour/status').then((r) =>
          r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null,
        )) as ServerRenderStatus | null
        if (!active || cancelledRef.current) return
        if (!state?.available) {
          queue.clear()
          if (!shouldBackfill) {
            const msg = '소품 자동 렌더 · 로컬 Blender 필요'
            setStatus(msg)
            setProgress({ ...idleProgress, visible: true, failed: true, status: msg })
          }
          return
        }
        if (state.busy) {
          if (shouldBackfill) {
            queue.clear()
            return
          }
          if (state.source === 'decor') {
            // Cancel obsolete background decor render so latest layout renders immediately.
            await fetch('/api/render-tour/cancel', { method: 'POST' }).catch(() => {})
            if (!active || cancelledRef.current) return
            timer = window.setTimeout(start, 600)
            return
          }
          const msg = '다른 Blender 렌더가 끝나면 소품 4K 렌더를 이어서 진행해요.'
          setStatus(msg)
          setProgress((p) => ({
            ...p,
            visible: true,
            busy: true,
            waiting: true,
            status: msg,
          }))
          timer = window.setTimeout(start, 3000)
          return
        }
        const targets = [...queue]
        const needed: StationId[] = []
        for (const station of targets) {
          const cached = await readTour<Capture>(decorKey(layoutKey, station))
          if (cached?.rev !== rev) needed.push(station)
        }
        if (!active || cancelledRef.current) return
        const completed: StationId[] = []
        const total = needed.length
        if (!total) {
          queue.clear()
          return
        }

        for (let idx = 0; idx < total; idx++) {
          const station = needed[idx]
          if (!active || cancelledRef.current) return
          const label = isStation(station) ? stationName(station) : station
          const initMsg = `${label} 소품 4K 렌더 중 (${idx + 1}/${total})`
          setStatus(initMsg)
          setProgress({
            visible: true,
            busy: true,
            waiting: false,
            failed: false,
            percent: Math.max(2, Math.round((idx / total) * 100)),
            done: idx,
            total,
            currentZone: station,
            stage: 'preparing',
            sample: 0,
            totalSamples: 128,
            remainingSec: null,
            completedZones: [...completed],
            status: initMsg,
          })

          stopPoll()
          pollTimer = window.setInterval(async () => {
            if (!active || cancelledRef.current) return
            try {
              const st = (await fetch('/api/render-tour/status').then((r) =>
                r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null,
              )) as ServerRenderStatus | null
              if (!active || !st?.busy) return
              const stationFrac =
                typeof st.percent === 'number' && st.percent > 0
                  ? st.percent / 100
                  : st.totalSamples
                    ? (st.sample ?? 0) / st.totalSamples
                    : 0.05
              const overall = Math.max(1, Math.min(99, Math.round(((idx + stationFrac) / total) * 100)))
              const eta = formatRemaining(st.remainingSec)
              const sampleText =
                st.stage === 'preparing'
                  ? '씬 준비 중'
                  : st.stage === 'encoding'
                    ? '이미지 저장 중'
                    : st.totalSamples
                      ? `${st.sample ?? 0}/${st.totalSamples} 샘플`
                      : '렌더 중'
              const liveMsg = `${label} 4K 렌더 중 (${idx + 1}/${total}) · ${sampleText}${eta ? ' · ' + eta : ''}`
              setStatus(liveMsg)
              setProgress({
                visible: true,
                busy: true,
                waiting: false,
                failed: false,
                percent: overall,
                done: idx,
                total,
                currentZone: station,
                stage: st.stage || 'rendering',
                sample: st.sample ?? 0,
                totalSamples: st.totalSamples ?? 128,
                remainingSec: st.remainingSec ?? null,
                completedZones: [...completed],
                status: liveMsg,
              })
            } catch {}
          }, 1000)

          const response = await fetch('/api/render-tour', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              project: { ...project, assets: undefined },
              zones: [station],
              height: 1600,
              quality: '4k',
              decorPreview: true,
            }),
          })
          stopPoll()
          if (!active || cancelledRef.current) return
          if (response.status === 409) {
            timer = window.setTimeout(start, 3000)
            return
          }
          const data = await response.json()
          if (data.cancelled) return
          if (!response.ok || !data.ok || !Array.isArray(data.results)) throw Error(data.error || '')
          const item: RenderResult | undefined = data.results.find((v: RenderResult) => v.id === station)
          if (
            !item ||
            item.width !== 4096 ||
            item.capture?.revision !== rev ||
            item.capture.camera.id !== station
          ) {
            throw Error()
          }
          const cap = await blobToCapture(
            dataUrlToBlob(item.dataUrl),
            item.width,
            project,
            item.capture.camera,
            item.capture,
            true,
          )
          if (!active || cancelledRef.current) return
          await saveTour(decorKey(layoutKey, station), { ...cap, source: 'blender' })
          queue.delete(station)
          completed.push(station)
          refresh((n) => n + 1)
          const stepPercent = Math.round(((idx + 1) / total) * 100)
          setProgress((p) => ({
            ...p,
            percent: stepPercent,
            done: idx + 1,
            completedZones: [...completed],
          }))
        }

        if (!active || cancelledRef.current) return
        queue.clear()
        refresh((n) => n + 1)
        const doneLabels = completed.map((z) => (isStation(z) ? stationName(z) : z)).join(', ')
        const doneMsg = doneLabels ? `소품 4K 준비 완료 (${doneLabels})` : '소품 4K 준비 완료'
        setStatus('소품 4K 준비 완료')
        setProgress({
          visible: true,
          busy: false,
          waiting: false,
          failed: false,
          percent: 100,
          done: total,
          total,
          currentZone: completed.at(-1) ?? '',
          stage: 'done',
          sample: 128,
          totalSamples: 128,
          remainingSec: 0,
          completedZones: completed,
          status: doneMsg,
        })
      } catch {
        stopPoll()
        if (active && !cancelledRef.current) {
          queue.clear()
          const failMsg = '소품 렌더 실패 · VR에서 다시 시도'
          setStatus(failMsg)
          setProgress({
            ...idleProgress,
            visible: true,
            failed: true,
            status: failMsg,
          })
        }
      }
    }
    if (!shouldBackfill) {
      const waitNames = [...queue].map((z) => (isStation(z) ? stationName(z) : z)).join(' · ')
      setStatus('소품 4K 렌더 대기')
      setProgress({
        ...idleProgress,
        visible: true,
        busy: true,
        waiting: true,
        total: queue.size,
        currentZone: [...queue][0] ?? '',
        status: `${waitNames} 소품 4K 렌더 곧 시작`,
      })
    }
    timer = window.setTimeout(start, shouldBackfill ? 400 : 2500)
    return () => {
      active = false
      stopPoll()
      window.clearTimeout(timer)
    }
  }, [project, house, layout])
  return { generation, status, progress, cancel, dismiss }
}
