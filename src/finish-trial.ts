import { uid, type Project } from './project.ts'

// Immutable projects share the floor plan, furniture, GLB and image data.
export type FinishTrial = { base: Project; current: Project; past: Project[]; future: Project[] }
export function startTrial(base: Project): FinishTrial {
  return { base, current: base, past: [], future: [] }
}
export function previewStep(t: FinishTrial, next: Project): FinishTrial {
  return { ...t, current: next, past: [...t.past.slice(-49), t.current], future: [] }
}
export function undoPreview(t: FinishTrial, back: boolean): FinishTrial {
  const from = back ? 'past' : 'future',
    to = back ? 'future' : 'past'
  const previous = t[from].at(-1)
  if (!previous) return t
  return { ...t, current: previous, [from]: t[from].slice(0, -1), [to]: [...t[to], t.current] }
}
export function acceptTrial(t: FinishTrial, project: Project, copy: boolean): Project | undefined {
  if (t.base !== project || t.current === project) return
  if (!copy) return t.current
  const { layouts, active } = project
  if (layouts.length >= 50) return
  const candidate = t.current.layouts[active]
  const suffix = ' · 마감 ' + (layouts.length + 1)
  const name = candidate.name.slice(0, 40 - suffix.length) + suffix
  return {
    ...t.current,
    active: layouts.length,
    layouts: [...layouts, { ...candidate, id: uid(), name }],
  }
}
