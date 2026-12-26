import { useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  SHOWCASE_HASH_KEY,
  cloud,
  isStarter,
  decide,
  fetchProject,
  fetchPublicShowcase,
  fetchShowcaseOwnerStatus,
  fingerprint,
  offloadLargeModels,
  push,
  setShowcaseEnabled,
  shouldUsePublicShowcase,
  uploadLocalPanoramasToPublic,
  type Base,
  type ShowcaseOwnerStatus,
} from './studioSync.ts'
import { stationName, isStation } from './tour-data.ts'
import type { Project } from './project.ts'

type Phase = 'off' | 'choose' | 'sync' | 'ready' | 'error'
export function useStudioCloud({
  project,
  apply,
  visible,
  touring,
}: {
  touring: boolean
  project: Project
  apply: (p: Project) => void
  visible: boolean
}) {
  const [user, setUser] = useState<User | null>(null)
  const [code, setCode] = useState('')
  const [message, info] = useState('')
  const [phase, setPhase] = useState<Phase>('off')
  const [remote, setRemote] = useState(0)
  const [history, list] = useState<number[]>([])
  const [working, busy] = useState(false)
  const [showcase, setShowcase] = useState<ShowcaseOwnerStatus>({
    isOwner: false,
    enabled: false,
    revision: 0,
    panoCount: 0,
  })
  const [localArtifactsOk, setLocalArtifactsOk] = useState(false)
  const [vrUploadMsg, setVrUploadMsg] = useState('')
  const [vrUploading, setVrUploading] = useState(false)
  const applyLatest = useRef(apply)
  applyLatest.current = apply
  const current = useRef(project)
  current.current = project
  const running = useRef(false)
  const epoch = useRef(0)
  const inTour = useRef(touring)
  inTour.current = touring
  const owner = user?.id
  const baseline = useRef<Base | undefined>(undefined)
  useEffect(() => {
    const { data } = cloud.auth.onAuthStateChange((_, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  async function sync(action: 'check' | 'upload' | 'download' | 'restore' = 'check', target = remote) {
    if (!owner || running.current) return
    const ticket = epoch.current
    const live = () => ticket === epoch.current
    const local = current.current
    const key = 'studio-sync-base:' + owner
    running.current = true
    busy(true)
    try {
      const hash = await fingerprint(local)
      const base = baseline.current
      const { data, error } = await cloud
        .from('projects')
        .select('revision')
        .eq('user_id', owner)
        .maybeSingle()
      if (error) throw error
      if (!live()) return
      let rev: number = data?.revision ?? 0
      setRemote(rev)
      const choose = () => {
        setPhase('choose')
        info(
          rev
            ? '두 저장본을 확인하고 사용할 시안을 선택하세요.'
            : '현재 시안을 이 계정에 처음 저장할까요?',
        )
      }
      if (action !== 'check' && remote !== rev) return choose()
      const fresh = !base && rev > 0 && action === 'check' && isStarter(local)
      const flow = fresh
        ? 'pull'
        : action === 'check'
          ? decide(base, hash, rev)
          : action === 'upload'
            ? 'push'
            : 'pull'
      if (flow === 'choose') return choose()
      let savedHash = hash
      if (flow === 'push') {
        if (current.current !== local) return
        const prepared = await offloadLargeModels(owner, local)
        if (!live() || current.current !== local) return
        const next = await push(owner, prepared, rev)
        if (!live()) return
        if (!next) {
          setPhase('error')
          info('다른 기기에서 먼저 저장했어요. 다시 확인해 주세요.')
          return
        }
        if (prepared !== local) {
          savedHash = await fingerprint(prepared)
          applyLatest.current(prepared)
        }
        rev = next
      } else if (flow === 'pull') {
        if (inTour.current) return choose()
        const p = await fetchProject(owner, action === 'restore' ? target : rev, action === 'restore')
        const pulledHash = await fingerprint(p)
        if (!live()) return
        if (current.current !== local || inTour.current) return choose()
        savedHash = action === 'restore' ? '' : pulledHash
        if (pulledHash !== hash || action === 'restore') applyLatest.current(p)
      }
      baseline.current = { hash: savedHash, revision: rev }
      localStorage.setItem(key, JSON.stringify(baseline.current))
      localStorage.setItem('studio-sync-owner', owner)
      setRemote(rev)
      setPhase('ready')
      info('동기화 완료 · v' + rev)
    } catch (e) {
      if (!live()) return
      setPhase('error')
      info(
        (e as { code?: string })?.code === '23514'
          ? '시안 용량 또는 형식을 확인하세요. 시안당 최대 5 MB예요.'
          : (e as { code?: string })?.code === 'PGRST106'
            ? '서버에서 Home Studio 스키마를 열 수 없어요.'
            : '동기화하지 못했어요. 로컬 시안을 유지했어요. 연결을 확인한 뒤 지금 확인을 누르세요.',
      )
    } finally {
      if (live()) {
        running.current = false
        busy(false)
      }
    }
  }
  useEffect(() => {
    setCode('')
    baseline.current = undefined
    try {
      if (owner && localStorage.getItem('studio-sync-owner') === owner) {
        baseline.current = JSON.parse(localStorage.getItem('studio-sync-base:' + owner) ?? 'null')
      }
    } catch {}
    epoch.current++
    running.current = false
    busy(false)
    setRemote(0)
    list([])
    setPhase(owner ? 'sync' : 'off')
    if (owner) {
      info('클라우드 확인 중')
      void sync()
    }
    return () => {
      epoch.current++
    }
  }, [owner])
  useEffect(() => {
    if (!owner || phase !== 'ready' || touring) return
    const check = () => {
      if (!document.hidden) void sync()
    }
    const timer = window.setTimeout(() => void sync(), 1800)
    const interval = window.setInterval(check, 60000)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    return () => {
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
    }
  }, [project, owner, phase, touring])
  useEffect(() => {
    if (!visible || !owner || !remote) return
    let alive = true
    void cloud
      .from('project_history')
      .select('revision')
      .eq('user_id', owner)
      .order('revision', { ascending: false })
      .limit(5)
      .then(({ data }) => {
        if (alive) list(data?.map((v) => v.revision) ?? [])
      })
    return () => {
      alive = false
    }
  }, [owner, remote, visible])
  useEffect(() => {
    if (!owner || phase !== 'error') return
    const retry = () => void sync()
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [owner, phase])
  useEffect(() => {
    if (!visible || !owner) {
      setShowcase({ isOwner: false, enabled: false, revision: 0, panoCount: 0 })
      return
    }
    let alive = true
    void fetchShowcaseOwnerStatus(owner).then((s) => {
      if (alive) setShowcase(s)
    })
    fetch('/api/render-tour/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { available?: boolean } | null) => {
        if (alive) setLocalArtifactsOk(!!d?.available)
      })
      .catch(() => {
        if (alive) setLocalArtifactsOk(false)
      })
    return () => {
      alive = false
    }
  }, [owner, visible, remote])
  const label = owner
    ? phase === 'choose'
      ? '동기화 확인 필요'
      : phase === 'error'
        ? '동기화 중지'
        : working
          ? '동기화 중'
          : '클라우드 v' + remote
    : ''
  const tourOwner = phase === 'ready' ? owner : undefined
  if (!visible) return { label, panel: null, tourOwner, working }
  const panel = (
    <section className="studioCloud">
      <h3>기기 간 동기화</h3>
      <p>
        이 기기 · {project.layouts[project.active].name} · 가구{' '}
        {project.layouts[project.active].items.length}개
      </p>
      {!user && <strong>현재 이 브라우저에만 저장돼요.</strong>}
      {phase === 'choose' && !remote && (
        <p>이 계정에 저장된 시안이 없어요. 기존 가구가 보이는 기기에서 먼저 동기화를 시작하세요.</p>
      )}
      {!user ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const fields = new FormData(e.currentTarget)
            const credentials = {
              email: String(fields.get('email')).trim(),
              password: String(fields.get('password')),
            }
            const signup = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'signup'
            busy(true)
            try {
              const result = signup
                ? await cloud.auth.signUp(credentials)
                : await cloud.auth.signInWithPassword(credentials)
              info(
                result.error
                  ? '이메일과 비밀번호, 가입 인증을 확인하세요.'
                  : result.data.session
                    ? '연결 중'
                    : '메일 인증 후 같은 계정으로 로그인하세요.',
              )
            } catch {
              info('연결을 확인하세요.')
            } finally {
              busy(false)
            }
          }}
        >
          <p>
            로컬과 웹에서 같은 이메일로 로그인하세요. 시안과 가구, 마감 정보를 동기화해요. 실사 VR에서는
            승인한 원본도 동기화할 수 있어요.
          </p>
          <input
            required
            name="email"
            type="email"
            placeholder="이메일"
            aria-label="이메일"
            autoComplete="username"
          />
          <input
            required
            name="password"
            type="password"
            placeholder="비밀번호"
            aria-label="비밀번호"
            autoComplete="current-password"
          />
          <div className="actions">
            <button className="primary" disabled={working}>
              로그인
            </button>
            <button disabled={working} value="signup">
              회원가입
            </button>
          </div>
          {shouldUsePublicShowcase() && (
            <button
              type="button"
              className="wide"
              disabled={working}
              onClick={async () => {
                busy(true)
                try {
                  const pub = await fetchPublicShowcase()
                  if (!pub) {
                    info('공개된 대표 시안이 없어요.')
                    return
                  }
                  try {
                    localStorage.setItem(SHOWCASE_HASH_KEY, pub.hash)
                  } catch {}
                  applyLatest.current(pub.project)
                  info('대표 시안(v' + pub.revision + ')을 불러왔어요.')
                } catch {
                  info('대표 시안을 불러오지 못했어요.')
                } finally {
                  busy(false)
                }
              }}
            >
              대표 시안 다시 불러오기
            </button>
          )}
        </form>
      ) : (
        <>
          <small>{user.email}</small>
          {phase === 'choose' && (
            <>
              {!remote && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (running.current || !owner || remote || !/^[a-f0-9]{32}$/.test(code)) return
                    const ticket = epoch.current
                    busy(true)
                    running.current = true
                    try {
                      const { data, error } = await cloud.rpc('claim_backup', { code })
                      if (ticket !== epoch.current) return
                      if (error || !data) {
                        info(
                          error?.code === '23505'
                            ? '이미 클라우드 시안이 있어요. 지금 확인을 누르세요.'
                            : error
                              ? '복구 연결을 확인하세요. 지금 확인 후 다시 시도하세요.'
                              : '코드가 만료됐거나 이미 사용됐어요. 입력을 확인하세요.',
                        )
                        return
                      }
                      setCode('')
                      running.current = false
                      await sync()
                    } catch {
                      if (ticket === epoch.current) info('연결을 확인하고 지금 확인을 눌러주세요.')
                    } finally {
                      if (ticket === epoch.current) {
                        running.current = false
                        busy(false)
                      }
                    }
                  }}
                >
                  <label>
                    일회용 복구 코드
                    <input
                      type="password"
                      autoComplete="off"
                      placeholder="발급받은 코드 붙여넣기"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[\s-]/g, ''))}
                    />
                  </label>
                  <button
                    type="submit"
                    className="wide primary"
                    disabled={working || !/^[a-f0-9]{32}$/.test(code)}
                  >
                    백업을 이 계정에 연결
                  </button>
                </form>
              )}
              {remote > 0 && (
                <button disabled={working} className="wide" onClick={() => void sync('download')}>
                  클라우드 v{remote} 불러오기
                </button>
              )}
              <button
                disabled={working}
                className="wide primary"
                onClick={() => {
                  if (!remote || window.confirm('클라우드의 모든 시안을 이 기기의 시안으로 교체할까요?'))
                    void sync('upload')
                }}
              >
                {remote ? '현재 시안으로 클라우드 갱신' : '현재 시안으로 동기화 시작'}
              </button>
            </>
          )}
          {phase === 'ready' && history.length > 0 && (
            <details>
              <summary>이전 저장본</summary>
              {history.map((v) => (
                <button key={v} disabled={working} onClick={() => void sync('restore', v)}>
                  v{v} 복원
                </button>
              ))}
            </details>
          )}
          {showcase.isOwner && (
            <div className="studioShowcaseBox">
              <small>
                <strong>공개 대표 시안 (비로그인 기본 화면)</strong>
                <br />
                {showcase.enabled
                  ? `공개 중 · v${showcase.revision} · 실사 VR ${showcase.panoCount}개 공유`
                  : `비공개 · 실사 VR ${showcase.panoCount}개 저장됨`}
              </small>
              <button
                type="button"
                className="wide"
                disabled={working || vrUploading}
                onClick={async () => {
                  if (!owner) return
                  busy(true)
                  try {
                    const next = await setShowcaseEnabled(owner, !showcase.enabled, current.current)
                    setShowcase((prev) => ({ ...prev, enabled: next.enabled, revision: next.revision }))
                    info(
                      next.enabled
                        ? '비로그인 방문자에게 이 시안이 기본으로 공개돼요.'
                        : '대표 시안 공개를 껐어요.',
                    )
                  } catch {
                    info('공개 설정을 변경하지 못했어요.')
                  } finally {
                    busy(false)
                  }
                }}
              >
                {showcase.enabled ? '대표 시안 공개 끄기' : '대표 시안 공개 켜기'}
              </button>
              {localArtifactsOk && (
                <button
                  type="button"
                  className="wide primary"
                  disabled={working || vrUploading}
                  onClick={async () => {
                    if (!owner) return
                    setVrUploading(true)
                    setVrUploadMsg('로컬 4K 실사 VR 목록 확인 중...')
                    try {
                      const res = await uploadLocalPanoramasToPublic(owner, (done, total, st) => {
                        const label = isStation(st) ? stationName(st) : st
                        setVrUploadMsg(`실사 VR 업로드 중 (${done}/${total}) · ${label}`)
                      })
                      setShowcase((prev) => ({ ...prev, panoCount: res.uploaded }))
                      setVrUploadMsg(
                        res.failed.length
                          ? `실사 VR ${res.uploaded}/${res.total}개 공유 완료 (실패 ${res.failed.length}개)`
                          : `실사 VR ${res.uploaded}개 지점 클라우드 공유 완료!`,
                      )
                    } catch (e) {
                      setVrUploadMsg(e instanceof Error ? e.message : '실사 VR 업로드에 실패했어요.')
                    } finally {
                      setVrUploading(false)
                    }
                  }}
                >
                  {vrUploading ? '실사 VR 업로드 중...' : '실사 VR 4K 클라우드 공유 (로컬 → 웹)'}
                </button>
              )}
              {vrUploadMsg && <small className="studioShowcaseMsg">{vrUploadMsg}</small>}
            </div>
          )}
          <div className="actions">
            <button disabled={working} onClick={() => void sync()}>
              지금 확인
            </button>
            <button
              disabled={working}
              onClick={async () => {
                const { error } = await cloud.auth.signOut({ scope: 'local' })
                if (error) {
                  info('로그아웃에 실패했어요. 연결을 확인하세요.')
                  return
                }
                localStorage.removeItem('studio-sync-owner')
                info('이 기기의 시안은 유지돼요.')
              }}
            >
              로그아웃
            </button>
          </div>
        </>
      )}
      <p role="status">{message}</p>
    </section>
  )
  return { panel, label, tourOwner, working }
}
