import { parse, type Project } from './project.ts'
import { readTour, saveTour } from './store.ts'

const url = String(import.meta.env.VITE_HOME_STUDIO_SUPABASE_URL ?? '').replace(/\/$/, '')
const key = String(import.meta.env.VITE_HOME_STUDIO_SUPABASE_KEY ?? '')
export const cloudConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key.startsWith('sb_publishable_')
const sessionKey = 'home-studio-auth-v1'
const cacheKey = (id:string) => 'home-studio-cloud-v1:'+id
type Session = {access_token:string;refresh_token:string;expires_at:number;user:{id:string;email?:string}}
type Row = {document:Project;revision:number}
type Cache = {project:Project;revision:number;dirty:boolean}
export type CloudStatus = 'local'|'syncing'|'synced'|'pending'|'offline'|'conflict'|'error'
function sessionFromStorage():Session|undefined {
  try {
    const s=JSON.parse(localStorage.getItem(sessionKey)??'null') as Session|null
    return s?.user?.id && s.access_token && s.refresh_token ? s : undefined
  } catch { return undefined }
}
function rememberSession(s:Session) {localStorage.setItem(sessionKey,JSON.stringify(s))}
export function forgetCloud(){localStorage.removeItem(sessionKey)}
async function authToken(body:Record<string,string>,grant:'password'|'refresh_token'):Promise<Session> {
  const response=await fetch(url+'/auth/v1/token?grant_type='+grant,{
    method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)
  })
  if(!response.ok)throw Error(grant==='password'?'로그인에 실패했어요. 기존 Supabase 계정의 이메일과 비밀번호를 확인해 주세요.':'클라우드 로그인 세션을 갱신하지 못했어요.')
  const s=await response.json()
  if(!s.user?.id||!s.access_token||!s.refresh_token)throw Error('로그인 정보를 확인할 수 없어요.')
  return {...s,expires_at:s.expires_at??Math.floor(Date.now()/1000)+Number(s.expires_in??3600)}
}
class Client {
  constructor(private session:Session){}
  get id(){return this.session.user.id}
  get email(){return this.session.user.email??''}
  private async token(){
    const refresh=async()=>{
      const stored=sessionFromStorage()
      if(stored?.user.id===this.id&&stored.expires_at>this.session.expires_at)this.session=stored
      if(this.session.expires_at>Date.now()/1000+90)return this.session.access_token
      this.session=await authToken({refresh_token:this.session.refresh_token},'refresh_token')
      rememberSession(this.session)
      return this.session.access_token
    }
    return navigator.locks ? navigator.locks.request('home-studio-auth:'+this.id,refresh) : refresh()
  }
  async request(path:string,init:RequestInit={}){
    const token=await this.token()
    const r=await fetch(url+path,{...init,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...init.headers},signal:AbortSignal.timeout(20000)})
    return r
  }
  async rows(method:'GET'|'POST'|'PATCH',query:string,body?:unknown):Promise<Row[]> {
    const r=await this.request('/rest/v1/projects?'+query,{method,headers:{'Accept-Profile':'home_studio','Content-Profile':'home_studio',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)})
    if(r.status===409)return []
    if(!r.ok)throw Error('클라우드 요청 실패 ('+r.status+')')
    return await r.json()
  }
  async load(){return (await this.rows('GET','select=document,revision&user_id=eq.'+encodeURIComponent(this.id)))[0]}
  async write(c:Cache){
    if(new TextEncoder().encode(JSON.stringify(c.project)).length>5_000_000)throw Error('인테리어 데이터가 5MB 한도에 가까워졌어요. 기기에는 저장되어 있습니다.')
    const select='select=document,revision'
    if(c.revision===0)return (await this.rows('POST',select,{user_id:this.id,document:c.project}))[0]
    return (await this.rows('PATCH',select+'&user_id=eq.'+encodeURIComponent(this.id)+'&revision=eq.'+c.revision,{document:c.project}))[0]
  }
}
const normalized=(p:Project)=>parse(JSON.stringify(p))
export class CloudStore {
  private timer=0
  private running:Promise<void>|undefined
  private disk=Promise.resolve()
  private stopped=false
  private listener?: (s:CloudStatus)=>void
  private remoteListener?: (p:Project)=>void
  status:CloudStatus
  constructor(private client:Client,private cache:Cache){
    this.status=cache.dirty?'pending':'synced'
  }
  get userId(){return this.client.id}
  get email(){return this.client.email}
  get project(){return this.cache.project}
  subscribe(status:(s:CloudStatus)=>void, remote:(p:Project)=>void){
    this.listener=status;this.remoteListener=remote;status(this.status)
    return ()=>{this.listener=undefined;this.remoteListener=undefined}
  }
  private state(s:CloudStatus){this.status=s;this.listener?.(s)}
  private writeDisk(){
    const snapshot=this.cache
    const next=this.disk.catch(()=>{}).then(()=>saveTour(cacheKey(this.userId),snapshot))
    this.disk=next
    return next
  }
  async persist(p:Project){
    if(this.stopped)return
    if(JSON.stringify(p)===JSON.stringify(this.cache.project))return
    this.cache={...this.cache,project:p,dirty:true}
    if(this.status!=='conflict')this.state('pending')
    await this.writeDisk()
    window.clearTimeout(this.timer)
    if(!this.stopped&&this.status!=='conflict')this.timer=window.setTimeout(()=>void this.refresh(),800)
  }
  async refresh(){
    if(this.stopped||this.status==='conflict')return
    if(this.running)return this.running
    this.running=this.doRefresh().finally(()=>{this.running=undefined})
    return this.running
  }
  private async doRefresh(){
    const snapshot=this.cache
    try{
      if(snapshot.dirty){
        await this.writeDisk()
        this.state('syncing')
        const written=await this.client.write(snapshot)
        if(this.stopped)return
        if(!written){this.state('conflict');return}
        const changed=this.cache.project!==snapshot.project
        this.cache={project:this.cache.project,revision:written.revision,dirty:changed}
        await this.writeDisk()
        this.state(changed?'pending':'synced')
        if(changed){window.clearTimeout(this.timer);this.timer=window.setTimeout(()=>void this.refresh(),800)}
      }else{
        const remote=await this.client.load()
        if(this.stopped||this.cache.dirty)return
        if(!remote){this.state('conflict');return}
        if(remote.revision!==this.cache.revision){
          this.cache={project:normalized(remote.document),revision:remote.revision,dirty:false}
          await this.writeDisk()
          this.remoteListener?.(this.cache.project)
        }
        this.state('synced')
      }
    }catch{if(!this.stopped)this.state(navigator.onLine?'error':'offline')}
  }
  async useRemote(){
    if(this.running)await this.running
    const remote=await this.client.load()
    if(!remote)throw Error('서버에 저장된 시안이 없어요.')
    await saveTour(cacheKey(this.userId)+':conflict:'+Date.now(),this.cache)
    this.cache={project:normalized(remote.document),revision:remote.revision,dirty:false}
    await this.writeDisk()
    this.state('synced');this.remoteListener?.(this.cache.project)
  }
  async keepLocal(){
    if(this.running)await this.running
    const remote=await this.client.load()
    if(remote)await saveTour(cacheKey(this.userId)+':conflict-remote:'+Date.now(),remote)
    this.cache={...this.cache,revision:remote?.revision??0,dirty:true}
    await this.writeDisk()
    this.state('pending')
    await this.refresh()
  }
  stop(){this.stopped=true;window.clearTimeout(this.timer);this.listener=undefined;this.remoteListener=undefined}
}
async function readCache(id:string){
  const c=await readTour<Cache>(cacheKey(id))
  return c?{...c,project:normalized(c.project)}:undefined
}
export async function connectCloud(email:string,password:string,guest:Project){
  if(!cloudConfigured)throw Error('클라우드 설정이 아직 연결되지 않았어요.')
  const session=await authToken({email,password},'password')
  const client=new Client(session)
  rememberSession(session)
  try{
    const remote=await client.load(), existing=await readCache(client.id)
    if(existing?.dirty){
      const store=new CloudStore(client,existing)
      if((remote?.revision??0)!==existing.revision)store.status='conflict'
      return store
    }
    if(remote){
      const cache={project:normalized(remote.document),revision:remote.revision,dirty:false}
      await saveTour(cacheKey(client.id),cache)
      return new CloudStore(client,cache)
    }
    if(!window.confirm('이 계정에는 저장된 시안이 없어요. 현재 기기의 인테리어를 최초 클라우드 시안으로 저장할까요? (기존 기기 저장본 유지)')){
      forgetCloud();return undefined
    }
    const cache={project:guest,revision:0,dirty:true}
    await saveTour(cacheKey(client.id),cache)
    return new CloudStore(client,cache)
  }catch(e){forgetCloud();throw e}
}
export async function restoreCloud(){
  if(!cloudConfigured)return undefined
  const session=sessionFromStorage()
  if(!session)return undefined
  const client=new Client(session), cache=await readCache(client.id)
  if(cache)return new CloudStore(client,cache)
  const remote=await client.load()
  if(!remote){forgetCloud();return undefined}
  const next={project:normalized(remote.document),revision:remote.revision,dirty:false}
  await saveTour(cacheKey(client.id),next)
  return new CloudStore(client,next)
}
