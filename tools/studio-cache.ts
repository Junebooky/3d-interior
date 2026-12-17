import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { studioVersion, validStudioEntry, type StudioManifest, type StudioEntry, studioSpecs, type StudioSpec } from '../src/asset-studio.ts'

import { build, defaults } from '../src/architecture.ts'
import { fixtureParts } from '../src/fixtures.ts'
import { defaultBath, style } from '../src/project.ts'
import type { Fixtures } from '../src/fixture-options.ts'

export function studioInput(spec:StudioSpec){
  const house=build(defaults,{},false)
  const fixtures:Fixtures=spec.kind==='hardware'?{}:{[spec.kind]:spec.variant} as Fixtures
  const bath={...defaultBath(),hardware:spec.hardware,fixtures,mirrorLed:false}
  const shell={...house,parts:fixtureParts(house,fixtures),style:{...style(),bath}}
  return {shell,inputSha:digest(JSON.stringify({spec,shell}))}
}

export const studioRoot=resolve('artifacts/asset-studio')
export const digest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex')
const sources=['model/palette.json','model/tour.py','model/material_maps.py','model/studio_render.py','tools/asset-studio.ts','tools/studio-cache.ts']
function files(dir:string):string[]{
  if(!existsSync(dir))return []
  return readdirSync(dir).sort().flatMap(name=>{
    const path=join(dir,name)
    return statSync(path).isDirectory()?files(path):[path]
  })
}
export function studioSource(){
  return digest(JSON.stringify([...sources,...files('model/assets/materials')].map(path=>[path,digest(readFileSync(path))])))
}
export function readManifest(source:string):StudioManifest {
  try {
    const m=JSON.parse(readFileSync(join(studioRoot,'manifest.json'),'utf8')) as StudioManifest
    if(m.version===studioVersion&&m.source===source&&m.entries&&typeof m.entries==='object')return m
  }catch{/* No generated catalog yet. */}
  return {version:studioVersion,source,entries:{}}
}
export function validFiles(e:StudioEntry,root=studioRoot):Buffer|undefined{
  if(!validStudioEntry(e,e.id))return
  try{
    const dir=join(root,e.fingerprint)
    const image=readFileSync(join(dir,'thumbnail.webp')),model=readFileSync(join(dir,'detail.glb'))
    if(image.length<20||image.toString('ascii',0,4)!=='RIFF'||image.toString('ascii',8,12)!=='WEBP'||
      model.length<20||model.toString('ascii',0,4)!=='glTF'||model.readUInt32LE(4)!==2||model.readUInt32LE(8)!==model.length)return
    if(digest(image)!==e.imageSha||digest(model)!==e.modelSha)return
    return image
  }catch{return}
}
export function studioImages():Record<string,string>{
  const m=readManifest(studioSource())
  const images:Record<string,string>={}
  for(const [id,e] of Object.entries(m.entries)){
    if(!validStudioEntry(e,id))continue
    const spec=studioSpecs.find(s=>s.id===id)!
    if(e.inputSha!==studioInput(spec).inputSha)continue
    const image=validFiles(e)
    if(image)images[id]='data:image/webp;base64,'+image.toString('base64')
  }
  return images
}
