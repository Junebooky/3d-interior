import { build } from './architecture.ts'
import type { Project } from './project.ts'
import { tourShot, type StationId } from './tour-data.ts'
import { View } from './view.ts'

function dataUrlToBlob(dataUrl: string) {
  const [header, body] = dataUrl.split(',')
  const mime = header.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg'
  const bin = atob(body)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

// A throwaway camera avoids moving the editor, resetting the selection or animating its doors.
export async function reference(project: Project, zone: StationId, height: number) {
  const camera = tourShot(project, zone, height)
  const layout = project.layouts[project.active]
  const house = build(project.config, project.doorWidths, project.mirrored, layout.builtIns)
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1536px;height:1024px;overflow:hidden'
  document.body.append(host)
  let view: View | undefined
  try {
    view = new View(host)
    view.renderer.setPixelRatio(1)
    view.resize()
    view.sync({
      house,
      layout,
      mode: 'walk',
      lid: true,
      cut: 0,
      labels: false,
      selected: '',
      selectedBuiltIn: '',
      dimensionGroup: '',
      measuring: false,
      points: [],
    })
    await Promise.all([...view.models.values()].map((m) => m.ready))
    const lens = view.walk.clone()
    lens.position.set(camera.x / 1000, camera.height / 1000, camera.y / 1000)
    lens.rotation.set((camera.pitch * Math.PI) / 180, (-camera.yaw * Math.PI) / 180, 0, 'YXZ')
    lens.aspect = 1.5
    lens.fov = camera.fov
    lens.updateProjectionMatrix()
    view.renderer.render(view.scene, lens)
    return view.renderer.domElement.toDataURL('image/png')
  } finally {
    view?.destroy()
    view?.renderer.forceContextLoss()
    host.remove()
  }
}

export async function capture360(project: Project, zone: StationId, height: number, width?: number) {
  const camera = tourShot(project, zone, height)
  const layout = project.layouts[project.active]
  const house = build(project.config, project.doorWidths, project.mirrored, layout.builtIns)
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:512px;height:512px;overflow:hidden'
  document.body.append(host)
  let view: View | undefined
  try {
    view = new View(host)
    view.renderer.setPixelRatio(1)
    view.resize()
    view.sync({
      house,
      layout,
      mode: 'walk',
      lid: true,
      cut: 0,
      labels: false,
      selected: '',
      selectedBuiltIn: '',
      dimensionGroup: '',
      measuring: false,
      points: [],
    })
    view.eye = { x: camera.x, y: camera.y }
    await Promise.all([...view.models.values()].map((m) => m.ready))
    const gl = view.renderer.getContext()
    const isSoft = /swiftshader|llvmpipe/i.test(String(gl.getParameter(gl.RENDERER) ?? ''))
    const actualWidth = width ?? (isSoft ? 1536 : 4096)
    const dataUrl = view.panorama360(camera.height, actualWidth)
    return { camera, dataUrl, blob: dataUrlToBlob(dataUrl), width: actualWidth }
  } finally {
    view?.destroy()
    view?.renderer.forceContextLoss()
    host.remove()
  }
}
