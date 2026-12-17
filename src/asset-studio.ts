import { fixtureKeys, fixtureOptions, type FixtureKey } from './fixture-options.ts'
import { hardwareColors, type HardwareFinish } from './project.ts'

export const studioVersion = 1
export type StudioSpec = {
  id: string; kind: FixtureKey | 'hardware'; variant: string; label: string
  hardware: HardwareFinish; render: boolean
}
// Reference geometry is the unmodified public bathroom. No user project is read.
export const studioSpecs: StudioSpec[] = [
  ...fixtureKeys.flatMap(kind=>Object.entries(fixtureOptions[kind]).map(([variant,label])=>({
    id:kind+'.'+variant,kind,variant,label,hardware:'nickel' as const,
    render:!(kind==='shower'&&variant==='standard'),
  }))),
  ...Object.keys(hardwareColors).map(hardware=>({
    id:'hardware.'+hardware,kind:'hardware' as const,variant:hardware,label:hardware,
    hardware:hardware as HardwareFinish,render:true,
  })),
]
export function studioSpec(kind:string,variant:string) {
  return studioSpecs.find(s=>s.kind===kind&&s.variant===variant)
}
export type StudioEntry = {
  id:string; fingerprint:string; inputSha:string; resolution:512|1024; imageSha:string; modelSha:string
  boundsMm:[number,number,number]; meshes:number
}
export type StudioManifest = {version:number;source:string;entries:Record<string,StudioEntry>}
export function validStudioEntry(e:unknown,id:string):e is StudioEntry {
  if(!e||typeof e!=='object')return false
  const v=e as StudioEntry
  const hex=(s:unknown)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
  return v.id===id&&!!studioSpecs.find(s=>s.id===id&&s.render)&&hex(v.fingerprint)&&hex(v.inputSha)&&hex(v.imageSha)&&hex(v.modelSha)&&
    (v.resolution===512||v.resolution===1024)&&Number.isInteger(v.meshes)&&v.meshes>0&&
    Array.isArray(v.boundsMm)&&v.boundsMm.length===3&&v.boundsMm.every(n=>Number.isFinite(n)&&n>0)
}
