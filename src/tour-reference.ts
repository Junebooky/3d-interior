import { build } from './architecture.ts'
import type { Project } from './project.ts'
import { shot, type Zone } from './tour-data.ts'
import { View } from './view.ts'

// A throwaway camera avoids moving the editor, resetting the selection or animating its doors.
export async function reference(project: Project, zone: Zone, height: number) {
  const camera = shot(project, zone, height)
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
