"""Render one draft panorama per unobstructed floor station."""
import bpy
import json
import os
import sys
from math import pi
from pathlib import Path

folder = Path(sys.argv[-1]).resolve()
capture = json.loads((folder / 'capture.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(folder / 'plan.glb'))
sys.path.insert(0,str(Path(__file__).resolve().parent))
from finishes import decorate
decorate(capture)
scene = bpy.context.scene
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(os.getenv('SAMPLES', 32))
scene.cycles.use_denoising = hasattr(bpy.app.build_options, 'openimagedenoise') and bpy.app.build_options.openimagedenoise
scene.cycles.use_adaptive_sampling = True
scene.world = bpy.data.worlds.new('Daylight')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (2.1, 2.45, 3.1, 1)
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 95
width = int(os.getenv('WIDTH', 2048))
if width not in (512, 1024, 2048, 4096, 8192):
    raise ValueError('Unsupported panorama width')
scene.render.resolution_x = width
scene.render.resolution_y = width // 2
scene.render.resolution_percentage = 100
height = capture['height'] / 1000
for f in capture['floors']:
    x, y = (f['x'] + f['w']/2)/1000, -(f['y'] + f['d']/2)/1000
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, height+.04))
    bpy.context.object.dimensions = (f['w']/1000, f['d']/1000, .08)
    bpy.ops.object.light_add(type='AREA', location=(x, y, height-.035))
    lamp = bpy.context.object
    lamp.data.energy = min(190, f['w'] * f['d'] / 135000)
    lamp.data.size = min(1.2, f['w']/1200, f['d']/1200)
    lamp.visible_camera = False
bpy.ops.object.camera_add(rotation=(pi/2, 0, 0))
cam = scene.camera = bpy.context.object
cam.data.type = 'PANO'
cam.data.panorama_type = 'EQUIRECTANGULAR'
for shot in capture['shots']:
    cam.location = (shot['x']/1000, -shot['y']/1000, shot['height']/1000)
    scene.render.filepath = str(folder / f"floor-{shot['id']}-{shot['height']}-{width}.jpg")
    bpy.ops.render.render(write_still=True)
