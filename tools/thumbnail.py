"""Audit both exported variants in Blender, then render a catalog thumbnail."""
import bpy
import json
import sys
from mathutils import Vector
from pathlib import Path

folder = Path(sys.argv[-1])
spec = json.loads((folder / 'product.json').read_text())
report = {}
for name in ['editor', 'detail']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(folder / (name + '.glb')))
    bpy.context.view_layer.update()
    vertices = [o.matrix_world @ v.co for o in bpy.context.scene.objects
                if o.type == 'MESH' for v in o.data.vertices]
    lo, hi = [Vector(list(map(fn, zip(*vertices)))) for fn in (min, max)]
    size = (hi - lo) * 1000
    delta = max(abs(size[i] - spec[k]) for i, k in enumerate('wdh'))
    assert delta < 1 and abs(lo.z) < .001 and (hi + lo).xy.length < .002
    report[name] = dict(mm=list(size), maxErrorMm=delta, vertices=len(vertices))

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.use_denoising = False
scene.world = bpy.data.worlds.new('Softbox')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .65
center = (hi + lo) / 2
radius = (hi - lo).length
bpy.ops.object.camera_add(location=center + Vector((3, -5, 2.6)) * radius)
camera = scene.camera = bpy.context.object
camera.rotation_euler = (center - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = radius * 1.1
camera.data.clip_end = 1000
bpy.ops.object.light_add(type='AREA', location=center + Vector((-1, -1, 2)) * radius)
light = bpy.context.object
light.rotation_euler = (center - light.location).to_track_quat('-Z', 'Y').to_euler()
light.data.energy = 240 * radius**2
light.data.size = radius * 2
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.resolution_percentage = 100
scene.render.filepath = str(folder / 'thumbnail.png')
bpy.ops.render.render(write_still=True)
(folder / 'audit.json').write_text(json.dumps(report, indent=2))
