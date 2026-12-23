import { createClient } from '@supabase/supabase-js'
import { initial, parse, type Project } from './project.ts'

// Publishable browser key only. The authenticated user's RLS policies protect all rows.
export const cloud = createClient(
  'https://rvaowhriekibxtcpyalu.supabase.co',
  'sb_publishable_jp2Hg3tSAE4AO8KmYmtIaw_GnOZBY7G',
  {
    db: { schema: 'home_studio' },
    auth: { storageKey: 'home-studio-auth-v1', detectSessionInUrl: false },
  },
)
export function canonical(p: Project) {
  return JSON.stringify(p, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  )
}
export async function fingerprint(p: Project) {
  const bytes = new TextEncoder().encode(canonical(p))
  const sum = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(sum), (v) => v.toString(16).padStart(2, '0')).join('')
}
export type Base = { revision: number; hash: string }
export function decide(base: Base | undefined, hash: string, remote: number) {
  if (!base) return 'choose'
  if (base.revision === remote) return base.hash === hash ? 'clean' : 'push'
  if (base.hash === hash && remote > base.revision) return 'pull'
  return 'choose'
}
export async function push(user: string, project: Project, revision: number) {
  const table = cloud.from('projects')
  const op =
    revision === 0
      ? table.insert({ user_id: user, document: project })
      : table.update({ document: project }).eq('user_id', user).eq('revision', revision)
  const { data, error } = await op.select('revision').maybeSingle()
  if (error && error.code !== '23505') throw error
  return data?.revision as number | undefined
}
export async function fetchProject(user: string, revision: number, history = false) {
  const { data, error } = await cloud
    .from(history ? 'project_history' : 'projects')
    .select('document')
    .eq('user_id', user)
    .eq('revision', revision)
    .single()
  if (error) throw error
  return parse(JSON.stringify(data.document))
}

// Factory layouts receive fresh UUIDs on each device. Ignore only those generated identifiers.
export function isStarter(p: Project) {
  function shape(v: Project) {
    return canonical({
      ...v,
      layouts: v.layouts.map((l) => ({ ...l, id: '', items: l.items.map((f) => ({ ...f, id: '' })) })),
    })
  }
  return shape(p) === shape(initial())
}
