import { useState } from 'react'
import type { Project } from './project.ts'
import type { CloudStore, CloudStatus } from './cloud-sync.ts'

export function CloudPanel({configured,cloud,status,project,onConnect,onDisconnect}:{
  configured:boolean;cloud?:CloudStore;status:CloudStatus;project:Project
  onConnect:(email:string,password:string,project:Project)=>Promise<void>;onDisconnect:()=>void
}){
  const [email,setEmail]=useState(''), [password,setPassword]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('')
  async function run(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn()}catch(e){setError((e as Error).message)}finally{setPassword('');setBusy(false)}}
  return <section className="cloud-panel">
    <h3>클라우드 동기화</h3>
    {cloud?<><p>{cloud.email || '로그인됨'} · {status==='synced'?'동기화 완료':status==='conflict'?'두 기기에서 수정했어요':status==='offline'?'오프라인 · 기기에 보관 중':status==='error'?'연결 상태 확인 필요':'동기화 대기 중'}</p>
      {status==='conflict'?<><p>기존 버전을 보관하고 사용할 시안을 선택해 주세요.</p>
        <button className="wide" disabled={busy} onClick={()=>void run(()=>cloud.useRemote())}>클라우드 시안 사용</button>
        <button className="wide" disabled={busy} onClick={()=>{if(window.confirm('서버 시안을 보관하고 현재 기기 시안으로 갱신할까요?'))void run(()=>cloud.keepLocal())}}>현재 기기 시안 사용</button></>:
        <button className="wide" disabled={busy} onClick={()=>void run(()=>cloud.refresh())}>지금 동기화</button>}
      <button className="wide" disabled={busy} onClick={onDisconnect}>연결 해제</button>
    </>:configured?<><p>기존 Supabase 계정으로 로그인하면 PC와 모바일에서 같은 시안을 열 수 있어요.</p>
      <form onSubmit={e=>{e.preventDefault();void run(()=>onConnect(email.trim(),password,project))}}>
        <label>이메일<input type="email" value={email} autoComplete="username" required onChange={e=>setEmail(e.target.value)}/></label>
        <label>비밀번호<input type="password" value={password} autoComplete="current-password" required onChange={e=>setPassword(e.target.value)}/></label>
        <button className="wide primary" type="submit" disabled={busy}>{busy?'연결 중…':'클라우드 연결'}</button>
      </form></>:<p>클라우드 연결 설정이 필요해요. 기존 기기 저장은 계속 사용할 수 있어요.</p>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
