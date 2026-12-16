"""Run in Blender 4.3+, after node model/compile.ts. No add-ons required."""
import bpy, json, math, os
from pathlib import Path
from mathutils import Vector
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts"
data = json.loads((OUT/"shell.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.length_unit = 'MILLIMETERS'
scene.unit_settings.scale_length = 1
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(os.getenv('SAMPLES','28'))
scene.cycles.max_bounces = 5
scene.cycles.use_denoising = False
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.world = bpy.data.worlds.new('Sky')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.72
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
def linear(hexcode):
    return [((int(hexcode[i:i+2],16)/255+.055)/1.055)**2.4 for i in (1,3,5)]
materials = {}
for name,hexcode in json.loads((ROOT/'model/palette.json').read_text()).items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    materials[name] = m
    m.diffuse_color = (*linear(hexcode),1)
    nodes,links=m.node_tree.nodes,m.node_tree.links
    shader=nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = .68
    if name in ['hardware','steel','metal']:
        shader.inputs['Metallic'].default_value=.56
        shader.inputs['Roughness'].default_value=.29
    if name=='glass':
        shader.inputs['Alpha'].default_value=.27
        m.surface_render_method='BLENDED'
bpy.ops.mesh.primitive_cube_add(size=1)
cube=bpy.context.object
bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=.5,depth=1)
cylinder=bpy.context.object
groups={}
objects={}
runs = {r[0]: r[1] for r in json.loads((ROOT/'model/apartment.schema.json').read_text())['walls']}
def instance(key,group,mat,x,y,z,w,d,h,angle=0,rounded=False,bevel=0):
    o=bpy.data.objects.new(key,(cylinder if rounded else cube).data.copy())
    if group not in groups:
        groups[group]=bpy.data.collections.new(group)
        scene.collection.children.link(groups[group])
    groups[group].objects.link(o)
    # A sub-millimetre stagger prevents coplanar wall caps at joints.
    lift = 0
    if group in ['wall','header']:
        run = key.split(".")[0]
        horizontal = runs[run]=="h"
        lift = .08 if horizontal else .48
        if run in ['east-s','entry-s','utility-w','suite-w','living-w','utility-step','balcony-w']:
            lift += .2
        if horizontal: w-=.7
        else: d-=.7
    o.location=(x/1000,-y/1000,(z+h*.5+lift)/1000)
    o.rotation_euler[2]=-math.radians(angle)
    for v in o.data.vertices:
        v.co.x*=w/1000
        v.co.y*=d/1000
        v.co.z*=h/1000
    o.data.materials.append(materials[mat])
    if bevel:
        mod=o.modifiers.new('Edge radius','BEVEL')
        mod.width=bevel/1000
        mod.segments=3
        mod.harden_normals=True
    o['source_id']=key
    objects[key]=o
    return o
for p in data['parts']:
    role=p['role']
    instance(p['id'],role,p['mat'],p['x'],p['y'],p['z'],p['w'],p['d'],p['h'],p['a'],
             p['shape']=='round', min(10,min(p['w'],p['d'],p['h'])*.12) if role in ['fixture','door','frame'] else 0)
for o in [cube,cylinder]: o.hide_viewport=True
groups['ceiling'].hide_render=True
groups['ceiling'].hide_viewport=True
bpy.context.view_layer.update()
errors=[]
for p in data['parts']:
    obj=objects[p['id']]
    dims=[abs(x)*1000 for x in obj.dimensions]
    actual=[obj.location.x*1000,-obj.location.y*1000,obj.location.z*1000-dims[2]/2,*dims]
    errors.extend(abs(a-p[k]) for a,k in zip(actual,['x','y','z','w','d','h']))
assert max(errors)<1 and len(objects)==len(data['parts'])
report={'parts':len(objects),'maxErrorMm':max(errors),'units':'m','rooms':{}}
for room in data['rooms']:
    obj=objects[room['id']]
    report['rooms'][obj.name]=[round(v*1000,3) for v in obj.dimensions[:2]]
(OUT/'check.json').write_text(json.dumps(report,indent=2))
bpy.ops.export_scene.gltf(filepath=str(OUT/'home.glb'),export_format='GLB',use_visible=True,
                          export_apply=True,export_yup=True,export_extras=True,export_cameras=False)
# Surface detail stays in the editable Cycles model, leaving the GLB lightweight.
for name in ['oak','slate','tile']:
    m=materials[name]
    nodes,links=m.node_tree.nodes,m.node_tree.links
    coord=nodes.new('ShaderNodeTexCoord')
    brick=nodes.new('ShaderNodeTexBrick')
    links.new(coord.outputs['Object'],brick.inputs[0])
    wood=name=='oak'
    base=list(m.diffuse_color)[:3]
    for i,f in enumerate([.87,1.08,.72 if wood else .55],1):
        brick.inputs[i].default_value=(*(v*f for v in base),1)
    brick.inputs['Scale'].default_value=1
    brick.inputs['Mortar Size'].default_value=.0009 if wood else .0019
    brick.inputs['Brick Width'].default_value=1.32 if wood else .36
    brick.inputs['Row Height'].default_value=.144 if wood else .36
    brick.offset=.33 if wood else 0
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=65 if wood else 110
    mapping=nodes.new('ShaderNodeVectorMath')
    mapping.operation='MULTIPLY'
    mapping.inputs[1].default_value=(.08 if wood else 1,1,1)
    links.new(coord.outputs['Object'],mapping.inputs[0])
    links.new(mapping.outputs[0],noise.inputs[0])
    mix=nodes.new('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=.21
    links.new(brick.outputs[0],mix.inputs[1])
    links.new(noise.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],nodes['Principled BSDF'].inputs['Base Color'])
W,D=data['w']/1000,data['d']/1000
center=Vector((W/2,-D/2,.85))
def point(o,vec):
    o.location=center+Vector(vec)
    o.rotation_euler=(-Vector(vec)).to_track_quat('-Z','Y').to_euler()
for i,vec in enumerate([(-5,-4,12),(5,4,9)]):
    bpy.ops.object.light_add(type='AREA')
    light=bpy.context.object
    point(light,vec)
    light.data.energy=[2300,1250][i]
    light.data.size=[7,9][i]
materials['backdrop']=bpy.data.materials.new('Backdrop')
materials['backdrop'].diffuse_color=(.92,.91,.89,1)
bg=instance('Backdrop','studio','backdrop',0,0,-115,150000,150000,15)
bg.hide_select=True
for o in [cube,cylinder]: bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.object.camera_add()
camera=bpy.context.object
scene.camera=camera
camera.data.type='ORTHO'
def setup(top):
    point(camera,(0,0,24) if top else (-6 if data.get('mirrored') else 6,-13,22))
    if top: camera.rotation_euler=(0,0,0)
    # Leave room for the swung front door and the dressing return.
    camera.data.ortho_scale=max(W+2.55,(D+1.2)*1600/1160) if top else W+4.6
    if top: camera.location.x += .40 if data.get('mirrored') else -.40
    scene.render.resolution_x=1600
    scene.render.resolution_y=1160 if top else 1260
    scene.render.filepath=str(OUT/('plan.png' if top else 'home.png'))
setup(False)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_overlays=False
            view.region_3d.view_perspective='CAMERA'
            view.shading.color_type='MATERIAL'
            view.shading.show_cavity=True
            view.shading.cavity_type='BOTH'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'home.blend'))
if os.getenv('RENDER')=='1':
    for top in [True,False]:
        groups["header"].hide_render=top
        setup(top)
        bpy.ops.render.render(write_still=True)
print('HOME_STUDIO_OK',report)
