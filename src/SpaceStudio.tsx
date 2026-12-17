import { useEffect, useState, type RefObject } from 'react'
import { Bath, BedDouble, CookingPot, DoorOpen, LayoutGrid, Map, Settings2, Sofa, Sun, WashingMachine, Shirt, Archive, ChevronRight, PersonStanding, Layers, FlipHorizontal2, TriangleAlert } from 'lucide-react'
import { corners, doorNames, type House, type BuiltIn } from './architecture.ts'
import type { Item } from './project.ts'
import type { Asset } from './assets.ts'
import type { View } from './view.ts'
import { PlanStudio } from './PlanStudio.tsx'
import './space-studio.css'

export type SpaceTab = 'browse' | 'view' | 'edit'
export const roomList = (h:House) => h.rooms.filter(r=>!['niche','utilityNorth'].includes(r.id))
const doorRooms:Record<string,string> = {'west.3770':'entry','bed-n.1860':'west','bed-n.4540':'east','bath-s.3550':'bath','utility-e.1250':'utility','suite-w.3810':'master','ensuite-e.2840':'ensuite'}
const partitionRooms:Record<string,string[]> = {'bed-divider.4950':['west','east'],'east-s.3240':['east','balcony'],'dressing.11140':['dress'],'entry-s.210':['storage','entry'],'entry-s.2040':['pantry','entry'],'utility-divider.850':['utility'],'utility-inner.5120':['utility','utilityNorth']}
export function roomsForBuiltIn(b:BuiltIn,h:House):string[] {
  if(partitionRooms[b.id]) return partitionRooms[b.id]
  const rules:[string,string][]=[['main-','bath'],['en-','ensuite'],['dress-','dress'],['counter-','kitchen'],['storage-','storage'],['pantry-','pantry'],['bedding-','pantry'],['closet-','closet'],['utility-','utility'],['fridge-','kitchen']]
  const known=rules.find(([prefix])=>b.id.startsWith(prefix))
  if(known)return [known[1]]
  const room=[...roomList(h)].sort((a,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(c.x-b.x,c.y-b.y))[0]
  return room?[room.id]:[]
}
const roomIcon=(id:string)=>id==='living'?Sofa:id==='kitchen'?CookingPot:['bath','ensuite'].includes(id)?Bath:['west','east','master'].includes(id)?BedDouble:id==='entry'?DoorOpen:id==='balcony'?Sun:id==='utility'?WashingMachine:id==='dress'?Shirt:['storage','pantry','closet'].includes(id)?Archive:LayoutGrid
const points=(r:Parameters<typeof corners>[0])=>corners(r).map(p=>p.x+','+p.y).join(' ')
type Pose={x:number;y:number;yaw:number;walk:boolean}
function BuiltInPreview({b}:{b:BuiltIn}) {
  const id=b.id,partition=b.kind==='partition',oak='#c3a17e',edge='#95a2a9',white='#fffefa'
  return <svg viewBox="0 0 64 64" aria-hidden="true">
    {partition?<><path d="M12 49 V12 L52 18 V54Z" fill={b.mode==='wall'?'#ded8ce':'#dcecf2'} stroke={edge} strokeWidth="2" opacity={b.hidden ? .35 : 1}/><path d="M20 40 L40 20" stroke="white" strokeWidth="3"/></>:
    id.endsWith('-wc')?<><rect x="13" y="10" width="20" height="28" rx="4" fill={white} stroke={edge}/><path d="M20 32 H52 Q55 43 39 51 L42 55 H21 L26 46Z" fill={white} stroke={edge}/><ellipse cx="38" cy="32" rx="16" ry="6" fill="#dce5e8" stroke={edge}/></>:
    id.endsWith('-basin')||id==='counter-n'?<><path d="M10 25 H54 V50 H10Z" fill={id==='counter-n'?oak:white} stroke={edge}/><path d="M7 23 L15 15 H49 L57 23 V29 H7Z" fill={white} stroke={edge}/><ellipse cx="32" cy="22" rx="16" ry="5" fill="#dce5e8"/><path d="M32 19 V9 H39 V14" stroke={edge} strokeWidth="3" fill="none" strokeLinecap="round"/></>:
    id.endsWith('-tub')?<><path d="M7 25 H57 L51 50 H13Z" fill={white} stroke={edge}/><path d="M7 25 L14 16 H50 L57 25 L51 30 H13Z" fill={white} stroke={edge}/><ellipse cx="32" cy="23" rx="20" ry="5" fill="#dce5e8"/></>:
    id.startsWith('counter-')?<><path d="M10 19 H54 V52 H10Z" fill={oak} stroke={edge}/><path d="M8 15 H56 V23 H8Z" fill={white} stroke={edge}/><path d="M32 24 V52 M19 32 H26 M38 32 H45" stroke="#8f7861" strokeWidth="2"/></>:
    id.includes('shelf')||id.includes('pantry')?<><rect x="12" y="9" width="40" height="46" fill="#d8c6ae" stroke={edge}/><path d="M12 22 H52 M12 37 H52 M12 49 H52" stroke="#9a836b" strokeWidth="3"/></>:
    <><rect x="13" y="9" width="38" height="46" rx="2" fill={id.startsWith('utility-')?'#d7dce0':'#d8c6ae'} stroke={edge}/><path d="M32 9 V55 M27 31 H29 M35 31 H37" stroke="#9a836b" strokeWidth="2"/></>}
  </svg>
}
export function SpaceMap({house,items,selected,onSelect,pose,mirrorPreview=false}:{house:House;items:Item[];selected:string;onSelect?:(id:string)=>void;pose?:Pose;mirrorPreview?:boolean}) {
  const rooms=roomList(house)
  const extent=house.rooms.flatMap(corners)
  const minX=Math.min(0,...extent.map(p=>p.x))-180,minY=Math.min(0,...extent.map(p=>p.y))-180
  const w=Math.max(house.w,...extent.map(p=>p.x))-minX+180,d=Math.max(house.d,...extent.map(p=>p.y))-minY+180
  const flip=mirrorPreview
  return <svg className="space-map" viewBox={[minX,minY,w,d].join(' ')} aria-label={onSelect?'공간 선택 평면도':'평면 방향 미리보기'}>
    <g transform={flip?'translate('+house.w+' 0) scale(-1 1)':undefined}>
      {house.rooms.map(r=><polygon key={r.id} points={points(r)} fill={selected===r.id?'#dce9ff':r.mat==='oak'?'#eee8df':'#e2e8eb'} stroke="#aab4bc" strokeWidth="40"/>)}
      {house.parts.filter(p=>p.role==='wall'&&p.z===0).map(p=><polygon key={p.id} points={points(p)} fill="#8997a3"/>)}
      {house.builtIns.filter(b=>!b.hidden).map(b=><polygon key={b.id} points={points(b)} fill="#fff" stroke="#a7b1b8" strokeWidth="28"/>)}
      {items.map(f=><polygon key={f.id} points={points(f)} fill={f.color||'#c4b9a9'} stroke="#8997a3" strokeWidth="24" opacity=".85"/>)}
      {rooms.map(r=><polygon key={r.id} points={points(r)} className={selected===r.id?'space-region selected':'space-region'} role={onSelect?'button':undefined} tabIndex={onSelect?0:undefined} aria-label={onSelect?r.name+' 이동':undefined} aria-pressed={onSelect?selected===r.id:undefined} onClick={()=>onSelect?.(r.id)} onKeyDown={e=>{if(onSelect&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onSelect(r.id)}}}/>)}
      {pose?.walk&&<g transform={'translate('+pose.x+' '+pose.y+') rotate('+pose.yaw*180/Math.PI+')'} pointerEvents="none"><path d="M0 0 L-310 -620 L310 -620 Z" fill="#245ee3" opacity=".25"/><circle r="140" fill="#245ee3" stroke="white" strokeWidth="45"/></g>}
    </g>
    {rooms.map(r=><text key={r.id} x={flip?house.w-r.x:r.x} y={r.y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(350,Math.max(180,r.w/(r.name.length+1)))} fontWeight={selected===r.id?700:500} fill={selected===r.id?'#205ce4':'#485663'} stroke="#fff" strokeWidth="65" paintOrder="stroke" pointerEvents="none">{r.name}</text>)}
  </svg>
}
function WallPreview({height}:{height:number}) {
  return <svg viewBox="0 0 128 100" aria-hidden="true"><path d="M10 62 L64 38 L118 62 L64 91Z" fill="#ded1bd" stroke="#b3aa9e"/><path d={'M10 62 L64 38 V'+(38-height)+' L10 '+(62-height)+'Z'} fill="#fff" stroke="#aab4bc"/><path d={'M64 38 L118 62 V'+(62-height)+' L64 '+(38-height)+'Z'} fill="#d9e1e5" stroke="#aab4bc"/><path d="M29 63 L48 54 L67 63 L48 72Z" fill="#aebcc3"/><path d="M29 63 V54 L48 45 L67 54 V63 L48 64Z" fill="#dce4e6" stroke="#a7b4ba"/><ellipse cx="79" cy="73" rx="13" ry="6" fill="#fff" stroke="#b9b0a2"/></svg>
}
function DoorPreview({open,hit}:{open:boolean;hit:boolean}) {
  return <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 12 H52 V52 M12 12 V52" fill="none" stroke="#a4aeb5" strokeWidth="4"/><path d="M12 12 A40 40 0 0 1 52 52" fill="none" stroke={hit?'#d74134':'#aab4bc'} strokeDasharray="3 3"/><path d={open?'M12 52 L46 23':'M12 52 V12'} stroke={hit?'#d74134':'#a58b6c'} strokeWidth="5" strokeLinecap="round"/></svg>
}
type Props={house:House;items:Item[];assets:Asset[];view:RefObject<View|null>;tab:SpaceTab;setTab:(tab:SpaceTab)=>void;room:string;setRoom:(id:string)=>void;move:(id:string)=>void;cut:number;setCut:(n:number)=>void;mirrored:boolean;flip:()=>void;labels:boolean;setLabels:(v:boolean)=>void;lid:boolean;setLid:(v:boolean)=>void;residents:{woman:boolean;man:boolean};setResident:(key:'woman'|'man',v:boolean)=>void;toggleDoor:(id:string)=>void;toggleCover:()=>void;edit:(id:string)=>void;resetBuiltIns:()=>void;hasEdits:boolean}
export function SpaceStudio(p:Props) {
  const {house,items,view,tab,room}=p
  const rooms=roomList(house), chosen=rooms.find(r=>r.id===room)
  const [pose,setPose]=useState<Pose>()
  useEffect(()=>{
    const v=view.current
    if(!v)return
    return v.subscribePose(setPose)
  },[view])
  const navigate=(id:string)=>{p.setRoom(id);p.move(id)}
  const current=pose?.walk?rooms.find(r=>Math.abs(pose.x-r.x)<=r.w/2&&Math.abs(pose.y-r.y)<=r.d/2):undefined
  const showAll=!chosen
  const doors=house.doors.filter(d=>showAll||doorRooms[d.id]===room)
  const builtIns=house.builtIns.filter(b=>showAll||roomsForBuiltIn(b,house).includes(room))
  const cover=showAll||['entry','storage'].includes(room)
  return <div className="space-studio">
    <nav className="space-tabs" aria-label="공간 메뉴">
      {([['browse','둘러보기',Map],['view','보기 설정',Settings2],['edit','공간 편집',Layers]] as const).map(([id,label,Icon])=><button key={id} type="button" aria-pressed={tab===id} className={tab===id?'on':''} onClick={()=>p.setTab(id)}><Icon/>{label}</button>)}
    </nav>
    {tab==='browse'&&<>
      <div className="space-heading"><h3>우리집 평면도</h3><button type="button" className="space-subtle" onClick={()=>p.move('')}>전체 보기</button></div>
      <SpaceMap house={house} items={items} selected={room} onSelect={navigate} pose={pose}/>
      <p className="space-help">{current?'현재 위치: '+current.name+' · ':''}공간을 누르면 해당 위치로 이동해요.</p>
      <div className="space-room-grid">{rooms.map(r=>{const Icon=roomIcon(r.id);return <button key={r.id} type="button" aria-pressed={room===r.id} className={room===r.id?'on':''} onClick={()=>navigate(r.id)}><Icon/><span>{r.name}</span></button>})}</div>
      {chosen&&<div className="space-selected"><div><b>{chosen.name}</b><small>{Math.round(chosen.w)} × {Math.round(chosen.d)} mm</small></div><button type="button" onClick={()=>p.setTab('edit')}>편집 <ChevronRight/></button></div>}
    </>}
    {tab==='view'&&<>
      <h3>벽 높이</h3><div className="space-choices">{[150,1150,0].map((n,i)=><button key={n} type="button" className={p.cut===n?'on':''} aria-pressed={p.cut===n} onClick={()=>p.setCut(n)}><WallPreview height={[6,20,34][i]}/>{['낮게','절반','전체'][i]}</button>)}</div>
      <h3>화면 표시</h3>
      {([{label:'공간 이름',checked:p.labels,change:p.setLabels,Icon:Map},{label:'천장 덮기',checked:p.lid,change:p.setLid,Icon:Layers},{label:'여성 캐릭터 (163cm)',checked:p.residents.woman,change:(v:boolean)=>p.setResident('woman',v),Icon:PersonStanding},{label:'남성 캐릭터 (182cm)',checked:p.residents.man,change:(v:boolean)=>p.setResident('man',v),Icon:PersonStanding}]).map(({label,checked,change,Icon})=><label className="space-switch" key={label}><Icon/><span>{label}</span><input type="checkbox" checked={checked} onChange={e=>change(e.target.checked)}/></label>)}
      <h3>평면 방향</h3><div className="space-choices two">{[true,false].map(left=><button key={String(left)} type="button" aria-pressed={p.mirrored===left} className={p.mirrored===left?'on':''} onClick={()=>{if(p.mirrored!==left)p.flip()}}><SpaceMap house={house} items={[]} selected="master" mirrorPreview={p.mirrored!==left}/>{left?'안방 왼쪽':'안방 오른쪽'}</button>)}</div>
      <button className="wide" type="button" aria-pressed={p.mirrored} onClick={p.flip}><FlipHorizontal2/>좌우 뒤집기</button><p className="space-help">모든 시안의 가구와 문 방향도 함께 바뀌어요.</p>
    </>}
    {tab==='edit'&&<>
      <label className="space-filter">편집할 공간<select value={chosen?.id??''} onChange={e=>p.setRoom(e.target.value)}><option value="">전체 공간</option>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      {chosen&&<div className="space-selected"><div><b>{chosen.name}</b><small>{Math.round(chosen.w)} × {Math.round(chosen.d)} mm · 벽 중심선 기준</small></div><button type="button" onClick={()=>p.move(chosen.id)}>보기 <ChevronRight/></button></div>}
      <h3>문 · 가림막</h3>
      {cover&&<button type="button" className="space-action" onClick={p.toggleCover}><Archive/><span>{view.current?.isBayCoverOpen()?'분리수거함 가림막 내리기':'분리수거함 가림막 올리기'}<small>{view.current?.isBayCoverOpen()?'열림':'닫힘'}</small></span><ChevronRight/></button>}
      {doors.map(d=>{const open=view.current?.isDoorOpen(d.id)??true,hits=view.current?.doorCollisions(d.id)??[];return <button type="button" className={'space-action'+(hits.length?' collision':'')} key={d.id} aria-pressed={open} onClick={()=>p.toggleDoor(d.id)}><DoorPreview open={open} hit={!!hits.length}/><span>{doorNames[d.id]??d.id} 문<small>{open?'열림':'닫힘'} · {hits.length?'충돌 ('+hits.join(', ')+')':'간섭 없음'}</small></span>{hits.length?<TriangleAlert/>:<ChevronRight/>}</button>})}
      {!cover&&!doors.length&&<p className="space-help">이 공간에는 작동할 문이 없어요.</p>}
      <h3>기존 설비 · 유리벽</h3>
      {builtIns.map(b=>{return <button type="button" className="space-action" key={b.id} onClick={()=>p.edit(b.id)}><BuiltInPreview b={b}/><span>{b.name}<small>{b.hidden?(b.kind==='partition'?'철거 · 개방':'숨김'):b.mode==='wall'?'일반 벽':b.edited?'수정됨':Math.round(b.w)+' × '+Math.round(b.d)+' mm'}</small></span><ChevronRight/></button>})}
      {!builtIns.length&&<p className="space-help">이 공간에 등록된 기존 설비가 없어요.</p>}
      {p.hasEdits&&<button className="wide" onClick={p.resetBuiltIns}>기존 요소 모두 원래대로</button>}
    </>}
    <details className="space-plan"><summary>도면 관리</summary><p className="space-help">새 도면을 별도로 분석하고 검토해요.</p><PlanStudio assets={p.assets}/></details>
  </div>
}
