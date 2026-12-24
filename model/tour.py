"""Offline Cycles interior capture. Input from tour.ts. No editor geometry is written back."""
import base64
import tempfile
import bpy
import bmesh
import json
import math
import os
import random
import re
import sys
from collections import defaultdict
from mathutils import Euler, Vector
from pathlib import Path

root = Path(__file__).resolve().parent
studio_dir = os.getenv('HOME_STUDIO_CATALOG_INPUT')
out = Path(studio_dir) if studio_dir else Path(os.getenv('STUDIO_TOUR_OUTPUT') or root.parent / 'artifacts/tour')
studio = json.loads((out / 'studio.json').read_text()) if studio_dir else None
load = lambda name: json.loads((out / (name + '.json')).read_text())
house, shots, items = load('shell'), load('camera')['cameras'], load('furniture')
style = house['style']
profile = house.get('lightingProfile')
def linear_rgb(value):
    return tuple((int(value[i:i+2], 16) / 255.0) ** 2.2 for i in (1, 3, 5))
daylight = profile['sky'] if profile else 1.0
ceiling_level = profile['ceiling'] if profile else 1.0

# Reusable procedural PBR + normal maps (local to ignored artifacts; reviewed model/assets/materials take precedence).
sys.path.insert(0, str(root))
from material_maps import ensure_material_maps

generated_maps = ensure_material_maps((root.parent / 'artifacts/asset-studio' if studio else out) / 'material-maps')
palette = json.loads((root / 'palette.json').read_text())
palette.update({k: style[k] for k in ('wall', 'oak', 'ceiling')})
bpy.ops.wm.read_factory_settings(use_empty=True)


def enable_gpu(scene):
    if os.getenv('CPU_ONLY') == '1':
        return
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for backend in ('METAL', 'OPTIX', 'CUDA', 'HIP'):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                gpus = [d for d in prefs.devices if d.type == backend]
                if gpus:
                    for d in prefs.devices:
                        d.use = d.type == backend
                    scene.cycles.device = 'GPU'
                    return
            except Exception:
                continue
    except Exception:
        pass


s = bpy.context.scene
s.render.engine = 'CYCLES'
enable_gpu(s)
s.cycles.samples = int(os.getenv('SAMPLES', '128'))
s.cycles.max_bounces = 10
s.cycles.diffuse_bounces = 5
s.cycles.glossy_bounces = 5
s.cycles.transmission_bounces = 8
s.cycles.transparent_max_bounces = 8
s.cycles.sample_clamp_indirect = 8.5
s.cycles.use_denoising = os.getenv('DENOISE', '1') == '1'
if hasattr(s.cycles, 'denoising_input_passes'):
    s.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
if hasattr(s.cycles, 'denoising_prefilter'):
    s.cycles.denoising_prefilter = 'ACCURATE'
s.cycles.adaptive_threshold = float(os.getenv('ADAPTIVE_THRESHOLD', '0.015'))

s.render.resolution_percentage = 100
s.render.resolution_x = W = int(os.getenv('WIDTH', '4096'))
s.render.resolution_y = W // 2
s.render.image_settings.file_format = 'PNG'
s.render.image_settings.color_mode = 'RGB'

# Photographic tone mapping (AgX default for natural window highlight rolloff; overrideable via VIEW_TRANSFORM)
view_tf = os.getenv('VIEW_TRANSFORM', 'AgX')
try:
    s.view_settings.view_transform = view_tf
except Exception:
    s.view_settings.view_transform = 'Khronos PBR Neutral'
view_look = os.getenv('VIEW_LOOK', 'AgX - Medium High Contrast' if s.view_settings.view_transform == 'AgX' else 'None')
try:
    s.view_settings.look = view_look
except Exception:
    s.view_settings.look = 'None'
s.view_settings.exposure = float(os.getenv('EXPOSURE', '0.05'))

# Physical Nishita sky + soft scattered afternoon cloud luminance so windows, oak floors, and OLED glass reflect real sky
s.world = bpy.data.worlds.new('Daylight')
s.world.use_nodes = True
wn = s.world.node_tree.nodes
wl = s.world.node_tree.links.new
bg = wn['Background']
sky = wn.new('ShaderNodeTexSky')
sky.sky_type = 'NISHITA'
sky.sun_disc = False  # Direct crisp sunbeam handled by calibrated SUN light for exact architectural control
sky.sun_elevation = math.radians(profile['elevation'] if profile else 34.0)
sky.sun_rotation = math.radians(style['sun'] - 180.0)
sky.air_density = 1.15
sky.dust_density = 1.10
sky.ozone_density = 1.15

wcoord = wn.new('ShaderNodeTexCoord')
wsep = wn.new('ShaderNodeSeparateXYZ')
wl(wcoord.outputs['Generated'], wsep.inputs['Vector'])
cloud_scale = wn.new('ShaderNodeVectorMath')
cloud_scale.operation = 'MULTIPLY'
cloud_scale.inputs[1].default_value = (2.6, 2.6, 8.0)
wl(wcoord.outputs['Generated'], cloud_scale.inputs[0])
cloud_noise = wn.new('ShaderNodeTexNoise')
cloud_noise.inputs['Scale'].default_value = 3.4
cloud_noise.inputs['Detail'].default_value = 7.0
cloud_noise.inputs['Roughness'].default_value = 0.62
wl(cloud_scale.outputs[0], cloud_noise.inputs['Vector'])
cloud_ramp = wn.new('ShaderNodeValToRGB')
cloud_ramp.color_ramp.elements[0].position = 0.44
cloud_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
cloud_ramp.color_ramp.elements[1].position = 0.76
cloud_ramp.color_ramp.elements[1].color = (0.38, 0.38, 0.38, 1.0)
wl(cloud_noise.outputs['Fac'], cloud_ramp.inputs['Fac'])

sky_mix = wn.new('ShaderNodeMix')
sky_mix.data_type = 'RGBA'
sky_mix.blend_type = 'MIX'
sky_mix.inputs['B'].default_value = (0.96, 0.97, 0.99, 1.0)
wl(cloud_ramp.outputs['Color'], sky_mix.inputs['Factor'])
wl(sky.outputs['Color'], sky_mix.inputs['A'])
wl(sky_mix.outputs['Result'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = float(os.getenv('SKY_STRENGTH', '1.45')) * daylight

# Subtle real-camera lens bloom around bright daylight windows (disabled during multilayer EXR pass export)
if not studio and os.getenv('PASSES') != '1' and os.getenv('NO_BLOOM') != '1':
    s.use_nodes = True
    cnt = s.node_tree
    cnt.nodes.clear()
    rl = cnt.nodes.new('CompositorNodeRLayers')
    glare = cnt.nodes.new('CompositorNodeGlare')
    glare.glare_type = 'BLOOM'
    if 'Threshold' in glare.inputs:
        glare.inputs['Threshold'].default_value = 1.65
        glare.inputs['Smoothness'].default_value = 0.28
        glare.inputs['Strength'].default_value = 0.075
        glare.inputs['Size'].default_value = 0.42
    else:
        glare.threshold = 1.65
        glare.mix = -0.88
        glare.size = 6
    comp = cnt.nodes.new('CompositorNodeComposite')
    cnt.links.new(rl.outputs['Image'], glare.inputs['Image'])
    cnt.links.new(glare.outputs['Image'], comp.inputs['Image'])

random.seed(51)
mats = {}


def linear(c):
    rgb = [int(c[i : i + 2], 16) / 255.0 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb]


def scale_hex(hex_c: str, mult: float):
    r, g, b = (min(255, max(0, round(int(hex_c[i : i + 2], 16) * mult))) for i in (1, 3, 5))
    return f'#{r:02x}{g:02x}{b:02x}'


def build_arch_glass_material(name='arch_glass', tint='#f4f9ff', rough=0.015, ior=1.51):
    """Cycles architectural double-glazed window glass: physical Fresnel reflections for camera/glossy rays,
    zero shadow/GI blockage for sun & diffuse sky bounce rays."""
    if name in mats:
        return mats[name]
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    link = m.node_tree.links.new
    n.clear()
    out_node = n.new('ShaderNodeOutputMaterial')
    lp = n.new('ShaderNodeLightPath')
    add_ray = n.new('ShaderNodeMath')
    add_ray.operation = 'MAXIMUM'
    link(lp.outputs['Is Shadow Ray'], add_ray.inputs[0])
    link(lp.outputs['Is Diffuse Ray'], add_ray.inputs[1])

    trans_gi = n.new('ShaderNodeBsdfTransparent')
    trans_gi.inputs['Color'].default_value = (1.0, 1.0, 1.0, 1.0)

    trans_cam = n.new('ShaderNodeBsdfTransparent')
    c_lin = linear(tint)
    trans_cam.inputs['Color'].default_value = (*c_lin, 1.0)

    glossy = n.new('ShaderNodeBsdfGlossy')
    glossy.inputs['Color'].default_value = (0.96, 0.98, 1.0, 1.0)
    glossy.inputs['Roughness'].default_value = rough

    fresnel = n.new('ShaderNodeFresnel')
    fresnel.inputs['IOR'].default_value = ior
    # Attenuate grazing mirror effect slightly so interior stays clear like coated Low-E glass
    fres_mul = n.new('ShaderNodeMath')
    fres_mul.operation = 'MULTIPLY'
    fres_mul.inputs[1].default_value = 0.62
    link(fresnel.outputs['Fac'], fres_mul.inputs[0])

    glass_mix = n.new('ShaderNodeMixShader')
    link(fres_mul.outputs['Value'], glass_mix.inputs['Fac'])
    link(trans_cam.outputs['BSDF'], glass_mix.inputs[1])
    link(glossy.outputs['BSDF'], glass_mix.inputs[2])

    final_mix = n.new('ShaderNodeMixShader')
    link(add_ray.outputs['Value'], final_mix.inputs['Fac'])
    link(glass_mix.outputs['Shader'], final_mix.inputs[1])
    link(trans_gi.outputs['BSDF'], final_mix.inputs[2])
    link(final_mix.outputs['Shader'], out_node.inputs['Surface'])
    return m


def attach_pbr_maps(m, color, kind, rough, local_coords=False, has_uv=False, uv_pre_scaled=False):
    n = m.node_tree.nodes
    link = m.node_tree.links.new
    shader = next(nd for nd in n if nd.type == 'BSDF_PRINCIPLED')
    xyz = n.new('ShaderNodeTexCoord')
    coords = xyz.outputs['Object']
    if local_coords:
        attr = n.new('ShaderNodeAttribute')
        attr.attribute_name = 'studio_material_coords'
        coords = attr.outputs['Vector']

    wood = kind in ['oak', 'walnut', 'trim']
    if wood:
        vec = n.new('ShaderNodeVectorMath')
        vec.operation = 'MULTIPLY'
        vec.inputs[1].default_value = (2.2, 6.5, 2.2) if has_uv else ((2.6, 22.0, 5.5) if kind == 'oak' else (3.0, 19.0, 5.0))
        link(coords, vec.inputs[0])
        tex = n.new('ShaderNodeTexNoise')
        link(vec.outputs[0], tex.inputs[0])
        tex.inputs['Scale'].default_value = 1.25
        tex.inputs['Detail'].default_value = 5.0
        tex.inputs['Roughness'].default_value = 0.55
        tex.inputs['Distortion'].default_value = 0.16
        ramp = n.new('ShaderNodeValToRGB')
        contrast = 0.024 if has_uv else (0.055 if kind == 'oak' else 0.08)
        for elem, pos, mul in zip(ramp.color_ramp.elements, [0.2, 0.8], [1.0 - contrast, 1.0 + contrast * 0.65]):
            elem.position = pos
            elem.color = (*(v * mul for v in color), 1.0)
        link(tex.outputs[0], ramp.inputs[0])
        link(ramp.outputs[0], shader.inputs['Base Color'])
    elif kind in ['wall', 'stone', 'tile', 'leather', 'cloth', 'rug']:
        vec = n.new('ShaderNodeVectorMath')
        vec.operation = 'MULTIPLY'
        vec.inputs[1].default_value = (85, 85, 85) if kind == 'wall' else (18, 18, 18) if kind == 'stone' else (150, 150, 150)
        link(coords, vec.inputs[0])
        tex = n.new('ShaderNodeTexNoise')
        link(vec.outputs[0], tex.inputs[0])
        tex.inputs['Scale'].default_value = 1.0
        tex.inputs['Detail'].default_value = 5.0
        tex.inputs['Distortion'].default_value = 0.08
        ramp = n.new('ShaderNodeValToRGB')
        contrast = 0.07 if kind in ('stone', 'rug') else 0.032 if kind == 'wall' else 0.06
        for elem, pos, mul in zip(ramp.color_ramp.elements, [0.25, 0.75], [1.0 - contrast, 1.0 + contrast * 0.6]):
            elem.position = pos
            elem.color = (*(v * mul for v in color), 1.0)
        link(tex.outputs[0], ramp.inputs[0])
        link(ramp.outputs[0], shader.inputs['Base Color'])

    map_kind = 'oak' if kind in ('walnut', 'trim') else ('stone' if kind == 'tile' else kind)
    folder = root / 'assets' / 'materials' / kind
    generated = generated_maps / map_kind
    tile_m = {
        'oak': 0.80,
        'walnut': 0.72,
        'trim': 0.65,
        'wall': 0.42,
        'tile': 0.60,
        'stone': 0.65,
        'leather': 0.16,
        'cloth': 0.14,
        'rug': 0.85,
    }.get(kind, 0.50)

    if kind and (folder.is_dir() or generated.is_dir()):
        repeat_box = n.new('ShaderNodeVectorMath')
        repeat_box.operation = 'SCALE'
        repeat_box.inputs[3].default_value = 1.0 / tile_m
        link(coords, repeat_box.inputs[0])

        uv_vec = xyz.outputs['UV']
        if has_uv and not uv_pre_scaled:
            repeat_uv = n.new('ShaderNodeVectorMath')
            repeat_uv.operation = 'SCALE'
            repeat_uv.inputs[3].default_value = 1.0 / tile_m
            link(xyz.outputs['UV'], repeat_uv.inputs[0])
            uv_vec = repeat_uv.outputs[0]

        def texture(name, noncolor=True, use_uv=False):
            path = folder / (name + '.png')
            if not path.is_file():
                path = generated / (name + '.png')
            if not path.is_file():
                return None
            image = bpy.data.images.load(str(path), check_existing=True)
            image.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
            tex = n.new('ShaderNodeTexImage')
            tex.image = image
            tex.extension = 'REPEAT'
            tex.projection = 'FLAT' if use_uv else 'BOX'
            if not use_uv:
                tex.projection_blend = 0.22
            link(uv_vec if use_uv else repeat_box.outputs[0], tex.inputs['Vector'])
            return tex.outputs['Color']

        use_uv_maps = bool(has_uv)
        albedo = texture('albedo', False, use_uv=use_uv_maps)
        if albedo:
            gray = n.new('ShaderNodeRGBToBW')
            link(albedo, gray.inputs[0])
            remap = n.new('ShaderNodeMapRange')
            lo_m, hi_m = (
                (0.95, 1.04)
                if kind == 'wall'
                else (0.94, 1.05)
                if kind in ('oak', 'walnut', 'trim')
                else (0.91, 1.08)
                if kind in ('stone', 'tile')
                else (0.84, 1.14)
                if kind == 'rug'
                else (0.90, 1.08)
            )
            remap.inputs['To Min'].default_value = lo_m
            remap.inputs['To Max'].default_value = hi_m
            link(gray.outputs[0], remap.inputs['Value'])
            mix = n.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1.0
            base = shader.inputs['Base Color']
            if base.is_linked:
                link(base.links[0].from_socket, mix.inputs['A'])
            else:
                mix.inputs['A'].default_value = (*color, 1.0)
            link(remap.outputs[0], mix.inputs['B'])
            link(mix.outputs['Result'], base)

        roughmap = texture('roughness', True, use_uv=use_uv_maps)
        if roughmap:
            remap = n.new('ShaderNodeMapRange')
            span = 0.11 if wood else 0.08 if kind == 'wall' else 0.13
            remap.inputs['To Min'].default_value = max(0.04, rough - span)
            remap.inputs['To Max'].default_value = min(0.97, rough + span)
            link(roughmap, remap.inputs['Value'])
            link(remap.outputs[0], shader.inputs['Roughness'])

        normalmap = texture('normal', True, use_uv=True) if has_uv else None
        if normalmap:
            normal = n.new('ShaderNodeNormalMap')
            n_str = {
                'rug': 0.92,
                'leather': 0.42,
                'cloth': 0.40,
                'oak': 0.16,
                'walnut': 0.16,
                'trim': 0.14,
                'stone': 0.09,
                'tile': 0.08,
                'wall': 0.18,
            }.get(kind, 0.22)
            normal.inputs['Strength'].default_value = n_str
            link(normalmap, normal.inputs['Color'])
            link(normal.outputs[0], shader.inputs['Normal'])
        else:
            heightmap = texture('height', True, use_uv=use_uv_maps)
            if heightmap:
                relief = n.new('ShaderNodeBump')
                relief.inputs['Strength'].default_value = (
                    0.22 if kind == 'rug' else 0.09 if wood else 0.06 if kind == 'wall' else 0.12
                )
                relief.inputs['Distance'].default_value = 0.00018 if kind in ('oak', 'walnut', 'wall', 'leather') else 0.00035
                link(heightmap, relief.inputs['Height'])
                link(relief.outputs[0], shader.inputs['Normal'])


def material(c, kind='', rough=0.55, metal=0, alpha=1, glow=0, local_coords=False, has_uv=True):
    if kind == 'glass' and glow == 0:
        return build_arch_glass_material('arch_glass_' + c, c, rough=0.015, ior=1.51)
    key = (c, kind, rough, metal, alpha, glow, local_coords, has_uv)
    if key in mats:
        return mats[key]
    m = mats[key] = bpy.data.materials.new(kind + c)
    m.use_nodes = True
    n = m.node_tree.nodes
    shader = next(nd for nd in n if nd.type == 'BSDF_PRINCIPLED')
    color = linear(c)
    shader.inputs['Base Color'].default_value = (*color, 1.0)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Alpha'].default_value = alpha
    if kind == 'screen':
        shader.inputs['Coat Weight'].default_value = 0.85
        shader.inputs['Coat Roughness'].default_value = 0.035
    if kind == 'painted':
        shader.inputs['Coat Weight'].default_value = 0.16
        shader.inputs['Coat Roughness'].default_value = 0.24
    if kind == 'cabinet':
        shader.inputs['Coat Weight'].default_value = 0.22
        shader.inputs['Coat Roughness'].default_value = 0.18
    if kind == 'oak':
        shader.inputs['Coat Weight'].default_value = 0.28
        shader.inputs['Coat Roughness'].default_value = 0.16
    if kind in ('tile', 'stone'):
        shader.inputs['Coat Weight'].default_value = 0.20
        shader.inputs['Coat Roughness'].default_value = 0.18
    if kind == 'china':
        shader.inputs['Coat Weight'].default_value = 0.82
        shader.inputs['Coat Roughness'].default_value = 0.05
    if kind == 'furniture-glass':
        shader.inputs['Metallic'].default_value = 0
        shader.inputs['Alpha'].default_value = 1
        shader.inputs['Transmission Weight'].default_value = 0.94
        shader.inputs['IOR'].default_value = 1.49
        shader.inputs['Roughness'].default_value = 0.03
    if glow:
        shader.inputs['Emission Color'].default_value = (*color, 1.0)
        shader.inputs['Emission Strength'].default_value = glow
    if kind == 'leather':
        shader.inputs['Coat Weight'].default_value = 0.18
        shader.inputs['Coat Roughness'].default_value = 0.30
    if kind == 'foliage':
        shader.inputs['Subsurface Weight'].default_value = 0.12
        shader.inputs['Subsurface Scale'].default_value = 0.001
        shader.inputs['Coat Weight'].default_value = 0.12
    if kind == 'cloth':
        shader.inputs['Sheen Weight'].default_value = 0.36
    if kind == 'rug':
        shader.inputs['Sheen Weight'].default_value = 0.62
    attach_pbr_maps(m, color, kind, rough, local_coords=local_coords, has_uv=has_uv)
    return m


def assign_metric_box_uv(data, uv_offset=(0.0, 0.0)):
    """Assign world-meter box UVs so tangent-space normal maps work cleanly on all architectural meshes."""
    if not data.polygons:
        return
    layer = data.uv_layers.new(name='UVMap') if not data.uv_layers else data.uv_layers[0]
    ox, oy = uv_offset
    verts = data.vertices
    for poly in data.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            co = verts[data.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                layer.data[li].uv = (co.x + ox, co.y + oy)
            elif ax >= ay:
                layer.data[li].uv = (co.y + ox, co.z + oy)
            else:
                layer.data[li].uv = (co.x + ox, co.z + oy)


def mesh(name, verts, faces, mat, assign_uv=True, uv_offset=(0.0, 0.0)):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    if assign_uv:
        assign_metric_box_uv(data, uv_offset=uv_offset)
    data.materials.append(mat)
    obj = bpy.data.objects.new(name, data)
    s.collection.objects.link(obj)
    return obj


faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def box(name, x, y, z, w, d, h, mat, bevel=0, angle=0, rounding=False, uv_offset=(0.0, 0.0)):
    if rounding:
        verts = [
            (w * 0.5 * math.cos(i * math.pi / 16), d * 0.5 * math.sin(i * math.pi / 16), k * h / 2)
            for k in (-1, 1)
            for i in range(32)
        ]
        polygons = [tuple(range(31, -1, -1)), tuple(range(32, 64))] + [
            (i, (i + 1) % 32, (i + 1) % 32 + 32, i + 32) for i in range(32)
        ]
    else:
        verts = [(u * w / 2, v * d / 2, k * h / 2) for k in (-1, 1) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        polygons = faces
    o = mesh(name, verts, polygons, mat, assign_uv=True, uv_offset=uv_offset)
    o.location = (x, -y, z + h / 2)
    o.rotation_euler.z = -math.radians(angle)
    if rounding:
        for poly in o.data.polygons:
            poly.use_smooth = True
    if bevel:
        b = o.modifiers.new('Edge', 'BEVEL')
        b.width = min(bevel, min(w, d, h) * 0.18)
        b.segments = 3
        b.harden_normals = True
    return o


def build_door_lever_handle(name, x, y, z, w, d, h, angle, mat):
    """Replace 110x104x32mm metal brick with sculpted round escutcheon rosettes + satin-nickel lever handles."""
    # Door leaf thickness is ~38mm; handle center is near lever pivot
    rad = math.radians(angle)
    ca, sa = math.cos(rad), math.sin(rad)
    # Local +X runs along door width toward hinge/latch, local +Y is perpendicular through door thickness
    # Place dual rosettes on both faces of door leaf (offset +-22mm along local Y)
    zc = z + h * 0.5
    # Spindle passing through leaf
    sp = box(name + '.spindle', x, y, zc - 0.006, 0.012, 0.056, 0.012, mat, 0.002, angle)
    for side in (-1, 1):
        # Local offset: lever points toward door center (-X in handle local space)
        off_y = side * 0.022
        rx = x - sa * off_y
        ry = y + ca * off_y
        # Round rosette plate (52mm dia, 7mm thick) -> vertical cylinder rotated 90 deg
        rosette = box(name + f'.rose{side}', rx, ry, zc - 0.025, 0.050, 0.050, 0.008, mat, 0.002, 0, True)
        rosette.rotation_euler = (math.pi / 2, 0.0, -rad)
        rosette.location = (rx, -ry, zc)
        # Neck stem
        nx_p = x - sa * (side * 0.036)
        ny_p = y + ca * (side * 0.036)
        neck = box(name + f'.neck{side}', nx_p, ny_p, zc - 0.008, 0.016, 0.016, 0.024, mat, 0.002, 0, True)
        neck.rotation_euler = (math.pi / 2, 0.0, -rad)
        neck.location = (nx_p, -ny_p, zc)
        # Sleek tapered horizontal lever bar (112mm wide, 14mm deep, 19mm high)
        lx_p = x - ca * 0.044 - sa * (side * 0.048)
        ly_p = y - sa * 0.044 + ca * (side * 0.048)
        box(name + f'.lever{side}', lx_p, ly_p, zc - 0.0095, 0.112, 0.014, 0.019, mat, 0.004, angle)
    return sp


def build_gooseneck_kitchen_faucet(x, y, z, mat):
    """Sculpted curved chrome gooseneck kitchen mixer faucet matching modern Korean apartments."""
    # Base collar + mixer body + side pin lever
    box('kitchen.tap.collar', x, y, z, 0.052, 0.052, 0.014, mat, 0.003, 0, True)
    box('kitchen.tap.body', x, y, z + 0.014, 0.042, 0.042, 0.115, mat, 0.003, 0, True)
    box('kitchen.tap.lever', x + 0.032, y, z + 0.072, 0.012, 0.012, 0.075, mat, 0.003, 0, True)
    # Smooth 3D arched gooseneck tube curving forward (+Y in house coords = -Y in Blender coords) into sink bowl
    curve = bpy.data.curves.new('kitchen.tap.arch', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = 0.0115
    curve.bevel_resolution = 6
    curve.use_fill_caps = True
    sp = curve.splines.new('BEZIER')
    sp.bezier_points.add(2)
    pts = [
        ((x, -y, z + 0.125), (x, -y, z + 0.08), (x, -y, z + 0.25)),
        ((x, -(y + 0.105), z + 0.315), (x, -(y + 0.015), z + 0.315), (x, -(y + 0.195), z + 0.315)),
        ((x, -(y + 0.215), z + 0.215), (x, -(y + 0.215), z + 0.275), (x, -(y + 0.215), z + 0.195)),
    ]
    for bp, (co, hl, hr) in zip(sp.bezier_points, pts):
        bp.co = co
        bp.handle_left = hl
        bp.handle_right = hr
    cobj = bpy.data.objects.new('kitchen.tap.arch', curve)
    cobj.data.materials.append(mat)
    s.collection.objects.link(cobj)
    # Aerator nozzle tip
    box('kitchen.tap.nozzle', x, y + 0.215, z + 0.196, 0.028, 0.028, 0.022, mat, 0.003, 0, True)


def build_sculpted_toilet(prefix, seat_p, tank_p, mat_china, mat_chrome):
    """Replace hockey-puck WC cylinders with a contoured one-piece skirted porcelain toilet."""
    sx, sy, sz, sw, sd, sh = [seat_p[k] / 1000.0 for k in ('x', 'y', 'z', 'w', 'd', 'h')]
    # Tapered skirted lower porcelain pedestal + contoured upper rim & soft-close seat lid
    box(f'{prefix}.pedestal', sx, sy, 0.0, sw * 0.78, sd * 0.80, sh * 0.62, mat_china, 0.025, 0, True)
    box(f'{prefix}.bowl_flare', sx, sy, sh * 0.45, sw * 0.96, sd * 0.96, sh * 0.52, mat_china, 0.045, 0, True)
    box(f'{prefix}.rim', sx, sy, sh * 0.94, sw, sd, 0.032, mat_china, 0.012, 0, True)
    box(f'{prefix}.lid', sx, sy, sh + 0.004, sw * 1.01, sd * 1.01, 0.026, mat_china, 0.010, 0, True)
    if tank_p:
        tx, ty, tz, tw, td, th = [tank_p[k] / 1000.0 for k in ('x', 'y', 'z', 'w', 'd', 'h')]
        # Connect bridge skirt + gently rounded porcelain cistern + dual-flush chrome button
        box(f'{prefix}.cistern', tx, ty, sh * 0.45, tw * 0.96, td * 0.96, th - sh * 0.45, mat_china, 0.018)
        box(f'{prefix}.cistern_lid', tx, ty, th - 0.024, tw * 0.99, td * 0.99, 0.026, mat_china, 0.008)
        box(f'{prefix}.flush_btn', tx, ty, th + 0.002, 0.048, 0.032, 0.006, mat_chrome, 0.002, 0, True)


def studio_part(p):
    if not studio:
        return True
    kind = studio['kind']
    name = p['id']
    if kind == 'mirror':
        return False
    if kind in ('tap', 'hardware'):
        return name == 'main-basin.tap' or name in [
            'main-basin.design-' + key for key in ('stem','spout','nozzle','lever')
        ]
    if kind == 'shower':
        return name.startswith('main-shower.')
    return name.startswith('main-' + kind + '.')


wc_parts = {}
for p in house['parts']:
    if not studio_part(p):
        continue
    if p['id'].startswith(('main-wc.', 'en-wc.')):
        pre, sub = p['id'].split('.', 1)
        wc_parts.setdefault(pre, {})[sub] = p


def tile_grid(bath, face, width, height):
    """Yield centres and clipped tile faces in metres, using the editor's module pitch."""
    default = '600x600' if face == 'wall' else '300x300'
    pattern = bath.get(face + 'Tile', 'porcelain')
    cols, rows = {'subway': (2, 4), 'mosaic': (6, 6)}.get(pattern, (1, 1))
    a, b = map(int, bath.get(face + 'TileSize', default).split('x'))
    dx, dy = a / (1000 * cols), b / (1000 * rows)
    gap = bath.get('groutWidth', 2) / 2000
    for row in range(math.ceil(height / dy)):
        y0, y1 = row * dy + gap, min(height, (row + 1) * dy - gap)
        shift = dx / 2 if pattern == 'subway' and row % 2 else 0
        for col in range(math.ceil((width + shift) / dx)):
            x0 = max(0, col * dx - shift + gap)
            x1 = min(width, (col + 1) * dx - shift - gap)
            if x1 - x0 > 0.001 and y1 - y0 > 0.001:
                yield (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0


photo_mats = {}


def swatch_material(source, label, pitch, roughness):
    """Use embedded image data only. Never fetch a product URL from a project."""
    key = (source, label, pitch)
    if key in photo_mats:
        return photo_mats[key]
    header, encoded = source.split(',', 1)
    suffix = {'data:image/jpeg;base64': '.jpg', 'data:image/png;base64': '.png',
              'data:image/webp;base64': '.webp'}[header]
    with tempfile.NamedTemporaryFile(suffix=suffix) as f:
        f.write(base64.b64decode(encoded, validate=True))
        f.flush()
        image = bpy.data.images.load(f.name, check_existing=False)
        image.pack()
    image.name = 'sample-' + label
    mat = bpy.data.materials.new('sample-' + label)
    mat.use_nodes = True
    nodes, connect = mat.node_tree.nodes, mat.node_tree.links.new
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = roughness
    uv = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (1 / pitch[0], 1 / pitch[1], 1)
    mapping.inputs['Location'].default_value = (0.5, 0.5, 0)
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = image
    connect(uv.outputs['UV'], mapping.inputs['Vector'])
    connect(mapping.outputs['Vector'], texture.inputs['Vector'])
    connect(texture.outputs['Color'], shader.inputs['Base Color'])
    photo_mats[key] = mat
    return mat


def tile_offset(bath, face):
    return (0, 0) if bath.get(face + 'Image') else (random.random(), random.random())


def tile_material(bath, face, color):
    if bath.get(face + 'Image'):
        gap = bath['groutWidth']
        pitch = tuple((int(mm) - gap) / 1000 for mm in bath[face + 'TileSize'].split('x'))
        return swatch_material(bath[face + 'Image'], face, pitch, 0.24 if face == 'wall' else 0.42)
    pattern = bath.get(face + 'Tile', 'porcelain')
    rough = {'marble': 0.16, 'subway': 0.20, 'terrazzo': 0.48}.get(pattern, 0.24 if face == 'wall' else 0.42)
    if pattern not in ('marble', 'terrazzo'):
        return material(scale_hex(color, random.uniform(0.975, 1.025)), 'tile', rough)
    m = material(color, pattern, rough)
    if m.get('pattern_ready'):
        return m
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    marble = pattern == 'marble'
    tex = nodes.new('ShaderNodeTexNoise' if marble else 'ShaderNodeTexVoronoi')
    tex.inputs['Scale'].default_value = 3 if marble else 78
    if marble:
        tex.inputs['Detail'].default_value = 6
        tex.inputs['Distortion'].default_value = 1.8
    link(nodes.new('ShaderNodeTexCoord').outputs['UV'], tex.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    points = ramp.color_ramp.elements
    points[0].position = 0.47 if marble else 0.19
    points[1].position = 0.50 if marble else 0.23
    points[0].color = (*linear(scale_hex(color, 0.58)), 1)
    points[1].color = (*linear(color), 1)
    if marble:
        points.new(0.43).color = (*linear(color), 1)
    link(tex.outputs['Fac' if marble else 'Distance'], ramp.inputs[0])
    link(ramp.outputs[0], shader.inputs['Base Color'])
    m['pattern_ready'] = True
    return m


def part(p):
    name = p['id']
    k = p['mat']
    # Handled by dedicated contoured builders below
    if name in ('counter-n.tap', 'counter-n.spout') or (name.startswith(('main-wc.', 'en-wc.')) and '.design-' not in name):
        return

    sf = style.get('surfaces', {}).get(name, {})
    bath = style.get('bath') or {}
    c = sf.get('color') or style['overrides'].get(name) or p.get('color') or palette[k]
    if p['role'] == 'floor' and name in ('bath', 'ensuite'):
        c = bath.get('floorColor', c)
    if k in ('hardware', 'steel') and any(name.startswith(pre) for pre in ('main-', 'en-')) and 'hardware' in bath:
        hw_map = {'chrome': '#dce2e8', 'nickel': '#bdb8ae', 'black': '#22252a', 'gold': '#c9a66b'}
        c = hw_map.get(bath['hardware'], c)
    x, y, z, w, d, h = [p[t] / 1000.0 for t in ['x', 'y', 'z', 'w', 'd', 'h']]
    if p['role'] == 'wall' or k == 'wall':
        if w > d:
            w -= 0.0012
        else:
            d -= 0.0012
    if name == 'fridge-upper.box':
        w -= 0.001

    # 1. Realistic semi-satin oakplank flooring with subtle natural plank nuance (97..103%) & staggered grain UVs
    if p['role'] == 'floor' and k == 'oak':
        box(name, x, y, -0.086, w, d, 0.08, material('#8d7762'))
        u = x - w / 2
        row_idx = 0
        while u < x + w / 2 - 0.0005:
            a = min(0.138, x + w / 2 - u)
            v = y - d / 2
            first_len = 0.34 + ((row_idx * 0.37) % 0.78)
            first = True
            while v < y + d / 2 - 0.0005:
                length = min(first_len if first else 1.18, y + d / 2 - v)
                first = False
                tint = random.uniform(0.972, 1.028)
                oak = scale_hex(c, tint)
                uv_off = (random.uniform(0.0, 3.5), random.uniform(0.0, 3.5))
                box(
                    name + '.board',
                    u + a / 2,
                    v + length / 2,
                    -0.006,
                    a - 0.00045,
                    length - 0.00045,
                    0.006,
                    material(oak, 'oak', 0.25),
                    0.00045,
                    0,
                    False,
                    uv_off,
                )
                v += length
            u += a
            row_idx += 1
        return

    # 2. Tiled anti-slip 300x300mm porcelain bathroom floors with grout joints
    if p['role'] == 'floor' and name in ('bath', 'ensuite'):
        grout_c = bath.get('groutColor', '#b8b4ac')
        box(name + '.bed', x, y, -0.088, w, d, 0.087, material(grout_c, 'tile', 0.78))
        for u, v, tw, td in tile_grid(bath, 'floor', w, d):
            box(name + '.ftile', x - w / 2 + u, y - d / 2 + v, -0.0025, tw, td, 0.0025,
                tile_material(bath, 'floor', c), 0.0004, 0, False, tile_offset(bath, 'floor'))
        return

    # 3. Sculpted door lever handles
    if p['role'] == 'door' and name.endswith('.handle'):
        build_door_lever_handle(name, x, y, z, w, d, h, p['a'], material('#c4c7cc', 'hardware', 0.22, 0.90))
        return

    # 4. Sleek ceramic induction glass cooktop & flush zone markings
    if name == 'counter-e.range':
        box(name, x, y, z - 0.006, w, d, 0.008, material('#0b0d10', 'screen', 0.04, 0.08), 0.0015)
        return
    if name.startswith('counter-e.ring'):
        box(name, x, y, z - 0.0075, w, d, 0.0015, material('#3b4048', '', 0.22, 0.35), 0.0004, 0, True)
        box(name + '.in', x, y, z - 0.0072, w * 0.88, d * 0.88, 0.0016, material('#0b0d10', 'screen', 0.04, 0.08), 0.0004, 0, True)
        return

    # 5. Bathroom basin/tub mixer taps: sculpted chrome column + angled spout + top lever
    if name in ('main-basin.tap', 'en-basin.tap', 'main-tub.tap'):
        m_tap = material(c, 'hardware', 0.16, 0.94)
        box(name + '.body', x, y - d * 0.22, z, 0.038, 0.038, h * 0.84, m_tap, 0.003, 0, True)
        box(name + '.spout', x, y + d * 0.12, z + h * 0.56, 0.024, d * 0.85, 0.020, m_tap, 0.004)
        box(name + '.lever', x, y - d * 0.12, z + h * 0.84, 0.032, 0.072, 0.014, m_tap, 0.003)
        return

    paper = sf.get('image') if sf.get('wallpaper') else style.get('wallImage')
    if (k == 'wall' and p['role'] == 'wall' and not sf.get('tile') and paper
            and sf.get('wallpaper', style.get('wallFinish')) == 'custom'):
        mat = swatch_material(paper, 'paper', (1.4, 1.4), 0.78)
    elif k == 'glass':
        mat = material('#eef6ff', 'glass', 0.015, 0, 1)
    elif k in ['hardware', 'steel', 'metal']:
        mat = material(c, k, 0.18 if k != 'metal' else 0.30, 0.92 if k != 'metal' else 0.78)
    elif k == 'frame' and p['role'] == 'slider' and not (sf or name in style['overrides']):
        mat = material('#383d45', '', 0.32, 0.62)
    elif k == 'frame' and p['role'] == 'frame' and not (sf or name in style['overrides']):
        mat = material('#c7a075', 'trim', 0.34)
    elif k == 'china':
        mat = material(c, k, 0.12, 0.02)
    else:
        mat = material(
            c,
            k,
            1 - sf['gloss'] if 'gloss' in sf else 0.26 if k in ['stone', 'cabinet', 'tile'] else 0.68,
        )

    # Slight 2mm reveal gap between adjacent kitchen cabinet doors so doors read cleanly
    if '.front' in name and k == 'cabinet':
        if w > d:
            w -= 0.0025
        else:
            d -= 0.0025

    o = box(name, x, y, z, w, d, h, mat, 0.002 if p['role'] != 'wall' else 0.0008, p['a'], p['shape'] == 'round')
    if k == 'glass':
        o.visible_shadow = False
        # Slim matte-black EPDM rubber glazing gasket around window panes
        gasket = material('#1a1c20', '', 0.62, 0.05)
        gt = 0.009
        if w >= d:
            box(name + '.gask_b', x, y, z, w, d + 0.004, gt, gasket)
            box(name + '.gask_t', x, y, z + h - gt, w, d + 0.004, gt, gasket)
            box(name + '.gask_l', x - w / 2 + gt / 2, y, z, gt, d + 0.004, h, gasket)
            box(name + '.gask_r', x + w / 2 - gt / 2, y, z, gt, d + 0.004, h, gasket)
        else:
            box(name + '.gask_b', x, y, z, w + 0.004, d, gt, gasket)
            box(name + '.gask_t', x, y, z + h - gt, w + 0.004, d, gt, gasket)
            box(name + '.gask_l', x, y - d / 2 + gt / 2, z, w + 0.004, gt, h, gasket)
            box(name + '.gask_r', x, y + d / 2 - gt / 2, z, w + 0.004, gt, h, gasket)

    if name.endswith('.track') and any(name.startswith(pre) for pre in ('living-s.', 'master-s.', 'west-s.', 'balcony-s.')):
        rail = material('#323840', '', 0.28, 0.72)
        nbars = max(10, round(w / 0.12))
        for j in range(nbars):
            box(name + '.bar', x - w / 2 + (j + 0.5) * w / nbars, y + 0.245, z - 0.15, 0.018, 0.020, 1.22, rail, 0.002)
        for high in (0.12, 1.02, 1.16):
            box(name + '.rail', x, y + 0.245, high, w, 0.048, 0.034, rail, 0.004)
        for sign in (-1, 1):
            hx = x + sign * (w / 2 - 0.055)
            box(name + '.latch', hx, y - 0.088, 1.02, 0.024, 0.042, 0.165, material('#b8bcc2', 'hardware', 0.20, 0.88), 0.005)


for p in house['parts']:
    if studio_part(p):
        part(p)

# Sculpted kitchen faucet + contoured skirted porcelain toilets
tap_p = next((p for p in house['parts'] if p['id'] == 'counter-n.tap'), None)
if tap_p and not studio:
    build_gooseneck_kitchen_faucet(
        tap_p['x'] / 1000.0,
        tap_p['y'] / 1000.0,
        tap_p['z'] / 1000.0,
        material('#dce2e8', 'hardware', 0.14, 0.95),
    )

bath_cfg = style.get('bath') or {}
hw_lookup = {'chrome': '#dce2e8', 'nickel': '#bdb8ae', 'black': '#22252a', 'gold': '#c9a66b'}
wc_hw_mat = material(hw_lookup.get(bath_cfg.get('hardware', 'chrome'), '#dce2e8'), 'hardware', 0.18, 0.92)
wc_china_mat = material(palette['china'], 'china', 0.11, 0.02)
for wc_pre, sub_map in wc_parts.items():
    if 'seat' in sub_map:
        build_sculpted_toilet(wc_pre, sub_map['seat'], sub_map.get('tank'), wc_china_mat, wc_hw_mat)


def build_living_architectural_details():
    """Add authentic Korean apartment living-room details (keeping default silk wallpaper on living & kitchen walls):
    1) Discreet power outlet on living TV wall (suite-w.segment1)
    2) Recessed coffered tray ceiling (우물천장) & flush mini LED downlights
    3) Subtle wallpad touchscreen & switch plates on sofa wall."""
    ceil_h = house['config']['height'] / 1000.0

    # 1) Living-room TV wall uses the architectural silk wallpaper directly; keep discreet outlet behind TV stand
    art_w = next((p for p in house['parts'] if p['id'] == 'suite-w.segment1' and p['role'] == 'wall'), None)
    living_r = next((r for r in house['rooms'] if r['id'] == 'living'), None)
    if art_w and living_r:
        sdir = 1.0 if living_r['x'] > art_w['x'] else -1.0
        face_x = (art_w['x'] + sdir * (art_w['w'] * 0.5)) / 1000.0
        y0 = (art_w['y'] - art_w['d'] * 0.5) / 1000.0 + 0.004
        y1 = (art_w['y'] + art_w['d'] * 0.5) / 1000.0 - 0.004
        plate_m = material('#f5f5f2', 'painted', 0.30)
        slot_m = material('#22252a', '', 0.55)
        box('living.tv_outlet', face_x + sdir * 0.003, (y0 + y1) * 0.5 + 0.14, 0.355, 0.006, 0.125, 0.078, plate_m, 0.002)
        for oy in (-0.028, 0.028):
            box('living.tv_plug', face_x + sdir * 0.006, (y0 + y1) * 0.5 + 0.14 + oy, 0.376, 0.003, 0.032, 0.034, slot_m, 0.002, 0, True)

    # 2) Sofa wall touchscreen wallpad & dual light/thermostat switches (matching c1b25151.jpg!)
    sofa_w = next((p for p in house['parts'] if p['id'] == 'living-w.segment0' and p['role'] == 'wall'), None)
    if sofa_w and living_r:
        sdir = 1.0 if living_r['x'] > sofa_w['x'] else -1.0
        wx = (sofa_w['x'] + sdir * (sofa_w['w'] * 0.5)) / 1000.0 + sdir * 0.003
        wy = (sofa_w['y'] - sofa_w['d'] * 0.5) / 1000.0 + 0.58  # ~5320mm Y, right above left shoulder of sofa!
        frame_m = material('#f2f1ed', 'painted', 0.28)
        lcd_m = material('#0d1014', 'screen', 0.05)
        box('living.wallpad.frame', wx, wy, 1.38, 0.012, 0.245, 0.165, frame_m, 0.003)
        box('living.wallpad.lcd', wx + sdir * 0.005, wy - 0.015, 1.408, 0.004, 0.165, 0.108, lcd_m, 0.001)
        box('living.switch.light', wx, wy - 0.06, 1.15, 0.009, 0.076, 0.120, frame_m, 0.002)
        box('living.switch.therm', wx, wy + 0.07, 1.15, 0.009, 0.072, 0.115, frame_m, 0.002)

    # 3) Living-room recessed perimeter soffit creating authentic Korean tray ceiling (우물천장)
    if living_r:
        lx, ly, lw, ld = [living_r[k] / 1000.0 for k in ('x', 'y', 'w', 'd')]
        ceil_m = material(style.get('ceiling', '#fff9f0'), 'wall', 0.78)
        drop = 0.052
        rim = 0.42
        # 4 perimeter soffit strips framing the central recessed tray
        box('living.tray_n', lx, ly - ld * 0.5 + rim * 0.5, ceil_h - drop, lw, rim, drop, ceil_m, 0.002)
        box('living.tray_s', lx, ly + ld * 0.5 - rim * 0.5, ceil_h - drop, lw, rim, drop, ceil_m, 0.002)
        box('living.tray_w', lx - lw * 0.5 + rim * 0.5, ly, ceil_h - drop, rim, ld - rim * 2, drop, ceil_m, 0.002)
        box('living.tray_e', lx + lw * 0.5 - rim * 0.5, ly, ceil_h - drop, rim, ld - rim * 2, drop, ceil_m, 0.002)
        # Inner cove lip molding
        cove_m = material(scale_hex(style.get('ceiling', '#fff9f0'), 0.96), 'painted', 0.45)
        box('living.tray_lip_n', lx, ly - ld * 0.5 + rim, ceil_h - drop, lw - rim * 2, 0.018, 0.016, cove_m, 0.002)
        box('living.tray_lip_s', lx, ly + ld * 0.5 - rim, ceil_h - drop, lw - rim * 2, 0.018, 0.016, cove_m, 0.002)


    # Kitchen uses the architectural wall finish directly, including the window returns.


if not studio:
    build_living_architectural_details()


def build_bath_details():
    """Reproduce architectural bathroom tiling, LED mirror cabinet, and glass shower partition."""
    bath = style.get('bath') or {}
    wall_col = bath.get('wallColor', '#eceae4')
    grout_col = bath.get('groutColor', '#c8c4bc')
    hw_map = {'chrome': '#dce2e8', 'nickel': '#bdb8ae', 'black': '#22252a', 'gold': '#c9a66b'}
    hw_col = hw_map.get(bath.get('hardware', 'chrome'), '#dce2e8')
    partition = bath.get('partition', 'glass')
    mirror_led = bath.get('mirrorLed', True)
    hw_mat = material(hw_col, 'hardware', 0.18, 0.92)
    mirror_mat = material('#edf2f7', '', 0.018, 0.98)
    frame = bath.get('fixtures', {}).get('mirror')
    framed = frame in ('oak', 'dark')
    cab_mat = material({'oak': '#bc9168', 'dark': '#252629'}.get(frame, '#f3f1ec'),
                       'oak' if frame == 'oak' else 'painted', 0.34)
    glass_mat = material('#d8e6ef', 'furniture-glass', 0.03, 0)
    grout_mat = material(grout_col, 'tile', 0.78)
    inside_half = house['config']['inside'] / 2.0
    ceil_h = house['config']['height'] / 1000.0
    door_top = house['config']['doorTop'] / 1000.0

    for room_id in (('bath',) if studio else ('bath', 'ensuite')):
        r = next((rm for rm in house['rooms'] if rm['id'] == room_id), None)
        if not r:
            continue
        walls = [
            p
            for p in house['parts']
            if p['role'] == 'wall'
            and p['mat'] == 'wall'
            and abs(p['x'] - r['x']) < r['w']
            and abs(p['y'] - r['y']) < r['d']
        ]
        x0 = r['x'] - r['w'] / 2 + inside_half
        x1 = r['x'] + r['w'] / 2 - inside_half
        y0 = r['y'] - r['d'] / 2 + inside_half
        y1 = r['y'] + r['d'] / 2 - inside_half
        for p in walls:
            if p['w'] < p['d']:
                if abs(p['x'] - (r['x'] - r['w'] / 2)) < 40:
                    x0 = max(x0, p['x'] + p['w'] / 2)
                if abs(p['x'] - (r['x'] + r['w'] / 2)) < 40:
                    x1 = min(x1, p['x'] - p['w'] / 2)
            else:
                if abs(p['y'] - (r['y'] - r['d'] / 2)) < 40:
                    y0 = max(y0, p['y'] + p['d'] / 2)
                if abs(p['y'] - (r['y'] + r['d'] / 2)) < 40:
                    y1 = min(y1, p['y'] - p['d'] / 2)
        x0m, x1m, y0m, y1m = x0 / 1000.0, x1 / 1000.0, y0 / 1000.0, y1 / 1000.0

        prefix = 'bath' if room_id == 'bath' else 'ensuite'
        door = next((d for d in house['doors'] if d['id'].startswith(prefix)), None)

        def add_tile_span(cx, cy, pw, pd, zb, zt):
            ph = zt - zb
            if ph < 0.04 or (pw < 0.02 and pd < 0.02):
                return
            box(f'{room_id}.grout', cx, cy, zb, pw, pd, ph, grout_mat)
            horiz = pw >= pd
            span = pw if horiz else pd
            start = (cx - pw / 2) if horiz else (cy - pd / 2)
            for u, v, tw, th in tile_grid(bath, 'wall', span, ph):
                tmat = tile_material(bath, 'wall', wall_col)
                uv_off = tile_offset(bath, 'wall')
                tx, ty = (start + u, cy) if horiz else (cx, start + u)
                width, depth = (tw, pd + 0.002) if horiz else (pw + 0.002, tw)
                box(f'{room_id}.wtile', tx, ty, zb + v - th / 2, width, depth, th, tmat, 0.0004, 0, False, uv_off)

        def split_span(start_m, end_m, fixed_m, horizontal):
            t = 0.008
            if not door or (abs(door['y'] / 1000.0 - fixed_m) > 0.12 if horizontal else abs(door['x'] / 1000.0 - fixed_m) > 0.12):
                if horizontal:
                    add_tile_span((start_m + end_m) / 2, fixed_m, end_m - start_m, t, 0.0, ceil_h)
                else:
                    add_tile_span(fixed_m, (start_m + end_m) / 2, t, end_m - start_m, 0.0, ceil_h)
                return
            dc = (door['x'] if horizontal else door['y']) / 1000.0
            ddir = (1 if math.cos(math.radians(door['start'])) >= 0 else -1) if horizontal else (1 if math.sin(math.radians(door['start'])) >= 0 else -1)
            dr = door['r'] / 1000.0
            a, b = min(dc, dc + ddir * dr), max(dc, dc + ddir * dr)
            if a - start_m > 0.03:
                if horizontal:
                    add_tile_span((start_m + a) / 2, fixed_m, a - start_m, t, 0.0, ceil_h)
                else:
                    add_tile_span(fixed_m, (start_m + a) / 2, t, a - start_m, 0.0, ceil_h)
            if end_m - b > 0.03:
                if horizontal:
                    add_tile_span((b + end_m) / 2, fixed_m, end_m - b, t, 0.0, ceil_h)
                else:
                    add_tile_span(fixed_m, (b + end_m) / 2, t, end_m - b, 0.0, ceil_h)
            if ceil_h > door_top:
                if horizontal:
                    add_tile_span((a + b) / 2, fixed_m, b - a, t, door_top, ceil_h)
                else:
                    add_tile_span(fixed_m, (a + b) / 2, t, b - a, door_top, ceil_h)

        if not studio:
            split_span(x0m, x1m, y0m + 0.004, True)
            split_span(x0m, x1m, y1m - 0.004, True)
            split_span(y0m, y1m, x0m + 0.004, False)
            split_span(y0m, y1m, x1m - 0.004, False)

        basin_id = 'main-basin' if room_id == 'bath' else 'en-basin'
        basin = next((b for b in house['builtIns'] if b['id'] == basin_id and not b.get('hidden')), None)
        if basin:
            bx, by = basin['x'] / 1000.0, basin['y'] / 1000.0
            dists = sorted([('w', abs(bx - x0m)), ('e', abs(bx - x1m)), ('n', abs(by - y0m)), ('s', abs(by - y1m))], key=lambda k: k[1])
            back = dists[0][0]
            cab_w = max(0.58, (basin['w'] if back in ('n', 's') else basin['d']) * 1.15 / 1000.0)
            cab_h = min(0.76, ceil_h - 1.16)
            cab_d = 0.14
            mz = 1.18
            ang = {'n': 0, 's': 180, 'w': 270, 'e': 90}[back]
            cx_m, cy_m = {
                'n': (bx, y0m + 0.010 + cab_d / 2),
                's': (bx, y1m - 0.010 - cab_d / 2),
                'w': (x0m + 0.010 + cab_d / 2, by),
                'e': (x1m - 0.010 - cab_d / 2, by),
            }[back]
            box(f'{room_id}.mcab', cx_m, cy_m, mz, cab_w, cab_d, cab_h, cab_mat, 0.003, ang)
            off = cab_d / 2 + 0.006
            ox, oy = {'n': (0, off), 's': (0, -off), 'w': (off, 0), 'e': (-off, 0)}[back]
            # Split mirror cabinet into two sleek frameless sliding mirror doors with 2mm seam
            for sgn in ((0,) if framed else (-1, 1)):
                mx_off = sgn * (cab_w * 0.245) if back in ('n', 's') else 0.0
                my_off = 0.0 if back in ('n', 's') else sgn * (cab_w * 0.245)
                box(
                    f'{room_id}.mirror_{sgn}',
                    cx_m + ox + mx_off,
                    cy_m + oy + my_off,
                    mz + cab_h * (0.05 if framed else 0.02),
                    cab_w * (0.88 if framed else 0.482),
                    0.012,
                    cab_h * (0.90 if framed else 0.96),
                    mirror_mat,
                    0.001,
                    ang,
                )
            if bath.get('shelfDepth'):
                depth = bath['shelfDepth'] / 1000
                shift = (depth - cab_d) / 2
                dx, dy = {'n': (0, shift), 's': (0, -shift), 'w': (shift, 0), 'e': (-shift, 0)}[back]
                box(f'{room_id}.shelf', cx_m + dx, cy_m + dy, mz - 0.099,
                    cab_w, depth, 0.018, hw_mat, 0.002, ang)
            if mirror_led:
                tint = {6000: '#ebf4ff', 4000: '#fff1dc'}.get(bath.get('ledKelvin'), '#ffd79b')
                led_mat = material(tint, glow=3.6)
                lo = cab_d * 0.35
                lox, loy = {'n': (0, lo), 's': (0, -lo), 'w': (lo, 0), 'e': (-lo, 0)}[back]
                for lz in (mz - 0.014, mz + cab_h + 0.002):
                    box(f'{room_id}.mled', cx_m + lox, cy_m + loy, lz, cab_w * 0.92, 0.025, 0.012, led_mat, 0, ang)

        if not studio and partition in ('glass', 'brick') and basin:
            if room_id == 'bath':
                tub = next((b for b in house['builtIns'] if b['id'] == 'main-tub' and not b.get('hidden')), None)
                if tub:
                    sdir = 1 if basin['x'] > tub['x'] else -1
                    px = (tub['x'] + sdir * (tub['w'] / 2 + 32)) / 1000.0
                    pz = y0m + 0.38
                    sh_h = min(1.42, ceil_h - tub['h'] / 1000.0)
                    if partition == 'brick':
                        add_tile_span(px, pz, 0.075, 0.72, 0, min(1.18, ceil_h))
                    elif sh_h > 0.25:
                        g = box('bath.partition', px, pz, tub['h'] / 1000.0, 0.012, 0.72, sh_h, glass_mat)
                        g.visible_shadow = False
                        box('bath.post', px, y0m + 0.02, tub['h'] / 1000.0, 0.024, 0.024, sh_h + 0.02, hw_mat, 0.002)
            else:
                wc = next((b for b in house['builtIns'] if b['id'] == 'en-wc' and not b.get('hidden')), None)
                anchor = x0m if abs(bx - x0m) < abs(bx - x1m) else x1m
                sdir = 1 if anchor == x0m else -1
                slen = min(0.86, (x1m - x0m) * 0.56)
                py = ((basin['y'] + basin['d'] / 2 + 55) if (wc and wc['y'] < basin['y']) else (basin['y'] - basin['d'] / 2 - 55)) / 1000.0
                px = anchor + sdir * (slen * 0.5 + 0.01)
                if partition == 'brick':
                    add_tile_span(px, py, slen, 0.075, 0, min(1.22, ceil_h))
                    continue
                sh_h = min(1.92, ceil_h)
                g = box('ensuite.partition', px, py, 0.0, slen, 0.012, sh_h, glass_mat)
                g.visible_shadow = False
                box('ensuite.post', anchor + sdir * 0.02, py, 0.0, 0.024, 0.024, sh_h, hw_mat, 0.002)


if not studio or studio['kind'] == 'mirror':
    build_bath_details()
if studio:
    from studio_render import render_studio
    render_studio(out, studio)
    sys.exit(0)

# Opt-in high-precision GLB furniture replacement system
asset_dir = root / 'assets' / 'furniture'
replacements = {}
for i, f in enumerate(items):
    if 'custom' in f:
        continue
    kind = f['kind']
    if not kind.isalnum():
        continue
    asset = asset_dir / (kind + '.glb')
    if asset.is_file():
        replacements[i] = asset


def enhance_glb_materials(nodes, f):
    """Bind JSON colors to tagged GLB material slots and apply normal-mapped PBR micro-detail."""
    base_hex = f['color']
    seen_mats = set()
    for o in nodes:
        if o.type != 'MESH':
            continue
        for slot in o.material_slots:
            m = slot.material
            if not m or not m.use_nodes or m.name in seen_mats:
                continue
            seen_mats.add(m.name)
            mname = m.name.lower()
            bsdf = next((nd for nd in m.node_tree.nodes if nd.type == 'BSDF_PRINCIPLED'), None)
            if not bsdf:
                continue
            tint_kind = None
            tint_hex = base_hex
            uv_pre_scaled = False
            if mname.startswith('tint_leather'):
                tint_kind = 'leather'
                if 'light' in mname:
                    tint_hex = scale_hex(base_hex, 1.06)
                elif 'dark' in mname:
                    tint_hex = scale_hex(base_hex, 0.80)
                elif 'pipe' in mname:
                    tint_hex = scale_hex(base_hex, 0.74)
            elif mname.startswith('tint_oak'):
                tint_kind = 'oak'
                if 'top' in mname:
                    tint_hex = scale_hex(base_hex, 0.98)
            elif mname.startswith('tint_walnut'):
                tint_kind = 'walnut'
                if 'w1d' in mname:
                    tint_hex = scale_hex(base_hex, 0.78)
            elif mname.startswith('tint_rug'):
                tint_kind = 'rug'
                uv_pre_scaled = True
            elif mname.startswith('tint_cloth'):
                tint_kind = 'cloth'
                if 'edge' in mname:
                    tint_hex = scale_hex(base_hex, 0.87)
            elif mname.startswith('tint_painted'):
                tint_kind = 'painted'
            elif mname.startswith('tint_china'):
                tint_kind = 'china'
            elif mname.startswith('tint_foliage'):
                tint_kind = 'foliage'

            if tint_kind:
                lin = linear(tint_hex)
                bsdf.inputs['Base Color'].default_value = (*lin, 1.0)
                rough = float(bsdf.inputs['Roughness'].default_value)
                if tint_kind == 'china':
                    if 'Coat Weight' in bsdf.inputs:
                        bsdf.inputs['Coat Weight'].default_value = 0.82
                    if 'Coat Roughness' in bsdf.inputs:
                        bsdf.inputs['Coat Roughness'].default_value = 0.05
                elif tint_kind == 'foliage':
                    if 'Subsurface Weight' in bsdf.inputs:
                        bsdf.inputs['Subsurface Weight'].default_value = 0.14
                    if 'Subsurface Scale' in bsdf.inputs:
                        bsdf.inputs['Subsurface Scale'].default_value = 0.002
                    if 'Coat Weight' in bsdf.inputs:
                        bsdf.inputs['Coat Weight'].default_value = 0.12
                if tint_kind in ('leather', 'oak', 'walnut', 'cloth', 'rug'):
                    attach_pbr_maps(
                        m,
                        lin,
                        tint_kind,
                        rough,
                        local_coords=False,
                        has_uv=bool(o.data.uv_layers),
                        uv_pre_scaled=uv_pre_scaled,
                    )
            elif 'foliage' in mname or 'leaf' in mname:
                if 'Subsurface Weight' in bsdf.inputs:
                    bsdf.inputs['Subsurface Weight'].default_value = 0.14
                if 'Subsurface Scale' in bsdf.inputs:
                    bsdf.inputs['Subsurface Scale'].default_value = 0.002
                if 'Coat Weight' in bsdf.inputs:
                    bsdf.inputs['Coat Weight'].default_value = 0.12
            trans = bsdf.inputs.get('Transmission Weight')
            if trans and trans.default_value > 0.25:
                o.visible_shadow = False


audit = []
for i, m in enumerate(load('meshes')):
    f = items[m['item']]
    if m['item'] in replacements:
        continue
    kind = m.get('surface') or {'가죽': 'leather', '패브릭': 'cloth', '원목': 'walnut', '우드': 'walnut'}.get(f['material'], '')
    rgb = [int(m['color'][j : j + 2], 16) / 255.0 for j in (1, 3, 5)]
    if not m.get('surface'):
        if m['opacity'] < 0.99:
            kind = 'furniture-glass' if m['rough'] < 0.2 else ''
        elif m['metal'] > 0.35:
            kind = ''
        elif kind == 'walnut' and (max(rgb) - min(rgb) < 0.075 or max(rgb) < 0.22):
            kind = 'painted'
        elif f['kind'] == 'homeRecycleBin':
            kind = 'painted'
    mat = material(
        m['color'],
        kind,
        m['rough'],
        m['metal'],
        m['opacity'],
        local_coords=bool(m.get('materialCoords')),
        has_uv=bool(m.get('uv')),
    )
    indices = m['index'] if m['index'] is not None else list(range(len(m['verts'])))
    obj = mesh(
        f['kind'] + '-' + str(m['item']) + '.' + str(i),
        m['verts'],
        [indices[j : j + 3] for j in range(0, len(indices), 3)],
        mat,
        assign_uv=not bool(m.get('uv')),
    )
    obj['studio_item_id'] = f['id']
    data = obj.data
    coords = m.get('materialCoords')
    if coords and len(coords) == len(data.vertices):
        attr = data.attributes.new('studio_material_coords', 'FLOAT_VECTOR', 'POINT')
        attr.data.foreach_set('vector', [v for xyz in coords for v in xyz])
    normals = m.get('normals')
    if normals and len(normals) == len(data.vertices):
        for p in data.polygons:
            p.use_smooth = True
        data.normals_split_custom_set_from_vertices(normals)
    uv = m.get('uv')
    if uv and len(uv) == len(data.vertices):
        layer = data.uv_layers.new(name='UVMap')
        for loop in data.loops:
            layer.data[loop.index].uv = uv[loop.vertex_index]
    if m['opacity'] < 0.5 and kind != 'furniture-glass':
        obj.visible_shadow = False

for i, f in enumerate(items):
    asset = replacements.get(i)
    if 'custom' in f:
        asset = out / f['custom']
    if asset is None:
        continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(asset))
    nodes = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    enhance_glb_materials(nodes, f)
    bounds = [o.matrix_world @ Vector(v) for o in nodes if o.type == 'MESH' for v in o.bound_box]
    if not bounds:
        raise ValueError('No geometry: ' + str(asset))
    low, high = [Vector([fn(axis) for axis in zip(*bounds)]) for fn in (min, max)]
    dims = high - low
    if min(dims) <= 0.000001:
        raise ValueError('Invalid asset bounds: ' + str(asset))
    desired = Vector([f[k] / 1000.0 for k in ('w', 'd', 'h')])
    scale = (
        Vector([min(desired[j] / dims[j] for j in range(3))] * 3)
        if 'custom' in f
        else Vector([desired[j] / dims[j] for j in range(3)])
    )
    group = bpy.data.objects.new('asset-' + f['id'], None)
    s.collection.objects.link(group)
    origin = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
    for o in nodes:
        o['studio_item_id'] = f['id']
        if o.parent not in nodes:
            transform = o.matrix_world.copy()
            o.parent = group
            transform.translation -= origin
            o.matrix_world = transform
    group.scale = scale
    if f.get('flipped'):
        group.scale.x *= -1
    group.rotation_euler.z = -math.radians(f['a'])
    group.location = (f['x'] / 1000.0, -f['y'] / 1000.0, 0.002 if f['kind'] in ('rug', 'layeredRug') else 0.015 + f.get('z', 0) / 1000.0)
    group['studio_item_id'] = f['id']
    audit.append(
        {
            'id': f['id'],
            'kind': f['kind'],
            'asset': asset.name,
            'target_mm': list(desired * 1000.0),
            'fitted_mm': [round(dims[j] * scale[j] * 1000.0, 3) for j in range(3)],
        }
    )

# Audit every rendered furniture item before lighting or camera rendering.
bpy.context.view_layer.update()
by_id = defaultdict(list)
for obj in s.objects:
    if obj.type == 'MESH' and obj.get('studio_item_id'):
        by_id[obj['studio_item_id']].append(obj)
seen = set(by_id)
expected = {f['id'] for f in items}
if len(expected) != len(items) or seen != expected:
    raise ValueError(
        'Furniture identity mismatch: missing=' + str(sorted(expected - seen)) + ' extra=' + str(sorted(seen - expected))
    )
reports = []
for f in items:
    base = Vector((f['x'] / 1000.0, -f['y'] / 1000.0, 0.002 if f['kind'] in ('rug', 'layeredRug') else 0.015 + f.get('z', 0) / 1000.0))
    a = math.radians(f['a'])
    co, si = math.cos(a), math.sin(a)
    points = []
    for obj in by_id[f['id']]:
        for vertex in obj.data.vertices:
            p = obj.matrix_world @ vertex.co - base
            points.append((co * p.x - si * p.y, si * p.x + co * p.y, p.z))
    if not points:
        raise ValueError('Empty mesh: ' + f['id'])
    bounds = list(zip(*points))
    lo = [min(v) * 1000.0 for v in bounds]
    hi = [max(v) * 1000.0 for v in bounds]
    target = [f[k] for k in ('w', 'd', 'h')]
    actual = [round(hi[i] - lo[i], 3) for i in range(3)]
    reports.append(
        {
            'id': f['id'],
            'kind': f['kind'],
            'json_position_mm': [f['x'], f['y'], f.get('z', 0)],
            'rotation_deg': f['a'],
            'render_base_mm': [round(v * 1000.0, 3) for v in base],
            'target_mm': target,
            'mesh_mm': actual,
            'size_error_mm': [round(actual[i] - target[i], 3) for i in range(3)],
            'mesh_center_offset_mm': [round((lo[0] + hi[0]) / 2.0, 3), round((lo[1] + hi[1]) / 2.0, 3)],
            'mesh_bottom_offset_mm': round(lo[2], 3),
        }
    )
(out / 'asset-audit.json').write_text(
    json.dumps(
        {'revision': load('camera')['revision'], 'expected': len(expected), 'rendered': len(seen), 'assets': audit, 'items': reports},
        ensure_ascii=False,
        indent=2,
    )
)


def light(kind, pos, aim, power, size, col):
    data = bpy.data.lights.new(kind, kind)
    data.energy = power
    data.color = col
    if kind == 'SUN':
        data.angle = size
    elif kind == 'POINT':
        data.shadow_soft_size = size
    else:
        data.size = size
    lamp = bpy.data.objects.new(kind, data)
    s.collection.objects.link(lamp)
    lamp.location = pos
    lamp.rotation_euler = Vector(aim).to_track_quat('-Z', 'Y').to_euler()
    return data, lamp


height = house['config']['height'] / 1000.0
angle = math.radians(style['sun'] - 315.0)
# Natural neutral-warm afternoon sunbeam streaming through windows onto oak floor
light(
    'SUN',
    (0, 0, 14),
    (-math.sin(math.radians(style['sun'])), -math.cos(math.radians(style['sun'])), -math.tan(math.radians(profile['elevation']))) if profile else
    (0.28 * math.cos(angle) - math.sin(angle), math.cos(angle) + 0.28 * math.sin(angle), -0.48),
    4.8 * (profile['beam'] if profile else 1.0),
    0.034,
    linear_rgb(profile['tint']) if profile else (1.0, 0.95, 0.88),
)

# Photographic lighting ratio:
# - Sunlit windowed rooms are driven by physical World sky + Sun + subtle portal bounce (0.85W ceiling fill keeps natural shadows!)
# - Windowless interior spaces (bath, ensuite, hall, entry) use full realistic architectural LED lighting
for r in house['rooms']:
    x, y = r['x'] / 1000.0, r['y'] / 1000.0
    rid = r['id']
    if rid in ['living', 'kitchen', 'hall', 'master', 'west', 'east', 'bath', 'ensuite', 'entry']:
        temp = style['warm']
        is_interior = rid in ('bath', 'ensuite', 'hall', 'entry')
        base_pwr = 14.0 if rid in ('bath', 'ensuite') else (7.5 if rid in ('hall', 'entry') else 0.85)
        cl, cl_obj = light(
            'AREA',
            (x, -y, height - 0.065),
            (0, 0, -1),
            style['light'] * (14.0 * ceiling_level if profile else base_pwr),
            0.95 if is_interior else 1.25,
            linear_rgb(profile['bulb']) if profile else (1.0, 0.97 - temp * 0.16, 0.93 - temp * 0.32),
        )
        cl_obj.visible_camera = False
        cl_obj.visible_glossy = False

        # Flush architectural ceiling fixtures: sleek recessed LED downlight pairs in living room, slim square edge-lit panel elsewhere
        rim_mat = material('#e6e3dc', 'painted', 0.35)
        lens_glow = (3.4 if is_interior else 0.55) * style['light']
        lens_mat = material(profile['bulb'] if profile else '#fff7ec', glow=lens_glow * ceiling_level)
        if rid == 'living':
            for dx in (-0.95, 0.95):
                for dy in (-1.25, 1.25):
                    box(f'living.downlight.rim', x + dx, y + dy, height - 0.006, 0.088, 0.088, 0.006, rim_mat, 0.002, 0, True)
                    box(f'living.downlight.led', x + dx, y + dy, height - 0.008, 0.064, 0.064, 0.004, lens_mat, 0.001, 0, True)
        else:
            fw = 0.42 if rid in ('bath', 'ensuite', 'entry', 'hall') else 0.54
            box(f'{rid}.led.rim', x, y, height - 0.018, fw, fw, 0.018, rim_mat, 0.003)
            box(f'{rid}.led.lens', x, y, height - 0.021, fw - 0.028, fw - 0.028, 0.005, lens_mat, 0.001)

# Calibrated exterior daylight portals placed outside actual window glass bounds
glass_groups = {}
for p in house['parts']:
    if p['role'] == 'glass' and '.glass' in p['id']:
        key = p['id'].split('.glass')[0]
        glass_groups.setdefault(key, []).append(p)


def add_window_portal(prefix, aim, out_offset, power, sky_col=(0.89, 0.94, 1.0)):
    pts = glass_groups.get(prefix)
    if not pts:
        return
    xs = [p['x'] / 1000.0 for p in pts]
    ys = [-p['y'] / 1000.0 for p in pts]
    zs = [(p['z'] + p['h'] * 0.5) / 1000.0 for p in pts]
    sx = (
        max(p['w'] / 1000.0 for p in pts) * len(pts)
        if max(p['w'] for p in pts) > max(p['d'] for p in pts)
        else max(p['d'] / 1000.0 for p in pts) * len(pts)
    )
    sz = max(p['h'] / 1000.0 for p in pts)
    cx = sum(xs) / len(xs) + out_offset[0]
    cy = sum(ys) / len(ys) + out_offset[1]
    cz = sum(zs) / len(zs)
    w, lamp_obj = light('AREA', (cx, cy, cz), aim, power * daylight, sx, sky_col)
    w.shape = 'RECTANGLE'
    w.size = sx * 0.96
    w.size_y = sz * 0.94
    lamp_obj.visible_camera = False
    lamp_obj.visible_transmission = False
    lamp_obj.visible_glossy = False


add_window_portal('living-s.5860', (0, 1, -0.22), (0, -0.32, 0), 26)
add_window_portal('north.6610', (0, -1, -0.22), (0, 0.32, 0), 22)
add_window_portal('master-s.9370', (0, 1, -0.22), (0, -0.32, 0), 22)
add_window_portal('west-s.680', (0, 1, -0.22), (0, -0.32, 0), 18)
add_window_portal('balcony-s.3220', (0, 1, -0.22), (0, -0.32, 0), 18)
east_dir = -1 if house.get('mirrored') else 1
add_window_portal('east.3850', (-east_dir, 0, -0.22), (east_dir * 0.32, 0, 0), 18)
add_window_portal('east.1760', (-east_dir, 0, -0.22), (east_dir * 0.32, 0, 0), 14)

# Subtle warm indirect accent from floor lamp when present
for f in items:
    if f['kind'] == 'homeFloorLamp' or (profile and f['kind'] == 'lamp'):
        _, pl_obj = light(
            'POINT',
            (f['x'] / 1000.0, -f['y'] / 1000.0, (f.get('z', 0) + f['h'] * 0.84) / 1000.0),
            (0, 0, -1),
            8.0 * style['light'] * (profile['lamp'] if profile else 1.0),
            0.18,
            (1.0, 0.82, 0.58),
        )
        pl_obj.visible_glossy = False


def build_realistic_korean_exterior():
    """Build physically shaded 3D middle-distance Korean apartment complex & organic icosphere tree park
    outside the building (matching Dongtan high-rise park view in 25f7e17e.jpg & c1b25151.jpg; virtual urban backdrop).
    All exterior meshes set visible_shadow=False for interior sun consistency while receiving real Nishita sun/sky shading."""

    def ebox(name, x, y, z, w, d, h, mat, bevel=0, rounding=False):
        o = box(name, x, y, z, w, d, h, mat, bevel, 0, rounding)
        o.visible_shadow = False
        return o

    def foliage_cluster(name, x, y, z, rx, ry, rz, mat, phase):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        for v in bm.verts:
            px, py, pz = v.co.x, v.co.y, v.co.z
            lump = (
                1.0
                + 0.20 * math.sin(px * 4.3 + phase) * math.cos(py * 4.1 - phase)
                + 0.14 * math.cos(pz * 5.7 + px * 3.2)
                + 0.09 * math.sin(px * 9.5 + py * 8.7 + pz * 9.1)
            )
            v.co = Vector((px * rx * lump, py * ry * lump, pz * rz * lump))
        m_data = bpy.data.meshes.new(name)
        bm.to_mesh(m_data)
        bm.free()
        for poly in m_data.polygons:
            poly.use_smooth = True
        assign_metric_box_uv(m_data)
        m_data.materials.append(mat)
        obj = bpy.data.objects.new(name, m_data)
        obj.location = (x, -y, z)
        obj.visible_shadow = False
        s.collection.objects.link(obj)
        return obj

    def make_park_turf_mat(name, c_hex_a, c_hex_b):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        n = m.node_tree.nodes
        lk = m.node_tree.links.new
        bsdf = next(nd for nd in n if nd.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Roughness'].default_value = 0.90
        tc = n.new('ShaderNodeTexCoord')
        ns = n.new('ShaderNodeTexNoise')
        ns.inputs['Scale'].default_value = 0.065
        ns.inputs['Detail'].default_value = 6.0
        ns.inputs['Roughness'].default_value = 0.65
        lk(tc.outputs['Object'], ns.inputs['Vector'])
        rmp = n.new('ShaderNodeValToRGB')
        rmp.color_ramp.elements[0].position = 0.32
        rmp.color_ramp.elements[0].color = (*linear(c_hex_a), 1.0)
        rmp.color_ramp.elements[1].position = 0.72
        rmp.color_ramp.elements[1].color = (*linear(c_hex_b), 1.0)
        lk(ns.outputs['Fac'], rmp.inputs['Fac'])
        lk(rmp.outputs['Color'], bsdf.inputs['Base Color'])
        return m

    field_m = make_park_turf_mat('ext_sports_turf', '#3d632a', '#55823b')
    distant_lawn_m = make_park_turf_mat('ext_park_lawn', '#2c4920', '#41662e')
    path_m = material('#beb9b0', 'stone', 0.82)
    # Zero velvet sheen on exterior foliage so tree crowns render deep natural green under bright Nishita sky!
    foliage_mats = [
        material('#233d1b', '', 0.84),
        material('#2d4c22', '', 0.82),
        material('#1c3216', '', 0.86),
        material('#365828', '', 0.80),
    ]
    trunk_m = material('#4e4034', 'walnut', 0.85)

    # Slightly atmospheric-hazed off-white Korean apartment facade materials (160..280m distance!)
    facade_mats = [
        material('#e8eae8', 'stone', 0.72),
        material('#dfe3e2', 'stone', 0.74),
        material('#eef0ee', 'stone', 0.70),
    ]
    accent_m = material('#a7afb6', 'stone', 0.68)
    spandrel_m = material('#d4d8d7', 'stone', 0.72)
    win_glass_m = material('#3b4f60', 'screen', 0.10, 0.12)

    # Open green sports field / lawn park below window (-16m mid-rise height, matching c1b25151.jpg!)
    ebox('ext.park_ground', 6.0, 0.0, -17.0, 900.0, 900.0, 1.0, distant_lawn_m)
    ebox('ext.sports_turf', 8.0, 82.0, -15.96, 170.0, 68.0, 0.08, field_m)
    ebox('ext.walkway_s', 8.0, 46.0, -15.94, 240.0, 5.0, 0.08, path_m)

    # Natural multi-layered organic tree belt across the park (at 105..158m distance so trees sit naturally at base of towers!)
    rng = random.Random(709)
    for side in (1, -1):
        base_y = 112.0 if side == 1 else -96.0
        for ti in range(-22, 24):
            tx = 6.0 + ti * 8.2 + rng.uniform(-2.8, 2.8)
            ty = base_y + side * rng.uniform(0.0, 38.0)
            th = rng.uniform(8.0, 13.5)
            ebox(f'ext.trunk_{side}_{ti}', tx, ty, -16.0, 0.65, 0.65, th * 0.45, trunk_m, 0, True)
            fm = foliage_mats[(ti + 24) % len(foliage_mats)]
            rx = rng.uniform(3.6, 5.8)
            rz = rng.uniform(3.2, 5.2)
            foliage_cluster(f'ext.tree_a_{side}_{ti}', tx, ty, -16.0 + th * 0.58, rx, rx * 0.92, rz, fm, ti * 1.37)
            foliage_cluster(
                f'ext.tree_b_{side}_{ti}',
                tx + rng.uniform(-2.0, 2.0),
                ty - side * 1.6,
                -16.0 + th * 0.78,
                rx * 0.74,
                rx * 0.72,
                rz * 0.76,
                foliage_mats[(ti + 25) % len(foliage_mats)],
                ti * 2.11 + 0.7,
            )

    # Middle-distance Korean High-Rise Apartment Complex Skyline (165m..275m away -> open sky above towers just like 25f7e17e.jpg!)
    tower_specs = [
        # South park skyline (seen from living room, master bedroom, west/east bedrooms)
        (-108.0, 178.0, 28.0, 14.0, 27.0, 0),
        (-62.0, 166.0, 26.0, 13.5, 31.0, 1),
        (-18.0, 184.0, 30.0, 14.5, 30.0, 2),
        (24.0, 168.0, 27.0, 13.5, 33.0, 0),
        (68.0, 176.0, 29.0, 14.0, 29.0, 1),
        (114.0, 188.0, 28.0, 14.0, 26.0, 2),
        (-42.0, 248.0, 32.0, 15.0, 36.0, 2),
        (46.0, 256.0, 32.0, 15.0, 38.0, 0),
        # North skyline (seen through kitchen window)
        (-58.0, -156.0, 26.0, 13.5, 28.0, 1),
        (-8.0, -168.0, 28.0, 14.0, 31.0, 0),
        (44.0, -152.0, 26.0, 13.5, 27.0, 2),
        # East/West distant flank towers
        (-155.0, 22.0, 15.0, 28.0, 29.0, 1),
    ]
    for idx, (tx, ty, tw, td, top_h, m_idx) in enumerate(tower_specs):
        z_bot = -16.0
        total_h = top_h - z_bot
        fmat = facade_mats[m_idx % len(facade_mats)]
        ebox(f'ext.twr_{idx}', tx, ty, z_bot, tw, td, total_h, fmat, 0.08)
        ebox(f'ext.core_{idx}', tx, ty, z_bot, tw * 0.16, td + 0.40, total_h + 1.8, accent_m, 0.05)
        ebox(f'ext.roof_{idx}', tx, ty, top_h, tw + 0.6, td + 0.6, 1.3, accent_m, 0.05)

        face_sign = -1.0 if ty > 0 else 1.0
        fy = ty + face_sign * (td * 0.5 + 0.08)
        nbays = 5
        bay_span = (tw * 0.84) / nbays
        x_start = tx - tw * 0.42
        for bi in range(nbays + 1):
            px = x_start + bi * bay_span
            ebox(f'ext.fin_{idx}_{bi}', px, fy, z_bot, 0.45, 0.40, total_h, fmat, 0.03)

        z_fl = z_bot + 2.4
        while z_fl < top_h - 2.0:
            ebox(f'ext.slab_{idx}_{z_fl:.1f}', tx, fy, z_fl - 0.32, tw * 0.88, 0.30, 0.34, spandrel_m, 0.02)
            for bi in range(nbays):
                if bi == nbays // 2:
                    continue
                wx = x_start + (bi + 0.5) * bay_span
                ww = bay_span * 0.72
                ebox(f'ext.win_{idx}_{bi}_{z_fl:.1f}', wx, ty + face_sign * (td * 0.5 + 0.02), z_fl + 0.05, ww, 0.08, 1.85, win_glass_m)
            z_fl += 2.85


build_realistic_korean_exterior()

camera = bpy.data.cameras.new('360')
camera.type = 'PANO'
camera.panorama_type = 'EQUIRECTANGULAR'
cam = bpy.data.objects.new('capture', camera)
s.collection.objects.link(cam)
s.camera = cam
cam.rotation_euler = (math.pi / 2, 0, 0)

if os.getenv('PASSES') == '1':
    layer = s.view_layers[0]
    layer.use_pass_z = True
    layer.use_pass_cryptomatte_object = True
    layer.use_pass_cryptomatte_material = True
    s.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
    s.render.image_settings.color_depth = '32'

if os.getenv('SAVE_BLEND') == '1' or os.getenv('SCENE_ONLY') == '1':
    first = next((x for x in shots if x['id'] == os.getenv('ROOM', 'living')), shots[0])
    cam.location = (first['x'] / 1000.0, -first['y'] / 1000.0, first['height'] / 1000.0)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out / 'studio-photoreal.blend'))

rooms_env = os.getenv('ROOMS', '')
rooms_filter = {z.strip() for z in rooms_env.split(',') if z.strip()}
for shot in [] if os.getenv('SCENE_ONLY') == '1' else shots:
    name = shot['id']
    if os.getenv('ROOM') and name != os.getenv('ROOM'):
        continue
    if rooms_filter and name not in rooms_filter:
        continue
    cam.location = (shot['x'] / 1000.0, -shot['y'] / 1000.0, shot['height'] / 1000.0)
    s.render.filepath = str(out / (name + ('.exr' if os.getenv('PASSES') == '1' else '.png')))
    if os.getenv('OUTLOOK') == '1':
        if not (os.getenv('ROOM') or rooms_filter):
            raise ValueError('Choose ROOM=living or ROOM=kitchen')
        sys.path.insert(0, str(root))
        from outlook import exterior

        exterior(s, out, shot)
        s.render.filepath = str(out / (name + '-window.png'))
    print(f'STUDIO_STATION {name}', flush=True)
    bpy.ops.render.render(write_still=True)
    # Keep a per-image snapshot: camera.json may be replaced by a later room render.
    if os.getenv('PASSES') != '1':
        import hashlib
        rendered = Path(s.render.filepath)
        if rendered.is_file():
            capture = {
                'revision': load('camera')['revision'],
                'camera': shot,
                'plan': {'w': house['w'], 'd': house['d'], 'rooms': house['rooms'],
                         'parts': [p for p in house['parts'] if p['role'] in ('wall', 'frame')]},
                'file': rendered.name,
                'sha256': hashlib.sha256(rendered.read_bytes()).hexdigest(),
            }
            meta = out / (name + '-capture.json')
            temporary = out / (name + '-capture.json.tmp')
            temporary.write_text(json.dumps(capture, ensure_ascii=False), encoding='utf-8')
            temporary.replace(meta)
