import { useEffect, useState, type RefObject } from 'react'
import { Map as MapIcon, Minus, Plus, ChevronDown, ChevronUp, Focus } from 'lucide-react'
import { corners } from './architecture.ts'
import { conePath, mapBounds, roomAt, roomList, type MapPlan, type MapPose, type MapStation, type MapItem } from './map-data.ts'
import type { View } from './view.ts'
import './space-studio.css'
import './navigation-map.css'

const points=(r:Parameters<typeof corners>[0])=>corners(r).map(p=>p.x+','+p.y).join(' ')
type MapProps={house:MapPlan;items?:MapItem[];selected:string;onSelect?:(id:string)=>void;pose?:MapPose;mirrorPreview?:boolean;zoom?:number;allowed?:readonly string[];stations?:MapStation[];activeStation?:string;navigation?:boolean;disabled?:boolean}
export function SpaceMap({house,items=[],selected,onSelect,pose,mirrorPreview=false,zoom=1,allowed,stations=[],activeStation,navigation=false,disabled=false}:MapProps) {
  const rooms=roomList(house),selectedRoom=rooms.find(r=>r.id===selected)
  const bounds=mapBounds(house,zoom,pose?.walk?pose:selectedRoom,mirrorPreview)
  const flip=mirrorPreview
  const selectable=(id:string)=>!!onSelect&&!disabled&&(!allowed||allowed.includes(id))
  const select=(id:string)=>{if(selectable(id))onSelect?.(id)}
  return <svg className="space-map" viewBox={[bounds.x,bounds.y,bounds.w,bounds.h].join(' ')} aria-label={onSelect?'공간 선택 평면도':'평면 방향 미리보기'}>
    <g transform={flip?'translate('+house.w+' 0) scale(-1 1)':undefined}>
      {house.rooms.map(r=><polygon key={r.id} points={points(r)} fill={selected===r.id?'#dce9ff':r.mat==='oak'?'#eee8df':'#e2e8eb'} stroke="#aab4bc" strokeWidth="40"/>)}
      {house.parts.filter(p=>(p.role==='wall'||p.role==='frame')&&p.z===0).map(p=><polygon key={p.id} points={points(p)} fill="#8997a3"/>)}
      {house.builtIns?.filter(b=>!b.hidden).map(b=><polygon key={b.id} points={points(b)} fill="#fff" stroke="#a7b1b8" strokeWidth="28"/>)}
      {items.map(f=><polygon key={f.id} points={points(f)} fill={f.color||'#c4b9a9'} stroke="#8997a3" strokeWidth="24" opacity=".85"/>)}
      {rooms.map(r=><polygon key={r.id} points={points(r)} className={selected===r.id?'space-region selected':'space-region'} role={selectable(r.id)?'button':undefined} tabIndex={selectable(r.id)?0:undefined} aria-label={selectable(r.id)?(navigation?'미니맵에서 ':'')+r.name+' 이동':undefined} aria-pressed={selectable(r.id)?selected===r.id:undefined} onClick={()=>select(r.id)} onKeyDown={e=>{if(selectable(r.id)&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select(r.id)}}}/>)}
      {stations.filter(s=>s.id!==(activeStation??selected)).map(s=>{
        const enabled=!!onSelect&&!disabled
        return <g key={s.id} className="map-station" role={enabled?'button':undefined} tabIndex={enabled?0:undefined}
          aria-label={enabled?'촬영 지점 '+(s.label??s.id):undefined}
          onClick={()=>{if(enabled)onSelect?.(s.id)}} onKeyDown={e=>{if(enabled&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onSelect?.(s.id)}}}>
          <circle cx={s.x} cy={s.y} r={235} fill="transparent"/><circle cx={s.x} cy={s.y} r={125} fill="#657487" stroke="white" strokeWidth="45"/>
        </g>
      })}
      {pose?.walk&&<g className="map-pose" data-x={Math.round(pose.x)} data-y={Math.round(pose.y)} data-yaw={pose.yaw.toFixed(3)} transform={'translate('+pose.x+' '+pose.y+') rotate('+pose.yaw*180/Math.PI+')'} pointerEvents="none"><path d={conePath(pose.fov)} fill="#245ee3" opacity=".29"/><path d="M0 -205 L-135 135 L0 80 L135 135Z" fill="#245ee3" stroke="#fff" strokeWidth="35" strokeLinejoin="round"/></g>}
    </g>
    {rooms.map(r=><text key={r.id} x={flip?house.w-r.x:r.x} y={r.y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(350,Math.max(180,r.w/(r.name.length+1)))} fontWeight={selected===r.id?700:500} fill={selected===r.id?'#205ce4':'#485663'} stroke="#fff" strokeWidth="65" paintOrder="stroke" opacity={allowed&&!allowed.includes(r.id) ? .55 : 1} pointerEvents="none">{r.name}</text>)}
  </svg>
}
export function useViewPose(view:RefObject<View|null>) {
  const [pose,setPose]=useState<MapPose>()
  useEffect(()=>{
    const v=view.current
    if(!v)return
    return v.subscribePose(setPose)
  },[view])
  return pose
}
type NavProps=Omit<MapProps,'navigation'|'zoom'> & {label:string;note?:string;className?:string}
export function NavigationMap({label,note,className='',...props}:NavProps) {
  const [folded,fold]=useState(()=>matchMedia('(max-width: 620px), (max-height: 490px)').matches)
  const [zoom,setZoom]=useState(1)
  return <div className={'navigation-map '+className+(folded?' folded':'')} role="group" aria-label="이동 미니맵">
    <button className="navigation-map-toggle" type="button" aria-expanded={!folded} onClick={()=>fold(v=>!v)} aria-label={folded?'미니맵 펼치기':'미니맵 접기'}>
      <MapIcon/><span><b>{label}</b><small>미니맵</small></span>{folded?<ChevronDown/>:<ChevronUp/>}
    </button>
    {!folded&&<>
      <SpaceMap {...props} zoom={zoom} navigation/>
      <div className="navigation-map-footer">
        <small>{note??'공간을 눌러 이동'}</small>
        <div className="navigation-map-zoom">
          <button type="button" disabled={zoom<=1} title="미니맵 축소" aria-label="미니맵 축소" onClick={()=>setZoom(v=>Math.max(1,Math.round((v-.4)*10)/10))}><Minus/></button>
          <button type="button" title="미니맵 전체 보기" aria-label="미니맵 전체 보기" onClick={()=>setZoom(1)}><Focus/></button>
          <button type="button" disabled={zoom>=2.2} title="미니맵 확대" aria-label="미니맵 확대" onClick={()=>setZoom(v=>Math.min(2.2,Math.round((v+.4)*10)/10))}><Plus/></button>
        </div>
      </div>
    </>}
  </div>
}
export function WalkNavigationMap({house,items,view,onSelect}:{house:MapPlan;items:MapItem[];view:RefObject<View|null>;onSelect:(id:string)=>void}) {
  const pose=useViewPose(view),current=pose?.walk?roomAt(house,pose):undefined
  return <NavigationMap className="walk-navigation-map" house={house} items={items} selected={current?.id??''} pose={pose?.walk?pose:undefined} onSelect={onSelect} label={current?.name??'실시간 3D'} />
}
