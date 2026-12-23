import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { Map as MapIcon, Minus, Plus, ChevronDown, ChevronUp, Focus, GripHorizontal } from 'lucide-react'
import { corners } from './architecture.ts'
import { conePath, mapBounds, roomAt, roomList, type MapPlan, type MapPose, type MapStation, type MapItem } from './map-data.ts'
import type { View } from './view.ts'
import './space-studio.css'
import './navigation-map.css'

const points=(r:Parameters<typeof corners>[0])=>corners(r).map(p=>p.x+','+p.y).join(' ')
type MapProps={house:MapPlan;items?:MapItem[];selected:string;onSelect?:(id:string)=>void;pose?:MapPose;mirrorPreview?:boolean;zoom?:number;allowed?:readonly string[];stations?:MapStation[];activeStation?:string;navigation?:boolean;disabled?:boolean;dark?:boolean}
export function SpaceMap({house,items=[],selected,onSelect,pose,mirrorPreview=false,zoom=1,allowed,stations=[],activeStation,navigation=false,disabled=false,dark=false}:MapProps) {
  const rooms=roomList(house),selectedRoom=rooms.find(r=>r.id===selected)
  const bounds=mapBounds(house,zoom,pose?.walk?pose:selectedRoom,mirrorPreview)
  const flip=mirrorPreview
  const selectable=(id:string)=>!!onSelect&&!disabled&&(!allowed||allowed.includes(id))
  const select=(id:string)=>{if(selectable(id))onSelect?.(id)}
  return <svg className={dark?'space-map dark':'space-map'} viewBox={[bounds.x,bounds.y,bounds.w,bounds.h].join(' ')} aria-label={onSelect?'공간 선택 평면도':'평면 방향 미리보기'}>
    <g transform={flip?'translate('+house.w+' 0) scale(-1 1)':undefined}>
      {house.rooms.map(r=><polygon key={r.id} points={points(r)} fill={dark?(selected===r.id?'rgba(96,165,250,0.28)':r.mat==='oak'?'rgba(255,255,255,0.09)':'rgba(255,255,255,0.045)'):(selected===r.id?'#dce9ff':r.mat==='oak'?'#eee8df':'#e2e8eb')} stroke={dark?'rgba(255,255,255,0.22)':'#aab4bc'} strokeWidth="40"/>)}
      {house.parts.filter(p=>(p.role==='wall'||p.role==='frame')&&p.z===0).map(p=><polygon key={p.id} points={points(p)} fill={dark?'rgba(255,255,255,0.7)':'#8997a3'}/>)}
      {house.builtIns?.filter(b=>!b.hidden).map(b=><polygon key={b.id} points={points(b)} fill={dark?'rgba(255,255,255,0.16)':'#fff'} stroke={dark?'rgba(255,255,255,0.34)':'#a7b1b8'} strokeWidth="28"/>)}
      {items.map(f=><polygon key={f.id} points={points(f)} fill={f.color||'#c4b9a9'} stroke={dark?'rgba(255,255,255,0.35)':'#8997a3'} strokeWidth="24" opacity=".85"/>)}
      {rooms.map(r=><polygon key={r.id} points={points(r)} className={selected===r.id?'space-region selected':'space-region'} role={selectable(r.id)?'button':undefined} tabIndex={selectable(r.id)?0:undefined} aria-label={selectable(r.id)?(navigation?'미니맵에서 ':'')+r.name+' 이동':undefined} aria-pressed={selectable(r.id)?selected===r.id:undefined} onClick={()=>select(r.id)} onKeyDown={e=>{if(selectable(r.id)&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select(r.id)}}}/>)}
      {stations.filter(s=>s.id!==(activeStation??selected)).map(s=>{
        const enabled=!!onSelect&&!disabled
        return <g key={s.id} className="map-station" role={enabled?'button':undefined} tabIndex={enabled?0:undefined}
          aria-label={enabled?'촬영 지점 '+(s.label??s.id):undefined}
          onClick={()=>{if(enabled)onSelect?.(s.id)}} onKeyDown={e=>{if(enabled&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onSelect?.(s.id)}}}>
          <title>{s.label??s.id}</title>
          <circle cx={s.x} cy={s.y} r={235} fill="transparent"/><circle cx={s.x} cy={s.y} r={125} fill={dark?'#cbd5e1':'#657487'} stroke={dark?'rgba(10,13,18,0.88)':'white'} strokeWidth="45"/>
        </g>
      })}
      {pose?.walk&&<g className="map-pose" data-x={Math.round(pose.x)} data-y={Math.round(pose.y)} data-yaw={pose.yaw.toFixed(3)} transform={'translate('+pose.x+' '+pose.y+') rotate('+pose.yaw*180/Math.PI+')'} pointerEvents="none"><path d={conePath(pose.fov)} fill={dark?'#60a5fa':'#245ee3'} opacity={dark?'.38':'.29'}/><path d="M0 -205 L-135 135 L0 80 L135 135Z" fill={dark?'#3b82f6':'#245ee3'} stroke="#fff" strokeWidth="38" strokeLinejoin="round"/></g>}
    </g>
    {rooms.map(r=><text key={r.id} x={flip?house.w-r.x:r.x} y={r.y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(350,Math.max(180,r.w/(r.name.length+1)))} fontWeight={selected===r.id?700:500} fill={dark?(selected===r.id?'#93c5fd':'rgba(241,245,249,0.92)'):(selected===r.id?'#205ce4':'#485663')} stroke={dark?'rgba(10,13,18,0.88)':'#fff'} strokeWidth={dark?'75':'65'} paintOrder="stroke" opacity={allowed&&!allowed.includes(r.id) ? .45 : 1} pointerEvents="none">{r.name}</text>)}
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
type NavProps=Omit<MapProps,'navigation'|'zoom'> & {label:string;note?:string;className?:string;draggable?:boolean;extraFooter?:ReactNode}
export function NavigationMap({label,note,className='',dark=false,draggable=false,extraFooter,...props}:NavProps) {
  const [folded,fold]=useState(()=>matchMedia('(max-width: 620px), (max-height: 490px)').matches)
  const [zoom,setZoom]=useState(1)
  const [pos,setPos]=useState<{x:number;y:number}|null>(null)
  const [dragging,setDragging]=useState(false)
  const [announcement,setAnnouncement]=useState('')
  const rootRef=useRef<HTMLDivElement>(null)
  const dragRef=useRef<{pointerId:number;startX:number;startY:number;offsetX:number;offsetY:number;moved:boolean;target:HTMLElement}|null>(null)

  const clampPos=(left:number,top:number)=>{
    const el=rootRef.current
    const parent=el?.offsetParent as HTMLElement|null
    const pad=8
    const pw=parent?.clientWidth||window.innerWidth
    const ph=parent?.clientHeight||window.innerHeight
    const ew=el?.offsetWidth||0
    const eh=el?.offsetHeight||0
    const maxX=Math.max(pad,pw-ew-pad)
    const maxY=Math.max(pad,ph-eh-pad)
    return {x:Math.round(Math.max(pad,Math.min(left,maxX))),y:Math.round(Math.max(pad,Math.min(top,maxY)))}
  }

  useEffect(()=>{
    if(!draggable||!pos)return
    const reclamp=()=>setPos(prev=>prev?clampPos(prev.x,prev.y):null)
    reclamp()
    window.addEventListener('resize',reclamp)
    return ()=>window.removeEventListener('resize',reclamp)
  },[draggable,folded,!!pos])

  useEffect(()=>{
    if(!announcement)return
    const timer=window.setTimeout(()=>setAnnouncement(''),1000)
    return ()=>window.clearTimeout(timer)
  },[announcement])

  const startDrag=(e:ReactPointerEvent<HTMLElement>,allowInteractive=false)=>{
    if(!draggable||e.button!==0)return
    const target=e.target as HTMLElement
    if(!allowInteractive&&target.closest('button, input, select, textarea, a, .space-region, .map-station'))return
    const el=rootRef.current
    if(!el)return
    const parent=(el.offsetParent as HTMLElement|null)
    const elRect=el.getBoundingClientRect()
    const parentRect=parent?parent.getBoundingClientRect():{left:0,top:0}
    const currentLeft=elRect.left-parentRect.left
    const currentTop=elRect.top-parentRect.top
    dragRef.current={
      pointerId:e.pointerId,
      startX:e.clientX,
      startY:e.clientY,
      offsetX:e.clientX-currentLeft,
      offsetY:e.clientY-currentTop,
      moved:false,
      target:e.currentTarget,
    }
    try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
  }

  const moveDrag=(e:ReactPointerEvent<HTMLElement>)=>{
    const d=dragRef.current
    if(!d||d.pointerId!==e.pointerId)return
    if(!d.moved){
      if(Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<4)return
      d.moved=true
      setDragging(true)
    }
    setPos(clampPos(e.clientX-d.offsetX,e.clientY-d.offsetY))
  }

  const endDrag=(e:ReactPointerEvent<HTMLElement>)=>{
    const d=dragRef.current
    if(!d||d.pointerId!==e.pointerId)return
    if(d.moved){
      setAnnouncement('미니맵 위치가 이동되었습니다.')
    }
    dragRef.current=null
    setDragging(false)
    try{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}catch{}
  }

  const onHandleKeyDown=(e:KeyboardEvent<HTMLButtonElement>)=>{
    if(!draggable)return
    const step=e.shiftKey?40:16
    const delta:{dx:number;dy:number;dir:string}|null=
      e.key==='ArrowLeft'?{dx:-step,dy:0,dir:'왼쪽으로 이동'}:
      e.key==='ArrowRight'?{dx:step,dy:0,dir:'오른쪽으로 이동'}:
      e.key==='ArrowUp'?{dx:0,dy:-step,dir:'위로 이동'}:
      e.key==='ArrowDown'?{dx:0,dy:step,dir:'아래로 이동'}:null
    if(!delta)return
    e.preventDefault()
    const el=rootRef.current
    if(!el)return
    const parent=el.offsetParent as HTMLElement|null
    const elRect=el.getBoundingClientRect()
    const parentRect=parent?parent.getBoundingClientRect():{left:0,top:0}
    const base=pos??{x:elRect.left-parentRect.left,y:elRect.top-parentRect.top}
    setPos(clampPos(base.x+delta.dx,base.y+delta.dy))
    setAnnouncement('미니맵 '+delta.dir)
  }

  const classes=['navigation-map',className,dark?'dark':'',draggable?'draggable':'',dragging?'dragging':'',folded?'folded':''].filter(Boolean).join(' ')
  return <div
    ref={rootRef}
    className={classes}
    style={pos?{left:pos.x,top:pos.y,right:'auto',bottom:'auto'}:undefined}
    role="group"
    aria-label="이동 미니맵"
    onPointerDown={draggable?e=>startDrag(e):undefined}
    onPointerMove={draggable?moveDrag:undefined}
    onPointerUp={draggable?endDrag:undefined}
    onPointerCancel={draggable?endDrag:undefined}
    onLostPointerCapture={draggable?endDrag:undefined}
  >
    <div className="navigation-map-header">
      {draggable?<>
        <button
          type="button"
          className={'navigation-map-drag'+(dragging?' dragging':'')}
          aria-label="미니맵 위치 이동 (드래그 또는 방향키)"
          title="드래그 또는 방향키로 이동 (더블클릭: 기본 위치)"
          onPointerDown={e=>{e.stopPropagation();startDrag(e,true)}}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={onHandleKeyDown}
          onDoubleClick={()=>{setPos(null);setAnnouncement('미니맵이 기본 위치로 돌아갔습니다.')}}
        >
          <GripHorizontal/>
          <MapIcon/>
          <span><b>{label}</b><small>드래그로 이동</small></span>
        </button>
        <button className="navigation-map-toggle compact" type="button" aria-expanded={!folded} onClick={()=>fold(v=>!v)} aria-label={folded?'미니맵 펼치기':'미니맵 접기'}>
          {folded?<ChevronDown/>:<ChevronUp/>}
        </button>
      </>:<button className="navigation-map-toggle" type="button" aria-expanded={!folded} onClick={()=>fold(v=>!v)} aria-label={folded?'미니맵 펼치기':'미니맵 접기'}>
        <MapIcon/><span><b>{label}</b><small>미니맵</small></span>{folded?<ChevronDown/>:<ChevronUp/>}
      </button>}
    </div>
    {!folded&&<>
      <SpaceMap {...props} zoom={zoom} dark={dark} navigation/>
      <div className="navigation-map-footer">
        <small>{note??'공간을 눌러 이동'}</small>
        <div className="navigation-map-actions">
          {extraFooter&&<div className="navigation-map-extra">{extraFooter}</div>}
          <div className="navigation-map-zoom">
            <button type="button" disabled={zoom<=1} title="미니맵 축소" aria-label="미니맵 축소" onClick={()=>setZoom(v=>Math.max(1,Math.round((v-.4)*10)/10))}><Minus/></button>
            <button type="button" title="미니맵 전체 보기" aria-label="미니맵 전체 보기" onClick={()=>setZoom(1)}><Focus/></button>
            <button type="button" disabled={zoom>=2.2} title="미니맵 확대" aria-label="미니맵 확대" onClick={()=>setZoom(v=>Math.min(2.2,Math.round((v+.4)*10)/10))}><Plus/></button>
          </div>
        </div>
      </div>
    </>}
    {draggable&&<div className="navigation-map-sr" aria-live="polite">{announcement}</div>}
  </div>
}
export function WalkNavigationMap({house,items,view,onSelect}:{house:MapPlan;items:MapItem[];view:RefObject<View|null>;onSelect:(id:string)=>void}) {
  const pose=useViewPose(view),current=pose?.walk?roomAt(house,pose):undefined
  return <NavigationMap className="walk-navigation-map" house={house} items={items} selected={current?.id??''} pose={pose?.walk?pose:undefined} onSelect={onSelect} label={current?.name??'실시간 3D'} />
}
