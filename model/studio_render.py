"""Isolated catalog camera. Called by tour.py after its real fixture builders."""
import bpy
import json
import math
from mathutils import Vector

def render_studio(out, spec):
    scene = bpy.context.scene
    objects = [o for o in scene.objects if o.type == 'MESH']
    if not objects:
        raise ValueError('No fixture geometry: ' + spec['id'])
    bpy.context.view_layer.update()
    points = [o.matrix_world @ Vector(v) for o in objects for v in o.bound_box]
    lo, hi = [Vector([fn(p[i] for p in points) for i in range(3)]) for fn in (min, max)]
    size = hi - lo
    if not all(math.isfinite(n) and n > 0 for n in size):
        raise ValueError('Invalid fixture bounds')
    center = (lo + hi) / 2
    radius = size.length
    # GLB is the exact isolated render geometry, without studio lighting or floor.
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
        obj.location -= Vector((center.x, center.y, lo.z))
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=str(out / 'detail.glb'), export_format='GLB', use_selection=True)
    for obj in objects:
        obj.location += Vector((center.x, center.y, lo.z))
    scene.world = bpy.data.worlds.new('Catalog softbox')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.83, 0.86, 0.91, 1)
    bg.inputs[1].default_value = 0.55
    scene.use_nodes = False
    scene.view_settings.exposure = 0
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = spec['resolution']
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.film_transparent = False
    # The public bathroom fixtures face plan +Y (Blender -Y).
    direction = Vector((-1.2 if spec['kind']=='tub' else 1.1, -2.5, 1.25))
    front = Vector((0,-1,0))
    if spec['kind']=='mirror':
        cabinet = next((o for o in objects if o.name.startswith('bath.mcab')), None)
        mirror = next((o for o in objects if o.name.startswith('bath.mirror_')), None)
        if cabinet and mirror:
            delta = mirror.location - cabinet.location
            delta.z = 0
            if delta.length > .001:
                front = delta.normalized()
                direction = front * 2.8 + Vector((-front.y, front.x, .45)) * .55
    bpy.ops.object.camera_add(location=center + direction.normalized() * radius * 3)
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (center-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = radius * 1.16
    camera.data.clip_end = max(100, radius*20)
    # Neutral backdrop and soft contact shadow; keep wall-mounted fixtures elevated.
    floor_z = lo.z - .003
    if spec['kind'] in ('basin','wc','tub','mirror','shower'):
        floor_z = min(floor_z, -.003)
    bpy.ops.mesh.primitive_plane_add(size=radius*24, location=(center.x,center.y,floor_z))
    floor = bpy.context.object
    mat = bpy.data.materials.new('Cool gray studio')
    mat.diffuse_color = (.73,.76,.79,1)
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.73,.76,.79,1)
    mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .85
    floor.data.materials.append(mat)
    if spec['kind'] in ('mirror','shower') or spec['id'] in ('basin.floating','basin.oak','wc.suspended'):
        # Backdrop is context only, not part of the exported model.
        rear = min(p.dot(front) for p in points) - .012
        wall_center = center + front * (rear - center.dot(front))
        bpy.ops.mesh.primitive_plane_add(size=radius*5, location=wall_center)
        wall = bpy.context.object
        wall.rotation_euler = front.to_track_quat('Z','Y').to_euler()
        wall.data.materials.append(mat)
    for offset,power,scale in [((-2,-3,4),650,3),((3,-1,2),300,2.5),((0,3,3),420,2)]:
        bpy.ops.object.light_add(type='AREA',location=center+Vector(offset)*radius)
        lamp=bpy.context.object
        lamp.rotation_euler=(center-lamp.location).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy=power*radius**2
        lamp.data.size=scale*radius
    scene.render.filepath=str(out/'thumbnail.png')
    bpy.ops.render.render(write_still=True)
    (out/'audit.json').write_text(json.dumps({'id':spec['id'],'boundsMm':[round(n*1000,3) for n in size],'meshes':len(objects),'resolution':spec['resolution']}))
