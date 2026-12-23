import type { House } from './architecture.ts'
import { roomAt } from './map-data.ts'
import type { Item, Project } from './project.ts'
import { stationRoom, tourStations, type StationId, type Zone } from './tour-data.ts'

export function formatRemaining(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return ''
  const s = Math.round(sec)
  if (s < 60) return `약 ${s}초 남음`
  const m = Math.floor(s / 60)
  const r = s % 60
  return r > 0 ? `약 ${m}분 ${r}초 남음` : `약 ${m}분 남음`
}

function roomAngleIds(available: StationId[], room: Zone, preferFirst?: StationId): StationId[] {
  const inRoom = available.filter((id) => stationRoom(id) === room)
  const rank = (id: StationId) => {
    if (preferFirst && id === preferFirst) return -1
    if (id === room) return 0
    if (id.endsWith('-left') || id.endsWith('-right')) return 2
    if (id.includes('-pin-')) return 3
    return 1
  }
  return inRoom.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}

export function decorStationsFor(house: House, project: Project, item: Item): StationId[] {
  const location = roomAt(house, item)?.id
  // Items staged outside the building footprint don't appear inside any room panorama yet.
  if (!location) return []
  const available = tourStations(project, 1600).map((c) => c.id)
  const out: StationId[] = []
  const pushRoom = (room: Zone, preferFirst?: StationId) => {
    for (const id of roomAngleIds(available, room, preferFirst)) {
      if (!out.includes(id)) out.push(id)
    }
  }
  if (location === 'living') {
    // Open-plan living & kitchen share direct sightlines.
    pushRoom('living')
    pushRoom('kitchen')
  } else if (location === 'kitchen') {
    pushRoom('kitchen')
    pushRoom('living')
  } else if (location === 'master' || location === 'dress' || location === 'closet') {
    pushRoom('master')
  } else if (location === 'west') {
    pushRoom('west')
  } else if (location === 'east' || location === 'balcony') {
    pushRoom('east')
  } else if (location === 'bath') {
    pushRoom('bath')
  } else if (location === 'ensuite') {
    pushRoom('ensuite')
  } else if (location === 'entry' || location === 'hall' || location === 'storage') {
    pushRoom('living', 'living-entry')
  } else if (location === 'pantry' || location === 'utility' || location === 'utilityNorth' || location === 'niche') {
    pushRoom('kitchen')
  }
  return out
}
