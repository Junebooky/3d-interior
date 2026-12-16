"""Offline Cycles interior capture. Input from tour.ts. No editor geometry is written back."""
import bpy, math, os, random, json
from mathutils import Vector
from pathlib import Path
root = Path(__file__).resolve().parent
out = root.parent/'artifacts/tour'
load = lambda name: json.loads((out/(name+'.json')).read_text())
house, shots, items = load('shell'), load('camera')['cameras'], load('furniture')
style = house['style']
# The generated image maps are reusable and local to ignored artifacts.
# A reviewed texture under model/assets/materials always takes precedence.
import sys
sys.path.insert(0,str(root))
from material_maps import ensure_material_maps
generated_maps=ensure_material_maps(out/'material-maps')
palette = json.loads((root/'palette.json').read_text())
palette.update({k:style[k] for k in ('wall','oak','ceiling')})
bpy.ops.wm.read_factory_settings(use_empty=True)
def enable_gpu(scene):
    if os.getenv('CPU_ONLY')=='1': return
    try:
        prefs=bpy.context.preferences.addons['cycles'].preferences
        for backend in ('METAL','OPTIX','CUDA','HIP'):
            try:
                prefs.compute_device_type=backend
                prefs.get_devices()
                gpus=[d for d in prefs.devices if d.type==backend]
                if gpus:
                    for d in prefs.devices: d.use=(d.type==backend)
                    scene.cycles.device='GPU'
                    return
            except Exception:
                continue
    except Exception:
        pass
s = bpy.context.scene
s.render.engine='CYCLES'
enable_gpu(s)
s.cycles.samples=int(os.getenv('SAMPLES','128'))
s.cycles.max_bounces=7
s.cycles.diffuse_bounces=4
s.cycles.sample_clamp_indirect=4
s.cycles.use_denoising=os.getenv('DENOISE','1')=='1'
s.cycles.adaptive_threshold=.025
s.cycles.glossy_bounces=4
s.cycles.transmission_bounces=6
s.render.resolution_percentage=100
s.render.resolution_x=W=int(os.getenv('WIDTH','4096'))
s.render.resolution_y=W//2
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
s.view_settings.view_transform='Khronos PBR Neutral'
s.view_settings.look='None'
s.view_settings.exposure=-0.18
s.world=bpy.data.worlds.new('Daylight')
s.world.use_nodes=True
bg=s.world.node_tree.nodes['Background']
bg.inputs[0].default_value=(.56,.75,1,1)
bg.inputs[1].default_value=1.15
random.seed(51)
mats={}
def linear(c):
    rgb=[int(c[i:i+2],16)/255 for i in (1,3,5)]
    return [v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
def material(c,kind='',rough=.55,metal=0,alpha=1,glow=0,local_coords=False,has_uv=False):
    key=(c,kind,rough,metal,alpha,glow,local_coords,has_uv)
    if key in mats: return mats[key]
    m=mats[key]=bpy.data.materials.new(kind+c)
    m.use_nodes=True
    n=m.node_tree.nodes; link=m.node_tree.links.new
    shader=n['Principled BSDF']
    color=linear(c)
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Alpha'].default_value=alpha
    if kind=='screen':
        shader.inputs['Coat Weight'].default_value=.35
        shader.inputs['Coat Roughness'].default_value=.12
    if kind=='painted':
        shader.inputs['Coat Weight'].default_value=.14
        shader.inputs['Coat Roughness'].default_value=.3
    if kind=='furniture-glass':
        # Use dielectric transmission for glass shelves and cabinet fronts,
        # instead of treating them as faded opaque plastic.
        shader.inputs['Metallic'].default_value=0
        shader.inputs['Alpha'].default_value=1
        shader.inputs['Transmission Weight'].default_value=.96
        shader.inputs['IOR'].default_value=1.45
    if glow:
        shader.inputs['Emission Color'].default_value=(*color,1)
        shader.inputs['Emission Strength'].default_value=glow
    if kind=='leather':
        shader.inputs['Coat Weight'].default_value=.12
        shader.inputs['Coat Roughness'].default_value=.38
    if kind=='cloth':
        shader.inputs['Sheen Weight'].default_value=.22
    wood=kind in ['oak','walnut','trim']
    xyz=n.new('ShaderNodeTexCoord')
    coords=xyz.outputs['Object']
    if local_coords:
        attr=n.new('ShaderNodeAttribute')
        attr.attribute_name='studio_material_coords'
        coords=attr.outputs['Vector']
    if wood or kind in ['wall','stone','tile','leather','cloth']:
        vec=n.new('ShaderNodeVectorMath')
        vec.operation='MULTIPLY'
        vec.inputs[1].default_value=(78,4,10) if kind=='oak' else (35,35,3) if wood else (305,)*3
        link(coords,vec.inputs[0])
        tex=n.new('ShaderNodeTexNoise')
        link(vec.outputs[0],tex.inputs[0])
        tex.inputs['Scale'].default_value=1
        tex.inputs['Detail'].default_value=4
        tex.inputs['Distortion'].default_value=.38 if wood else .1
        ramp=n.new('ShaderNodeValToRGB')
        contrast=.38 if wood else .42 if kind=='stone' else .10
        for elem,pos,mul in zip(ramp.color_ramp.elements,[.25,.75],[1-contrast,1+contrast*.65]):
            elem.position=pos
            elem.color=(*(v*mul for v in color),1)
        link(tex.outputs[0],ramp.inputs[0])
        link(ramp.outputs[0],shader.inputs['Base Color'])
        bump=n.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.18
        bump.inputs['Distance'].default_value=.00024 if kind=='leather' else .00038 if kind=='cloth' else .00065
        link(tex.outputs[0],bump.inputs['Height'])
        if kind=='leather':
            # Fine cellular pores, with separate low-frequency variation above.
            grain=n.new('ShaderNodeTexVoronoi')
            grain.feature='DISTANCE_TO_EDGE'
            grain.inputs['Scale'].default_value=720
            link(coords,grain.inputs['Vector'])
            pores=n.new('ShaderNodeBump')
            pores.inputs['Strength'].default_value=.22
            pores.inputs['Distance'].default_value=.00016
            link(grain.outputs['Distance'],pores.inputs['Height'])
            link(bump.outputs[0],pores.inputs['Normal'])
            link(pores.outputs[0],shader.inputs['Normal'])
        else:
            link(bump.outputs[0],shader.inputs['Normal'])
    # Optional reviewed image maps, physically scaled in meters. They never
    # replace geometry or the JSON base tint. No network access is required.
    folder=root/'assets'/'materials'/kind
    generated=generated_maps/('oak' if kind in ('walnut','trim') else kind)
    tile_m={'oak':.6,'walnut':.6,'trim':.4,'wall':.5,'tile':.6,'stone':.6,'leather':.16,'cloth':.12}.get(kind,.5)
    if kind and (folder.is_dir() or generated.is_dir()):
        repeat=n.new('ShaderNodeVectorMath')
        repeat.operation='SCALE'
        repeat.inputs[3].default_value=1/tile_m
        link(coords,repeat.inputs[0])
        def texture(name,noncolor=True,uv=False):
            path=folder/(name+'.png')
            if not path.is_file(): path=generated/(name+'.png')
            if not path.is_file(): return None
            image=bpy.data.images.load(str(path),check_existing=True)
            image.colorspace_settings.name='Non-Color' if noncolor else 'sRGB'
            tex=n.new('ShaderNodeTexImage')
            tex.image=image
            tex.extension='REPEAT'
            tex.projection='FLAT' if uv else 'BOX'
            if not uv: tex.projection_blend=.15
            link(xyz.outputs['UV'] if uv else repeat.outputs[0],tex.inputs['Vector'])
            return tex.outputs['Color']
        albedo=texture('albedo',False)
        if albedo:
            # Luminance modulation rather than overriding the chosen color.
            gray=n.new('ShaderNodeRGBToBW')
            link(albedo,gray.inputs[0])
            remap=n.new('ShaderNodeMapRange')
            remap.inputs['To Min'].default_value=.78
            remap.inputs['To Max'].default_value=1.12
            link(gray.outputs[0],remap.inputs['Value'])
            mix=n.new('ShaderNodeMixRGB')
            mix.blend_type='MULTIPLY'
            mix.inputs[0].default_value=1
            base=shader.inputs['Base Color']
            if base.is_linked: link(base.links[0].from_socket,mix.inputs[1])
            else: mix.inputs[1].default_value=(*color,1)
            link(remap.outputs[0],mix.inputs[2])
            link(mix.outputs[0],base)
        roughmap=texture('roughness')
        if roughmap:
            remap=n.new('ShaderNodeMapRange')
            remap.inputs['To Min'].default_value=max(.02,rough-.18)
            remap.inputs['To Max'].default_value=min(1,rough+.18)
            link(roughmap,remap.inputs['Value'])
            link(remap.outputs[0],shader.inputs['Roughness'])
        normalmap=texture('normal',uv=True) if has_uv else None
        if normalmap:
            normal=n.new('ShaderNodeNormalMap')
            normal.inputs['Strength'].default_value=.35
            link(normalmap,normal.inputs['Color'])
            link(normal.outputs[0],shader.inputs['Normal'])
        heightmap=texture('height')
        if heightmap:
            relief=n.new('ShaderNodeBump')
            relief.inputs['Strength'].default_value=.25
            relief.inputs['Distance'].default_value=.00035
            link(heightmap,relief.inputs['Height'])
            normal_socket=shader.inputs['Normal']
            if normal_socket.is_linked: link(normal_socket.links[0].from_socket,relief.inputs['Normal'])
            link(relief.outputs[0],normal_socket)
    return m
def mesh(name,verts,faces,mat):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(mat)
    obj=bpy.data.objects.new(name,data)
    s.collection.objects.link(obj)
    return obj
faces=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def box(name,x,y,z,w,d,h,mat,bevel=0,angle=0,rounding=False):
    if rounding:
        verts=[(w*.5*math.cos(i*math.pi/16),d*.5*math.sin(i*math.pi/16),k*h/2) for k in (-1,1) for i in range(32)]
        polygons=[tuple(range(31,-1,-1)),tuple(range(32,64))]+[(i,(i+1)%32,(i+1)%32+32,i+32) for i in range(32)]
    else:
        verts=[(u*w/2,v*d/2,k*h/2) for k in (-1,1) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
        polygons=faces
    o=mesh(name,verts,polygons,mat)
    o.location=(x,-y,z+h/2)
    o.rotation_euler.z=-math.radians(angle)
    if bevel:
        b=o.modifiers.new('Edge','BEVEL')
        b.width=min(bevel,min(w,d,h)*.18)
        b.segments=3
        b.harden_normals=True
    return o
def part(p):
    name=p['id']; k=p['mat']
    sf=style.get('surfaces',{}).get(name,{})
    bath=style.get('bath') or {}
    c=sf.get('color') or style['overrides'].get(name) or p.get('color') or palette[k]
    if p['role']=='floor' and name in ('bath','ensuite') and not (sf.get('color') or name in style['overrides']):
        c=bath.get('floorColor',c)
    if k in ('hardware','steel') and any(name.startswith(pre) for pre in ('main-','en-')) and 'hardware' in bath:
        hw_map={'chrome':'#dce2e8','nickel':'#bdb8ae','black':'#22252a','gold':'#c9a66b'}
        c=hw_map.get(bath['hardware'],c)
    x,y,z,w,d,h=[p[t]/1000 for t in ['x','y','z','w','d','h']]
    if p['role']=='slider': return
    if p['role']=='wall' or k=='wall':
        if w>d: w-=.0012
        else: d-=.0012
    if name=='fridge-upper.box': w-=.001
    if p['role']=='floor' and k=='oak':
        box(name,x,y,-.086,w,d,.08,material('#8d7762'))
        u=x-w/2
        while u<x+w/2-.0005:
            a=min(.148,x+w/2-u)
            v=y-d/2
            while v<y+d/2-.0005:
                length=min(random.uniform(.28,1.28) if v==y-d/2 else 1.24,y+d/2-v)
                tint=random.randrange(93,108)/100
                oak='#'+''.join('%02x'%min(255,round(int(c[j:j+2],16)*tint)) for j in (1,3,5))
                box(name+'.board',u+a/2,v+length/2,-.006,a-.00036,length-.00036,.006,material(oak,'oak',.30),.00038)
                v+=length
            u+=a
        return
    if k=='glass': mat=material('#d7e5fa',k,.06,.48,.065)
    elif k in ['hardware','steel','metal']: mat=material(c,k,.22,.85)
    elif k=='frame' and p['role']=='frame' and not (sf or name in style['overrides']): mat=material('#ceaa81','trim',.34)
    else: mat=material(c,k,1-sf['gloss'] if 'gloss' in sf else .29 if k in ['stone','cabinet','tile','china'] else .64)
    o=box(name,x,y,z,w,d,h,mat,.002 if p['role']!='wall' else .0006,p['a'],p['shape']=='round')
    if k=='glass': o.visible_shadow=False
    if name.endswith('.track') and name.startswith('living-s.'):
        rail=material('#343a43','',.26,.55)
        for j in range(25):
            box('outside.bar',x-w/2+(j+.5)*w/25,y+.245,0,.018,.02,1.24,rail,.002)
        for high in (.24,1.12,1.26): box('outside.rail',x,y+.245,high,w,.05,.036,rail,.004)
        for sign in (-1,1):
            hx=x+sign*(w/2-.084)
            box('handle',hx,y-.101,.95,.026,.05,.18,material('#9fa09e','',.18,.7),.006)
for p in house['parts']: part(p)
# Only opt-in local, independently reviewed assets can replace procedural meshes.
# GLB authoring convention: front/orientation must match the editor, closed pose.
asset_dir=root/'assets'/'furniture'
replacements={}
for i,f in enumerate(items):
    if 'custom' in f: continue
    kind=f['kind']
    if not kind.isalnum(): continue
    asset=asset_dir/(kind+'.glb')
    if asset.is_file(): replacements[i]=asset

audit=[]
for i,m in enumerate(load('meshes')):
    f=items[m['item']]
    if m['item'] in replacements: continue
    # Per-component material choice: a wood cabinet can include white painted
    # doors, electronics, metal fittings and real glass.
    kind=m.get('surface') or {'가죽':'leather','패브릭':'cloth','원목':'walnut','우드':'walnut'}.get(f['material'],'')
    rgb=[int(m['color'][j:j+2],16)/255 for j in (1,3,5)]
    if not m.get('surface'):
        if m['opacity']<.99:
            kind='furniture-glass' if m['rough']<.2 else ''
        elif m['metal']>.35:
            kind=''
        elif kind=='walnut' and (max(rgb)-min(rgb)<.075 or max(rgb)<.22):
            kind='painted'
        elif f['kind']=='homeRecycleBin':
            kind='painted'
    mat=material(m['color'],kind,m['rough'],m['metal'],m['opacity'],local_coords=bool(m.get('materialCoords')),has_uv=bool(m.get('uv')))
    indices=m['index'] if m['index'] is not None else list(range(len(m['verts'])))
    obj=mesh(f['kind']+'-'+str(m['item'])+'.'+str(i),m['verts'],[indices[j:j+3] for j in range(0,len(indices),3)],mat)
    obj['studio_item_id']=f['id']
    # Preserve Three.js vertex normals and UVs; smooth flags alone lose hard edges.
    data=obj.data
    coords=m.get('materialCoords')
    if coords and len(coords)==len(data.vertices):
        attr=data.attributes.new('studio_material_coords','FLOAT_VECTOR','POINT')
        attr.data.foreach_set('vector',[v for xyz in coords for v in xyz])
    normals=m.get('normals')
    if normals and len(normals)==len(data.vertices):
        for p in data.polygons: p.use_smooth=True
        data.normals_split_custom_set_from_vertices(normals)
    uv=m.get('uv')
    if uv and len(uv)==len(data.vertices):
        layer=data.uv_layers.new(name='UVMap')
        for loop in data.loops: layer.data[loop.index].uv=uv[loop.vertex_index]
    if m['opacity']<.5 and kind!='furniture-glass': obj.visible_shadow=False
for i,f in enumerate(items):
    asset=replacements.get(i)
    if 'custom' in f: asset=out/f['custom']
    if asset is None: continue
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(asset))
    nodes=[o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    bounds=[o.matrix_world@Vector(v) for o in nodes if o.type=='MESH' for v in o.bound_box]
    if not bounds: raise ValueError('No geometry: '+str(asset))
    low,high=[Vector([fn(axis) for axis in zip(*bounds)]) for fn in (min,max)]
    dims=high-low
    if min(dims)<=.000001: raise ValueError('Invalid asset bounds: '+str(asset))
    desired=Vector([f[k]/1000 for k in ('w','d','h')])
    # Custom user imports retain editor's aspect-preserving policy. Opt-in
    # catalog assets fit the exact declared three-axis envelope instead.
    scale=Vector([min(desired[j]/dims[j] for j in range(3))]*3) if 'custom' in f else Vector([desired[j]/dims[j] for j in range(3)])
    group=bpy.data.objects.new('asset-'+f['id'],None)
    s.collection.objects.link(group)
    origin=Vector(((low.x+high.x)/2,(low.y+high.y)/2,low.z))
    for o in nodes:
        o['studio_item_id']=f['id']
        if o.parent not in nodes:
            transform=o.matrix_world.copy()
            o.parent=group
            transform.translation-=origin
            o.matrix_world=transform
    group.scale=scale
    group.rotation_euler.z=-math.radians(f['a'])
    group.location=(f['x']/1000,-f['y']/1000,.002 if f['kind']=='rug' else .015+f.get('z',0)/1000)
    group['studio_item_id']=f['id']
    audit.append({'id':f['id'],'kind':f['kind'],'asset':asset.name,'target_mm':list(desired*1000),'fitted_mm':[round(dims[j]*scale[j]*1000,3) for j in range(3)]})

# Audit every rendered furniture item before lighting or camera rendering.
bpy.context.view_layer.update()
from collections import defaultdict
by_id=defaultdict(list)
for obj in s.objects:
    if obj.type=='MESH' and obj.get('studio_item_id'):
        by_id[obj['studio_item_id']].append(obj)
seen=set(by_id)
expected={f['id'] for f in items}
if len(expected)!=len(items) or seen!=expected:
    raise ValueError('Furniture identity mismatch: missing='+str(sorted(expected-seen))+' extra='+str(sorted(seen-expected)))
# Report actual mesh envelopes in each item's local axes, not rotated world AABBs.
# The existing procedural assets and user imports can be smaller than their design
# envelope; report deviations rather than silently stretching or moving them.
reports=[]
for f in items:
    base=Vector((f['x']/1000,-f['y']/1000,.002 if f['kind']=='rug' else .015+f.get('z',0)/1000))
    a=math.radians(f['a'])
    co,si=math.cos(a),math.sin(a)
    points=[]
    for obj in by_id[f['id']]:
        for vertex in obj.data.vertices:
            p=obj.matrix_world@vertex.co-base
            points.append((co*p.x-si*p.y,si*p.x+co*p.y,p.z))
    if not points: raise ValueError('Empty mesh: '+f['id'])
    bounds=list(zip(*points))
    lo=[min(v)*1000 for v in bounds]
    hi=[max(v)*1000 for v in bounds]
    target=[f[k] for k in ('w','d','h')]
    actual=[round(hi[i]-lo[i],3) for i in range(3)]
    reports.append({'id':f['id'],'kind':f['kind'],'json_position_mm':[f['x'],f['y'],f.get('z',0)],
                    'rotation_deg':f['a'],'render_base_mm':[round(v*1000,3) for v in base],
                    'target_mm':target,'mesh_mm':actual,
                    'size_error_mm':[round(actual[i]-target[i],3) for i in range(3)],
                    'mesh_center_offset_mm':[round((lo[0]+hi[0])/2,3),round((lo[1]+hi[1])/2,3)],
                    'mesh_bottom_offset_mm':round(lo[2],3)})
(out/'asset-audit.json').write_text(json.dumps({'revision':load('camera')['revision'],'expected':len(expected),'rendered':len(seen),'assets':audit,'items':reports},ensure_ascii=False,indent=2))
def light(kind,pos,aim,power,size,col):
    data=bpy.data.lights.new(kind,kind)
    data.energy=power
    data.color=col
    if kind=='SUN': data.angle=size
    else: data.size=size
    lamp=bpy.data.objects.new(kind,data)
    s.collection.objects.link(lamp)
    lamp.location=pos
    lamp.rotation_euler=Vector(aim).to_track_quat('-Z','Y').to_euler()
    return data
height=house['config']['height']/1000
angle=math.radians(style['sun']-315)
light('SUN',(0,0,12),(.28*math.cos(angle)-math.sin(angle),math.cos(angle)+.28*math.sin(angle),-.46),4.5,.052,(1,.81,.6))
for r in house['rooms']:
    x,y=r['x']/1000,r['y']/1000
    if r['id'] in ['living','kitchen','hall','master','west','east','bath','ensuite','entry']:
        temp=style['warm']
        light('AREA',(x,-y,height-.055),(0,0,-1),style['light']*9.5,1.08,(1,.96-temp*.26,.92-temp*.53))
        box('led.rim',x,y,height-.03,.58,.58,.028,material('#c5bfb5'),.003,0,True)
        box('led',x,y,height-.034,.55,.55,.006,material('#fff3e5',glow=2.4*style['light']),.002,0,True)
    if r['id']=='living':
        win=light('AREA',(x,-y-r['d']/2000-.24,1.15),(0,1,-.24),72,2.9,(.78,.89,1))
        win.shape='RECTANGLE'; win.size_y=1.86
    if r['id']=='kitchen':
        light('AREA',(x,.22,1.66),(0,-1,-.23),38,1,(.78,.89,1))
# A synthetic skyline, kept outside the measured apartment.
for side in [-1,1]:
    for i in range(-9,10):
        x=i*30+random.uniform(-5,5)
        y=side*random.uniform(108,188)
        top=random.uniform(6,29)
        box('skyline',x,y,-36,16,13,top+36,material('#bcc9d1',glow=.48))
        for a in (-5.5,-1.8,1.8,5.5):
            box('balconies',x+a,y-side*6.6,-36,2.95,.5,top+35,material('#7c99af',glow=.66))
        for a in range(-34,int(top),3):
            box('ledges',x,y-side*6.7,a,16,.56,1.04,material('#d4d9dc',glow=.44))
box('green',0,0,-27,600,600,1,material('#648344'))
camera=bpy.data.cameras.new('360')
camera.type='PANO'
camera.panorama_type='EQUIRECTANGULAR'
cam=bpy.data.objects.new('capture',camera)
s.collection.objects.link(cam)
s.camera=cam
cam.rotation_euler=(math.pi/2,0,0)
if os.getenv('PASSES')=='1':
    layer=s.view_layers[0]
    layer.use_pass_z=True
    layer.use_pass_cryptomatte_object=True
    layer.use_pass_cryptomatte_material=True
    s.render.image_settings.file_format='OPEN_EXR_MULTILAYER'
    s.render.image_settings.color_depth='32'
# A native Blender scene can be reviewed and reused without rendering.
# Packing image maps makes the .blend self-contained.
if os.getenv('SAVE_BLEND')=='1' or os.getenv('SCENE_ONLY')=='1':
    first=next((x for x in shots if x['id']==os.getenv('ROOM','living')),shots[0])
    cam.location=(first['x']/1000,-first['y']/1000,first['height']/1000)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'studio-photoreal.blend'))
if os.getenv('SCENE_ONLY')=='1':
    raise SystemExit(0)
rooms_env=os.getenv('ROOMS','')
rooms_filter={z.strip() for z in rooms_env.split(',') if z.strip()}
for shot in shots:
    name=shot['id']
    if os.getenv('ROOM') and name!=os.getenv('ROOM'): continue
    if rooms_filter and name not in rooms_filter: continue
    cam.location=(shot['x']/1000,-shot['y']/1000,shot['height']/1000)
    s.render.filepath=str(out/(name+('.exr' if os.getenv('PASSES')=='1' else '.png')))
    if os.getenv("OUTLOOK")=="1":
        import sys
        if not (os.getenv("ROOM") or rooms_filter): raise ValueError("Choose ROOM=living or ROOM=kitchen")
        sys.path.insert(0,str(root))
        from outlook import exterior
        exterior(s,out,shot)
        s.render.filepath=str(out/(name+"-window.png"))
    bpy.ops.render.render(write_still=True)
