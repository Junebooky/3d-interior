import { corners, type House, type Rect, type Room, type Part } from './architecture.ts'

export type MapPlan = {w:number;d:number;rooms:Room[];parts:Part[];builtIns?:House['builtIns']}
export type MapPose = {x:number;y:number;yaw:number;walk:boolean;fov?:number}
export type MapStation = {id:string;x:number;y:number;label?:string}
export type MapBounds = {x:number;y:number;w:number;h:number}
export const roomList = (h:MapPlan) => h.rooms.filter(r=>!['niche','utilityNorth'].includes(r.id))
export function roomAt(plan:MapPlan,p?:{x:number;y:number}) {
  if(!p)return undefined
  return [...plan.rooms].filter(r=>{
    const a=-r.a*Math.PI/180,dx=p.x-r.x,dy=p.y-r.y
    return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=r.w/2&&Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=r.d/2
  }).sort((a,b)=>a.w*a.d-b.w*b.d)[0]
}
export function mapBounds(plan:MapPlan,zoom=1,center?:{x:number;y:number},mirror=false):MapBounds {
  const pts=plan.rooms.flatMap(corners).map(p=>({x:mirror?plan.w-p.x:p.x,y:p.y}))
  const x=Math.min(0,...pts.map(p=>p.x))-180,y=Math.min(0,...pts.map(p=>p.y))-180
  const w=Math.max(plan.w,...pts.map(p=>p.x))-x+180,h=Math.max(plan.d,...pts.map(p=>p.y))-y+180
  const z=Math.max(1,Math.min(2.4,zoom)),cw=w/z,ch=h/z
  const cx=center?(mirror?plan.w-center.x:center.x):x+w/2,cy=center?.y??y+h/2
  return {x:Math.max(x,Math.min(x+w-cw,cx-cw/2)),y:Math.max(y,Math.min(y+h-ch,cy-ch/2)),w:cw,h:ch}
}
export function sameMapGeometry(a:MapPlan,b:MapPlan) {
  const sig=(p:MapPlan)=>JSON.stringify([p.w,p.d,...[p.rooms,p.parts.filter(v=>v.role==='wall'||v.role==='frame')].map(rows=>rows.map(v=>[v.id,v.x,v.y,v.w,v.d,v.a]).sort((x,y)=>String(x[0]).localeCompare(String(y[0]))))])
  return sig(a)===sig(b)
}
export function conePath(fov=68,r=900) {
  const angle=Math.max(15,Math.min(150,fov))*Math.PI/360,x=r*Math.sin(angle),y=-r*Math.cos(angle)
  return 'M0 0 L'+(-x)+' '+y+' A'+r+' '+r+' 0 0 1 '+x+' '+y+'Z'
}
export type MapItem=Rect&{id:string;color?:string}
