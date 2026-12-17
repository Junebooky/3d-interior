import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, defaults } from '../src/architecture.ts'
import { fixtureParts } from '../src/fixtures.ts'
import { defaultBath, style } from '../src/project.ts'
import type { Fixtures } from '../src/fixture-options.ts'
import { studioSpecs, validStudioEntry, type StudioEntry } from '../src/asset-studio.ts'
import { digest, readManifest, studioRoot, studioSource, validFiles } from './studio-cache.ts'

const args=process.argv.slice(2)
const only=args.indexOf('--only')
if(only>=0&&!args[only+1])throw Error('--only requires a comma-separated list of asset IDs')
const selected=only>=0?args[only+1].split(','):studioSpecs.filter(s=>s.render).map(s=>s.id)
const specs=studioSpecs.filter(s=>s.render&&selected.includes(s.id))
if(specs.length!==new Set(selected).size||!specs.length)throw Error('Unknown or icon-only asset ID')
const source=studioSource(), manifest=readManifest(source)
if(args.includes('--check')){
  const missing=specs.filter(s=>!validStudioEntry(manifest.entries[s.id],s.id)||!validFiles(manifest.entries[s.id]))
  console.log('Verified '+(specs.length-missing.length)+' / '+specs.length)
  if(missing.length){console.error('Missing/stale: '+missing.map(s=>s.id).join(', '));process.exitCode=1}
}else{
  const blender=process.env.BLENDER_PATH||(['/Applications/Blender.app/Contents/MacOS/Blender','/opt/homebrew/bin/blender','/usr/bin/blender'].find(existsSync)??'blender')
  const python=process.env.PYTHON_PATH||'python3'
  const engine=execFileSync(blender,['--version'],{encoding:'utf8'}).split('\n')[0]
  const pillow=execFileSync(python,['-c','import PIL; print(PIL.__version__)'],{encoding:'utf8'}).trim()
  const resolution=args.includes('--detail')?1024:512
  mkdirSync(studioRoot,{recursive:true})
  const lock=join(studioRoot,'.lock')
  mkdirSync(lock) // concurrent runs fail rather than overwrite the manifest
  try{
    const current=readManifest(source)
    for(const spec of specs){
      const house=build(defaults,{},false)
      const fixtures:Fixtures=spec.kind==='hardware'?{}:{[spec.kind]:spec.variant} as Fixtures
      const bath={...defaultBath(),hardware:spec.hardware,fixtures,mirrorLed:false}
      const shell={...house,parts:fixtureParts(house,fixtures),style:{...style(),bath}}
      const fingerprint=digest(JSON.stringify({source,engine,pillow,resolution,spec,shell}))
      const old=current.entries[spec.id]
      if(old?.fingerprint===fingerprint&&validFiles(old)){console.log('Cached '+spec.id);continue}
      const work=mkdtempSync(join(studioRoot,'work-'))
      try{
        const save=(name:string,data:unknown)=>writeFileSync(join(work,name+'.json'),JSON.stringify(data))
        save('shell',shell);save('camera',{cameras:[]});save('furniture',[])
        save('studio',{...spec,resolution})
        execFileSync(blender,['-b','--factory-startup','--python-exit-code','1','-P','model/tour.py'],{
          stdio:'inherit',env:{...process.env,HOME_STUDIO_CATALOG_INPUT:work,NO_BLOOM:'1',PASSES:'0'},
        })
        execFileSync(python,['-c','from PIL import Image; import sys; im=Image.open(sys.argv[1]); assert im.size==(int(sys.argv[3]),)*2; im.convert("RGB").save(sys.argv[2], "WEBP", quality=88, method=6)',join(work,'thumbnail.png'),join(work,'thumbnail.webp'),String(resolution)])
        const audit=JSON.parse(readFileSync(join(work,'audit.json'),'utf8'))
        if(audit.id!==spec.id||audit.resolution!==resolution)throw Error('Render audit mismatch')
        const entry:StudioEntry={id:spec.id,fingerprint,resolution,imageSha:digest(readFileSync(join(work,'thumbnail.webp'))),modelSha:digest(readFileSync(join(work,'detail.glb'))),boundsMm:audit.boundsMm,meshes:audit.meshes}
        if(!validStudioEntry(entry,spec.id))throw Error('Invalid render audit')
        const dir=join(studioRoot,fingerprint)
        // A completed immutable generation can be reused; invalid output is replaced only under the lock.
        if(existsSync(dir)&&!validFiles(entry))rmSync(dir,{recursive:true,force:true})
        if(!existsSync(dir))renameSync(work,dir)
        if(!validFiles(entry))throw Error('Generated file validation failed')
        current.entries[spec.id]=entry
        const tmp=join(studioRoot,'manifest.tmp')
        writeFileSync(tmp,JSON.stringify(current,null,2))
        renameSync(tmp,join(studioRoot,'manifest.json'))
        console.log('Rendered '+spec.id)
      }finally{rmSync(work,{recursive:true,force:true})}
    }
  }finally{rmSync(lock,{recursive:true,force:true})}
}
