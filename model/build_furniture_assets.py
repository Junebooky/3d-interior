"""Generate high-detail, exact-envelope GLB furniture assets for offline Cycles VR.

Convention for every exported GLB (matches src/geometry.ts and model/tour.py):
- Local axes in Blender prior to export: +X = width (w), -Y = front (facing viewer), +Z = up (h).
- Combined bounding box across all meshes is centered at X=0, Y=0 with Z_min=0 and matches target_mm / 1000.
- Material name prefixes allow model/tour.py to bind dynamic JSON colors and procedural PBR detail:
    * 'tint_leather*' / 'tint_cloth*' / 'tint_oak*' / 'tint_walnut*' / 'tint_painted*' -> user color + surface kind
    * Fixed accent materials (glass, metal, chrome, screen, panel colors) retain their own physical shaders.
"""
import math
import os
import sys
from pathlib import Path
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / 'assets' / 'furniture'
BLEND_DIR = ROOT.parent / 'artifacts' / 'tour' / 'assets'


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(hex_color: str):
    r, g, b = (int(hex_color[i : i + 2], 16) / 255.0 for i in (1, 3, 5))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in (r, g, b))


def make_mat(
    name: str,
    hex_color: str,
    rough: float = 0.45,
    metal: float = 0.0,
    transmission: float = 0.0,
    coat: float = 0.0,
    coat_rough: float = 0.15,
    sheen: float = 0.0,
    ior: float = 1.45,
    emission: float = 0.0,
    alpha: float = 1.0,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    lin = srgb_to_linear(hex_color)
    bsdf.inputs['Base Color'].default_value = (*lin, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['IOR'].default_value = ior
    bsdf.inputs['Alpha'].default_value = alpha
    if 'Transmission Weight' in bsdf.inputs:
        bsdf.inputs['Transmission Weight'].default_value = transmission
    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = coat
    if 'Coat Roughness' in bsdf.inputs:
        bsdf.inputs['Coat Roughness'].default_value = coat_rough
    if 'Sheen Weight' in bsdf.inputs:
        bsdf.inputs['Sheen Weight'].default_value = sheen
    if emission > 0:
        bsdf.inputs['Emission Color'].default_value = (*lin, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission
    return m


def link_obj(obj, col):
    col.objects.link(obj)
    return obj


def shade_smooth(obj, angle_deg: float = 35.0):
    mesh = obj.data
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.update()


def add_uv_box(obj, scale: float = 1.0):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co * scale
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x, co.y)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y, co.z)
            else:
                loop[uv_layer].uv = (co.x, co.z)
    bm.to_mesh(obj.data)
    bm.free()


def add_bevel_box(
    col,
    name: str,
    size_xyz,
    center_xyz,
    mat,
    bevel: float = 0.004,
    segments: int = 2,
    rot_xyz=(0.0, 0.0, 0.0),
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size_xyz
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0 and min(sx, sy, sz) > 0.002:
        w = min(bevel, min(sx, sy, sz) * 0.42)
        bmesh.ops.bevel(
            bm,
            geom=bm.edges[:],
            offset=w,
            offset_type='OFFSET',
            segments=segments,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = center_xyz
    obj.rotation_euler = rot_xyz
    link_obj(obj, col)
    shade_smooth(obj)
    add_uv_box(obj)
    return obj


def add_cylinder(
    col,
    name: str,
    r1: float,
    r2: float,
    height: float,
    center_xyz,
    mat,
    segs: int = 28,
    bevel_caps: float = 0.0,
    rot_xyz=(0.0, 0.0, 0.0),
):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=height,
    )
    if bevel_caps > 0:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(
                bm,
                geom=cap_edges,
                offset=min(bevel_caps, min(r1, r2) * 0.3, height * 0.3),
                offset_type='OFFSET',
                segments=2,
                profile=0.5,
                affect='EDGES',
                clamp_overlap=True,
            )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = center_xyz
    obj.rotation_euler = rot_xyz
    link_obj(obj, col)
    shade_smooth(obj)
    add_uv_box(obj)
    return obj


def add_sculpted_cushion(
    col,
    name: str,
    size_xyz,
    center_xyz,
    mat,
    piping_mat=None,
    crown: float = 0.016,
    tuft_dip: float = 0.008,
    seam_line: bool = True,
    mode: str = 'seat',
    rot_xyz=(0.0, 0.0, 0.0),
):
    """Build an organically sculpted leather/fabric cushion with natural stitch valleys, radial pull-wrinkles, and bullnose edges."""
    sx, sy, sz = size_xyz
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=7, use_grid_fill=True)

    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    for v in bm.verts:
        nx = v.co.x / max(hx, 1e-6)
        ny = v.co.y / max(hy, 1e-6)
        nz = v.co.z / max(hz, 1e-6)

        # Smooth super-ellipsoid corner rounding so outer corners are plush without grid-bevel artifacts
        corner_pull = 0.14 * (abs(nx) ** 4) * (abs(ny) ** 4) + 0.12 * (abs(nx) ** 4) * (abs(nz) ** 4) + 0.12 * (abs(ny) ** 4) * (abs(nz) ** 4)
        v.co.x *= 1.0 - min(0.22, corner_pull * 0.55)
        v.co.y *= 1.0 - min(0.22, corner_pull * 0.55)
        v.co.z *= 1.0 - min(0.22, corner_pull * 0.55)

        edge_weight = max(0.0, 1.0 - nx * nx) * max(0.0, 1.0 - ny * ny)
        vert_weight = max(0.0, 1.0 - nx * nx) * max(0.0, 1.0 - nz * nz)

        if mode == 'seat':
            # Plump bullnose seat top + crisp stitched cross-valley (x=0 & y=-0.04) + subtle leather pull-creases
            if nz > 0.12:
                seam_x = math.exp(-((nx / 0.045) ** 2))
                seam_y = math.exp(-(((ny + 0.04) / 0.052) ** 2))
                cross_dimple = math.exp(-(((nx / 0.10) ** 2) + (((ny + 0.04) / 0.11) ** 2)))
                wrinkle_x = 0.0020 * math.cos(ny * 19.0) * math.exp(-((nx / 0.18) ** 2)) * (1.0 - seam_x * 0.6)
                wrinkle_y = 0.0016 * math.cos(nx * 17.0) * math.exp(-(((ny + 0.04) / 0.18) ** 2)) * (1.0 - seam_y * 0.6)
                v.co.z += (
                    (crown * (edge_weight ** 0.62))
                    - seam_x * (tuft_dip * (0.55 + 0.45 * (1.0 - ny * ny)))
                    - seam_y * (tuft_dip * 0.72 * (0.55 + 0.45 * (1.0 - nx * nx)))
                    - cross_dimple * (tuft_dip * 0.35)
                    + (wrinkle_x + wrinkle_y) * edge_weight
                )
                if ny < -0.52:
                    t = (-ny - 0.52) / 0.48
                    v.co.z -= 0.022 * (t * t) * (1.0 - 0.18 * nx * nx)
            # Squared-off close-fitting sides so 3 modules touch seamlessly, bullnose front (-Y)
            v.co.x += math.copysign(0.004, nx) * max(0.0, 1.0 - nz * nz) * max(0.0, 1.0 - ny * ny)
            if ny < -0.60:
                v.co.y -= 0.015 * max(0.0, 1.0 - nz * nz) * max(0.0, 1.0 - 0.25 * nx * nx)
        elif mode == 'lumbar':
            # Dual crisp vertical stitch seams at nx = +-0.36 dividing lumbar into 3 panels (matching c1b25151.jpg!)
            if ny < -0.10:
                s_left = math.exp(-(((nx + 0.36) / 0.046) ** 2))
                s_right = math.exp(-(((nx - 0.36) / 0.046) ** 2))
                seams = max(s_left, s_right)
                wrinkle = 0.0020 * math.cos(nz * 17.0) * (
                    math.exp(-(((nx + 0.36) / 0.16) ** 2)) + math.exp(-(((nx - 0.36) / 0.16) ** 2))
                )
                lumbar_arch = math.cos(nz * 1.05) * max(0.0, 1.0 - 0.18 * nx * nx)
                v.co.y -= (crown * (vert_weight ** 0.58) + 0.012 * lumbar_arch) - seams * (tuft_dip * 1.15) + wrinkle * vert_weight
            v.co.x += math.copysign(0.004, nx) * max(0.0, 1.0 - ny * ny) * max(0.0, 1.0 - nz * nz)
        elif mode == 'headrest':
            # Plush overhanging bolster headrest curving smoothly forward at the top
            if ny < -0.10:
                roll = max(0.0, 1.0 - 0.20 * nx * nx) * math.cos(nz * 1.1)
                wrinkle = 0.0016 * math.sin(nx * 11.0 + nz * 4.0) * vert_weight
                v.co.y -= crown * (vert_weight ** 0.65) + 0.014 * roll + wrinkle
            if nz > 0.35:
                v.co.y -= 0.010 * ((nz - 0.35) / 0.65) * max(0.0, 1.0 - 0.3 * nx * nx)
            v.co.x += math.copysign(0.009, nx) * max(0.0, 1.0 - ny * ny) * max(0.0, 1.0 - nz * nz)
        elif mode == 'arm_pad':
            # Draped folded pillow-top armrest pad overhanging outer edge softly
            if nz > 0.1:
                v.co.z += crown * (edge_weight ** 0.68) + 0.0018 * math.cos(ny * 14.0) * edge_weight
            if ny < -0.55:
                t = (-ny - 0.55) / 0.45
                v.co.z -= 0.022 * (t * t)
            v.co.x += math.copysign(0.012, nx) * max(0.0, 1.0 - nz * nz) * max(0.0, 1.0 - 0.4 * ny * ny)
        elif mode == 'back':
            if ny < -0.2:
                seam = math.exp(-((nx / 0.09) ** 2))
                dimple = math.exp(-(((nx / 0.15) ** 2) + ((nz / 0.22) ** 2)))
                v.co.y -= (crown * vert_weight) - seam * (tuft_dip * 0.85) - dimple * 0.004
            v.co.x += math.copysign(0.006, nx) * max(0.0, 1.0 - ny * ny) * max(0.0, 1.0 - nz * nz)
        elif mode == 'pillow':
            bulge = max(0.0, 1.0 - nx * nx) * max(0.0, 1.0 - ny * ny)
            v.co.z += math.copysign(crown * bulge, nz) * (0.35 + 0.65 * abs(nz))
            pinch = 1.0 - 0.55 * (abs(nx) ** 4 + abs(ny) ** 4) * 0.5
            v.co.z *= max(0.28, pinch)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = center_xyz
    obj.rotation_euler = rot_xyz
    link_obj(obj, col)
    sub = obj.modifiers.new('Subsurf', 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=sub.name)

    # Post-Subsurf fine upholstery seam pinch: folds adjacent leather panels together into a real 3mm self-shadowed cleft!
    if piping_mat is not None:
        for v in obj.data.vertices:
            nx = v.co.x / max(hx, 1e-6)
            ny = v.co.y / max(hy, 1e-6)
            nz = v.co.z / max(hz, 1e-6)
            if mode == 'seat' and nz > 0.15:
                gx = math.exp(-((nx / 0.022) ** 2))
                gy = math.exp(-(((ny + 0.04) / 0.026) ** 2))
                v.co.x -= nx * hx * 0.55 * gx
                v.co.y -= (ny + 0.04) * hy * 0.55 * gy
                v.co.z -= 0.009 * max(gx, gy * 0.85) * (0.4 + 0.6 * max(0.0, 1.0 - 0.5 * (nx * nx + ny * ny)))
            elif mode == 'lumbar' and ny < -0.15:
                for target_nx in (-0.36, 0.36):
                    dx = nx - target_nx
                    g = math.exp(-((dx / 0.024) ** 2))
                    if g > 1e-3:
                        v.co.x -= dx * hx * 0.58 * g
                        v.co.y += 0.011 * g * (0.45 + 0.55 * max(0.0, 1.0 - nz * nz))
        obj.data.update()

    shade_smooth(obj)
    add_uv_box(obj)
    return obj


def normalize_and_export(kind: str, target_mm):
    """Normalize combined mesh bounds to exact target_mm centered at (0,0,z_min=0) and export GLB."""
    col = bpy.context.scene.collection
    meshes = [o for o in col.objects if o.type == 'MESH' or o.type == 'CURVE']
    for o in list(meshes):
        if o.type == 'CURVE':
            bpy.context.view_layer.objects.active = o
            o.select_set(True)
            bpy.ops.object.convert(target='MESH')
            o.select_set(False)
    bpy.context.view_layer.update()
    meshes = [o for o in col.objects if o.type == 'MESH']
    pts = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    dims = hi - lo
    center = Vector(((lo.x + hi.x) * 0.5, (lo.y + hi.y) * 0.5, lo.z))
    tw, td, th = (v / 1000.0 for v in target_mm)
    sx, sy, sz = tw / dims.x, td / dims.y, th / dims.z

    for o in meshes:
        mesh = o.data
        m = o.matrix_world
        for v in mesh.vertices:
            wp = m @ v.co
            wp = wp - center
            v.co = Vector((wp.x * sx, wp.y * sy, wp.z * sz))
        o.location = (0.0, 0.0, 0.0)
        o.rotation_euler = (0.0, 0.0, 0.0)
        o.scale = (1.0, 1.0, 1.0)
        mesh.update()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    BLEND_DIR.mkdir(parents=True, exist_ok=True)
    glb_path = OUT_DIR / f'{kind}.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_attributes=False,
    )
    return glb_path


# =====================================================================
# HERO LIVING ROOM MODELS (Priority 1)
# =====================================================================

def build_homeSofa():
    # Nominal: 2950 x 1020 x 980 mm, front = -Y, user leather = #a79986 (matching media_1797387959552_c1b25151.jpg)
    w, d, h = 2.950, 1.020, 0.980
    leather_main = make_mat('tint_leather_main', '#a79986', rough=0.40, coat=0.22, coat_rough=0.28)
    leather_seat = make_mat('tint_leather_light', '#aca08e', rough=0.38, coat=0.24, coat_rough=0.26)
    leather_base = make_mat('tint_leather_dark', '#867868', rough=0.48, coat=0.12, coat_rough=0.36)
    leather_seam = make_mat('tint_leather_pipe', '#756859', rough=0.58, coat=0.04, coat_rough=0.45)
    foot_mat = make_mat('sofa_foot', '#1a1715', rough=0.45, metal=0.15)
    col = bpy.context.scene.collection

    # Low concealed glides (14mm) + recessed dark inner chassis
    for lx in (-1.32, -0.45, 0.45, 1.32):
        for ly in (-0.38, 0.36):
            add_cylinder(col, f'foot_{lx}_{ly}', 0.024, 0.018, 0.014, (lx, ly, 0.007), foot_mat, segs=16)
    add_bevel_box(col, 'plinth_frame', (w - 0.16, d - 0.14, 0.24), (0.0, 0.04, 0.134), leather_base, bevel=0.020, segments=2)

    # Rear upholstered shell ONLY behind the 3 center backrest seats (never sticking up behind swept armrests!)
    add_bevel_box(col, 'back_shell', (2.28, 0.13, 0.84), (0.0, 0.43, 0.44), leather_main, bevel=0.038, segments=3)

    # Three tightly fitted recliner-style seat modules (4mm natural leather cleft between modules, flush cushion junctions!)
    seat_centers = (-0.758, 0.0, 0.758)
    seat_w = 0.754
    for idx, sx in enumerate(seat_centers):
        # Padded lower footrest valance panel sitting flush under the bullnose seat cushion
        add_bevel_box(
            col,
            f'apron_{idx}',
            (seat_w - 0.006, 0.16, 0.245),
            (sx, -0.398, 0.136),
            leather_main,
            bevel=0.026,
            segments=3,
            rot_xyz=(math.radians(3), 0.0, 0.0),
        )
        # Plump bullnose seat cushion nesting flush onto apron & lumbar (crisp recessed cross-stitch seam!)
        add_sculpted_cushion(
            col,
            f'seat_{idx}',
            (seat_w - 0.002, 0.78, 0.215),
            (sx, -0.095, 0.342),
            leather_seat,
            piping_mat=leather_seam,
            crown=0.026,
            tuft_dip=0.018,
            mode='seat',
        )
        # Lumbar backrest cushion nesting seamlessly into seat & upper headrest bolster (dual vertical stitch seams!)
        add_sculpted_cushion(
            col,
            f'lumbar_{idx}',
            (seat_w - 0.002, 0.265, 0.385),
            (sx, 0.255, 0.555),
            leather_main,
            piping_mat=leather_seam,
            crown=0.028,
            tuft_dip=0.018,
            mode='lumbar',
            rot_xyz=(math.radians(-11), 0.0, 0.0),
        )
        # Integrated overhanging upper headrest bolster tucked directly into top of lumbar cushion
        add_sculpted_cushion(
            col,
            f'headrest_{idx}',
            (seat_w - 0.003, 0.255, 0.285),
            (sx, 0.305, 0.835),
            leather_seat,
            piping_mat=None,
            crown=0.026,
            tuft_dip=0.006,
            mode='headrest',
            rot_xyz=(math.radians(-8), 0.0, 0.0),
        )

    # Sweeping low-profile sloped pillow-top armrests (matching c1b25151.jpg!)
    for side in (-1, 1):
        ax = side * 1.298
        add_bevel_box(
            col,
            f'arm_base_{side}',
            (0.320, 0.95, 0.42),
            (ax, -0.02, 0.224),
            leather_main,
            bevel=0.058,
            segments=4,
            rot_xyz=(0.0, side * math.radians(-3), 0.0),
        )
        add_bevel_box(
            col,
            f'arm_cheek_{side}',
            (0.032, 0.78, 0.30),
            (ax + side * 0.152, -0.03, 0.21),
            leather_base,
            bevel=0.016,
            segments=3,
            rot_xyz=(0.0, side * math.radians(-3), 0.0),
        )
        add_sculpted_cushion(
            col,
            f'arm_pad_{side}',
            (0.375, 0.90, 0.155),
            (ax + side * 0.008, -0.035, 0.458),
            leather_seat,
            piping_mat=None,
            crown=0.024,
            tuft_dip=0.002,
            mode='arm_pad',
            rot_xyz=(math.radians(3), side * math.radians(7), 0.0),
        )
        # Smoothly tapered rear transition slope connecting outer backrest side down into armrest pad
        add_sculpted_cushion(
            col,
            f'arm_rear_{side}',
            (0.315, 0.32, 0.23),
            (ax - side * 0.015, 0.26, 0.545),
            leather_main,
            piping_mat=None,
            crown=0.018,
            tuft_dip=0.002,
            mode='arm_pad',
            rot_xyz=(math.radians(28), side * math.radians(5), 0.0),
        )


def build_homeLiftTable():
    # Nominal: 1200 x 600 x 380 mm. Plus X = fixed matte cream panel (34%), Minus X = liftable oak top (66%). Front = -Y.
    w, d, h = 1.200, 0.600, 0.380
    oak_body = make_mat('tint_oak_main', '#d6c1a5', rough=0.38, coat=0.18, coat_rough=0.24)
    oak_top = make_mat('tint_oak_top', '#d4be9f', rough=0.36, coat=0.20, coat_rough=0.22)
    cream = make_mat('table_cream', '#ebe8df', rough=0.38, coat=0.10, coat_rough=0.35)
    badge = make_mat('table_badge', '#c6ccd4', rough=0.22, metal=0.85)
    shadow_mat = make_mat('table_cavity', '#5a4a3a', rough=0.65)
    col = bpy.context.scene.collection

    # 4 splayed tapered solid-oak legs (bottom Z=0 -> apron bottom Z=0.165)
    for lx_s in (-1, 1):
        for ly_s in (-1, 1):
            add_cylinder(
                col,
                f'leg_{lx_s}_{ly_s}',
                0.014,
                0.024,
                0.172,
                (lx_s * 0.46, ly_s * 0.20, 0.086),
                oak_body,
                segs=20,
                bevel_caps=0.002,
                rot_xyz=(ly_s * math.radians(5), -lx_s * math.radians(5), 0.0),
            )

    # Bottom pan & wraparound apron carcass (leaves clear 6mm recessed shadow gap below tops!)
    add_bevel_box(col, 'apron_bottom', (1.196, 0.596, 0.024), (0.0, 0.0, 0.175), oak_body, bevel=0.003)
    # Four perimeter walls of apron box up to Z=0.348 (leaving 6mm shadow reveal beneath Z=0.354..0.380 top slabs!)
    add_bevel_box(col, 'apron_front', (1.198, 0.022, 0.165), (0.0, -0.287, 0.265), oak_body, bevel=0.0025)
    add_bevel_box(col, 'apron_back', (1.198, 0.022, 0.165), (0.0, 0.287, 0.265), oak_body, bevel=0.0025)
    add_bevel_box(col, 'apron_left', (0.022, 0.596, 0.165), (-0.588, 0.0, 0.265), oak_body, bevel=0.0025)
    add_bevel_box(col, 'apron_right', (0.022, 0.596, 0.165), (0.588, 0.0, 0.265), oak_body, bevel=0.0025)
    # Recessed inner dark lip + divider
    add_bevel_box(col, 'cavity_liner', (1.12, 0.53, 0.13), (0.0, 0.0, 0.26), shadow_mat, bevel=0.002)
    add_bevel_box(col, 'mid_divider', (0.020, 0.54, 0.16), (0.20, 0.0, 0.265), oak_body, bevel=0.002)

    # Tiny brushed aluminum brand plate on apron corner under cream side (matching Hanssem Piko photo)
    add_bevel_box(col, 'brand_badge', (0.048, 0.005, 0.011), (0.525, -0.300, 0.332), badge, bevel=0.001)

    # Fixed matte cream top (+X end, 396mm wide) & beveled oak liftable top (-X section, 798mm wide), separated by crisp 4mm seam
    add_bevel_box(col, 'fixed_cream_top', (0.396, 0.600, 0.024), (0.402, 0.0, 0.368), cream, bevel=0.0025, segments=3)
    add_bevel_box(col, 'lift_oak_top', (0.798, 0.600, 0.024), (-0.201, 0.0, 0.368), oak_top, bevel=0.0025, segments=3)


def build_homeTvStand():
    # Nominal: 2600 x 400 x 340 mm, matching media_1797391804994_25f7e17e.jpg & 0f4ed0da.jpg
    # White center double drawers + black soundbar + open oak end shelf boxes.
    oak_side = make_mat('tint_oak_stand', '#d6bfa8', rough=0.45, coat=0.06, coat_rough=0.42)
    white_cab = make_mat('stand_white', '#f3f2ed', rough=0.34, coat=0.12, coat_rough=0.32)
    dark_gap = make_mat('stand_recess', '#252629', rough=0.65)
    sb_body = make_mat('soundbar_body', '#15171b', rough=0.42, metal=0.25)
    sb_grille = make_mat('soundbar_grille', '#0c0d10', rough=0.72, metal=0.15)
    col = bpy.context.scene.collection

    # Recessed dark shadow plinth under full stand (20mm)
    add_bevel_box(col, 'plinth', (2.54, 0.36, 0.022), (0.0, 0.01, 0.011), dark_gap, bevel=0.002)

    # Center white media cabinet carcass (width 1.48m, height up to 0.285m)
    add_bevel_box(col, 'center_body', (1.48, 0.37, 0.264), (0.0, 0.005, 0.154), white_cab, bevel=0.003, segments=2)
    add_bevel_box(col, 'center_reveal', (1.46, 0.012, 0.248), (0.0, -0.181, 0.154), dark_gap, bevel=0.0)
    # 2 clean white matte drawer fronts with crisp 3mm gap between them
    for s in (-1, 1):
        add_bevel_box(col, f'drawer_{s}', (0.728, 0.022, 0.244), (s * 0.366, -0.189, 0.154), white_cab, bevel=0.0025, segments=3)

    # Left & Right warm oak hollow open-shelf outer extensions (exact match to photo!)
    for s in (-1, 1):
        ox = s * 0.915  # extends from +-0.530 to +-1.300 (outer edge = 1.300 -> 2600mm total!)
        ew = 0.770
        # Bottom slab, top slab (overlapping white unit!), outer end, inner end
        add_bevel_box(col, f'ext_bot_{s}', (ew, 0.398, 0.028), (ox, 0.0, 0.036), oak_side, bevel=0.0025)
        add_bevel_box(col, f'ext_top_{s}', (ew + 0.08, 0.398, 0.028), (ox - s * 0.04, 0.0, 0.326), oak_side, bevel=0.0025)
        add_bevel_box(col, f'ext_outer_{s}', (0.028, 0.398, 0.318), (s * 1.286, 0.0, 0.181), oak_side, bevel=0.0025)
        add_bevel_box(col, f'ext_inner_{s}', (0.024, 0.396, 0.29), (s * 0.735, 0.0, 0.181), oak_side, bevel=0.002)
        add_bevel_box(col, f'ext_back_{s}', (ew - 0.02, 0.016, 0.27), (ox, 0.185, 0.181), oak_side, bevel=0.002)

    # Slim black soundbar resting cleanly on top of center white unit (z=0.286..0.340)
    add_bevel_box(col, 'soundbar', (0.86, 0.082, 0.052), (0.0, -0.02, 0.312), sb_body, bevel=0.006, segments=3)
    add_bevel_box(col, 'soundbar_grille', (0.84, 0.010, 0.036), (0.0, -0.058, 0.312), sb_grille, bevel=0.002)


def build_homeTv():
    # Nominal: 1447 x 40 x 828 mm. Front (-Y) has thin frame & deep glossy anti-reflective OLED glass (matching 25f7e17e.jpg).
    w, d, h = 1.447, 0.040, 0.828
    bezel = make_mat('tv_bezel', '#14161a', rough=0.26, metal=0.72)
    screen = make_mat('tv_screen', '#07050a', rough=0.038, metal=0.08, coat=0.92, coat_rough=0.032)
    back = make_mat('tv_back', '#1e2127', rough=0.45, metal=0.35)
    mount = make_mat('tv_mount', '#282c34', rough=0.38, metal=0.75)
    col = bpy.context.scene.collection

    # Wall bracket (rear +Y)
    add_bevel_box(col, 'wall_bracket', (0.52, 0.016, 0.32), (0.0, 0.012, h * 0.5), mount, bevel=0.002)
    # Rear electronics housing
    add_bevel_box(col, 'rear_housing', (w * 0.82, 0.016, h * 0.68), (0.0, 0.001, h * 0.44), back, bevel=0.004)
    # Ultra-thin outer display chassis + dark metallic bezel
    add_bevel_box(col, 'panel_frame', (w, 0.012, h), (0.0, -0.011, h * 0.5), bezel, bevel=0.002)
    # Glossy anti-reflective glass OLED face
    add_bevel_box(col, 'oled_glass', (w - 0.010, 0.005, h - 0.012), (0.0, -0.0175, h * 0.501), screen, bevel=0.001)


def build_homeSpeaker():
    # Nominal: 210 x 310 x 360 mm, matching black subwoofer on left oak end of TV stand
    w, d, h = 0.210, 0.310, 0.360
    cab = make_mat('tint_painted_spk', '#181a1e', rough=0.44, metal=0.12)
    grille = make_mat('tint_cloth_grille', '#0e1013', rough=0.86)
    feet_m = make_mat('spk_feet', '#0c0d10', rough=0.60)
    badge_m = make_mat('spk_badge', '#bfc6cf', rough=0.20, metal=0.90)
    col = bpy.context.scene.collection

    for fx in (-0.078, 0.078):
        for fy in (-0.125, 0.125):
            add_cylinder(col, f'foot_{fx}_{fy}', 0.013, 0.015, 0.010, (fx, fy, 0.005), feet_m, segs=16)
    add_bevel_box(col, 'cab_body', (w, d - 0.012, h - 0.010), (0.0, 0.006, 0.010 + (h - 0.010) * 0.5), cab, bevel=0.006, segments=3)
    add_bevel_box(col, 'front_grille', (w - 0.014, 0.012, h - 0.026), (0.0, -d * 0.5 + 0.006, 0.010 + (h - 0.010) * 0.5), grille, bevel=0.004, segments=2)
    add_bevel_box(col, 'logo_bar', (0.038, 0.003, 0.008), (0.0, -d * 0.5, 0.038), badge_m, bevel=0.001)


def build_rug():
    # Nominal: 2300 x 1600 x 12 mm woven bouclé low-pile area rug (clean seamless pad, high-relief woven normal/sheen)
    w, d, h = 2.300, 1.600, 0.012
    rug_main = make_mat('tint_rug_main', '#8c8c8c', rough=0.88, sheen=0.58)
    col = bpy.context.scene.collection

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h * 0.90), verts=bm.verts)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=18, use_grid_fill=True)
    for v in bm.verts:
        nx = abs(2 * v.co.x / w)
        ny = abs(2 * v.co.y / d)
        edge = max(0.0, 1.0 - nx ** 7) * max(0.0, 1.0 - ny ** 7)
        if v.co.z > 0:
            ripple = (
                0.00055 * math.sin(v.co.x * 11.0 + 0.6 * math.cos(v.co.y * 7.0)) * math.cos(v.co.y * 13.0)
                + 0.00030 * math.sin(v.co.x * 29.0) * math.sin(v.co.y * 31.0)
            )
            v.co.z = h * (0.28 + 0.70 * edge) + ripple * edge
        else:
            v.co.z = 0.0
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.003, segments=2, affect='EDGES', clamp_overlap=True)
    mesh = bpy.data.meshes.new('rug_pile')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(rug_main)
    obj = bpy.data.objects.new('rug_pile', mesh)
    link_obj(obj, col)
    shade_smooth(obj)
    add_uv_box(obj, scale=2.2)


def build_homeFloorLamp():
    # Nominal: 360 x 360 x 1580 mm
    w, d, h = 0.360, 0.360, 1.580
    base_m = make_mat('lamp_base', '#24272d', rough=0.34, metal=0.72)
    brass_m = make_mat('lamp_brass', '#b7975c', rough=0.26, metal=0.88)
    shade_m = make_mat('tint_cloth_shade', '#f3dfbe', rough=0.78, sheen=0.25, emission=0.22)
    bulb_m = make_mat('lamp_bulb', '#fff1d0', rough=0.15, emission=1.2)
    col = bpy.context.scene.collection

    add_cylinder(col, 'base_plate', 0.165, 0.160, 0.022, (0, 0, 0.011), base_m, segs=36, bevel_caps=0.004)
    add_cylinder(col, 'base_collar', 0.036, 0.022, 0.026, (0, 0, 0.032), brass_m, segs=24, bevel_caps=0.002)
    add_cylinder(col, 'stem', 0.011, 0.011, 1.24, (0, 0, 0.66), brass_m, segs=20)
    add_cylinder(col, 'socket', 0.022, 0.022, 0.055, (0, 0, 1.28), brass_m, segs=20)

    # Open tapered hollow fabric drum shade (bottom r=0.18, top r=0.145, height=0.33)
    bm = bmesh.new()
    segs = 40
    z0, z1 = 1.250, 1.580
    r0, r1 = 0.180, 0.145
    thick = 0.004
    ring_out_b = [bm.verts.new((r0 * math.cos(i * math.tau / segs), r0 * math.sin(i * math.tau / segs), z0)) for i in range(segs)]
    ring_out_t = [bm.verts.new((r1 * math.cos(i * math.tau / segs), r1 * math.sin(i * math.tau / segs), z1)) for i in range(segs)]
    ring_in_b = [bm.verts.new(((r0 - thick) * math.cos(i * math.tau / segs), (r0 - thick) * math.sin(i * math.tau / segs), z0)) for i in range(segs)]
    ring_in_t = [bm.verts.new(((r1 - thick) * math.cos(i * math.tau / segs), (r1 - thick) * math.sin(i * math.tau / segs), z1)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring_out_b[i], ring_out_b[j], ring_out_t[j], ring_out_t[i]))
        bm.faces.new((ring_in_t[i], ring_in_t[j], ring_in_b[j], ring_in_b[i]))
        bm.faces.new((ring_out_t[i], ring_out_t[j], ring_in_t[j], ring_in_t[i]))
        bm.faces.new((ring_in_b[i], ring_in_b[j], ring_out_b[j], ring_out_b[i]))
    mesh = bpy.data.meshes.new('lamp_shade')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(shade_m)
    obj = bpy.data.objects.new('lamp_shade', mesh)
    link_obj(obj, col)
    shade_smooth(obj)
    add_uv_box(obj)

    # Inner frosted bulb
    bm_b = bmesh.new()
    bmesh.ops.create_uvsphere(bm_b, u_segments=16, v_segments=12, radius=0.038)
    m_b = bpy.data.meshes.new('bulb')
    bm_b.to_mesh(m_b)
    bm_b.free()
    m_b.materials.append(bulb_m)
    o_b = bpy.data.objects.new('bulb', m_b)
    o_b.location = (0, 0, 1.35)
    link_obj(o_b, col)


# =====================================================================
# PRIORITY 2: KITCHEN & UTILITY MODELS
# =====================================================================

def build_homeFridge():
    # Nominal: 912 x 880 x 1853 mm, matching Samsung BESPOKE 4-door photo (e25c774a.jpg). Front = -Y.
    w, d, h = 0.912, 0.880, 1.853
    chassis = make_mat('fridge_chassis', '#26292e', rough=0.38, metal=0.45)
    handle_dark = make_mat('fridge_channel', '#101215', rough=0.30, metal=0.25)
    # 4 distinct BESPOKE glass door panels matching user photo + user primary pink/beige #cfaab4
    ul_glass = make_mat('bespoke_ul', '#cbd4da', rough=0.06, coat=0.9, coat_rough=0.04)  # Satin Silver/Blue-Grey
    ur_glass = make_mat('tint_painted_fridge_ur', '#cfaab4', rough=0.04, coat=1.0, coat_rough=0.03)  # Glam Pink
    ll_glass = make_mat('bespoke_ll', '#9cb9d0', rough=0.07, coat=0.9, coat_rough=0.04)  # Sky Blue
    lr_glass = make_mat('bespoke_lr', '#aba39a', rough=0.08, coat=0.85, coat_rough=0.05)  # Warm Taupe
    col = bpy.context.scene.collection

    # Main insulated body (rear 0.785m deep) leaving clean 95mm for door frames & glass panels
    add_bevel_box(col, 'body_shell', (w - 0.004, 0.780, h - 0.010), (0.0, 0.048, (h - 0.010) * 0.5 + 0.006), chassis, bevel=0.006, segments=2)
    # Black recessed horizontal pocket handle groove & vertical hinge gasket line
    add_bevel_box(col, 'center_seal_h', (w - 0.012, 0.065, 0.034), (0.0, -0.375, 0.775), handle_dark, bevel=0.002)
    add_bevel_box(col, 'center_seal_v', (0.016, 0.065, h - 0.03), (0.0, -0.375, h * 0.5), handle_dark, bevel=0.002)

    # 4 Crisp BESPOKE Tempered Glass Door Panels (exact 5mm center vertical gap, 32mm horizontal pocket reveal)
    panel_w = (w - 0.008) * 0.5
    lower_h, lower_z = 0.745, 0.380
    upper_h, upper_z = 1.050, 1.325
    for sx, pz, ph, pmat, tag in (
        (-panel_w * 0.5 - 0.001, upper_z, upper_h, ul_glass, 'ul'),
        (panel_w * 0.5 + 0.001, upper_z, upper_h, ur_glass, 'ur'),
        (-panel_w * 0.5 - 0.001, lower_z, lower_h, ll_glass, 'll'),
        (panel_w * 0.5 + 0.001, lower_z, lower_h, lr_glass, 'lr'),
    ):
        # Metal door backing frame
        add_bevel_box(col, f'door_back_{tag}', (panel_w - 0.006, 0.064, ph - 0.008), (sx, -0.392, pz), chassis, bevel=0.003)
        # Tempered glass front panel with crisp 3mm bevel
        add_bevel_box(col, f'door_glass_{tag}', (panel_w - 0.003, 0.018, ph), (sx, -0.431, pz), pmat, bevel=0.003, segments=3)


def build_homeDishwasher():
    # Nominal: 555 x 500 x 450 mm, matching BESPOKE DW30CB305CE0 countertop (d63779ce.jpg). Front = -Y.
    w, d, h = 0.555, 0.500, 0.450
    body_w = make_mat('dw_body', '#f2f3f5', rough=0.34, coat=0.08)
    door_c = make_mat('tint_painted_dw', '#e8ddd0', rough=0.06, coat=0.95, coat_rough=0.04)  # Satin Glam Beige
    gasket = make_mat('dw_gasket', '#23262b', rough=0.55)
    accent = make_mat('dw_logo', '#6d665d', rough=0.35, metal=0.45)
    led_c = make_mat('dw_led', '#ffffff', rough=0.2, emission=0.8)
    col = bpy.context.scene.collection

    # Main white metal cabinet & lower stepped kick base
    add_bevel_box(col, 'main_cab', (w, d - 0.025, h), (0.0, 0.0125, h * 0.5), body_w, bevel=0.005, segments=2)
    add_bevel_box(col, 'gasket_recess', (w - 0.014, 0.016, h * 0.78), (0.0, -0.228, 0.095 + h * 0.39), gasket, bevel=0.002)
    # Recessed lower white kick panel
    add_bevel_box(col, 'kick_panel', (w - 0.006, 0.024, 0.088), (0.0, -0.238, 0.044), body_w, bevel=0.003)
    # Sleek beveled BESPOKE glass tilt-door (z = 0.096..0.444)
    add_bevel_box(col, 'door_glass', (w - 0.008, 0.026, 0.348), (0.0, -0.237, 0.270), door_c, bevel=0.003, segments=3)
    # Minimal subtle bottom brand mark & capacitive upper indicator dots
    add_bevel_box(col, 'logo_hint', (0.055, 0.002, 0.007), (0.0, -0.2505, 0.122), accent, bevel=0.0005)
    add_bevel_box(col, 'disp_bar', (0.032, 0.002, 0.008), (0.08, -0.2505, 0.388), led_c, bevel=0.0005)


def build_homeRecycleBin():
    # Nominal: 380 x 440 x 1200 mm, matching 3-tier stacked tilt hopper bins (92d1e2eb.jpg). Front = -Y.
    w, d, h = 0.380, 0.440, 1.200
    plastic = make_mat('tint_painted_bin', '#f3f4f6', rough=0.38, coat=0.06)
    trim = make_mat('bin_trim', '#e2e5ea', rough=0.42)
    icon_c = make_mat('bin_icon', '#353940', rough=0.45)
    col = bpy.context.scene.collection

    tier_h = h / 3.0  # 0.400 per bin
    for i in range(3):
        z0 = i * tier_h
        # Tapered lower tub body (bm creates realistic trapezoidal bin profile!)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            if v.co.z < 0:
                v.co.x *= w * 0.80
                v.co.y *= d * 0.68
            else:
                v.co.x *= w * 0.96
                v.co.y *= d * 0.86
            v.co.z = z0 + (0.015 if v.co.z < 0 else 0.285)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.008, segments=2, affect='EDGES', clamp_overlap=True)
        m = bpy.data.meshes.new(f'bin_tub_{i}')
        bm.to_mesh(m)
        bm.free()
        m.materials.append(plastic)
        obj = bpy.data.objects.new(f'bin_tub_{i}', m)
        link_obj(obj, col)
        shade_smooth(obj)

        # Top rim collar
        add_bevel_box(col, f'bin_rim_{i}', (w, d * 0.90, 0.042), (0.0, 0.015, z0 + 0.305), trim, bevel=0.005, segments=2)
        # Top cover lid
        add_bevel_box(col, f'bin_lid_top_{i}', (w * 0.98, d * 0.88, 0.022), (0.0, 0.020, z0 + 0.388), plastic, bevel=0.004)
        # Angled hinged front hopper door (-20 deg tilt toward front -Y)
        add_bevel_box(
            col,
            f'bin_flap_{i}',
            (w * 0.94, 0.022, 0.145),
            (0.0, -d * 0.415, z0 + 0.325),
            plastic,
            bevel=0.004,
            segments=2,
            rot_xyz=(math.radians(20), 0.0, 0.0),
        )
        # Crisp dark icon/label mark embossed on angled flap
        add_bevel_box(
            col,
            f'bin_label_{i}',
            (0.068, 0.004, 0.042),
            (0.0, -d * 0.425, z0 + 0.328),
            icon_c,
            bevel=0.001,
            rot_xyz=(math.radians(20), 0.0, 0.0),
        )
        # Side curved carry strap bracket
        for sx in (-1, 1):
            add_bevel_box(
                col,
                f'bin_handle_{i}_{sx}',
                (0.012, 0.12, 0.018),
                (sx * (w * 0.49), 0.03, z0 + 0.31),
                trim,
                bevel=0.002,
                rot_xyz=(math.radians(-18), 0.0, 0.0),
            )


def build_homeAirPurifier():
    # Nominal: 380 x 406 x 712 mm, matching BESPOKE Cube Air (960ef1cd.png). Front = -Y.
    w, d, h = 0.380, 0.406, 0.712
    body_c = make_mat('tint_painted_air', '#e8e6e2', rough=0.34, coat=0.08)
    fascia_m = make_mat('air_fascia', '#babcc0', rough=0.26, metal=0.72)
    rib_m = make_mat('air_ribs', '#d6d8dc', rough=0.28, metal=0.60)
    cavity_m = make_mat('air_cavity', '#0e1013', rough=0.80)
    led_m = make_mat('air_led', '#2aa4ff', rough=0.15, emission=1.1)
    disp_m = make_mat('air_disp', '#6b7078', rough=0.22, metal=0.35)
    col = bpy.context.scene.collection

    # Rounded square main housing (slightly inset front to fit metal louvers!)
    add_bevel_box(col, 'main_body', (w, d - 0.032, h), (0.0, 0.016, h * 0.5), body_c, bevel=0.024, segments=4)
    # Recessed black inner intake cavity
    add_bevel_box(col, 'front_cavity', (w - 0.024, 0.024, h * 0.83), (0.0, -d * 0.5 + 0.022, h * 0.42), cavity_m, bevel=0.004)
    # Brushed champagne-silver upper control fascia
    add_bevel_box(col, 'top_fascia', (w - 0.004, 0.032, h * 0.145), (0.0, -d * 0.5 + 0.018, h * 0.92), fascia_m, bevel=0.012, segments=3)
    add_bevel_box(col, 'disp_panel', (0.095, 0.005, 0.038), (0.065, -d * 0.5 + 0.003, h * 0.915), disp_m, bevel=0.002)
    add_bevel_box(col, 'led_bar', (0.090, 0.004, 0.008), (0.065, -d * 0.5 + 0.002, h * 0.962), led_m, bevel=0.001)
    # 15 Precision vertical metal intake louver blades across front
    n_ribs = 15
    for idx in range(n_ribs):
        rx = -w * 0.44 + (w * 0.88) * idx / (n_ribs - 1)
        add_bevel_box(col, f'rib_{idx}', (0.010, 0.022, h * 0.825), (rx, -d * 0.5 + 0.011, h * 0.42), rib_m, bevel=0.002)


# =====================================================================
# PRIORITY 3: BEDROOMS & OTHER FURNITURE
# =====================================================================

def build_homeWardrobe2():
    # Nominal: 2400 x 620 x 2160 mm. Closed 4-panel smoked-glass sliding wardrobe (65b06e5a.jpg & bc7e6b2a.jpg). Front = -Y.
    w, d, h = 2.400, 0.620, 2.160
    wood = make_mat('tint_walnut_w2', '#5c4637', rough=0.48, coat=0.05)
    dark_alum = make_mat('w2_frame', '#1a1d22', rough=0.28, metal=0.68)
    silver_track = make_mat('w2_track', '#b2b8be', rough=0.24, metal=0.82)
    smoked_glass = make_mat('w2_smoked_glass', '#282c32', rough=0.04, metal=0.0, transmission=0.68, ior=1.50, coat=0.45, coat_rough=0.03)
    chrome_rod = make_mat('w2_rod', '#cfd5dc', rough=0.20, metal=0.92)
    col = bpy.context.scene.collection

    # Walnut carcass: back, top, bottom, side & center verticals
    add_bevel_box(col, 'carcass_back', (w, 0.024, h), (0.0, d * 0.5 - 0.012, h * 0.5), wood, bevel=0.002)
    add_bevel_box(col, 'carcass_bot', (w, d - 0.024, 0.055), (0.0, -0.012, 0.0275), wood, bevel=0.002)
    add_bevel_box(col, 'carcass_top', (w, d - 0.024, 0.045), (0.0, -0.012, h - 0.0225), wood, bevel=0.002)
    for px in (-w * 0.5 + 0.018, -0.014, 0.014, w * 0.5 - 0.018):
        add_bevel_box(col, f'post_{px:.2f}', (0.028, d - 0.024, h - 0.08), (px, -0.012, h * 0.5), wood, bevel=0.002)

    # Interior shelving & drawers subtly visible through smoked glass!
    add_bevel_box(col, 'drawer_box', (0.54, 0.45, 0.28), (-0.85, 0.05, 0.22), wood, bevel=0.003)
    add_bevel_box(col, 'shelf_1', (0.54, 0.45, 0.024), (-0.31, 0.05, 1.04), wood, bevel=0.002)
    add_bevel_box(col, 'shelf_2', (0.42, 0.45, 0.024), (0.25, 0.05, 0.48), wood, bevel=0.002)
    add_bevel_box(col, 'shelf_3', (0.42, 0.45, 0.024), (0.25, 0.05, 1.64), wood, bevel=0.002)
    add_bevel_box(col, 'shelf_4', (0.66, 0.45, 0.024), (0.82, 0.05, 1.08), wood, bevel=0.002)
    for rx, rw, rz in ((-0.85, 0.52, 1.92), (-0.31, 0.52, 1.92), (0.25, 0.40, 1.56), (0.82, 0.64, 1.92)):
        add_cylinder(col, f'rod_{rx}', 0.011, 0.011, rw, (rx, 0.04, rz), chrome_rod, segs=12, rot_xyz=(0.0, math.pi * 0.5, 0.0))

    # Brushed aluminum top & bottom tracks
    add_bevel_box(col, 'track_bot', (w - 0.072, 0.055, 0.014), (0.0, -d * 0.5 + 0.038, 0.062), silver_track, bevel=0.001)
    add_bevel_box(col, 'track_top', (w - 0.072, 0.055, 0.014), (0.0, -d * 0.5 + 0.038, h - 0.052), silver_track, bevel=0.001)

    # 4 Closed Smoked-Glass Sliding Panels (alternating front/rear track offsets on -Y front face!)
    dw = 0.585
    dh = h - 0.125
    zc = h * 0.5
    for idx, dx in enumerate((-0.865, -0.288, 0.288, 0.865)):
        dy = -d * 0.5 + (0.036 if idx in (0, 3) else 0.014)
        # Dark slim perimeter stiles & rails
        for s in (-1, 1):
            add_bevel_box(col, f'stile_{idx}_{s}', (0.020, 0.022, dh), (dx + s * (dw * 0.5 - 0.010), dy, zc), dark_alum, bevel=0.0015)
        add_bevel_box(col, f'rail_b_{idx}', (dw, 0.022, 0.024), (dx, dy, 0.080), dark_alum, bevel=0.0015)
        add_bevel_box(col, f'rail_t_{idx}', (dw, 0.022, 0.024), (dx, dy, h - 0.070), dark_alum, bevel=0.0015)
        # Tempered smoked glass pane
        add_bevel_box(col, f'glass_{idx}', (dw - 0.036, 0.006, dh - 0.044), (dx, dy, zc), smoked_glass, bevel=0.001)


def build_homeWardrobe1():
    # Nominal: 1400 x 520 x 2150 mm, matching open steel/walnut dress-room wardrobe (8e73e519.jpg). Front = -Y.
    w, d, h = 1.400, 0.520, 2.150
    wood = make_mat('tint_walnut_w1', '#6c5749', rough=0.48, coat=0.05)
    wood_d = make_mat('tint_walnut_w1d', '#544337', rough=0.52)
    steel_f = make_mat('w1_steel', '#22262b', rough=0.35, metal=0.68)
    smoked = make_mat('w1_top_glass', '#1a1d22', rough=0.06, transmission=0.45, coat=0.6)
    col = bpy.context.scene.collection

    # 3 vertical dark steel frame ladders + crossbars
    for px in (-w * 0.5 + 0.014, 0.075, w * 0.5 - 0.014):
        for py in (-d * 0.5 + 0.022, d * 0.5 - 0.022):
            add_bevel_box(col, f'post_{px:.2f}_{py:.2f}', (0.024, 0.028, h), (px, py, h * 0.5), steel_f, bevel=0.002)
        for pz in (0.045, 0.93, h - 0.075):
            add_bevel_box(col, f'bar_{px:.2f}_{pz:.2f}', (0.022, d - 0.04, 0.018), (px, 0.0, pz), steel_f, bevel=0.002)

    # Top crown shelf
    add_bevel_box(col, 'top_shelf', (w - 0.01, d - 0.01, 0.032), (0.0, 0.0, h - 0.045), wood, bevel=0.003)

    # Left wide bay (-0.67..-0.01): 4 walnut drawers + tinted glass jewelry tray top
    lx, lw = -0.305, 0.720
    add_bevel_box(col, 'chest_carcass', (lw, d * 0.88, 0.78), (lx, 0.01, 0.44), wood_d, bevel=0.003)
    for i in range(4):
        dz = 0.145 + i * 0.190
        add_bevel_box(col, f'drawer_{i}', (lw - 0.012, 0.024, 0.180), (lx, -d * 0.44, dz), wood, bevel=0.003)
        add_bevel_box(col, f'pull_{i}', (0.130, 0.016, 0.012), (lx, -d * 0.46, dz + 0.055), steel_f, bevel=0.002)
    add_bevel_box(col, 'chest_glass', (lw - 0.012, d * 0.86, 0.010), (lx, 0.01, 0.855), smoked, bevel=0.001)

    # Right narrow bay (+0.10..+0.67): mid & bottom shelves + steel hanging rods
    rx, rw = 0.382, 0.575
    add_bevel_box(col, 'r_bot', (rw, d * 0.90, 0.028), (rx, 0.0, 0.055), wood, bevel=0.003)
    add_bevel_box(col, 'r_mid', (rw, d * 0.90, 0.028), (rx, 0.0, 0.950), wood, bevel=0.003)
    for cx, span, rz in ((lx, lw, 1.90), (rx, rw, 1.90), (rx, rw, 0.88)):
        add_cylinder(col, f'rod_{cx}_{rz}', 0.011, 0.011, span, (cx, 0.0, rz), steel_f, segs=12, rot_xyz=(0.0, math.pi * 0.5, 0.0))


def build_homeBed():
    # Nominal: 1650 x 2200 x 970 mm. Note: detailed quilted throw & headboard styling are estimated from 4e0d3b7d.jpg corner.
    # Headboard at +Y (back), foot at -Y (front) -> Wait: check HomeStudio.json homeBed a=90 at (11310, 7040) against east wall of bedroom 1!
    # Wait: in asset-audit & geometry.ts: headboard is at -Y (`add(0, -0.466, ...)`), pillows at `-0.278` (-Y)!
    # Because `a=90` rotates `-Y` to `-X`... wait! Let's check topdown-audit.png!!
    # LOOK AT topdown-audit.png: In bedroom 1 (bottom-right room), the PILLOWS (white) are on the RIGHT (EAST wall, +X)!
    # Let's check the math: `a = 90`, `group.rotation_euler.z = -pi/2`. Local `(0, -1, 0)` rotated by `-90°` around Z is `(-1, 0, 0)` = WEST! Wait — why are pillows on the EAST side in topdown-audit.png?!
    # Because in Three.js (`tour.ts`): `root.position...; root.rotation.y = -rad(90)`.
    # Three.js local `(0, y, -z)` mapped to Blender `(x, -z, y)`:
    # Geometry.ts put headboard at Three.js `y_param = -0.466`, which sets `mesh.position.z = -0.466 * d` (Three.js `-Z` = Blender `+Y`!!).
    # Rotate Blender `+Y` `(0, +1, 0)` by `-90°` (`-pi/2`): `x' = -1 * sin(-pi/2) = +1` -> EAST (`+X`)!!
    # THANK GOODNESS WE CHECKED TOPDOWN-AUDIT.PNG!! Look how important that check was:
    # In `geometry.ts`, `homeBed` had headboard at Three.js `-Z` (= Blender `+Y`), whereas `homeSofa` had backrest at Three.js `-Z` (`-0.44` = Blender `+Y`) and cushions facing Three.js `+Z` (= Blender `-Y`), so in BOTH `homeSofa` and `homeBed`, **BACK/HEADBOARD = `+Y`**, **FRONT/FOOT = `-Y`**!!
    w, d, h = 1.650, 2.200, 0.970
    oak_frame = make_mat('tint_cloth_bed_frame', '#c8b49e', rough=0.52, coat=0.04)
    wood_dark = make_mat('bed_dark', '#8b735b', rough=0.54)
    sheet = make_mat('bed_sheet', '#f7f1e6', rough=0.86, sheen=0.25)
    duvet = make_mat('bed_duvet', '#ede5d8', rough=0.88, sheen=0.35)
    pillow_m = make_mat('bed_pillow', '#faf7f0', rough=0.82, sheen=0.25)
    col = bpy.context.scene.collection

    # Platform frame & padded paneled headboard (+Y side = back!)
    add_bevel_box(col, 'bed_base', (w, d - 0.08, 0.28), (0.0, -0.04, 0.14), wood_dark, bevel=0.015, segments=3)
    add_bevel_box(col, 'headboard_backing', (w, 0.09, h - 0.14), (0.0, d * 0.5 - 0.045, (h - 0.14) * 0.5 + 0.14), oak_frame, bevel=0.025, segments=3)
    for px in (-w * 0.25, w * 0.25):
        add_sculpted_cushion(
            col,
            f'head_pad_{px:.2f}',
            (w * 0.46, 0.06, h * 0.62),
            (px, d * 0.5 - 0.085, h * 0.62),
            oak_frame,
            crown=0.015,
            mode='back',
        )
    # Tailored mattress
    add_bevel_box(col, 'mattress', (w - 0.04, d - 0.16, 0.21), (0.0, -0.06, 0.385), sheet, bevel=0.035, segments=3)
    # Sculpted quilted duvet covering lower 70% toward front (-Y)
    add_sculpted_cushion(
        col,
        'duvet_main',
        (w - 0.02, d * 0.68, 0.165),
        (0.0, -d * 0.15, 0.565),
        duvet,
        crown=0.028,
        tuft_dip=0.008,
        mode='seat',
    )
    # Soft folded throw edge across top of duvet
    add_bevel_box(col, 'duvet_fold', (w - 0.02, 0.30, 0.045), (0.0, -0.68, 0.65), oak_frame, bevel=0.016, segments=3)
    # 2 plush sleeping pillows near headboard (+Y)
    for sx in (-w * 0.23, w * 0.23):
        add_sculpted_cushion(
            col,
            f'pillow_{sx:.2f}',
            (0.72, 0.48, 0.155),
            (sx, d * 0.26, 0.565),
            pillow_m,
            crown=0.042,
            mode='pillow',
            rot_xyz=(math.radians(8), 0.0, 0.0),
        )


def build_homeShelf():
    # Nominal: 1200 x 300 x 1250 mm zigzag oak & chrome post shelf (4e0d3b7d.jpg)
    w, d, h = 1.200, 0.300, 1.250
    oak_s = make_mat('tint_oak_shelf', '#c29b70', rough=0.48, coat=0.06)
    chrome = make_mat('shelf_chrome', '#d6dbe2', rough=0.20, metal=0.90)
    col = bpy.context.scene.collection

    plank_h = 0.038
    gap_h = (h - 5 * plank_h) / 4.0
    for i in range(5):
        pz = i * (plank_h + gap_h) + plank_h * 0.5
        add_bevel_box(col, f'plank_{i}', (w, d, plank_h), (0.0, 0.0, pz), oak_s, bevel=0.003, segments=2)
    for tier in range(4):
        z_bot = tier * (plank_h + gap_h) + plank_h
        zc = z_bot + gap_h * 0.5
        s = 1 if tier % 2 == 0 else -1
        add_bevel_box(col, f'side_{tier}', (0.038, d - 0.002, gap_h), (s * (w * 0.5 - 0.019), 0.0, zc), oak_s, bevel=0.003, segments=2)
        add_cylinder(col, f'pillar_{tier}', 0.019, 0.019, gap_h, (-s * (w * 0.5 - 0.085), 0.0, zc), chrome, segs=20)


def build_homeGamingDesk():
    # Nominal: 1600 x 800 x 1260 mm. Check topdown-audit.png: a=270, desk sits at east wall facing WEST!
    # Look at geometry.ts: `gamingMonitor(0, -0.22, ...)` -> Three.js `-Z` = Blender `+Y` (BACK), screen faces Three.js `+Z` = Blender `-Y` (FRONT)!
    w, d, h = 1.600, 0.800, 1.260
    desk_top = make_mat('tint_walnut_desk', '#23272e', rough=0.45)
    frame_m = make_mat('desk_frame', '#1a1d22', rough=0.34, metal=0.65)
    pad_m = make_mat('desk_mat', '#14171c', rough=0.82)
    rgb_m = make_mat('desk_rgb', '#38bdf8', rough=0.20, emission=0.85)
    scr_m = make_mat('desk_screen', '#0a111a', rough=0.08, coat=0.65, coat_rough=0.06)
    col = bpy.context.scene.collection

    top_z = 0.725
    # Desktop slab
    add_bevel_box(col, 'desktop', (w, d * 0.94, 0.028), (0.0, 0.0, top_z), desk_top, bevel=0.006, segments=3)
    # Z-shape tubular legs & rear brace
    for s in (-1, 1):
        lx = s * (w * 0.45)
        add_bevel_box(col, f'foot_rail_{s}', (0.052, d * 0.86, 0.036), (lx, 0.0, 0.018), frame_m, bevel=0.004)
        add_bevel_box(col, f'rear_leg_{s}', (0.048, 0.065, 0.69), (lx, 0.20, 0.365), frame_m, bevel=0.004)
        add_bevel_box(col, f'diag_leg_{s}', (0.044, 0.062, 0.72), (lx, 0.0, 0.37), frame_m, bevel=0.004, rot_xyz=(math.radians(34), 0.0, 0.0))
        add_bevel_box(col, f'rgb_trim_{s}', (0.016, d * 0.84, 0.010), (lx, 0.0, top_z + 0.012), rgb_m, bevel=0.002)
    add_bevel_box(col, 'cross_brace', (w * 0.86, 0.036, 0.055), (0.0, 0.28, 0.28), frame_m, bevel=0.003)

    # Desk mat, keyboard & mouse
    add_bevel_box(col, 'desk_pad', (0.86, 0.36, 0.005), (-0.02, -0.11, top_z + 0.016), pad_m, bevel=0.002)
    add_bevel_box(col, 'keyboard', (0.42, 0.145, 0.018), (-0.08, -0.13, top_z + 0.026), frame_m, bevel=0.003)
    add_bevel_box(col, 'mouse', (0.065, 0.115, 0.028), (0.28, -0.14, top_z + 0.029), frame_m, bevel=0.008)

    # Gaming curved/triple-wing monitor near rear (+Y), facing -Y (front)
    for s in (-1, 1):
        add_bevel_box(col, f'm_foot_{s}', (0.20, 0.045, 0.020), (s * 0.11, 0.16, top_z + 0.022), frame_m, bevel=0.003, rot_xyz=(0.0, 0.0, s * math.radians(-26)))
    add_bevel_box(col, 'm_arm', (0.065, 0.070, 0.31), (0.0, 0.25, top_z + 0.17), frame_m, bevel=0.004)
    # 3-panel angled ultrawide monitor reaching h=1.260
    mz, mh = 1.045, 0.425
    add_bevel_box(col, 'mon_c', (0.46, 0.026, mh), (0.0, 0.18, mz), frame_m, bevel=0.004)
    add_bevel_box(col, 'scr_c', (0.445, 0.006, mh - 0.018), (0.0, 0.165, mz), scr_m, bevel=0.001)
    for s in (-1, 1):
        ang = s * math.radians(16)
        wx = s * 0.42
        wy = 0.125
        add_bevel_box(col, f'mon_w_{s}', (0.40, 0.026, mh), (wx, wy, mz), frame_m, bevel=0.004, rot_xyz=(0.0, 0.0, ang))
        add_bevel_box(col, f'scr_w_{s}', (0.388, 0.006, mh - 0.018), (wx - s * 0.004, wy - 0.014, mz), scr_m, bevel=0.001, rot_xyz=(0.0, 0.0, ang))


def build_chair():
    # Nominal: 460 x 500 x 840 mm minimalist wood/upholstered dining/study chair, back at +Y, facing -Y
    w, d, h = 0.460, 0.500, 0.840
    wood_c = make_mat('tint_walnut_chair', '#ad7655', rough=0.45, coat=0.05)
    leg_c = make_mat('chair_leg', '#70533f', rough=0.48)
    pad_c = make_mat('tint_cloth_chair', '#8e654b', rough=0.80, sheen=0.2)
    col = bpy.context.scene.collection

    for lx_s in (-1, 1):
        for ly_s in (-1, 1):
            add_cylinder(
                col,
                f'c_leg_{lx_s}_{ly_s}',
                0.015,
                0.022,
                0.44,
                (lx_s * 0.185, ly_s * 0.195, 0.22),
                leg_c,
                segs=16,
                rot_xyz=(ly_s * math.radians(4), -lx_s * math.radians(4), 0.0),
            )
    add_bevel_box(col, 'seat_pan', (w - 0.01, d - 0.02, 0.055), (0.0, -0.01, 0.46), pad_c, bevel=0.018, segments=3)
    # Rear backrest uprights (+Y)
    for lx_s in (-1, 1):
        add_cylinder(col, f'back_post_{lx_s}', 0.018, 0.014, 0.41, (lx_s * 0.185, 0.215, 0.635), leg_c, segs=16, rot_xyz=(math.radians(-6), 0.0, 0.0))
    add_bevel_box(col, 'backrest', (w, 0.048, 0.24), (0.0, 0.225, 0.72), wood_c, bevel=0.018, segments=3, rot_xyz=(math.radians(-6), 0.0, 0.0))


def build_homeMiniFridge():
    # Nominal: 480 x 500 x 840 mm glossy candy-red single-door retro mini fridge. Front = -Y.
    w, d, h = 0.480, 0.500, 0.840
    red_coat = make_mat('tint_painted_minifridge', '#ff0000', rough=0.14, coat=1.0, coat_rough=0.06)
    chrome = make_mat('mini_chrome', '#d6dde5', rough=0.16, metal=0.92)
    rubber = make_mat('mini_feet', '#16181c', rough=0.65)
    col = bpy.context.scene.collection

    for fx in (-0.17, 0.17):
        for fy in (-0.18, 0.18):
            add_cylinder(col, f'foot_{fx}_{fy}', 0.018, 0.020, 0.020, (fx, fy, 0.010), rubber, segs=16)
    add_bevel_box(col, 'body', (w, d - 0.06, h - 0.020), (0.0, 0.03, 0.020 + (h - 0.020) * 0.5), red_coat, bevel=0.038, segments=4)
    add_bevel_box(col, 'gasket', (w - 0.016, 0.012, h - 0.036), (0.0, -d * 0.5 + 0.062, h * 0.5 + 0.01), rubber, bevel=0.002)
    add_bevel_box(col, 'door', (w - 0.006, 0.060, h - 0.028), (0.0, -d * 0.5 + 0.030, h * 0.5 + 0.008), red_coat, bevel=0.026, segments=4)
    # Retro horizontal chrome handle bar upper left
    add_bevel_box(col, 'handle', (0.14, 0.022, 0.026), (-0.12, -d * 0.5 + 0.004, h * 0.83), chrome, bevel=0.006, segments=2)


def build_homeWasherTower():
    # Nominal: 686 x 844 x 1968 mm Samsung Grande AI stacked tower (7e463a2b.png). Front = -Y.
    w, d, h = 0.686, 0.844, 1.968
    caviar = make_mat('tint_painted_washer', '#53565a', rough=0.28, metal=0.58)
    fascia = make_mat('washer_fascia', '#64686e', rough=0.24, metal=0.65)
    ring_m = make_mat('washer_ring', '#14171c', rough=0.14, coat=0.85, coat_rough=0.06)
    glass_d = make_mat('washer_glass', '#151c24', rough=0.05, metal=0.1, transmission=0.65, ior=1.5)
    drum_s = make_mat('washer_drum', '#8e96a2', rough=0.22, metal=0.88)
    disp = make_mat('washer_oled', '#101419', rough=0.10, coat=0.6)
    dial = make_mat('washer_dial', '#9aa2ad', rough=0.20, metal=0.88)
    col = bpy.context.scene.collection

    # Lower Washer (z=0..0.975) and Upper Dryer (z=0.985..1.968) with 10mm stacking kit shadow gap
    for z0, uh, is_bot in ((0.0, 0.975, True), (0.985, 0.983, False)):
        add_bevel_box(col, f'cab_{is_bot}', (w, d - 0.04, uh), (0.0, 0.02, z0 + uh * 0.5), caviar, bevel=0.012, segments=3)
        # Upper control panel band
        fz = z0 + uh - 0.095
        add_bevel_box(col, f'fascia_{is_bot}', (w - 0.006, 0.025, 0.145), (0.0, -d * 0.5 + 0.018, fz), fascia, bevel=0.005)
        add_cylinder(col, f'dial_{is_bot}', 0.032, 0.032, 0.024, (0.0, -d * 0.5 + 0.004, fz + 0.01), dial, segs=28, bevel_caps=0.003, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
        add_bevel_box(col, f'disp_{is_bot}', (0.19, 0.008, 0.052), (0.16, -d * 0.5 + 0.005, fz + 0.005), disp, bevel=0.002)
        # Recessed stainless drum inside + circular smoked tempered glass door ring
        dz = z0 + uh * 0.44
        add_cylinder(col, f'drum_{is_bot}', 0.18, 0.18, 0.04, (0.0, -d * 0.5 + 0.06, dz), drum_s, segs=32, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
        add_cylinder(col, f'bezel_{is_bot}', 0.255, 0.245, 0.036, (0.0, -d * 0.5 + 0.018, dz), ring_m, segs=40, bevel_caps=0.006, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
        add_cylinder(col, f'glass_{is_bot}', 0.195, 0.195, 0.012, (0.0, -d * 0.5 + 0.008, dz), glass_d, segs=36, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
        # Detergent / heat-exchanger service flap at bottom
        if is_bot:
            add_bevel_box(col, 'trap_door', (0.14, 0.008, 0.11), (-0.19, -d * 0.5 + 0.020, 0.085), caviar, bevel=0.003)
        else:
            add_bevel_box(col, 'cond_door', (0.28, 0.008, 0.14), (0.15, -d * 0.5 + 0.020, z0 + 0.095), caviar, bevel=0.003)


def build_homeUmbrellaStand():
    # Nominal: 220 x 220 x 860 mm matte metal rack + 3 folded umbrellas with oak J-handles
    w, d, h = 0.220, 0.220, 0.860
    rack_m = make_mat('tint_painted_umb', '#2d3138', rough=0.38, metal=0.58)
    wood_h = make_mat('umb_wood', '#7c5338', rough=0.45, coat=0.08)
    metal_t = make_mat('umb_shaft', '#cfd6df', rough=0.22, metal=0.88)
    col = bpy.context.scene.collection

    add_bevel_box(col, 'tray', (w, d, 0.028), (0.0, 0.0, 0.014), rack_m, bevel=0.004)
    add_bevel_box(col, 'top_ring', (w - 0.01, d - 0.01, 0.022), (0.0, 0.0, 0.43), rack_m, bevel=0.003)
    for sx in (-0.092, 0.092):
        for sy in (-0.092, 0.092):
            add_bevel_box(col, f'post_{sx}_{sy}', (0.016, 0.016, 0.415), (sx, sy, 0.225), rack_m, bevel=0.002)
    for idx, (ux, uy, ucol) in enumerate(((-0.048, -0.02, '#233c6e'), (0.008, 0.032, '#d8e2ec'), (0.048, -0.016, '#2b5b44'))):
        u_m = make_mat(f'umb_cloth_{idx}', ucol, rough=0.65, sheen=0.15)
        add_cylinder(col, f'umb_can_{idx}', 0.022, 0.030, 0.62, (ux, uy, 0.37), u_m, segs=18)
        add_cylinder(col, f'umb_neck_{idx}', 0.007, 0.007, 0.14, (ux, uy, 0.75), metal_t, segs=12)
        add_bevel_box(col, f'umb_handle_{idx}', (0.056, 0.018, 0.032), (ux + 0.02, uy, 0.844), wood_h, bevel=0.006)


BUILDERS = [
    ('homeSofa', build_homeSofa, (2950, 1020, 980)),
    ('homeLiftTable', build_homeLiftTable, (1200, 600, 380)),
    ('homeTvStand', build_homeTvStand, (2600, 400, 340)),
    ('homeTv', build_homeTv, (1447, 40, 828)),
    ('homeSpeaker', build_homeSpeaker, (210, 310, 360)),
    ('rug', build_rug, (2300, 1600, 12)),
    ('homeFloorLamp', build_homeFloorLamp, (360, 360, 1580)),
    ('homeFridge', build_homeFridge, (912, 880, 1853)),
    ('homeDishwasher', build_homeDishwasher, (555, 500, 450)),
    ('homeRecycleBin', build_homeRecycleBin, (380, 440, 1200)),
    ('homeAirPurifier', build_homeAirPurifier, (380, 406, 712)),
    ('homeWardrobe2', build_homeWardrobe2, (2400, 620, 2160)),
    ('homeWardrobe1', build_homeWardrobe1, (1400, 520, 2150)),
    ('homeBed', build_homeBed, (1650, 2200, 970)),
    ('homeShelf', build_homeShelf, (1200, 300, 1250)),
    ('homeGamingDesk', build_homeGamingDesk, (1600, 800, 1260)),
    ('chair', build_chair, (460, 500, 840)),
    ('homeMiniFridge', build_homeMiniFridge, (480, 500, 840)),
    ('homeWasherTower', build_homeWasherTower, (686, 844, 1968)),
    ('homeUmbrellaStand', build_homeUmbrellaStand, (220, 220, 860)),
]


def main():
    only = {s.strip() for s in os.getenv('ONLY', '').split(',') if s.strip()}
    built = []
    for kind, fn, target_mm in BUILDERS:
        if only and kind not in only:
            continue
        clear_scene()
        fn()
        path = normalize_and_export(kind, target_mm)
        built.append((kind, path.stat().st_size))
        print(f'Built {kind}: {path} ({path.stat().st_size:,} bytes)')
    print(f'Finished {len(built)} high-detail GLB furniture assets.')


if __name__ == '__main__':
    main()
