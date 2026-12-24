import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as T from 'three'
import { furniture } from '../src/geometry.ts'
import { initial, parse, flipProject } from '../src/project.ts'
import { shot, zones, revision, tourStations, stationRoom, extraStations, comparableViews, tourShot } from '../src/tour-data.ts'
import { build } from '../src/architecture.ts'
import { walkable, walkableCamera } from '../src/checks.ts'
import data from '../src/panoramas/base.json' with { type: 'json' }

test('the shipped tour matches default plan and cameras and avoids furniture', () => {
  const p = initial()
  assert.equal(revision(p), data.revision)
  assert.deepEqual(
    zones.map((id) => shot(p, id)),
    data.cameras,
  )
  for (const project of [p, flipProject(p)]) {
    const h = build(project.config, project.doorWidths, project.mirrored)
    for (const [i, l] of project.layouts.entries()) {
      for (const z of zones) {
        const pt = shot({ ...project, active: i }, z)
        assert.ok(walkable(pt, h, l.items) || walkableCamera(pt, h), `camera outside floor for ${z}`)
      }
    }
  }
  assert.throws(() => shot(p, 'living', p.config.height))
  assert.equal(shot(p, 'living', 1710).height, 1710)
})
test('photo revisions ignore identity, prices and labels but include the visual scene', () => {
  const p = initial(),
    l = p.layouts[0]
  const original = revision(p)
  l.items[0].price++
  l.name = '새 이름'
  l.items.reverse()
  assert.equal(original, revision(p))
  assert.notEqual(original, revision(flipProject(p)))
  for (const change of [
    () => l.items[0].x++,
    () => (l.style.light += 0.2),
    () => (l.style.oak = '#000000'),
    () => (l.builtIns = { 'counter-n': { dx: 10 } }),
    () => (p.config.height += 50),
  ]) {
    const before = revision(p)
    change()
    assert.notEqual(before, revision(p))
  }
})
test('legacy and duplicated layout keys migrate once and survive JSON', () => {
  const p = initial()
  for (const l of p.layouts) delete l.id
  const migrated = parse(JSON.stringify(p))
  assert.ok(migrated.layouts[0].id)
  assert.deepEqual(parse(JSON.stringify(migrated)), migrated)
  migrated.layouts[1].id = migrated.layouts[0].id
  const fixed = parse(JSON.stringify(migrated))
  assert.notEqual(fixed.layouts[0].id, fixed.layouts[1].id)
})

test('offline render detail keeps the editor model envelope and increases mesh detail', () => {
  const layout = initial().layouts[0]
  let detailed = 0
  for (const f of layout.items) {
    const ordinary = furniture(f)
    const render = furniture(f, { renderDetail: true })
    const a = new T.Box3().setFromObject(ordinary)
    const b = new T.Box3().setFromObject(render)
    for (const axis of ['x', 'y', 'z'] as const) {
      assert.ok(Math.abs(a.min[axis] - b.min[axis]) <= .001, f.kind + ' min ' + axis)
      assert.ok(Math.abs(a.max[axis] - b.max[axis]) <= .001, f.kind + ' max ' + axis)
    }
    const vertices = (root: T.Object3D) => {
      let total = 0
      root.traverse((o) => {
        if (o instanceof T.Mesh) total += o.geometry.attributes.position.count
      })
      return total
    }
    if (vertices(render) > vertices(ordinary)) detailed++
    assert.ok(vertices(render) >= vertices(ordinary), f.kind)
  }
  assert.ok(detailed > 0)
})

test('high-detail catalog GLB assets exist and have valid glTF binary headers', () => {
  const kinds = [
    'homeWardrobe1',
    'homeWardrobe2',
    'homeSofa',
    'homeFridge',
    'homeRecycleBin',
    'homeWasherTower',
    'homeBed',
    'homeGamingDesk',
    'chair',
    'homeDishwasher',
    'homeAirPurifier',
    'rug',
    'homeTv',
    'homeTvStand',
    'homeSpeaker',
    'homeShelf',
    'homeMiniFridge',
    'homeUmbrellaStand',
    'homeLiftTable',
    'homeFloorLamp',
    // Decor assets (40)
    'strelitzia',
    'oliveTree',
    'budVase',
    'monstera',
    'bonsaiPine',
    'archPrint',
    'mistPrint',
    'haloMirror',
    'archMirror',
    'woodRelief',
    'entrySlider',
    'oakScreen',
    'phPendant',
    'mushroomLamp',
    'arcFloorLamp',
    'wallSconce',
    'boucleChair',
    'rattanBench',
    'travertineTable',
    'islandStool',
    'knitPouf',
    'rattanCabinet',
    'magazineRack',
    'turntableStand',
    'rubberTree',
    'hangingPlanter',
    'ceramicVaseSet',
    'chaiseSofa',
    'wishboneChair',
    'velvetBench',
    'roundDining',
    'glassCoffeeTable',
    'consoleDesk',
    'openBookshelf',
    'trolleyCart',
    'linearPendant',
    'pleatedLamp',
    'wallClock',
    'layeredRug',
    'fireplaceConsole',
    // Remaining general catalog assets (16)
    'sofa',
    'fridge',
    'bed',
    'dining',
    'frameDesk',
    'desk',
    'tv',
    'tvstand',
    'washer',
    'dryer',
    'closet',
    'drawers',
    'table',
    'lamp',
    'curtain',
    'homeGamingMonitor',
  ]
  for (const kind of kinds) {
    const file = resolve('model/assets/furniture', `${kind}.glb`)
    assert.ok(existsSync(file), `missing GLB asset: ${kind}`)
    const header = readFileSync(file).subarray(0, 4).toString('ascii')
    assert.equal(header, 'glTF', `invalid GLB magic for ${kind}`)
  }
})

test('extra tour stations are stable, safe, separate, and do not alter legacy cameras',()=>{
  for(const project of [initial(),flipProject(initial())]){
    const h=build(project.config,project.doorWidths,project.mirrored,project.layouts[project.active].builtIns)
    const cameras=tourStations(project)
    assert.deepEqual(cameras,tourStations(project))
    assert.equal(new Set(cameras.map(c=>c.id)).size,cameras.length)
    for(const id of zones){
      const c=cameras.find(c=>c.id===id)!
      const {links,...camera}=c
      const {links:legacyLinks,...legacy}=shot(project,id)
      assert.deepEqual(camera,legacy)
      assert.ok(legacyLinks.every(z=>links.includes(z)))
    }
    assert.ok(cameras.some(c=>extraStations.some(id=>id===c.id)))
    for(const c of cameras.filter(c=>extraStations.some(id=>id===c.id))){
      const r=h.rooms.find(v=>v.id===stationRoom(c.id))!
      assert.ok(Math.abs(c.x-r.x)<r.w/2&&Math.abs(c.y-r.y)<r.d/2)
      assert.ok(walkable(c,h,project.layouts[project.active].items))
      assert.ok(cameras.filter(v=>v.id!==c.id&&stationRoom(v.id)===r.id).every(v=>Math.hypot(v.x-c.x,v.y-c.y)>=850))
      assert.ok(c.links.includes(stationRoom(c.id)))
      assert.deepEqual(tourShot(project,c.id),c)
      assert.ok(comparableViews(c,{...c,yaw:c.yaw+90}))
      assert.equal(comparableViews(c,{...c,x:c.x+51}),false)
      assert.equal(comparableViews(c,{...c,height:c.height+51}),false)
    }
  }
})
