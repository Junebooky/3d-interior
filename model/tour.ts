import { lightingProfile } from '../src/lighting.ts'
import { fixtureParts } from '../src/fixtures.ts'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as T from 'three'
import { build } from '../src/architecture.ts'
import { initial, parse, isRug, itemZ, defaultBath } from '../src/project.ts'
import { furniture } from '../src/geometry.ts'
import { shot, revision, zones, tourStations, isStation } from '../src/tour-data.ts'
const arg = process.argv[2]
const project = arg && arg !== '-' ? parse(readFileSync(arg, 'utf8')) : initial()
const layout = project.layouts[project.active]
const house = build(project.config, project.doorWidths, project.mirrored, layout.builtIns)
const target = process.env.STUDIO_TOUR_OUTPUT || 'artifacts/tour'
mkdirSync(target, { recursive: true })
const save = (name: string, data: unknown) =>
  writeFileSync(target + '/' + name + '.json', JSON.stringify(data))
const height=Number(process.argv[3]??1600)
const rawStations=process.argv[4]?.split(',')
if(rawStations?.some(id=>!isStation(id)))throw Error('알 수 없는 촬영 지점입니다.')
const requested=rawStations?.filter(isStation)
const cameras=requested?.length?tourStations(project,height).filter(c=>requested.includes(c.id)):zones.map(id=>shot(project,id,height))
if(requested?.length&&cameras.length!==new Set(requested).size)throw Error('일부 촬영 지점을 안전하게 배치할 수 없어요.')
save('camera', {
  units: 'mm',
  origin: 'plan NW, right +X, down +Y, up +Z; yaw clockwise from north',
  cameras,
  revision: revision(project),
  planRevision: project.planRevision,
  layoutId: layout.id,
  name: layout.name,
})
save('shell', { ...house, lightingProfile: lightingProfile(layout.style), parts: fixtureParts(house, layout.style.bath?.fixtures), style: { ...layout.style, bath: layout.style.bath ?? defaultBath() } })
const meshes: unknown[] = []
save(
  'furniture',
  layout.items.map(({ image, model, ...f }, i) => {
    if (image) {
      const ext = image.slice(11, image.indexOf(';'))
      writeFileSync(target + '/reference-' + i + '.' + ext, Buffer.from(image.split(',')[1], 'base64'))
    }
    if (model) {
      writeFileSync(target + '/custom-' + i + '.glb', Buffer.from(model.split(',')[1], 'base64'))
      return { ...f, custom: 'custom-' + i + '.glb' }
    }
    if (
      process.env.FORCE_MESHES !== '1' &&
      /^[a-zA-Z0-9]+$/.test(f.kind) &&
      existsSync(resolve('model/assets/furniture', f.kind + '.glb'))
    ) {
      return f
    }
    const root = furniture(f, { renderDetail: true })
    root.position.set(f.x / 1000, isRug(f.kind) ? 0.002 : 0.015 + itemZ(f) / 1000, f.y / 1000)
    if (f.flipped) root.scale.x *= -1
    root.rotation.y = (-f.a * Math.PI) / 180
    root.updateMatrixWorld(true)
    root.traverseVisible((o) => {
      if (!(o instanceof T.Mesh)) return
      const pos = o.geometry.attributes.position
      const normal = o.geometry.attributes.normal
      const texcoord = o.geometry.attributes.uv
      const verts: number[][] = []
      const normals: number[][] = []
      const uv: number[][] = []
      // Retain a physical, local coordinate frame for texture grain. The
      // Blender geometry remains in world coordinates for exact placement.
      const materialCoords: number[][] = []
      const localScale = new T.Vector3().setFromMatrixScale(o.matrixWorld)
      const normalMatrix = new T.Matrix3().getNormalMatrix(o.matrixWorld)
      for (let j = 0; j < pos.count; j++) {
        const v = new T.Vector3().fromBufferAttribute(pos, j).applyMatrix4(o.matrixWorld)
        verts.push([v.x, -v.z, v.y].map((n) => +n.toFixed(6)))
        if (normal) {
          const n = new T.Vector3().fromBufferAttribute(normal, j).applyNormalMatrix(normalMatrix)
          normals.push([n.x, -n.z, n.y].map((x) => +x.toFixed(7)))
        }
        materialCoords.push([pos.getX(j) * localScale.x, -pos.getZ(j) * localScale.z, pos.getY(j) * localScale.y].map((n) => +n.toFixed(6)))
        if (texcoord) uv.push([texcoord.getX(j), texcoord.getY(j)])
      }
      const indices = o.geometry.index ? Array.from(o.geometry.index.array) : Array.from({ length: pos.count }, (_, j) => j)
      const materials = Array.isArray(o.material) ? o.material : [o.material]
      if (f.flipped) for (let k=0;k<indices.length;k+=3) [indices[k+1],indices[k+2]]=[indices[k+2],indices[k+1]]
      const groups = Array.isArray(o.material) ? o.geometry.groups : [{ start: 0, count: indices.length, materialIndex: 0 }]
      for (const g of groups) {
        const m = materials[g.materialIndex ?? 0]
        if (!(m instanceof T.MeshStandardMaterial)) continue
        meshes.push({
          item: i,
          verts,
          normals: normal ? normals : undefined,
          uv: texcoord ? uv : undefined,
          materialCoords,
          surface: typeof o.userData.studioMaterial === 'string' ? o.userData.studioMaterial : undefined,
          index: indices.slice(g.start, g.start + g.count),
          color: '#' + m.color.getHexString(),
          rough: m.roughness,
          metal: m.metalness,
          opacity: m.opacity,
        })
      }
    })
    return f
  }),
)
save('meshes', meshes)
console.log(revision(project), cameras)
