import type { Style } from './project.ts'

export const times = {
  morning: {
    name: '아침',
    sun: 110,
    elevation: 22,
    sky: 0.82,
    beam: 0.88,
    tint: '#ffe1ba',
    outside: '#ffe8d2',
    ceiling: 15,
    lamp: 0,
  },
  noon: {
    name: '한낮',
    sun: 180,
    elevation: 62,
    sky: 1.1,
    beam: 1.18,
    tint: '#fffaf3',
    outside: '#ddebfa',
    ceiling: 0,
    lamp: 0,
  },
  dusk: {
    name: '노을',
    sun: 250,
    elevation: 9,
    sky: 0.43,
    beam: 0.65,
    tint: '#ffac67',
    outside: '#efac91',
    ceiling: 45,
    lamp: 60,
  },
  night: {
    name: '야간',
    sun: 315,
    elevation: 5,
    sky: 0.075,
    beam: 0,
    tint: '#9abcdc',
    outside: '#111b30',
    ceiling: 85,
    lamp: 75,
  },
}
export type Period = keyof typeof times
export const bulbs = {
  3000: { name: '전구색', color: '#ffd197' },
  4000: { name: '주백색', color: '#ffe9cd' },
  6500: { name: '주광색', color: '#f6faff' },
}
export type Lighting = { period: Period; kelvin: keyof typeof bulbs; ceiling: number; lamp: number }
export function validLighting(l: Lighting) {
  return (
    !!l &&
    typeof l.period === 'string' &&
    Object.hasOwn(times, l.period) &&
    typeof l.kelvin === 'number' &&
    Object.hasOwn(bulbs, l.kelvin) &&
    [l.ceiling, l.lamp].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
  )
}
export function lightingPreset(period: Period): Lighting {
  const { ceiling, lamp } = times[period]
  return { period, ceiling, lamp, kelvin: period === 'night' || period === 'dusk' ? 3000 : 4000 }
}
export function lightingProfile(s: Style) {
  const light = s.lighting
  if (!light) return
  return {
    ...times[light.period],
    bulb: bulbs[light.kelvin].color,
    ceiling: light.ceiling / 100,
    lamp: light.lamp / 100,
  }
}
