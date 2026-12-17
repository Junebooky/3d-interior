import { useMemo, useState, type ReactNode } from 'react'
import studioImages from 'virtual:asset-studio'
import { studioSpec } from './asset-studio.ts'
import { materialSwatch } from './materials.ts'
import type { TileSize } from './project.ts'
import type { FixtureKey } from './fixture-options.ts'
import './finish-options.css'

type Kind = FixtureKey | 'wallpaper' | 'tile' | 'size' | 'hardware' | 'partition' | 'led' | 'shelf'
type PreviewProps = { kind: Kind; variant: string; color?: string; grout?: string; size?: string; groutWidth?: number }

const metal: Record<string,string> = { chrome:'#aebbc1', nickel:'#9b9991', black:'#35383b', gold:'#bf9b63' }
const porcelain = '#fffefa', edge = '#8c9599', oak = '#bc9168'
function Tap({ variant, color }: {variant:string; color:string}) {
  return <g stroke={color} strokeLinecap={variant==='square'?'square':'round'} strokeLinejoin={variant==='square'?'miter':'round'} fill="none">
    <path d={variant==='standard'?'M64 65 V38 Q64 24 77 24 Q89 24 89 36 V44':'M64 65 V32 H90 V43'} strokeWidth={variant==='square'?9:7}/>
    <path d="M64 26 H78" strokeWidth="4"/><path d="M64 64 H53" strokeWidth="5"/>
    <path d="M61 60 V38" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5"/>
  </g>
}

export function FinishPreview({kind,variant,color,grout='#f6f4f0',size='600x600'}:PreviewProps) {
  let art:ReactNode
  const finish=metal[color??variant]??metal.chrome
  const base=color?.startsWith('#')?color:'#e4dfd6'
  const [tw,th]=(kind==='size'?variant:size).split('x').map(Number)
  if(kind==='basin') {
    art=<>
      {variant==='standard'&&<path d="M32 45 H112 L106 83 H38 Z" fill={porcelain} stroke={edge}/>}
      {variant==='floating'&&<><path d="M32 45 H112 V57 H32Z" fill={porcelain} stroke={edge}/><path d="M72 57 V72 Q72 80 82 80 V66" stroke={finish} strokeWidth="5" fill="none"/></>}
      {variant==='oak'&&<><path d="M32 45 H112 V78 H32Z" fill={oak} stroke="#886548"/><path d="M33 61 H111 M60 54 H84 M60 70 H84" stroke="#73583f" strokeWidth="2"/><path d="M37 50 H105 M39 65 H106" stroke="#e1bb8e" opacity=".6"/></>}
      <path d="M27 35 L42 25 H106 L120 35 V45 H27Z" fill={porcelain} stroke={edge}/><ellipse cx="73" cy="35" rx="29" ry="7" fill="#dce3e4" stroke={edge}/><ellipse cx="73" cy="36" rx="3" ry="1.8" fill="#78888d"/>
      <path d="M72 29 V17 Q72 13 78 13 H83 V20" stroke={finish} strokeWidth="4" fill="none" strokeLinecap="round"/>
    </>
  } else if(kind==='wc') {
    const hung=variant==='suspended', low=variant==='compact'
    art=<>
      {!hung&&<rect x="37" y={low?37:14} width="36" height={low?28:49} rx="5" fill={porcelain} stroke={edge}/>}
      {hung&&<><rect x="42" y="18" width="27" height="13" rx="2" fill={finish}/><path d="M49 24 H61" stroke="#f5f5f5" strokeWidth="3"/></>}
      <path d={hung?'M47 49 H107 Q116 50 110 62 Q103 74 83 75 H50Z':'M47 49 H107 Q115 50 110 63 Q102 74 83 75 L88 83 H49 L57 68 Q49 63 47 49Z'} fill={porcelain} stroke={edge}/>
      <ellipse cx="81" cy="49" rx="32" ry="10" fill="#fafafa" stroke={edge}/><ellipse cx="82" cy="49" rx="23" ry="6" fill="#d6e0e3" stroke={edge}/>
      {!hung&&<path d={low?'M48 40 H58':'M48 18 H58'} stroke={finish} strokeWidth="3" strokeLinecap="round"/>}
    </>
  } else if(kind==='tub') {
    art=<>
      <path d="M22 40 H124 L113 76 H32Z" fill={variant==='oak'?oak:variant==='stone'?'#ada8a0':porcelain} stroke={edge}/>
      {variant==='oak'&&Array.from({length:12},(_,i)=><path key={i} d={'M'+(28+i*8)+' 47 L'+(33+i*7)+' 75'} stroke="#95704f"/>)}
      {variant==='stone'&&<path d="M32 61 Q55 49 76 63 T112 58" stroke="#8b8781" opacity=".6" fill="none"/>}
      <path d="M22 40 L35 27 H112 L124 40 L115 48 H31Z" fill={porcelain} stroke={edge}/><ellipse cx="73" cy="38" rx="40" ry="8" fill="#dce3e4" stroke={edge}/>
      <path d="M39 31 V20 Q39 16 46 16 H51 V23" stroke={finish} strokeWidth="4" fill="none" strokeLinecap="round"/>
    </>
  } else if(kind==='tap'||kind==='hardware') {
    art=<><ellipse cx="72" cy="70" rx="27" ry="4" fill="#dce0df"/><Tap variant={kind==='hardware'?'round':variant} color={finish}/></>
  } else if(kind==='shower') {
    art=variant==='standard'?<><circle cx="72" cy="45" r="24" stroke="#a8afb4" strokeWidth="3" fill="none"/><path d="M56 61 L88 29" stroke="#a8afb4" strokeWidth="3"/></>:<>
      <path d="M51 76 V21 H90 V28" stroke={finish} strokeWidth="5" strokeLinejoin={variant==='square'?'miter':'round'} fill="none"/><rect x="39" y="68" width="25" height="7" rx="3" fill={finish}/>
      {variant==='square'?<path d="M68 28 H107 L115 35 H76Z" fill={finish} stroke={edge}/>:<ellipse cx="91" cy="32" rx="24" ry="6" fill={finish} stroke={edge}/>}
      {[77,89,101].map(x=><path key={x} d={'M'+x+' 42 v15'} stroke="#91b5c3" strokeDasharray="3 4" strokeLinecap="round"/>)}
    </>
  } else if(kind==='mirror') {
    art=<><rect x="36" y="14" width="72" height="65" rx="3" fill={variant==='oak'?oak:variant==='dark'?'#252629':'#f3f1ec'} stroke={edge}/><rect x="42" y="20" width="60" height="53" rx="1" fill="#d9e6e9"/><path d="M44 50 L73 22 H87 L44 65Z M75 72 L101 46 V57 L86 72Z" fill="#f9ffff" opacity=".8"/><path d="M72 20 V73" stroke="#b0bdc0"/></>
  } else if(kind==='partition') {
    art=variant==='none'?<><path d="M34 76 H112 M42 76 V20" stroke="#c0c8cb" strokeWidth="2"/><path d="M50 53 H105 M97 46 L105 53 L97 60" stroke="#9aa4a8" strokeWidth="2" fill="none"/></>:<>
      <path d="M39 76 V18 L106 29 V82Z" fill={variant==='glass'?'#dceff3':'#d5cec2'} fillOpacity={variant==='glass'?.65:1} stroke={variant==='glass'?'#8faab3':'#a39a8b'} strokeWidth="2"/>
      {variant==='glass'?<path d="M46 50 L79 24 M47 64 L89 28" stroke="#fff" strokeWidth="3"/>:<><path d="M39 18 L106 29 V47 L39 36Z" fill="#f4f2ec"/><path d="M39 52 L106 64 M72 42 V58 M58 57 V78 M92 62 V80" stroke="#b0a89b"/></>}
    </>
  } else if(kind==='shelf') {
    const d=Number(variant)===150?23:14
    art=<><rect x="39" y="16" width="66" height="45" rx="2" fill="#d9e6e9" stroke="#9aabad"/>{variant!=='0'&&<path d={'M29 64 L40 '+(64-d/3)+' H108 L119 64 V71 H29Z'} fill="#bcae97" stroke="#93846e"/>}<path d="M45 49 L76 20" stroke="#fff" strokeWidth="5" opacity=".8"/></>
  } else if(kind==='led') {
    const light=variant==='3000'?'#f6cd8a':variant==='4000'?'#f6e8c9':'#cce7ff'
    art=<><rect x="30" y="9" width="84" height="74" rx="9" fill={light} opacity=".45"/><rect x="36" y="15" width="72" height="62" rx="6" stroke={light} strokeWidth="7" fill="#dce7e8"/><path d="M43 56 L76 23" stroke="white" strokeWidth="5"/></>
  } else if(kind==='wallpaper') {
    art=<><rect x="0" y="0" width="144" height="92" fill={base}/>
      {variant==='temba'&&Array.from({length:15},(_,i)=><g key={i}><rect x={i*10} width="3" height="92" fill="#3d342c" opacity=".22"/><rect x={i*10+3} width="3" height="92" fill="#fff" opacity=".24"/></g>)}
      {variant==='wainscot'&&[12,76].map(x=><g key={x} fill="none"><rect x={x} y="9" width="56" height="74" stroke="#81796c" opacity=".5" strokeWidth="3"/><rect x={x+4} y="13" width="48" height="66" stroke="#fff" strokeWidth="2"/></g>)}
      {(variant==='linen'||variant==='silk')&&Array.from({length:30},(_,i)=><g key={i} stroke="#6e665b" opacity={variant==='linen'?.19:.10}><path d={'M0 '+i*3+' H144'}/>{variant==='linen'&&<path d={'M'+i*5+' 0 V92'}/>}</g>)}
      {variant==='concrete'&&Array.from({length:22},(_,i)=><circle key={i} cx={(i*37)%144} cy={(i*23)%92} r={8+i%16} fill={i%2?'#fff':'#625b52'} opacity=".055"/>)}
      {variant==='paint'&&<rect x="0" y="0" width="144" height="92" fill="#fff" opacity=".06"/>}
    </>
  } else {
    const p=kind==='size'?'porcelain':variant
    const w=Math.max(11,(tw||600)/1200*92)/(p==='mosaic'?4:p==='subway'?2:1)
    const h=Math.max(10,(th||600)/1200*92)/(p==='mosaic'?4:p==='subway'?4:1)
    art=<><rect width="144" height="92" fill={base}/>
      {p==='marble'&&[0,1,2,3].map(i=><path key={i} d={'M'+(i*38-20)+' 0 l22 20 -9 14 33 31 17 27'} stroke="#8b8780" strokeWidth={i%2?1:2} opacity=".45" fill="none"/>)}
      {p==='terrazzo'&&Array.from({length:64},(_,i)=><path key={i} d={'M'+(i*43%144)+' '+(i*29%92)+' l'+(2+i%5)+' 2 -2 4Z'} fill={['#71685e','#b69b80','#fff','#58656b'][i%4]} opacity=".8"/>)}
      {Array.from({length:Math.ceil(92/h)+1},(_,r)=><g key={r} stroke={grout} strokeWidth={kind==='size'?2:1.4}><path d={'M0 '+r*h+' H144'}/>{Array.from({length:Math.ceil(144/w)+2},(_,c)=>{const x=c*w-(p==='subway'&&r%2?w/2:0);return <path key={c} d={'M'+x+' '+r*h+' v'+h}/>})}</g>)}
    </>
  }
  return <svg className="finish-preview" viewBox="0 0 144 92" aria-hidden="true" focusable="false">
    <rect width="144" height="92" fill="#f1f3f3"/>{!['wallpaper','tile','size'].includes(kind)&&<ellipse cx="72" cy="83" rx="53" ry="4" fill="#dce1e1"/>}{art}
  </svg>
}

export function FinishOption({label,active,onClick,...preview}: PreviewProps & {label:string;active:boolean;onClick:()=>void}) {
  const spec=studioSpec(preview.kind,preview.variant)
  const render=spec?.render?studioImages[spec.id]:undefined
  const swatch=useMemo(()=>{
    if(preview.kind!=='wallpaper'&&preview.kind!=='tile')return
    try{return materialSwatch(preview.kind,preview.variant,preview.color??'#e9e4dc',preview.size as TileSize|undefined,preview.grout,preview.groutWidth)}catch{return undefined}
  },[preview.kind,preview.variant,preview.color,preview.size,preview.grout,preview.groutWidth])
  const src=render??swatch
  const [failed,setFailed]=useState<string>()
  const show=!!src&&failed!==src
  const type=show?(render?'render':'material'):'diagram'
  return <button type="button" className={'finish-option'+(active?' on':'')} aria-pressed={active} onClick={onClick} data-preview={type}>
    <span className="finish-option-image">
      {show?<img className="finish-preview" src={src} alt="" loading="lazy" decoding="async" onError={()=>setFailed(src)}/>:<FinishPreview {...preview}/>}
      {active&&<span className="finish-option-check" aria-hidden="true">✓</span>}
    </span>
    <span className="finish-option-label">{label}</span>
    {show&&<span className="finish-option-source" aria-hidden="true">{render?'기준 모델':'재질 샘플'}</span>}
  </button>
}
