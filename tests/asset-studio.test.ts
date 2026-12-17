import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { studioSpecs, studioSpec, validStudioEntry, type StudioEntry } from '../src/asset-studio.ts'
import { fixtureKeys, fixtureOptions } from '../src/fixture-options.ts'
import { build } from '../src/architecture.ts'
import { fixtureParts } from '../src/fixtures.ts'
import type { Fixtures } from '../src/fixture-options.ts'
import { digest, validFiles } from '../tools/studio-cache.ts'

test('registry covers every fixture and hardware option without changing saved keys',()=>{
  assert.equal(studioSpecs.length,22)
  assert.equal(studioSpecs.filter(s=>s.render).length,21)
  assert.equal(new Set(studioSpecs.map(s=>s.id)).size,22)
  for(const kind of fixtureKeys)for(const variant of Object.keys(fixtureOptions[kind])){
    const spec=studioSpec(kind,variant)!
    assert.equal(spec.id,kind+'.'+variant)
    assert.equal(spec.render,kind!=='shower'||variant!=='standard')
  }
  assert.equal(studioSpec('basin','unknown'),undefined)
})
test('all rendered fixture variants have source geometry in the public bathroom',()=>{
  const house=build(),before=structuredClone(house)
  for(const spec of studioSpecs.filter(s=>s.render)){
    if(spec.kind==='mirror'){
      assert.ok(house.builtIns.some(b=>b.id==='main-basin'&&!b.hidden))
      continue
    }
    const fixtures:Fixtures=spec.kind==='hardware'?{}:{[spec.kind]:spec.variant} as Fixtures
    const parts=fixtureParts(house,fixtures)
    const matches=parts.filter(p=>spec.kind==='tap'||spec.kind==='hardware'?
      p.id==='main-basin.tap'||['stem','spout','nozzle','lever'].some(k=>p.id==='main-basin.design-'+k):
      p.id.startsWith('main-'+spec.kind+'.'))
    assert.ok(matches.length>0,spec.id)
    assert.ok(matches.every(p=>p.w>0&&p.d>0&&p.h>0),spec.id)
  }
  assert.deepEqual(house,before)
})
test('manifest rejects missing, wrong, icon-only and tampered outputs',()=>{
  const root=mkdtempSync(join(tmpdir(),'studio-audit-'))
  try{
    // Synthetic headers exercise cache integrity only, not a real image or GLB render.
    const image=Buffer.alloc(32);image.write('RIFF',0);image.write('WEBP',8)
    const model=Buffer.alloc(24);model.write('glTF',0);model.writeUInt32LE(2,4);model.writeUInt32LE(model.length,8)
    const entry:StudioEntry={id:'basin.oak',fingerprint:digest('test'),inputSha:digest('geometry'),resolution:512,imageSha:digest(image),modelSha:digest(model),boundsMm:[600,450,900],meshes:5}
    assert.ok(validStudioEntry(entry,entry.id))
    assert.equal(validStudioEntry(entry,'basin.standard'),false)
    assert.equal(validStudioEntry({...entry,id:'shower.standard'},'shower.standard'),false)
    assert.equal(validStudioEntry({...entry,boundsMm:[0,450,900]},entry.id),false)
    assert.equal(validFiles(entry,root),undefined)
    const dir=join(root,entry.fingerprint);mkdirSync(dir)
    writeFileSync(join(dir,'thumbnail.webp'),image);writeFileSync(join(dir,'detail.glb'),model)
    assert.deepEqual(validFiles(entry,root),image)
    model[20]=1;writeFileSync(join(dir,'detail.glb'),model)
    assert.equal(validFiles(entry,root),undefined)
  }finally{rmSync(root,{recursive:true,force:true})}
})
