import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/architecture.ts'
import { mapBounds, roomAt, sameMapGeometry, conePath } from '../src/map-data.ts'

test('map geometry distinguishes mirrored plans and changed walls but not part ordering',()=>{
  const h=build()
  assert.equal(sameMapGeometry(h,{...h,rooms:[...h.rooms].reverse(),parts:[...h.parts].reverse()}),true)
  assert.equal(sameMapGeometry(h,build(h.config,{},true)),false)
  const wall=h.parts.find(p=>p.role==='wall')!
  assert.equal(sameMapGeometry(h,{...h,parts:h.parts.map(p=>p.id===wall.id?{...p,x:p.x+100}:p)}),false)
})
test('zoom stays within the plan and follows the actual camera location',()=>{
  for(const mirror of [false,true]){
    const h=build(undefined,{},mirror),r=h.rooms.find(v=>v.id==='master')!
    assert.equal(roomAt(h,r)?.id,'master')
    const full=mapBounds(h),zoom=mapBounds(h,2,r)
    assert.ok(zoom.w<full.w&&zoom.h<full.h)
    assert.ok(zoom.x>=full.x&&zoom.y>=full.y)
    assert.ok(zoom.x+zoom.w<=full.x+full.w+1e-8)
    assert.ok(zoom.y+zoom.h<=full.y+full.h+1e-8)
    assert.ok(r.x>=zoom.x&&r.x<=zoom.x+zoom.w)
    assert.ok(r.y>=zoom.y&&r.y<=zoom.y+zoom.h)
  }
  assert.notEqual(conePath(30),conePath(90))
})
