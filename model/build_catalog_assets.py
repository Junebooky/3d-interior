"""Generate high-detail GLB assets for all remaining catalog furniture and decor items.

Follows the exact conventions of model/build_furniture_assets.py and model/tour.py:
- Local axes prior to export: +X = width (w), -Y = front (facing viewer), +Z = up (h).
- Combined bounding box centered at X=0, Y=0 with Z_min=0 and matches target_mm / 1000.
- Material prefixes ('tint_cloth*', 'tint_oak*', 'tint_walnut*', 'tint_painted*', 'tint_china*')
  bind dynamically to user JSON colors in model/tour.py.
"""
import math
import os
import sys
from pathlib import Path
import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from build_furniture_assets import (  # noqa: E402
    add_bevel_box,
    add_cylinder,
    add_sculpted_cushion,
    add_uv_box,
    clear_scene,
    link_obj,
    make_mat,
    normalize_and_export,
    shade_smooth,
)


def add_lathe(col, name: str, profile_rz, mat, segs: int = 48):
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            try:
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            except ValueError:
                pass
    # Close bottom if open
    if profile_rz[0][0] > 1e-4:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, col)
    shade_smooth(obj)
    add_uv_box(obj)
    return obj


def add_tube(col, name: str, points, r_start: float, r_end: float, mat, segs: int = 10):
    bm = bmesh.new()
    pts = [Vector(p) for p in points]
    rings = []
    n_pts = len(pts)
    for idx, p in enumerate(pts):
        t = idx / max(1, n_pts - 1)
        r = r_start * (1.0 - t) + r_end * t
        if idx == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif idx == n_pts - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[idx + 1] - pts[idx - 1]).normalized()
        up = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.92 else Vector((1.0, 0.0, 0.0))
        side = tangent.cross(up).normalized()
        ortho = side.cross(tangent).normalized()
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            v = p + side * (math.cos(a) * r) + ortho * (math.sin(a) * r)
            ring.append(bm.verts.new(v))
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            try:
                bm.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
            except ValueError:
                pass
    try:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    except ValueError:
        pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, col)
    shade_smooth(obj)
    return obj


def add_leaf_blade(col, name: str, start, angle: float, length: float, width: float, lift: float, phase: int, mat, rows: int = 12, cols: int = 6):
    bm = bmesh.new()
    direction = Vector((math.cos(angle), math.sin(angle), 0.0))
    side = Vector((-direction.y, direction.x, 0.0))
    origin = Vector(start)
    grid = []
    for i in range(rows + 1):
        t = i / rows
        span = width * (0.015 + math.sin(math.pi * t) ** 0.72)
        mid = origin + direction * (length * t)
        mid.z += length * (lift * t + 0.30 * math.sin(math.pi * t))
        row = []
        for j in range(cols + 1):
            s = (2.0 * j) / cols - 1.0
            p = mid + side * (span * s)
            p.z += span * (0.24 * abs(s) + s * (0.32 * math.sin(t * 4.0 + phase) + 0.04 * math.sin(20.0 * t)))
            row.append(bm.verts.new(p))
        grid.append(row)
    for i in range(rows):
        for j in range(cols):
            try:
                bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, col)
    shade_smooth(obj)
    return obj


def add_soil_and_pebbles(col, z_soil: float, radius: float):
    soil = make_mat('plant_soil', '#3a2b20', rough=0.88)
    peb1 = make_mat('plant_pebble_a', '#755842', rough=0.76)
    peb2 = make_mat('plant_pebble_b', '#574233', rough=0.80)
    add_cylinder(col, 'soil', radius, radius * 0.96, 0.04, (0.0, 0.0, z_soil), soil, segs=32)
    for i in range(22):
        r = (radius - 0.02) * math.sqrt((i + 0.5) / 22.0)
        ang = i * 2.39996
        pr = 0.013 + 0.005 * math.sin(i * 1.7)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=pr)
        bmesh.ops.scale(bm, vec=(1.0, 0.85, 0.52), verts=bm.verts)
        mesh = bpy.data.meshes.new(f'peb_{i}')
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(peb1 if i % 2 else peb2)
        obj = bpy.data.objects.new(f'peb_{i}', mesh)
        obj.location = (r * math.cos(ang), r * math.sin(ang), z_soil + 0.02)
        link_obj(obj, col)
        shade_smooth(obj)


# ==================== DECOR ASSETS (8) ====================

def build_strelitzia():
    col = bpy.context.scene.collection
    pot = make_mat('tint_painted_pot', '#d3c6ad', rough=0.62, coat=0.06)
    stem_m = make_mat('foliage_stem', '#4f7238', rough=0.48)
    leaves = [
        make_mat('foliage_leaf_0', '#2b5a39', rough=0.36, coat=0.14),
        make_mat('foliage_leaf_1', '#427745', rough=0.38, coat=0.12),
        make_mat('foliage_leaf_2', '#336132', rough=0.40, coat=0.12),
        make_mat('foliage_leaf_3', '#538047', rough=0.37, coat=0.14),
    ]
    profile = [
        (0.142, 0.0), (0.150, 0.018), (0.192, 0.352), (0.198, 0.368),
        (0.198, 0.382), (0.178, 0.382), (0.174, 0.330),
    ]
    add_lathe(col, 'pot', profile, pot, segs=48)
    add_soil_and_pebbles(col, 0.332, 0.174)
    for i in range(13):
        ang = i * 2.39996
        t = i / 13.0
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        p0 = Vector((0.0, 0.0, 0.33))
        end = d * (0.19 * (1.0 - 0.55 * t))
        end.z = 0.65 + 0.62 * t
        mid = p0.lerp(end, 0.52) - d * 0.025
        mid.z += 0.04
        add_tube(col, f'stem_{i}', [p0, mid, end], 0.010, 0.006, stem_m, segs=8)
        add_leaf_blade(col, f'leaf_{i}', end, ang, 0.34 - t * 0.10, 0.092, 0.22 + 1.9 * t, i, leaves[i % len(leaves)], rows=12, cols=6)


def build_oliveTree():
    col = bpy.context.scene.collection
    pot = make_mat('tint_painted_pot', '#bb7955', rough=0.66)
    bark = make_mat('olive_bark', '#6e4f38', rough=0.76)
    leaves = [
        make_mat('foliage_olive_0', '#677445', rough=0.42, coat=0.08),
        make_mat('foliage_olive_1', '#879160', rough=0.44, coat=0.08),
        make_mat('foliage_olive_2', '#4c5e35', rough=0.40, coat=0.08),
    ]
    profile = [
        (0.145, 0.0), (0.155, 0.020), (0.196, 0.355), (0.204, 0.372),
        (0.204, 0.388), (0.184, 0.388), (0.178, 0.335),
    ]
    add_lathe(col, 'pot', profile, pot, segs=48)
    add_soil_and_pebbles(col, 0.338, 0.178)
    add_tube(col, 'trunk', [(0.0, 0.0, 0.32), (-0.036, 0.014, 0.68), (0.020, -0.010, 0.98), (0.0, 0.0, 1.44)], 0.026, 0.013, bark, segs=12)
    for i in range(16):
        ang = i * 2.39996
        t = i / 16.0
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        root = Vector((0.0, 0.0, 0.78 + t * 0.56))
        end = d * (0.34 * (1.0 - 0.58 * t))
        end.z = 1.04 + 0.62 * t + 0.07 * math.sin(i)
        mid = root.lerp(end, 0.55) + d * 0.045
        add_tube(col, f'br_{i}', [root, mid, end], 0.009, 0.003, bark, segs=7)
        for j in range(8):
            b = 1.0 if j % 2 else -1.0
            st = mid.lerp(end, j / 8.0)
            tip = st + d * 0.028 + Vector((-d.y * 0.045 * b, d.x * 0.045 * b, 0.042))
            add_tube(col, f'tw_{i}_{j}', [st, tip], 0.0025, 0.0014, bark, segs=5)
            for q in range(3):
                add_leaf_blade(col, f'ol_{i}_{j}_{q}', tip, ang + b * 1.1 + q * 2.0, 0.072, 0.016, 0.36 + 0.5 * math.sin(i + j + q), i + j + q, leaves[(i + j + q) % len(leaves)], rows=5, cols=2)


def build_budVase():
    col = bpy.context.scene.collection
    vase = make_mat('tint_china_vase', '#a8b2a4', rough=0.14, coat=0.82, coat_rough=0.05)
    twig = make_mat('vase_twig', '#664c34', rough=0.72)
    leaf = make_mat('foliage_bud_0', '#5b7844', rough=0.40, coat=0.10)
    profile = [
        (0.060, 0.0), (0.078, 0.022), (0.092, 0.092), (0.080, 0.142),
        (0.036, 0.182), (0.032, 0.220), (0.025, 0.220), (0.023, 0.165),
    ]
    add_lathe(col, 'vase', profile, vase, segs=48)
    for i in range(5):
        ang = i * 2.39996
        t = i / 5.0
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        root = Vector((0.0, 0.0, 0.17))
        end = d * (0.12 * (1.0 - 0.45 * t))
        end.z = 0.37 + t * 0.14
        mid = root.lerp(end, 0.55) - d * 0.018
        add_tube(col, f'stem_{i}', [root, mid, end], 0.0032, 0.0016, twig, segs=6)
        for j in range(5):
            b = 1.0 if j % 2 else -1.0
            st = mid.lerp(end, j / 5.0)
            tip = st + d * 0.018 + Vector((-d.y * 0.025 * b, d.x * 0.025 * b, 0.024))
            add_leaf_blade(col, f'bl_{i}_{j}', tip, ang + b * 1.1, 0.044, 0.013, 0.4, i + j, leaf, rows=5, cols=2)


def build_archPrint():
    col = bpy.context.scene.collection
    w, d, h = 0.82, 0.048, 0.99
    oak = make_mat('frame_oak', '#956940', rough=0.44)
    canvas = make_mat('art_canvas', '#f1e8d7', rough=0.84)
    accent = make_mat('tint_painted_arch', '#ba6444', rough=0.74)
    clay = make_mat('art_clay', '#784437', rough=0.76)
    sun = make_mat('art_sun', '#db9b54', rough=0.68)
    # Front faces -Y
    add_bevel_box(col, 'canvas', (w - 0.024, 0.018, h - 0.024), (0.0, 0.008, h * 0.5), canvas, bevel=0.002)
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'vframe_{s}', (0.020, d, h), (s * (w * 0.5 - 0.010), 0.0, h * 0.5), oak, bevel=0.003)
        add_bevel_box(col, f'hframe_{s}', (w - 0.040, d, 0.020), (0.0, 0.0, h * 0.5 + s * (h * 0.5 - 0.010)), oak, bevel=0.003)
    add_cylinder(col, 'sun', 0.088, 0.088, 0.004, (0.18, -0.003, h * 0.5 + 0.25), sun, segs=36, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    for j in range(5):
        r = 0.29 - j * 0.052
        mat = accent if j % 2 else clay
        # Simple crisp arch relief strips on front (-Y)
        add_cylinder(col, f'arch_top_{j}', r, r, 0.003 + j * 0.0005, (0.0, -0.003 - j * 0.0006, h * 0.5 + 0.01), mat, segs=36, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
        add_bevel_box(col, f'arch_base_{j}', (r * 2.0, 0.003 + j * 0.0005, 0.34), (0.0, -0.003 - j * 0.0006, h * 0.5 - 0.16), mat, bevel=0.001)


def build_mistPrint():
    col = bpy.context.scene.collection
    w, d, h = 1.36, 0.048, 0.74
    oak = make_mat('frame_oak', '#956940', rough=0.44)
    canvas = make_mat('art_canvas', '#f1e8d7', rough=0.84)
    accent = make_mat('tint_painted_mist', '#567e79', rough=0.76)
    bands = [
        make_mat('mist_0', '#c1c6bb', rough=0.80),
        make_mat('mist_1', '#8ea69c', rough=0.78),
        accent,
        make_mat('mist_3', '#324b4a', rough=0.76),
    ]
    sun = make_mat('mist_sun', '#d19663', rough=0.70)
    add_bevel_box(col, 'canvas', (w - 0.024, 0.018, h - 0.024), (0.0, 0.008, h * 0.5), canvas, bevel=0.002)
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'vframe_{s}', (0.020, d, h), (s * (w * 0.5 - 0.010), 0.0, h * 0.5), oak, bevel=0.003)
        add_bevel_box(col, f'hframe_{s}', (w - 0.040, d, 0.020), (0.0, 0.0, h * 0.5 + s * (h * 0.5 - 0.010)), oak, bevel=0.003)
    add_cylinder(col, 'sun', 0.092, 0.092, 0.003, (0.28, -0.002, h * 0.5 + 0.13), sun, segs=36, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    for j, mat in enumerate(bands):
        bh = 0.36 - j * 0.068
        add_bevel_box(col, f'ridge_{j}', (w - 0.16, 0.003, bh), (0.0, -0.003 - j * 0.0012, 0.09 + bh * 0.5), mat, bevel=0.001)


def build_haloMirror():
    col = bpy.context.scene.collection
    r = 0.37
    brass = make_mat('tint_painted_brass', '#b08e59', rough=0.22, metal=0.84)
    mirror = make_mat('mirror_glass', '#dce4e6', rough=0.02, metal=1.0)
    back = make_mat('mirror_back', '#2c2e33', rough=0.65)
    # Front faces -Y
    add_cylinder(col, 'back', r - 0.004, r - 0.004, 0.008, (0.0, 0.018, r), back, segs=64, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_cylinder(col, 'rim', r, r, 0.044, (0.0, 0.0, r), brass, segs=64, bevel_caps=0.004, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_cylinder(col, 'glass', r - 0.012, r - 0.012, 0.004, (0.0, -0.021, r), mirror, segs=64, rot_xyz=(math.pi * 0.5, 0.0, 0.0))


def build_entrySlider():
    col = bpy.context.scene.collection
    w, d, h = 1.10, 0.106, 2.15
    frame = make_mat('tint_painted_slider', '#393736', rough=0.30, metal=0.62)
    glass = make_mat('slider_glass', '#d8e6e3', rough=0.05, metal=0.0, transmission=0.90, ior=1.49)
    handle = make_mat('slider_handle', '#bd9f6e', rough=0.24, metal=0.82)
    # Outer track & jambs
    add_bevel_box(col, 'rail_bot', (w, d, 0.022), (0.0, 0.0, 0.011), frame, bevel=0.002)
    add_bevel_box(col, 'rail_top', (w, d, 0.026), (0.0, 0.0, h - 0.013), frame, bevel=0.002)
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'jamb_{s}', (0.026, d, h - 0.048), (s * (w * 0.5 - 0.013), 0.0, h * 0.5), frame, bevel=0.002)
    # 3 staggered slim sliding panels
    leaf_w = (w - 0.052) / 3.0 + 0.016
    leaf_h = h - 0.052
    for idx, s in enumerate((-1, 0, 1)):
        lx = s * ((w - 0.052) / 3.0)
        ly = s * 0.032
        add_bevel_box(col, f'glass_{idx}', (leaf_w - 0.038, 0.009, leaf_h - 0.048), (lx, ly, h * 0.5), glass, bevel=0.001)
        for b in (-1.0, 1.0):
            add_bevel_box(col, f'stile_{idx}_{b}', (0.020, 0.028, leaf_h), (lx + b * (leaf_w * 0.5 - 0.010), ly, h * 0.5), frame, bevel=0.002)
            add_bevel_box(col, f'mull_{idx}_{b}', (leaf_w - 0.040, 0.028, 0.024), (lx, ly, h * 0.5 + b * (leaf_h * 0.5 - 0.012)), frame, bevel=0.002)
    # Pull handles on leading leaf
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'handle_{s}', (0.024, 0.016, 0.25), (w * 0.43, 0.032 + s * 0.020, 1.00), handle, bevel=0.004)


def build_oakScreen():
    col = bpy.context.scene.collection
    w, d, h = 0.90, 0.11, 2.10
    oak = make_mat('tint_oak_screen', '#bf936b', rough=0.42)
    add_bevel_box(col, 'bot_bar', (w, d, 0.044), (0.0, 0.0, 0.022), oak, bevel=0.004)
    add_bevel_box(col, 'top_bar', (w, d, 0.044), (0.0, 0.0, h - 0.022), oak, bevel=0.004)
    for j in range(13):
        x = -0.425 + j * (0.85 / 12.0)
        add_bevel_box(col, f'slat_{j}', (0.038, 0.088, h - 0.088), (x, 0.0, h * 0.5), oak, bevel=0.004)


def build_monstera():
    col = bpy.context.scene.collection
    pot = make_mat('tint_china_monstera', '#e6dfd3', rough=0.34, coat=0.35)
    stem_m = make_mat('foliage_monstera_stem', '#3e6837', rough=0.46)
    leaves = [
        make_mat('foliage_mon_0', '#245232', rough=0.34, coat=0.18),
        make_mat('foliage_mon_1', '#386b3d', rough=0.36, coat=0.16),
        make_mat('foliage_mon_2', '#2f5d34', rough=0.38, coat=0.14),
    ]
    profile = [
        (0.142, 0.0), (0.170, 0.048), (0.190, 0.240), (0.184, 0.340),
        (0.188, 0.358), (0.170, 0.358), (0.165, 0.310),
    ]
    add_lathe(col, 'pot', profile, pot, segs=48)
    add_soil_and_pebbles(col, 0.312, 0.165)
    for i in range(11):
        ang = i * 2.39996
        t = i / 11.0
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        p0 = Vector((0.0, 0.0, 0.31))
        end = d * (0.24 * (1.0 - 0.38 * t))
        end.z = 0.56 + 0.46 * t
        mid = p0.lerp(end, 0.54) + d * 0.03
        mid.z += 0.04
        add_tube(col, f'mstem_{i}', [p0, mid, end], 0.009, 0.005, stem_m, segs=8)
        add_leaf_blade(col, f'mleaf_{i}', end, ang, 0.27 - 0.06 * t, 0.125 - 0.02 * t, 0.06 + 0.7 * t, i, leaves[i % len(leaves)], rows=12, cols=6)


def build_bonsaiPine():
    col = bpy.context.scene.collection
    tray = make_mat('tint_china_bonsai', '#4a524d', rough=0.38, coat=0.25)
    bark = make_mat('bonsai_bark', '#614632', rough=0.78)
    pads_m = [
        make_mat('foliage_pine_0', '#355c37', rough=0.46),
        make_mat('foliage_pine_1', '#467042', rough=0.44),
        make_mat('foliage_pine_2', '#2d5232', rough=0.48),
    ]
    pot = add_cylinder(col, 'tray', 0.15, 0.18, 0.068, (0.0, 0.0, 0.034), tray, segs=40, bevel_caps=0.006)
    pot.scale = (1.15, 0.88, 1.0)
    soil = make_mat('bonsai_soil', '#3b2d21', rough=0.88)
    s_obj = add_cylinder(col, 'soil', 0.145, 0.16, 0.022, (0.0, 0.0, 0.068), soil, segs=32)
    s_obj.scale = (1.12, 0.85, 1.0)
    add_tube(col, 'trunk', [(-0.02, 0.0, 0.06), (-0.09, 0.02, 0.18), (0.05, -0.02, 0.28), (0.01, 0.0, 0.39)], 0.024, 0.011, bark, segs=10)
    add_tube(col, 'br_l', [(-0.06, 0.01, 0.20), (-0.14, 0.03, 0.27)], 0.012, 0.006, bark, segs=8)
    add_tube(col, 'br_r', [(0.03, -0.01, 0.27), (0.13, 0.02, 0.33)], 0.011, 0.005, bark, segs=8)
    clouds = [
        (-0.14, 0.03, 0.28, 0.085, 0),
        (0.13, 0.02, 0.34, 0.080, 1),
        (0.01, 0.0, 0.41, 0.098, 2),
        (-0.04, -0.03, 0.35, 0.072, 1),
    ]
    for idx, (cx, cy, cz, cr, mi) in enumerate(clouds):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=cr)
        bmesh.ops.scale(bm, vec=(1.25, 1.05, 0.46), verts=bm.verts)
        mesh = bpy.data.meshes.new(f'pad_{idx}')
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(pads_m[mi])
        obj = bpy.data.objects.new(f'pad_{idx}', mesh)
        obj.location = (cx, cy, cz)
        link_obj(obj, col)
        shade_smooth(obj)


def build_archMirror():
    col = bpy.context.scene.collection
    w, d, h = 0.78, 0.064, 1.78
    r = w * 0.5
    straight = h - r
    frame = make_mat('tint_painted_archmirror', '#c29b64', rough=0.24, metal=0.82)
    mirror = make_mat('archmirror_glass', '#dce6e9', rough=0.02, metal=1.0)
    back = make_mat('archmirror_back', '#2c2f34', rough=0.68)
    # Side posts + bottom bar + arch crown facing -Y
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'post_{s}', (0.026, 0.038, straight), (s * (r - 0.013), -0.010, straight * 0.5), frame, bevel=0.004)
    add_bevel_box(col, 'bot_bar', (w, 0.038, 0.026), (0.0, -0.010, 0.013), frame, bevel=0.004)
    # Arch top rim segments
    n_arc = 28
    for i in range(n_arc):
        a0 = math.pi * i / n_arc
        a1 = math.pi * (i + 1) / n_arc
        am = 0.5 * (a0 + a1)
        seg_len = r * (math.pi / n_arc) * 1.06
        cx = (r - 0.013) * math.cos(am)
        cz = straight + (r - 0.013) * math.sin(am)
        add_bevel_box(col, f'arc_{i}', (seg_len, 0.038, 0.026), (cx, -0.010, cz), frame, bevel=0.003, rot_xyz=(0.0, am - math.pi * 0.5, 0.0))
    add_bevel_box(col, 'glass_rect', (w - 0.050, 0.006, straight - 0.024), (0.0, -0.020, 0.024 + (straight - 0.024) * 0.5), mirror, bevel=0.001)
    add_cylinder(col, 'glass_top', r - 0.025, r - 0.025, 0.006, (0.0, -0.020, straight), mirror, segs=56, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_bevel_box(col, 'back_panel', (w - 0.052, 0.012, straight - 0.024), (0.0, 0.0, 0.024 + (straight - 0.024) * 0.5), back, bevel=0.002)
    add_bevel_box(col, 'easel', (0.38, 0.018, 1.15), (0.0, 0.020, 0.58), back, bevel=0.003)


def build_woodRelief():
    col = bpy.context.scene.collection
    w, d, h = 0.96, 0.052, 0.96
    oak = make_mat('tint_oak_relief', '#b98b60', rough=0.42)
    light_oak = make_mat('relief_light', '#d9c0a1', rough=0.46)
    dark_oak = make_mat('relief_dark', '#8b603d', rough=0.44)
    back_m = make_mat('relief_back', '#ebe0cf', rough=0.72)
    add_bevel_box(col, 'back', (w - 0.032, 0.018, h - 0.032), (0.0, 0.010, h * 0.5), back_m, bevel=0.002)
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'vf_{s}', (0.022, d, h), (s * (w * 0.5 - 0.011), 0.0, h * 0.5), oak, bevel=0.003)
        add_bevel_box(col, f'hf_{s}', (w - 0.044, d, 0.022), (0.0, 0.0, h * 0.5 + s * (h * 0.5 - 0.011)), oak, bevel=0.003)
    blocks = [
        (-0.22, 0.16, 0.34, 0.46, oak),
        (0.18, 0.22, 0.38, 0.34, light_oak),
        (-0.18, -0.24, 0.42, 0.28, dark_oak),
        (0.20, -0.18, 0.34, 0.42, oak),
    ]
    for idx, (bx, bz, bw, bh, bm_mat) in enumerate(blocks):
        add_bevel_box(col, f'blk_{idx}', (bw, 0.018, bh), (bx, -0.006, h * 0.5 + bz), bm_mat, bevel=0.003)
    add_cylinder(col, 'disc', 0.16, 0.16, 0.016, (0.02, -0.014, h * 0.5 + 0.02), light_oak, segs=40, bevel_caps=0.003, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    for i in range(5):
        add_bevel_box(col, f'rib_{i}', (0.020, 0.016, 0.42), (-0.34 + i * 0.045, -0.016, h * 0.5 + 0.16), dark_oak, bevel=0.002)


def build_phPendant():
    col = bpy.context.scene.collection
    shade = make_mat('tint_painted_pendant', '#f3ece0', rough=0.22, metal=0.22, coat=0.45)
    brass = make_mat('pendant_brass', '#b8945d', rough=0.24, metal=0.84)
    cord = make_mat('pendant_cord', '#3c3a37', rough=0.65)
    bulb = make_mat('pendant_bulb', '#fff2d6', rough=0.15, emission=3.2)
    tiers = [
        (0.250, 0.090, 0.080, 0.175),
        (0.175, 0.055, 0.030, 0.105),
        (0.110, 0.035, 0.000, 0.055),
    ]
    for idx, (r_out, r_in, z0, z1) in enumerate(tiers):
        prof = [
            (r_out, z0),
            (r_out * 0.86, (z0 + z1) * 0.55),
            (r_in, z1),
            (r_in, z1 - 0.006),
            (r_out * 0.84, (z0 + z1) * 0.52),
            (r_out - 0.005, z0),
        ]
        add_lathe(col, f'tier_{idx}', prof, shade, segs=56)
    add_cylinder(col, 'bulb', 0.046, 0.046, 0.075, (0.0, 0.0, 0.055), bulb, segs=24, bevel_caps=0.015)
    add_cylinder(col, 'socket', 0.026, 0.022, 0.055, (0.0, 0.0, 0.195), brass, segs=24)
    add_cylinder(col, 'cord', 0.004, 0.004, 0.21, (0.0, 0.0, 0.31), cord, segs=12)
    add_cylinder(col, 'canopy', 0.060, 0.050, 0.028, (0.0, 0.0, 0.406), shade, segs=32, bevel_caps=0.004)


def build_mushroomLamp():
    col = bpy.context.scene.collection
    glass = make_mat('tint_china_mushroom', '#e8cfa8', rough=0.18, coat=0.65, emission=0.35)
    brass = make_mat('mushroom_finial', '#b8945d', rough=0.22, metal=0.86)
    bulb = make_mat('mushroom_bulb', '#fff4da', rough=0.15, emission=2.8)
    stem_prof = [
        (0.088, 0.0), (0.092, 0.016), (0.054, 0.110), (0.042, 0.250), (0.056, 0.290),
    ]
    add_lathe(col, 'stem', stem_prof, glass, segs=48)
    dome_prof = []
    for i in range(19):
        a = (i / 18.0) * (math.pi * 0.52)
        dome_prof.append((max(0.002, 0.16 * math.cos(a)), 0.26 + 0.175 * math.sin(a)))
    add_lathe(col, 'dome', dome_prof, glass, segs=56)
    add_cylinder(col, 'bulb', 0.040, 0.040, 0.06, (0.0, 0.0, 0.27), bulb, segs=20, bevel_caps=0.012)
    add_cylinder(col, 'finial', 0.014, 0.014, 0.012, (0.0, 0.0, 0.436), brass, segs=20, bevel_caps=0.003)


def build_arcFloorLamp():
    col = bpy.context.scene.collection
    stone = make_mat('tint_china_arcbase', '#d8cdb8', rough=0.44, coat=0.12)
    brass = make_mat('arc_brass', '#b8955e', rough=0.22, metal=0.86)
    bulb = make_mat('arc_bulb', '#fff4da', rough=0.15, emission=3.2)
    add_cylinder(col, 'base', 0.17, 0.16, 0.26, (-0.34, 0.0, 0.13), stone, segs=44, bevel_caps=0.008)
    pts = [
        (-0.34, 0.0, 0.25), (-0.34, 0.0, 0.90), (-0.32, 0.0, 1.38),
        (-0.20, 0.0, 1.74), (0.06, 0.0, 1.91), (0.33, 0.0, 1.72),
    ]
    add_tube(col, 'arc', pts, 0.013, 0.010, brass, segs=16)
    shade_prof = []
    for i in range(15):
        a = (i / 14.0) * (math.pi * 0.5)
        shade_prof.append((max(0.003, 0.18 * math.cos(a)), 1.54 + 0.17 * math.sin(a)))
    shade = add_lathe(col, 'shade', shade_prof, brass, segs=48)
    shade.location.x = 0.33
    add_cylinder(col, 'bulb', 0.052, 0.052, 0.08, (0.33, 0.0, 1.55), bulb, segs=22, bevel_caps=0.018)


def build_wallSconce():
    col = bpy.context.scene.collection
    brass = make_mat('tint_painted_sconce', '#c49e63', rough=0.24, metal=0.85)
    opal = make_mat('sconce_opal', '#fff9ee', rough=0.18, emission=2.2)
    # Backplate at +Y, globe toward -Y
    add_cylinder(col, 'plate', 0.058, 0.058, 0.014, (0.0, 0.065, 0.19), brass, segs=36, bevel_caps=0.003, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_bevel_box(col, 'arm', (0.018, 0.08, 0.018), (0.0, 0.025, 0.19), brass, bevel=0.003)
    add_cylinder(col, 'rod', 0.008, 0.008, 0.38, (0.0, -0.008, 0.19), brass, segs=20, bevel_caps=0.002)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=0.072)
    mesh = bpy.data.meshes.new('globe')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(opal)
    obj = bpy.data.objects.new('globe', mesh)
    obj.location = (0.0, -0.015, 0.22)
    link_obj(obj, col)
    shade_smooth(obj)


def build_boucleChair():
    col = bpy.context.scene.collection
    boucle = make_mat('tint_cloth_boucle', '#efeae1', rough=0.92, sheen=0.45)
    oak = make_mat('boucle_leg_oak', '#8e6946', rough=0.44)
    for sx in (-0.26, 0.26):
        for sy in (-0.24, 0.24):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.016, 0.022, 0.20, (sx, sy, 0.10), oak, segs=18)
    base = add_cylinder(col, 'seat_base', 0.33, 0.35, 0.18, (0.0, -0.02, 0.28), boucle, segs=44, bevel_caps=0.02)
    base.scale = (1.06, 1.02, 1.0)
    add_sculpted_cushion(col, 'seat_top', (0.64, 0.60, 0.14), (0.0, -0.03, 0.38), boucle, mode='seat')
    # Curved barrel backrest wrapping +Y back around to -Y front arms
    pts = [
        (-0.32, -0.16, 0.48), (-0.35, 0.12, 0.56), (0.0, 0.30, 0.63),
        (0.35, 0.12, 0.56), (0.32, -0.16, 0.48),
    ]
    add_tube(col, 'barrel_back', pts, 0.115, 0.115, boucle, segs=22)
    add_bevel_box(col, 'back_fill', (0.54, 0.14, 0.28), (0.0, 0.25, 0.40), boucle, bevel=0.035, segments=3)


def build_rattanBench():
    col = bpy.context.scene.collection
    w, d, h = 1.18, 0.40, 0.45
    oak = make_mat('tint_oak_bench', '#c89d70', rough=0.42)
    cane = make_mat('bench_cane', '#dfc49b', rough=0.72, sheen=0.2)
    bolster_m = make_mat('bench_bolster', '#ebe4d8', rough=0.86, sheen=0.35)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.015, 0.022, 0.38, (sx * (w * 0.5 - 0.08), sy * (d * 0.5 - 0.06), 0.19), oak, segs=18, rot_xyz=(0.0, sx * 0.05, 0.0))
    add_bevel_box(col, 'frame', (w, d, 0.045), (0.0, 0.0, 0.39), oak, bevel=0.008, segments=2)
    add_bevel_box(col, 'cane', (w - 0.09, d - 0.08, 0.012), (0.0, 0.0, 0.415), cane, bevel=0.003)
    add_bevel_box(col, 'stretcher', (w - 0.18, 0.028, 0.024), (0.0, 0.0, 0.14), oak, bevel=0.003)
    add_cylinder(col, 'bolster', 0.054, 0.054, 0.34, (w * 0.30, 0.0, 0.455), bolster_m, segs=28, bevel_caps=0.014, rot_xyz=(math.pi * 0.5, 0.0, 0.0))


def build_travertineTable():
    col = bpy.context.scene.collection
    stone = make_mat('tint_china_travertine', '#dfd5c5', rough=0.46, coat=0.08)
    flute = make_mat('travertine_flute', '#cfc3b0', rough=0.52)
    add_cylinder(col, 'top', 0.24, 0.24, 0.036, (0.0, 0.0, 0.502), stone, segs=56, bevel_caps=0.006)
    add_cylinder(col, 'core', 0.165, 0.145, 0.484, (0.0, 0.0, 0.242), stone, segs=44)
    for i in range(12):
        a = (i / 12.0) * math.pi * 2.0
        add_cylinder(col, f'fl_{i}', 0.020, 0.018, 0.472, (0.148 * math.cos(a), 0.148 * math.sin(a), 0.24), flute, segs=16, bevel_caps=0.004)


def build_islandStool():
    col = bpy.context.scene.collection
    oak = make_mat('tint_oak_stool', '#c49a6c', rough=0.40, coat=0.08)
    steel = make_mat('stool_steel', '#282b30', rough=0.34, metal=0.78)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.009, 0.011, 0.65, (sx * 0.16, sy * 0.16, 0.325), steel, segs=16, rot_xyz=(-sy * 0.05, sx * 0.05, 0.0))
    # Circular footrest ring via 20 tube segments
    ring_pts = [(0.165 * math.cos(2.0 * math.pi * i / 20.0), 0.165 * math.sin(2.0 * math.pi * i / 20.0), 0.22) for i in range(21)]
    add_tube(col, 'footrest', ring_pts, 0.008, 0.008, steel, segs=10)
    add_bevel_box(col, 'seat', (0.39, 0.36, 0.038), (0.0, -0.01, 0.66), oak, bevel=0.010, segments=3)
    add_bevel_box(col, 'back_lip', (0.37, 0.034, 0.095), (0.0, 0.155, 0.715), oak, bevel=0.008, segments=2)


def build_knitPouf():
    col = bpy.context.scene.collection
    cloth = make_mat('tint_cloth_pouf', '#dcd4c6', rough=0.94, sheen=0.42)
    piping = make_mat('pouf_piping', '#c6bcb0', rough=0.90, sheen=0.35)
    plinth = make_mat('pouf_plinth', '#7f6246', rough=0.48)
    add_cylinder(col, 'plinth', 0.21, 0.21, 0.024, (0.0, 0.0, 0.012), plinth, segs=36)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=28, radius=0.26)
    bmesh.ops.scale(bm, vec=(1.0, 1.0, 0.71), verts=bm.verts)
    mesh = bpy.data.meshes.new('pouf_body')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(cloth)
    obj = bpy.data.objects.new('pouf_body', mesh)
    obj.location = (0.0, 0.0, 0.195)
    link_obj(obj, col)
    shade_smooth(obj)
    add_uv_box(obj)
    ring_pts = [(0.215 * math.cos(2.0 * math.pi * i / 28.0), 0.215 * math.sin(2.0 * math.pi * i / 28.0), 0.31) for i in range(29)]
    add_tube(col, 'seam', ring_pts, 0.008, 0.008, piping, segs=10)


def build_rattanCabinet():
    col = bpy.context.scene.collection
    w, d, h = 1.38, 0.42, 0.78
    oak = make_mat('tint_oak_rattan_cab', '#c59a6d', rough=0.42, coat=0.08)
    cane = make_mat('cab_cane', '#dfc59e', rough=0.72, sheen=0.2)
    brass = make_mat('cab_knob', '#b8945d', rough=0.24, metal=0.85)
    for sx in (-w * 0.44, w * 0.44):
        for sy in (-d * 0.36, d * 0.36):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.014, 0.020, 0.18, (sx, sy, 0.09), oak, segs=18)
    add_bevel_box(col, 'carcass', (w, d - 0.02, h - 0.18), (0.0, 0.01, 0.48), oak, bevel=0.006, segments=2)
    dw = (w - 0.06) / 3.0
    for i in (-1, 0, 1):
        cx = i * (dw + 0.01)
        add_bevel_box(col, f'door_{i}', (dw, 0.018, h - 0.23), (cx, -d * 0.5 + 0.009, 0.48), oak, bevel=0.004)
        add_bevel_box(col, f'cane_{i}', (dw - 0.07, 0.006, h - 0.31), (cx, -d * 0.5 - 0.002, 0.48), cane, bevel=0.002)
        kx = cx + (dw * 0.36 if i <= 0 else -dw * 0.36)
        add_cylinder(col, f'knob_{i}', 0.011, 0.011, 0.016, (kx, -d * 0.5 - 0.010, 0.50), brass, segs=18, bevel_caps=0.003, rot_xyz=(math.pi * 0.5, 0.0, 0.0))


def build_magazineRack():
    col = bpy.context.scene.collection
    walnut = make_mat('tint_walnut_magrack', '#8f6847', rough=0.42)
    sling = make_mat('magrack_canvas', '#efe7d8', rough=0.86, sheen=0.3)
    books = [
        (-0.08, 0.02, make_mat('mag_book_0', '#b96546', rough=0.55)),
        (0.03, -0.01, make_mat('mag_book_1', '#4b6b68', rough=0.55)),
        (0.10, 0.01, make_mat('mag_book_2', '#d5b27c', rough=0.55)),
    ]
    for sx in (-0.19, 0.19):
        for s in (-1.0, 1.0):
            add_bevel_box(col, f'leg_{sx}_{s}', (0.022, 0.028, 0.50), (sx, 0.0, 0.24), walnut, bevel=0.003, rot_xyz=(s * 0.32, 0.0, 0.0))
    for sy in (-0.11, 0.11):
        add_bevel_box(col, f'rail_{sy}', (0.42, 0.022, 0.022), (0.0, sy, 0.44), walnut, bevel=0.003)
    add_bevel_box(col, 'bot_rail', (0.38, 0.022, 0.020), (0.0, 0.0, 0.15), walnut, bevel=0.003)
    add_bevel_box(col, 'sling', (0.36, 0.16, 0.22), (0.0, 0.0, 0.25), sling, bevel=0.012, segments=2)
    for idx, (bx, by, bm_mat) in enumerate(books):
        add_bevel_box(col, f'book_{idx}', (0.15, 0.022, 0.21), (bx, by, 0.31), bm_mat, bevel=0.002, rot_xyz=(0.14, 0.0, 0.0))


def build_turntableStand():
    col = bpy.context.scene.collection
    w, d, h = 0.64, 0.42, 0.74
    walnut = make_mat('tint_walnut_turntable', '#9b704b', rough=0.42, coat=0.10)
    cavity = make_mat('tt_cavity', '#3b2b1f', rough=0.65)
    plinth = make_mat('tt_plinth', '#26292e', rough=0.32, metal=0.35)
    vinyl = make_mat('tt_vinyl', '#15171b', rough=0.18, coat=0.65)
    brass = make_mat('tt_arm', '#c5a46d', rough=0.22, metal=0.86)
    cover = make_mat('tt_cover', '#dfe8ec', rough=0.05, transmission=0.88, ior=1.49)
    sleeves = ['#c86d4c', '#e6dbc8', '#42606b', '#d1a359', '#2b2d34', '#8b5d46']
    for sx in (-0.26, 0.26):
        for sy in (-0.15, 0.15):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.012, 0.018, 0.18, (sx, sy, 0.09), walnut, segs=18)
    add_bevel_box(col, 'cab', (w, d, 0.46), (0.0, 0.0, 0.41), walnut, bevel=0.006, segments=2)
    add_bevel_box(col, 'niche', (w - 0.048, d - 0.03, 0.40), (0.0, -0.015, 0.39), cavity, bevel=0.002)
    for idx, dx in enumerate((-0.12, 0.04, 0.18)):
        add_bevel_box(col, f'div_{idx}', (0.016, d - 0.04, 0.39), (dx, -0.015, 0.39), walnut, bevel=0.002)
    for i, hx in enumerate(sleeves):
        sm = make_mat(f'tt_lp_{i}', hx, rough=0.52)
        add_bevel_box(col, f'lp_{i}', (0.010, 0.31, 0.31), (-0.24 + i * 0.018, -0.02, 0.36), sm, bevel=0.001)
    add_bevel_box(col, 'deck', (0.45, 0.35, 0.045), (0.0, 0.0, 0.665), plinth, bevel=0.004)
    add_cylinder(col, 'platter', 0.145, 0.145, 0.012, (-0.03, 0.0, 0.694), vinyl, segs=44)
    label_m = make_mat('tt_label', '#c96f4b', rough=0.45)
    add_cylinder(col, 'label', 0.048, 0.048, 0.014, (-0.03, 0.0, 0.696), label_m, segs=28)
    add_bevel_box(col, 'tonearm', (0.012, 0.22, 0.012), (0.14, 0.02, 0.705), brass, bevel=0.002)
    add_bevel_box(col, 'dustcover', (0.456, 0.356, 0.060), (0.0, 0.0, 0.710), cover, bevel=0.004)


def add_torus(col, name: str, major_r: float, minor_r: float, center_xyz, mat, major_segs: int = 40, minor_segs: int = 16, rot_xyz=(0.0, 0.0, 0.0), scale_xyz=(1.0, 1.0, 1.0)):
    bm = bmesh.new()
    rings = []
    for i in range(major_segs):
        a = 2.0 * math.pi * i / major_segs
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(minor_segs):
            b = 2.0 * math.pi * j / minor_segs
            r = major_r + minor_r * math.cos(b)
            z = minor_r * math.sin(b)
            ring.append(bm.verts.new((r * ca * scale_xyz[0], r * sa * scale_xyz[1], z * scale_xyz[2])))
        rings.append(ring)
    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = center_xyz
    obj.rotation_euler = rot_xyz
    link_obj(obj, col)
    shade_smooth(obj)
    return obj


def build_rubberTree():
    col = bpy.context.scene.collection
    pot = make_mat('tint_china_rubber_pot', '#f5f3ee', rough=0.12, coat=0.88, coat_rough=0.06)
    saucer = make_mat('tint_china_rubber_saucer', '#ebe8e1', rough=0.15, coat=0.82, coat_rough=0.08)
    wood = make_mat('rubber_trunk', '#523c2c', rough=0.62)
    petiole_m = make_mat('rubber_petiole', '#6c493a', rough=0.45)
    sheath_m = make_mat('rubber_sheath', '#a84439', rough=0.28, coat=0.35)
    leaves = [
        make_mat('rubber_leaf_0', '#183b23', rough=0.20, coat=0.52, coat_rough=0.14),
        make_mat('rubber_leaf_1', '#224b2f', rough=0.22, coat=0.48, coat_rough=0.15),
        make_mat('rubber_leaf_2', '#14311d', rough=0.19, coat=0.55, coat_rough=0.13),
        make_mat('rubber_leaf_3', '#2b5737', rough=0.23, coat=0.44, coat_rough=0.16),
    ]
    add_lathe(
        col,
        'saucer',
        [(0.001, 0.0), (0.176, 0.0), (0.192, 0.014), (0.192, 0.026), (0.178, 0.026), (0.168, 0.010)],
        saucer,
        segs=52,
    )
    add_lathe(
        col,
        'pot',
        [(0.001, 0.010), (0.152, 0.010), (0.162, 0.060), (0.186, 0.280), (0.190, 0.372), (0.196, 0.385), (0.194, 0.396), (0.176, 0.396), (0.172, 0.340)],
        pot,
        segs=56,
    )
    add_soil_and_pebbles(col, 0.345, 0.172)
    stems = [
        [(0.0, 0.0, 0.34), (-0.02, 0.015, 0.68), (0.025, -0.01, 1.04), (0.01, 0.0, 1.36)],
        [(0.01, 0.0, 0.44), (0.055, 0.04, 0.68), (0.10, 0.065, 0.88), (0.13, 0.08, 1.02)],
        [(-0.01, 0.0, 0.52), (-0.06, -0.03, 0.76), (-0.10, -0.055, 0.96), (-0.12, -0.07, 1.10)],
    ]
    for si, pts in enumerate(stems):
        add_tube(col, f'stem_{si}', pts, 0.020 if si == 0 else 0.014, 0.008, wood, segs=12)
        tx, ty, tz = pts[-1]
        add_cylinder(col, f'sheath_{si}', 0.010, 0.0015, 0.085, (tx, ty, tz + 0.042), sheath_m, segs=14)
    for i in range(18):
        si = i % 3
        pts = [Vector(p) for p in stems[si]]
        u = 0.24 + 0.72 * ((i // 3) / 5.0)
        seg_f = min(len(pts) - 1.001, u * (len(pts) - 1))
        k0 = int(seg_f)
        frac = seg_f - k0
        node = pts[k0].lerp(pts[k0 + 1], frac)
        ang = i * 2.39996 + si * 0.7
        pet_dir = Vector((math.cos(ang), math.sin(ang), 0.34)).normalized()
        pet_end = node + pet_dir * 0.055
        add_tube(col, f'pet_{i}', [node, pet_end], 0.005, 0.0035, petiole_m, segs=8)
        add_leaf_blade(
            col,
            f'rubber_leaf_{i}',
            pet_end,
            ang,
            0.21 - 0.035 * u,
            0.092 - 0.012 * u,
            0.10 + 0.32 * u,
            i,
            leaves[i % 4],
            rows=16,
            cols=8,
        )


def build_hangingPlanter():
    col = bpy.context.scene.collection
    bowl = make_mat('tint_china_hang_pot', '#ece6dc', rough=0.26, coat=0.45)
    brass = make_mat('hang_brass', '#b8945d', rough=0.24, metal=0.86)
    cord = make_mat('hang_cord', '#c9bba3', rough=0.82, sheen=0.3)
    vine_m = make_mat('hang_vine', '#43693a', rough=0.48)
    leaves = [
        make_mat('hang_leaf_0', '#2d5a34', rough=0.34, coat=0.18),
        make_mat('hang_leaf_1', '#457642', rough=0.36, coat=0.15),
    ]
    add_torus(col, 'hook', 0.024, 0.0045, (0.0, 0.0, 0.655), brass, major_segs=28, minor_segs=12, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_lathe(
        col,
        'bowl',
        [(0.001, 0.20), (0.082, 0.205), (0.132, 0.26), (0.145, 0.335), (0.136, 0.345), (0.126, 0.31)],
        bowl,
        segs=48,
    )
    add_soil_and_pebbles(col, 0.315, 0.126)
    for c in range(3):
        a = c * 2.0 * math.pi / 3.0
        add_tube(
            col,
            f'cord_{c}',
            [(0.136 * math.cos(a), 0.136 * math.sin(a), 0.34), (0.012 * math.cos(a), 0.012 * math.sin(a), 0.635)],
            0.0035,
            0.003,
            cord,
            segs=8,
        )
    for i in range(10):
        a = i * 0.628 + 0.2
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (0.126 * ca, 0.126 * sa, 0.33),
            (0.168 * ca, 0.168 * sa, 0.22 - (i % 3) * 0.03),
            ((0.145 + (i % 2) * 0.025) * ca, (0.145 + (i % 2) * 0.025) * sa, 0.03 + (i % 4) * 0.035),
        ]
        add_tube(col, f'vine_{i}', pts, 0.0035, 0.002, vine_m, segs=8)
        vpts = [Vector(p) for p in pts]
        for j in range(4):
            u = (j + 0.4) / 4.2
            pt = vpts[0].lerp(vpts[1], u * 2.0) if u < 0.5 else vpts[1].lerp(vpts[2], (u - 0.5) * 2.0)
            add_leaf_blade(col, f'ivy_{i}_{j}', pt, a + (0.45 if j % 2 else -0.45), 0.068, 0.032, -0.35, i + j, leaves[(i + j) % 2], rows=10, cols=6)


def build_ceramicVaseSet():
    col = bpy.context.scene.collection
    donut_m = make_mat('tint_china_vaseset', '#ebe4d8', rough=0.26, coat=0.35)
    tray_m = make_mat('vaseset_tray', '#d7cbb9', rough=0.46)
    tall_m = make_mat('vaseset_tall', '#dfd5c5', rough=0.30, coat=0.25)
    terra_m = make_mat('vaseset_terra', '#ba7557', rough=0.44)
    stem_m = make_mat('vaseset_stem', '#9a7e5c', rough=0.62)
    plume_m = make_mat('vaseset_plume', '#e7decb', rough=0.88, sheen=0.4)
    tray = add_cylinder(col, 'tray', 0.12, 0.115, 0.018, (0.0, 0.0, 0.009), tray_m, segs=48, bevel_caps=0.004)
    tray.scale = (1.55, 0.96, 1.0)
    add_torus(col, 'donut', 0.058, 0.028, (-0.075, -0.01, 0.095), donut_m, major_segs=40, minor_segs=18, rot_xyz=(math.pi * 0.5, 0.0, 0.0), scale_xyz=(0.95, 1.18, 0.72))
    add_cylinder(col, 'donut_neck', 0.022, 0.018, 0.042, (-0.075, -0.01, 0.175), donut_m, segs=24)
    tall = add_lathe(
        col,
        'tall_vase',
        [(0.001, 0.018), (0.042, 0.018), (0.054, 0.09), (0.048, 0.19), (0.026, 0.235), (0.028, 0.255), (0.021, 0.255)],
        tall_m,
        segs=44,
    )
    tall.location = (0.065, 0.02, 0.0)
    for s in range(3):
        tip = (0.065 + (s - 1) * 0.035, 0.02 - (s - 1) * 0.02, 0.33 - s * 0.012)
        add_tube(col, f'stem_{s}', [(0.065, 0.02, 0.22), tip], 0.0024, 0.0016, stem_m, segs=8)
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.016)
        bmesh.ops.scale(bm, vec=(0.65, 0.65, 1.7), verts=bm.verts)
        mesh = bpy.data.meshes.new(f'plume_{s}')
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(plume_m)
        po = bpy.data.objects.new(f'plume_{s}', mesh)
        po.location = tip
        link_obj(po, col)
        shade_smooth(po)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=20, radius=0.044)
    bmesh.ops.scale(bm, vec=(1.0, 1.0, 0.92), verts=bm.verts)
    mesh = bpy.data.meshes.new('bud_sphere')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(terra_m)
    bo = bpy.data.objects.new('bud_sphere', mesh)
    bo.location = (0.03, -0.045, 0.058)
    link_obj(bo, col)
    shade_smooth(bo)
    add_cylinder(col, 'bud_neck', 0.016, 0.013, 0.024, (0.03, -0.045, 0.10), terra_m, segs=20)


def build_chaiseSofa():
    col = bpy.context.scene.collection
    w, d = 1.68, 0.82
    cloth = make_mat('tint_cloth_chaise', '#eae3d7', rough=0.88, sheen=0.45)
    sub_cloth = make_mat('chaise_bolster', '#ddd4c4', rough=0.86, sheen=0.42)
    oak = make_mat('chaise_oak', '#8c6745', rough=0.44)
    for sx in (-0.66, 0.66):
        for sy in (-0.28, 0.28):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.026, 0.032, 0.10, (sx, sy, 0.05), oak, segs=20)
    add_bevel_box(col, 'plinth', (w - 0.04, d - 0.04, 0.10), (0.0, 0.0, 0.15), sub_cloth, bevel=0.018, segments=3)
    add_sculpted_cushion(col, 'mattress', (w, d - 0.02, 0.21), (0.0, -0.01, 0.305), cloth, crown=0.022, piping_mat=sub_cloth)
    add_sculpted_cushion(col, 'backrest', (w * 0.64, 0.20, 0.34), (-0.26, d * 0.5 - 0.11, 0.54), cloth, crown=0.018, piping_mat=sub_cloth)
    bolster = add_cylinder(col, 'bolster', 0.085, 0.085, d * 0.68, (-w * 0.5 + 0.14, -0.02, 0.46), sub_cloth, segs=28, bevel_caps=0.02)
    bolster.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    add_sculpted_cushion(col, 'pillow', (0.38, 0.24, 0.14), (0.32, 0.14, 0.46), sub_cloth, crown=0.016)


def build_wishboneChair():
    col = bpy.context.scene.collection
    oak = make_mat('tint_oak_wishbone', '#c79c6d', rough=0.40, coat=0.12)
    cord = make_mat('wishbone_cord', '#e3cfa9', rough=0.76, sheen=0.28)
    for sx in (-0.21, 0.21):
        fl = add_cylinder(col, f'fleg_{sx}', 0.012, 0.017, 0.43, (sx, -0.18, 0.215), oak, segs=18)
        fl.rotation_euler = (0.0, sx * 0.07, 0.0)
        rl = add_cylinder(col, f'rleg_{sx}', 0.013, 0.018, 0.72, (sx, 0.18, 0.36), oak, segs=18)
        rl.rotation_euler = (0.05, 0.0, 0.0)
    for sx in (-0.20, 0.20):
        add_bevel_box(col, f'srail_{sx}', (0.020, 0.36, 0.020), (sx, 0.0, 0.18), oak, bevel=0.004)
    for sy in (-0.17, 0.17):
        add_bevel_box(col, f'frail_{sy}', (0.41, 0.020, 0.020), (0.0, sy, 0.22), oak, bevel=0.004)
    add_sculpted_cushion(col, 'seat', (0.45, 0.41, 0.038), (0.0, -0.01, 0.435), cord, crown=0.008)
    rail_pts = [
        (-0.24, -0.08, 0.65),
        (-0.25, 0.08, 0.71),
        (0.0, 0.22, 0.745),
        (0.25, 0.08, 0.71),
        (0.24, -0.08, 0.65),
    ]
    add_tube(col, 'top_rail', rail_pts, 0.018, 0.018, oak, segs=14)
    add_tube(col, 'y_stem', [(0.0, 0.19, 0.44), (0.0, 0.205, 0.60)], 0.014, 0.012, oak, segs=10)
    add_tube(col, 'y_left', [(0.0, 0.205, 0.59), (-0.085, 0.21, 0.735)], 0.011, 0.010, oak, segs=10)
    add_tube(col, 'y_right', [(0.0, 0.205, 0.59), (0.085, 0.21, 0.735)], 0.011, 0.010, oak, segs=10)


def build_velvetBench():
    col = bpy.context.scene.collection
    w, d = 1.05, 0.42
    velvet = make_mat('tint_cloth_velvetbench', '#c9b8a6', rough=0.80, sheen=0.65)
    brass = make_mat('velvetbench_brass', '#b8945c', rough=0.25, metal=0.85)
    add_bevel_box(col, 'plinth', (w - 0.14, d - 0.10, 0.07), (0.0, 0.0, 0.035), brass, bevel=0.012, segments=2)
    add_bevel_box(col, 'core', (w - d, d, 0.34), (0.0, 0.0, 0.24), velvet, bevel=0.03, segments=3)
    for sx in (-1.0, 1.0):
        add_cylinder(col, f'end_{sx}', d * 0.5, d * 0.5, 0.34, (sx * (w * 0.5 - d * 0.5), 0.0, 0.24), velvet, segs=36, bevel_caps=0.025)
    for i in range(6):
        cx = -0.35 + i * 0.14
        add_sculpted_cushion(col, f'tuft_{i}', (0.128, d - 0.04, 0.05), (cx, 0.0, 0.415), velvet, crown=0.012)


def build_roundDining():
    col = bpy.context.scene.collection
    ceramic = make_mat('tint_china_rounddining', '#efebe4', rough=0.24, coat=0.35, coat_rough=0.14)
    add_cylinder(col, 'base', 0.295, 0.28, 0.024, (0.0, 0.0, 0.012), ceramic, segs=56, bevel_caps=0.005)
    add_lathe(
        col,
        'pedestal',
        [(0.19, 0.024), (0.155, 0.18), (0.115, 0.48), (0.145, 0.69), (0.24, 0.708)],
        ceramic,
        segs=56,
    )
    add_cylinder(col, 'top', 0.512, 0.525, 0.032, (0.0, 0.0, 0.724), ceramic, segs=64, bevel_caps=0.008)


def build_glassCoffeeTable():
    col = bpy.context.scene.collection
    w, d, h = 1.00, 0.56, 0.38
    glass = make_mat('tint_painted_glasstable', '#dce6ea', rough=0.04, transmission=0.90, ior=1.51)
    chrome = make_mat('glasstable_chrome', '#d6dde3', rough=0.14, metal=0.92)
    walnut = make_mat('glasstable_shelf', '#8b6443', rough=0.42, coat=0.12)
    book_m = make_mat('glasstable_book', '#e9e1d2', rough=0.58)
    for sy in (-d * 0.45, d * 0.45):
        pts = [
            (-w * 0.47, sy, 0.016),
            (-w * 0.47, sy, h - 0.02),
            (w * 0.47, sy, h - 0.02),
            (w * 0.47, sy, 0.016),
        ]
        add_tube(col, f'frame_{sy}', pts, 0.013, 0.013, chrome, segs=14)
    for sx in (-w * 0.46, w * 0.46):
        add_bevel_box(col, f'bot_bar_{sx}', (0.024, d * 0.90, 0.024), (sx, 0.0, 0.016), chrome, bevel=0.005)
        add_bevel_box(col, f'mid_bar_{sx}', (0.022, d * 0.90, 0.022), (sx, 0.0, 0.14), chrome, bevel=0.005)
    add_bevel_box(col, 'shelf', (w * 0.88, d * 0.86, 0.016), (0.0, 0.0, 0.148), walnut, bevel=0.004)
    add_bevel_box(col, 'artbook', (0.26, 0.20, 0.028), (-0.14, -0.02, 0.172), book_m, bevel=0.003)
    add_bevel_box(col, 'glass_top', (w, d, 0.014), (0.0, 0.0, h - 0.007), glass, bevel=0.003)


def build_consoleDesk():
    col = bpy.context.scene.collection
    w, d, h = 1.10, 0.34, 0.78
    oak = make_mat('tint_oak_console', '#b98b60', rough=0.42, coat=0.10)
    brass = make_mat('console_brass', '#c29c61', rough=0.24, metal=0.86)
    for sx in (-w * 0.45, w * 0.45):
        for sy in (-d * 0.38, d * 0.38):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.014, 0.020, h - 0.03, (sx, sy, (h - 0.03) * 0.5), oak, segs=18)
    add_bevel_box(col, 'lower_shelf', (w - 0.10, d - 0.07, 0.022), (0.0, 0.0, 0.18), oak, bevel=0.004)
    add_bevel_box(col, 'apron', (w, d, 0.13), (0.0, 0.0, h - 0.075), oak, bevel=0.008, segments=2)
    for sx in (-0.26, 0.26):
        add_bevel_box(col, f'drawer_{sx}', (0.48, 0.010, 0.096), (sx, -d * 0.5 - 0.003, h - 0.078), oak, bevel=0.003)
        knob = add_cylinder(col, f'knob_{sx}', 0.010, 0.010, 0.016, (sx, -d * 0.5 - 0.014, h - 0.078), brass, segs=18)
        knob.rotation_euler = (math.pi * 0.5, 0.0, 0.0)


def build_openBookshelf():
    col = bpy.context.scene.collection
    w, d, h = 0.92, 0.32, 1.54
    oak = make_mat('tint_oak_bookshelf', '#be9268', rough=0.42, coat=0.10)
    steel = make_mat('bookshelf_steel', '#2e3137', rough=0.36, metal=0.68)
    bowl_m = make_mat('bookshelf_bowl', '#ece5d9', rough=0.28, coat=0.30)
    for sx in (-w * 0.44, w * 0.44):
        for sy in (-d * 0.40, d * 0.40):
            add_bevel_box(col, f'post_{sx}_{sy}', (0.026, 0.026, h), (sx, sy, h * 0.5), steel, bevel=0.003)
    for idx, sz in enumerate((0.14, 0.58, 1.02, 1.46)):
        add_bevel_box(col, f'shelf_{idx}', (w, d, 0.030), (0.0, 0.0, sz), oak, bevel=0.005)
    colors = ['#c26b4a', '#4a6765', '#dfd5c3', '#8c6142', '#334454', '#c9a15e']
    for i in range(6):
        bm_mat = make_mat(f'bs_book_{i}', colors[i], rough=0.55)
        bh = 0.22 - (i % 2) * 0.025
        add_bevel_box(col, f'b2_{i}', (0.028, 0.20, bh), (-0.30 + i * 0.036, 0.0, 0.595 + bh * 0.5), bm_mat, bevel=0.002)
    for i in range(5):
        bm_mat = make_mat(f'bs_book_{i+6}', colors[(i + 2) % 6], rough=0.55)
        add_bevel_box(col, f'b3_{i}', (0.030, 0.19, 0.21), (0.12 + i * 0.038, -0.01, 1.14), bm_mat, bevel=0.002)
    add_cylinder(col, 'bowl', 0.055, 0.085, 0.07, (-0.18, 0.0, 1.51), bowl_m, segs=32, bevel_caps=0.005)


def build_trolleyCart():
    col = bpy.context.scene.collection
    w, d = 0.58, 0.40
    tray_m = make_mat('tint_painted_trolley', '#e7e2d8', rough=0.32, coat=0.20)
    chrome = make_mat('trolley_chrome', '#d6dde3', rough=0.14, metal=0.90)
    wheel_m = make_mat('trolley_wheel', '#282b30', rough=0.52)
    bottle_m = make_mat('trolley_bottle', '#355245', rough=0.14, coat=0.65)
    cup_m = make_mat('trolley_cup', '#f5f1e9', rough=0.22, coat=0.45)
    for sx in (-w * 0.42, w * 0.42):
        for sy in (-d * 0.40, d * 0.40):
            wh = add_cylinder(col, f'wh_{sx}_{sy}', 0.032, 0.032, 0.016, (sx, sy, 0.032), wheel_m, segs=24)
            wh.rotation_euler = (0.0, math.pi * 0.5, 0.0)
            add_cylinder(col, f'post_{sx}_{sy}', 0.010, 0.010, 0.62, (sx, sy, 0.36), chrome, segs=16)
    for idx, sz in enumerate((0.20, 0.58)):
        add_bevel_box(col, f'tray_{idx}', (w - 0.04, d - 0.03, 0.024), (0.0, 0.0, sz), tray_m, bevel=0.006)
        add_torus(col, f'rail_{idx}', 0.22, 0.006, (0.0, 0.0, sz + 0.055), chrome, major_segs=36, minor_segs=10, scale_xyz=(1.22, 0.82, 1.0))
    hbar = add_cylinder(col, 'handle', 0.010, 0.010, d - 0.04, (-w * 0.46, 0.0, 0.70), chrome, segs=16)
    hbar.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    add_cylinder(col, 'bottle', 0.036, 0.034, 0.14, (-0.12, 0.04, 0.66), bottle_m, segs=24, bevel_caps=0.006)
    add_cylinder(col, 'bottle_neck', 0.014, 0.012, 0.06, (-0.12, 0.04, 0.75), bottle_m, segs=18)
    for cx in (0.06, 0.16):
        add_cylinder(col, f'cup_{cx}', 0.022, 0.028, 0.065, (cx, -0.03, 0.625), cup_m, segs=24, bevel_caps=0.004)


def build_linearPendant():
    col = bpy.context.scene.collection
    w = 1.10
    bar_m = make_mat('tint_oak_linearpendant', '#c79d66', rough=0.38, metal=0.25)
    canopy_m = make_mat('lp_canopy', '#2b2e34', rough=0.36, metal=0.55)
    wire_m = make_mat('lp_wire', '#3a3d44', rough=0.40, metal=0.65)
    led_m = make_mat('lp_led', '#fff7e5', rough=0.18, emission=3.8)
    add_bevel_box(col, 'canopy', (0.32, 0.068, 0.026), (0.0, 0.0, 0.346), canopy_m, bevel=0.004)
    for sx in (-0.36, 0.36):
        add_cylinder(col, f'wire_{sx}', 0.0025, 0.0025, 0.31, (sx, 0.0, 0.19), wire_m, segs=10)
    add_bevel_box(col, 'bar', (w, 0.056, 0.036), (0.0, 0.0, 0.032), bar_m, bevel=0.006)
    add_bevel_box(col, 'diffuser', (w - 0.03, 0.042, 0.014), (0.0, 0.0, 0.009), led_m, bevel=0.004)


def build_pleatedLamp():
    col = bpy.context.scene.collection
    shade_m = make_mat('tint_cloth_pleatedlamp', '#efe6d5', rough=0.74, sheen=0.32, emission=0.42)
    jar_m = make_mat('pleated_jar', '#dfd6c8', rough=0.20, coat=0.55)
    brass = make_mat('pleated_brass', '#b9955d', rough=0.24, metal=0.86)
    bulb = make_mat('pleated_bulb', '#fff5dc', rough=0.18, emission=3.2)
    add_lathe(
        col,
        'jar_base',
        [(0.001, 0.0), (0.068, 0.0), (0.105, 0.08), (0.112, 0.17), (0.062, 0.24), (0.036, 0.265)],
        jar_m,
        segs=48,
    )
    add_cylinder(col, 'neck', 0.026, 0.022, 0.035, (0.0, 0.0, 0.28), brass, segs=24)
    # Radially pleated conical shade
    bm = bmesh.new()
    n_pleats = 56
    r_bot, r_top, z0, z1 = 0.17, 0.078, 0.285, 0.47
    bot_ring, top_ring = [], []
    for i in range(n_pleats):
        a = 2.0 * math.pi * i / n_pleats
        amp = 1.048 if i % 2 else 0.952
        bot_ring.append(bm.verts.new((r_bot * amp * math.cos(a), r_bot * amp * math.sin(a), z0)))
        top_ring.append(bm.verts.new((r_top * amp * math.cos(a), r_top * amp * math.sin(a), z1)))
    for i in range(n_pleats):
        ni = (i + 1) % n_pleats
        bm.faces.new((bot_ring[i], bot_ring[ni], top_ring[ni], top_ring[i]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.003)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new('pleated_shade')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(shade_m)
    so = bpy.data.objects.new('pleated_shade', mesh)
    link_obj(so, col)
    shade_smooth(so)
    add_cylinder(col, 'bulb', 0.034, 0.034, 0.06, (0.0, 0.0, 0.34), bulb, segs=18)
    add_cylinder(col, 'finial', 0.012, 0.010, 0.016, (0.0, 0.0, 0.474), brass, segs=18, bevel_caps=0.004)


def build_wallClock():
    col = bpy.context.scene.collection
    r = 0.19
    brass = make_mat('tint_painted_wallclock', '#c29d63', rough=0.24, metal=0.84)
    dial = make_mat('clock_dial', '#f8f4ec', rough=0.52)
    hand_m = make_mat('clock_hand', '#2a2d33', rough=0.38, metal=0.4)
    case = add_cylinder(col, 'case', r, r, 0.032, (0.0, 0.0, r), brass, segs=56, bevel_caps=0.003)
    case.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    face = add_cylinder(col, 'face', r - 0.014, r - 0.014, 0.004, (0.0, -0.017, r), dial, segs=56)
    face.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    add_torus(col, 'bezel', r - 0.008, 0.008, (0.0, -0.018, r), brass, major_segs=56, minor_segs=14, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    for i in range(12):
        a = i * math.pi / 6.0
        add_bevel_box(
            col,
            f'tick_{i}',
            (0.006, 0.004, 0.022),
            (0.142 * math.sin(a), -0.020, r + 0.142 * math.cos(a)),
            brass,
            bevel=0.001,
            rot_xyz=(0.0, a, 0.0),
        )
    add_bevel_box(col, 'hour_hand', (0.009, 0.004, 0.088), (-0.034, -0.023, r + 0.022), hand_m, bevel=0.001, rot_xyz=(0.0, -0.95, 0.0))
    add_bevel_box(col, 'min_hand', (0.007, 0.004, 0.125), (0.042, -0.025, r + 0.038), hand_m, bevel=0.001, rot_xyz=(0.0, 0.82, 0.0))
    cap = add_cylinder(col, 'cap', 0.012, 0.012, 0.006, (0.0, -0.026, r), brass, segs=20)
    cap.rotation_euler = (math.pi * 0.5, 0.0, 0.0)


def build_layeredRug():
    col = bpy.context.scene.collection
    base_m = make_mat('tint_rug_layered', '#dfd7ca', rough=0.92, sheen=0.48)
    top_m = make_mat('layered_rug_top', '#efe9de', rough=0.90, sheen=0.45)
    for idx, (rx, ry, thick, z0, ox, oy, mat) in enumerate([
        (0.68, 0.47, 0.009, 0.0, 0.0, 0.0, base_m),
        (0.50, 0.34, 0.005, 0.009, 0.05, 0.02, top_m),
    ]):
        bm = bmesh.new()
        pts = []
        for i in range(56):
            a = 2.0 * math.pi * i / 56
            wob = 1.0 + 0.045 * math.sin(2.0 * a + 0.6) + 0.025 * math.cos(3.0 * a)
            pts.append(bm.verts.new((ox + rx * wob * math.cos(a), oy + ry * wob * math.sin(a), z0)))
        f = bm.faces.new(pts)
        res = bmesh.ops.extrude_face_region(bm, geom=[f])
        top_verts = [v for v in res['geom'] if isinstance(v, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=top_verts, vec=(0.0, 0.0, thick))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        mesh = bpy.data.meshes.new(f'rug_pad_{idx}')
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(f'rug_pad_{idx}', mesh)
        link_obj(obj, col)
        shade_smooth(obj)
        add_uv_box(obj)


def build_fireplaceConsole():
    col = bpy.context.scene.collection
    w, d, h = 1.20, 0.36, 0.88
    plaster = make_mat('tint_painted_fireplace', '#f2ede4', rough=0.52, coat=0.06)
    trim = make_mat('fireplace_trim', '#e6dfd3', rough=0.54)
    hearth = make_mat('fireplace_box', '#26282d', rough=0.72)
    bark = make_mat('fireplace_log', '#7b583b', rough=0.74)
    ember = make_mat('fireplace_ember', '#ff9d47', rough=0.35, emission=3.4)
    add_bevel_box(col, 'base', (w, d, 0.07), (0.0, 0.0, 0.035), plaster, bevel=0.006)
    add_bevel_box(col, 'mantel_top', (w, d, 0.07), (0.0, 0.0, h - 0.035), plaster, bevel=0.008)
    add_bevel_box(col, 'frieze', (w - 0.08, d - 0.04, 0.05), (0.0, 0.01, h - 0.095), plaster, bevel=0.005)
    for sx in (-w * 0.36, w * 0.36):
        add_bevel_box(col, f'pillar_{sx}', (0.24, d - 0.04, 0.74), (sx, 0.0, 0.44), plaster, bevel=0.006)
        for fi, f_off in enumerate((-0.06, 0.0, 0.06)):
            add_bevel_box(col, f'flute_{sx}_{fi}', (0.022, 0.016, 0.64), (sx + f_off, -d * 0.5 + 0.012, 0.44), trim, bevel=0.003)
    add_bevel_box(col, 'lintel', (0.52, d - 0.04, 0.18), (0.0, 0.0, 0.72), plaster, bevel=0.006)
    add_bevel_box(col, 'firebox', (0.54, d - 0.10, 0.56), (0.0, 0.04, 0.35), hearth, bevel=0.004)
    for idx, (lx, ly, rot) in enumerate([(-0.08, -0.01, 0.18), (0.07, -0.02, -0.22), (0.0, 0.02, 0.05)]):
        lg = add_cylinder(col, f'log_{idx}', 0.036, 0.034, 0.32, (lx, ly, 0.11), bark, segs=16, bevel_caps=0.005)
        lg.rotation_euler = (0.0, math.pi * 0.5, rot)
    add_bevel_box(col, 'embers', (0.28, 0.14, 0.03), (0.0, -0.01, 0.085), ember, bevel=0.008)


# ==================== CATALOG FURNITURE ASSETS (16) ====================

def build_sofa():
    col = bpy.context.scene.collection
    w, d, h = 2.80, 0.95, 0.85
    cloth = make_mat('tint_cloth_sofa', '#b4bca9', rough=0.78, sheen=0.38)
    edge = make_mat('tint_cloth_edge', '#9fa895', rough=0.80, sheen=0.32)
    oak = make_mat('sofa_leg_oak', '#8e6945', rough=0.46)
    for sx in (-w * 0.45, w * 0.45):
        for sy in (-d * 0.38, d * 0.38):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.018, 0.026, 0.14, (sx, sy, 0.07), oak, segs=18)
    add_bevel_box(col, 'base', (w - 0.02, d - 0.04, 0.16), (0.0, 0.01, 0.21), edge, bevel=0.018, segments=3)
    add_bevel_box(col, 'back_frame', (w - 0.02, 0.16, 0.54), (0.0, d * 0.5 - 0.09, 0.54), edge, bevel=0.024, segments=3)
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'arm_{s}', (0.17, d - 0.04, 0.46), (s * (w * 0.5 - 0.085), 0.01, 0.46), cloth, bevel=0.028, segments=3)
    seat_w = (w - 0.38) / 3.0
    for i in (-1, 0, 1):
        cx = i * seat_w
        add_sculpted_cushion(col, f'seat_{i}', (seat_w - 0.012, d - 0.24, 0.17), (cx, -0.05, 0.37), cloth, mode='seat')
        add_sculpted_cushion(col, f'back_{i}', (seat_w - 0.016, 0.18, 0.40), (cx, d * 0.5 - 0.24, 0.64), cloth, mode='back')


def build_fridge():
    col = bpy.context.scene.collection
    w, d, h = 0.91, 0.88, 1.85
    body = make_mat('tint_painted_fridge', '#adc2c4', rough=0.22, metal=0.35, coat=0.45)
    seam = make_mat('fridge_seam', '#2a2e34', rough=0.6)
    disp = make_mat('fridge_disp', '#1b1f26', rough=0.14, coat=0.6)
    add_bevel_box(col, 'cab', (w, d - 0.06, h - 0.02), (0.0, 0.03, (h - 0.02) * 0.5 + 0.02), body, bevel=0.014, segments=3)
    add_bevel_box(col, 'plinth', (w - 0.04, d - 0.08, 0.022), (0.0, 0.02, 0.011), seam, bevel=0.002)
    # 4 French doors on -Y
    dw = (w - 0.016) * 0.5
    for sx in (-1.0, 1.0):
        add_bevel_box(col, f'door_top_{sx}', (dw, 0.056, 1.04), (sx * (dw * 0.5 + 0.004), -d * 0.5 + 0.028, h - 0.53), body, bevel=0.010, segments=3)
        add_bevel_box(col, f'door_bot_{sx}', (dw, 0.056, 0.74), (sx * (dw * 0.5 + 0.004), -d * 0.5 + 0.028, 0.40), body, bevel=0.010, segments=3)
    add_bevel_box(col, 'dispenser', (0.20, 0.012, 0.34), (-w * 0.24, -d * 0.5 + 0.002, 1.24), disp, bevel=0.004)


def build_bed():
    col = bpy.context.scene.collection
    w, d, h = 1.65, 2.20, 0.97
    frame = make_mat('tint_oak_bed', '#d4b6a0', rough=0.45)
    mattress = make_mat('bed_mattress', '#f4f2ee', rough=0.82, sheen=0.25)
    duvet = make_mat('bed_duvet', '#e8e4dc', rough=0.86, sheen=0.35)
    pillow = make_mat('bed_pillow', '#f7f6f3', rough=0.84, sheen=0.30)
    # Headboard at +Y (against wall), foot toward -Y
    add_bevel_box(col, 'headboard', (w, 0.09, h), (0.0, d * 0.5 - 0.045, h * 0.5), frame, bevel=0.014, segments=3)
    add_bevel_box(col, 'base', (w, d - 0.09, 0.24), (0.0, -0.045, 0.16), frame, bevel=0.010, segments=2)
    for sx in (-w * 0.44, w * 0.44):
        for sy in (-d * 0.44, d * 0.40):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.022, 0.026, 0.06, (sx, sy, 0.03), frame, segs=16)
    add_bevel_box(col, 'mattress', (w - 0.08, d - 0.18, 0.24), (0.0, -0.04, 0.39), mattress, bevel=0.036, segments=4)
    add_sculpted_cushion(col, 'duvet', (w - 0.04, d * 0.62, 0.10), (0.0, -0.34, 0.53), duvet, mode='seat')
    for sx in (-0.38, 0.38):
        add_sculpted_cushion(col, f'pillow_{sx}', (0.64, 0.42, 0.15), (sx, d * 0.5 - 0.34, 0.57), pillow, mode='seat')


def build_dining():
    col = bpy.context.scene.collection
    w, d, h = 1.45, 0.80, 0.745
    oak = make_mat('tint_oak_top', '#b68156', rough=0.40, coat=0.10)
    add_bevel_box(col, 'top', (w, d, 0.036), (0.0, 0.0, h - 0.018), oak, bevel=0.008, segments=3)
    add_bevel_box(col, 'apron', (w - 0.16, d - 0.14, 0.055), (0.0, 0.0, h - 0.060), oak, bevel=0.004)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.020, 0.028, h - 0.036, (sx * (w * 0.5 - 0.09), sy * (d * 0.5 - 0.08), (h - 0.036) * 0.5), oak, segs=20, rot_xyz=(sy * 0.04, -sx * 0.04, 0.0))


def build_frameDesk():
    col = bpy.context.scene.collection
    w, d, h = 1.20, 0.60, 0.74
    top = make_mat('tint_painted_desk', '#f3f3ef', rough=0.38)
    steel = make_mat('desk_steel', '#2b2e33', rough=0.36, metal=0.72)
    add_bevel_box(col, 'top', (w, d, 0.028), (0.0, 0.0, h - 0.014), top, bevel=0.004, segments=2)
    for s in (-1.0, 1.0):
        x = s * (w * 0.5 - 0.032)
        add_bevel_box(col, f'leg_f_{s}', (0.028, 0.028, h - 0.028), (x, -d * 0.5 + 0.032, (h - 0.028) * 0.5), steel, bevel=0.002)
        add_bevel_box(col, f'leg_b_{s}', (0.028, 0.028, h - 0.028), (x, d * 0.5 - 0.032, (h - 0.028) * 0.5), steel, bevel=0.002)
        add_bevel_box(col, f'sled_{s}', (0.028, d - 0.036, 0.024), (x, 0.0, 0.012), steel, bevel=0.002)
    add_bevel_box(col, 'crossbar', (w - 0.06, 0.024, 0.032), (0.0, d * 0.5 - 0.032, h * 0.55), steel, bevel=0.002)


def build_desk():
    col = bpy.context.scene.collection
    w, d, h = 1.40, 0.68, 0.74
    oak = make_mat('tint_oak_desk', '#bb9168', rough=0.42, coat=0.08)
    pull = make_mat('desk_pull', '#2e3136', rough=0.30, metal=0.75)
    add_bevel_box(col, 'top', (w, d, 0.032), (0.0, 0.0, h - 0.016), oak, bevel=0.006, segments=2)
    # Right-side drawer unit
    add_bevel_box(col, 'pedestal', (0.42, d - 0.08, 0.34), (w * 0.5 - 0.24, 0.01, h - 0.20), oak, bevel=0.004)
    for k, dz in enumerate((h - 0.11, h - 0.28)):
        add_bevel_box(col, f'drw_{k}', (0.39, 0.020, 0.15), (w * 0.5 - 0.24, -d * 0.5 + 0.042, dz), oak, bevel=0.003)
        add_bevel_box(col, f'pull_{k}', (0.11, 0.014, 0.012), (w * 0.5 - 0.24, -d * 0.5 + 0.026, dz), pull, bevel=0.002)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.018, 0.025, h - 0.032, (sx * (w * 0.5 - 0.06), sy * (d * 0.5 - 0.06), (h - 0.032) * 0.5), oak, segs=18)


def build_tv():
    col = bpy.context.scene.collection
    w, d, h = 1.44, 0.245, 0.91
    bezel = make_mat('tint_painted_tv', '#292e35', rough=0.28, metal=0.55)
    screen = make_mat('tv_oled', '#0a0d12', rough=0.05, coat=0.90, coat_rough=0.04)
    stand = make_mat('tv_stand_metal', '#1f2329', rough=0.26, metal=0.78)
    add_bevel_box(col, 'base', (0.58, d, 0.018), (0.0, 0.0, 0.009), stand, bevel=0.004)
    add_bevel_box(col, 'neck', (0.14, 0.05, 0.14), (0.0, 0.04, 0.08), stand, bevel=0.004)
    add_bevel_box(col, 'panel', (w, 0.034, h - 0.09), (0.0, 0.01, 0.09 + (h - 0.09) * 0.5), bezel, bevel=0.004)
    add_bevel_box(col, 'screen', (w - 0.016, 0.006, h - 0.106), (0.0, -0.009, 0.09 + (h - 0.09) * 0.5), screen, bevel=0.001)


def build_tvstand():
    col = bpy.context.scene.collection
    w, d, h = 1.80, 0.39, 0.47
    walnut = make_mat('tint_walnut_tvstand', '#937562', rough=0.42, coat=0.08)
    metal = make_mat('tvstand_leg', '#26292f', rough=0.32, metal=0.78)
    add_bevel_box(col, 'body', (w, d - 0.02, h - 0.14), (0.0, 0.01, 0.14 + (h - 0.14) * 0.5), walnut, bevel=0.006, segments=2)
    dw = (w - 0.04) / 3.0
    for i in (-1, 0, 1):
        add_bevel_box(col, f'door_{i}', (dw - 0.008, 0.020, h - 0.17), (i * dw, -d * 0.5 + 0.012, 0.14 + (h - 0.14) * 0.5), walnut, bevel=0.003)
    for sx in (-w * 0.44, 0.0, w * 0.44):
        for sy in (-d * 0.36, d * 0.36):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.013, 0.016, 0.14, (sx, sy, 0.07), metal, segs=16)


def build_drum_appliance(mat_name: str, default_hex: str, is_dryer: bool):
    col = bpy.context.scene.collection
    w, d, h = 0.70, 0.755, 0.985
    body = make_mat(mat_name, default_hex, rough=0.26, metal=0.35, coat=0.35)
    ring = make_mat('drum_ring', '#16191e', rough=0.14, coat=0.85)
    glass = make_mat('drum_glass', '#182028', rough=0.05, transmission=0.65, ior=1.5)
    steel = make_mat('drum_steel', '#8e96a2', rough=0.22, metal=0.88)
    disp = make_mat('drum_disp', '#101419', rough=0.10, coat=0.6)
    add_bevel_box(col, 'cab', (w, d - 0.036, h), (0.0, 0.018, h * 0.5), body, bevel=0.012, segments=3)
    add_bevel_box(col, 'fascia', (w - 0.008, 0.022, 0.145), (0.0, -d * 0.5 + 0.016, h - 0.092), body, bevel=0.004)
    add_cylinder(col, 'dial', 0.030, 0.030, 0.022, (0.0, -d * 0.5 + 0.004, h - 0.088), steel, segs=24, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_bevel_box(col, 'disp', (0.18, 0.008, 0.052), (0.16, -d * 0.5 + 0.005, h - 0.088), disp, bevel=0.002)
    dz = h * 0.44
    add_cylinder(col, 'drum', 0.18, 0.18, 0.04, (0.0, -d * 0.5 + 0.056, dz), steel, segs=32, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_cylinder(col, 'bezel', 0.255, 0.245, 0.034, (0.0, -d * 0.5 + 0.016, dz), ring, segs=40, bevel_caps=0.006, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    add_cylinder(col, 'glass', 0.195, 0.195, 0.012, (0.0, -d * 0.5 + 0.006, dz), glass, segs=36, rot_xyz=(math.pi * 0.5, 0.0, 0.0))
    if is_dryer:
        add_bevel_box(col, 'cond', (0.26, 0.008, 0.13), (0.15, -d * 0.5 + 0.018, 0.09), body, bevel=0.003)
    else:
        add_bevel_box(col, 'trap', (0.14, 0.008, 0.10), (-0.19, -d * 0.5 + 0.018, 0.085), body, bevel=0.003)


def build_washer():
    build_drum_appliance('tint_painted_washer_std', '#e1e3e4', False)


def build_dryer():
    build_drum_appliance('tint_painted_dryer_std', '#afb9c0', True)


def build_closet():
    col = bpy.context.scene.collection
    w, d, h = 1.60, 0.60, 2.14
    body = make_mat('tint_painted_closet', '#e5ded2', rough=0.46)
    plinth = make_mat('closet_plinth', '#c8c0b4', rough=0.52)
    handle = make_mat('closet_handle', '#8c8072', rough=0.28, metal=0.72)
    add_bevel_box(col, 'plinth', (w - 0.03, d - 0.05, 0.07), (0.0, 0.02, 0.035), plinth, bevel=0.002)
    add_bevel_box(col, 'carcass', (w, d - 0.024, h - 0.07), (0.0, 0.012, 0.07 + (h - 0.07) * 0.5), body, bevel=0.004)
    dw = (w - 0.018) / 3.0
    for i in (-1, 0, 1):
        cx = i * (dw + 0.004)
        add_bevel_box(col, f'door_{i}', (dw, 0.022, h - 0.08), (cx, -d * 0.5 + 0.011, 0.07 + (h - 0.07) * 0.5), body, bevel=0.003)
        hx = cx + (dw * 0.40 if i <= 0 else -dw * 0.40)
        add_bevel_box(col, f'handle_{i}', (0.014, 0.020, 0.24), (hx, -d * 0.5 - 0.004, 1.08), handle, bevel=0.003)


def build_drawers():
    col = bpy.context.scene.collection
    w, d, h = 1.12, 0.44, 0.92
    oak = make_mat('tint_oak_drawers', '#bd9067', rough=0.44, coat=0.08)
    pull = make_mat('drawers_pull', '#3a342e', rough=0.34, metal=0.68)
    add_bevel_box(col, 'body', (w, d - 0.022, h - 0.12), (0.0, 0.011, 0.12 + (h - 0.12) * 0.5), oak, bevel=0.005)
    for k in range(4):
        dh = (h - 0.15) / 4.0
        cz = 0.135 + dh * (k + 0.5)
        add_bevel_box(col, f'front_{k}', (w - 0.024, 0.020, dh - 0.008), (0.0, -d * 0.5 + 0.012, cz), oak, bevel=0.003)
        for sx in (-0.26, 0.26):
            add_bevel_box(col, f'pull_{k}_{sx}', (0.10, 0.014, 0.014), (sx, -d * 0.5 - 0.002, cz), pull, bevel=0.003)
    for sx in (-w * 0.43, w * 0.43):
        for sy in (-d * 0.36, d * 0.36):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.016, 0.022, 0.12, (sx, sy, 0.06), oak, segs=16)


def build_table():
    col = bpy.context.scene.collection
    w, d, h = 1.06, 0.55, 0.41
    walnut = make_mat('tint_walnut_table', '#9e745d', rough=0.40, coat=0.10)
    add_bevel_box(col, 'top', (w, d, 0.030), (0.0, 0.0, h - 0.015), walnut, bevel=0.010, segments=3)
    add_bevel_box(col, 'shelf', (w - 0.16, d - 0.12, 0.020), (0.0, 0.0, 0.14), walnut, bevel=0.005)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_cylinder(col, f'leg_{sx}_{sy}', 0.016, 0.022, h - 0.030, (sx * (w * 0.5 - 0.09), sy * (d * 0.5 - 0.08), (h - 0.030) * 0.5), walnut, segs=18)


def build_lamp():
    col = bpy.context.scene.collection
    h = 1.59
    shade = make_mat('tint_cloth_lamp', '#e1c598', rough=0.72, sheen=0.25, emission=0.45)
    metal = make_mat('lamp_brass', '#b79c6e', rough=0.26, metal=0.82)
    base = make_mat('lamp_base', '#2c2f34', rough=0.38, metal=0.55)
    bulb = make_mat('lamp_bulb', '#fff0d4', rough=0.2, emission=3.5)
    add_cylinder(col, 'base', 0.14, 0.13, 0.026, (0.0, 0.0, 0.013), base, segs=36, bevel_caps=0.004)
    add_cylinder(col, 'stem', 0.011, 0.011, h - 0.24, (0.0, 0.0, (h - 0.24) * 0.5 + 0.02), metal, segs=20)
    add_cylinder(col, 'bulb', 0.032, 0.032, 0.07, (0.0, 0.0, h - 0.16), bulb, segs=18)
    # Hollow drum shade via lathe
    add_lathe(col, 'shade', [(0.19, h - 0.30), (0.165, h), (0.161, h), (0.186, h - 0.30)], shade, segs=48)


def build_curtain():
    col = bpy.context.scene.collection
    w, d, h = 2.74, 0.11, 2.19
    cloth = make_mat('tint_cloth_curtain', '#ebe3d7', rough=0.82, sheen=0.40)
    rail = make_mat('curtain_rail', '#d5d8de', rough=0.28, metal=0.75)
    add_bevel_box(col, 'rail', (w, 0.024, 0.024), (0.0, 0.0, h - 0.012), rail, bevel=0.003)
    # Two softly pleated curtain panels (left and right)
    for side in (-1, 1):
        bm = bmesh.new()
        nx, nz = 44, 10
        x0 = -w * 0.5 if side == -1 else 0.02
        x1 = -0.02 if side == -1 else w * 0.5
        grid = []
        for iz in range(nz + 1):
            tz = iz / nz
            z = tz * (h - 0.03)
            row = []
            for ix in range(nx + 1):
                tx = ix / nx
                x = x0 + (x1 - x0) * tx
                amp = 0.038 * (0.65 + 0.35 * (1.0 - tz))
                y = amp * math.sin(tx * math.pi * 11.0)
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)
        for iz in range(nz):
            for ix in range(nx):
                bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.006)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        mesh = bpy.data.meshes.new(f'curtain_{side}')
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(cloth)
        obj = bpy.data.objects.new(f'curtain_{side}', mesh)
        link_obj(obj, col)
        shade_smooth(obj)
        add_uv_box(obj)


def build_homeGamingMonitor():
    col = bpy.context.scene.collection
    w, d, h = 0.82, 0.26, 0.54
    body = make_mat('tint_painted_monitor', '#1d2128', rough=0.30, metal=0.45)
    screen = make_mat('mon_screen', '#0a0e14', rough=0.08, coat=0.75, coat_rough=0.06)
    stand = make_mat('mon_stand', '#272c35', rough=0.28, metal=0.72)
    # V-stand legs
    for s in (-1.0, 1.0):
        add_bevel_box(col, f'foot_{s}', (0.036, 0.26, 0.016), (s * 0.14, -0.01, 0.008), stand, bevel=0.003, rot_xyz=(0.0, 0.0, -s * 0.42))
    add_bevel_box(col, 'col', (0.068, 0.048, 0.36), (0.0, 0.065, 0.19), stand, bevel=0.006)
    add_bevel_box(col, 'back', (w, 0.036, 0.37), (0.0, -0.01, 0.355), body, bevel=0.006)
    add_bevel_box(col, 'screen', (w - 0.016, 0.006, 0.352), (0.0, -0.030, 0.355), screen, bevel=0.001)


CATALOG_BUILDERS = [
    # Decor (24)
    ('strelitzia', build_strelitzia, (750, 710, 1630)),
    ('oliveTree', build_oliveTree, (820, 780, 1770)),
    ('budVase', build_budVase, (330, 300, 510)),
    ('monstera', build_monstera, (720, 680, 1240)),
    ('bonsaiPine', build_bonsaiPine, (420, 320, 460)),
    ('archPrint', build_archPrint, (820, 48, 990)),
    ('mistPrint', build_mistPrint, (1360, 48, 740)),
    ('haloMirror', build_haloMirror, (740, 44, 740)),
    ('archMirror', build_archMirror, (780, 64, 1780)),
    ('woodRelief', build_woodRelief, (960, 52, 960)),
    ('entrySlider', build_entrySlider, (1100, 106, 2150)),
    ('oakScreen', build_oakScreen, (900, 110, 2100)),
    ('phPendant', build_phPendant, (500, 500, 420)),
    ('mushroomLamp', build_mushroomLamp, (320, 320, 440)),
    ('arcFloorLamp', build_arcFloorLamp, (1020, 420, 1920)),
    ('wallSconce', build_wallSconce, (180, 150, 380)),
    ('boucleChair', build_boucleChair, (780, 760, 750)),
    ('rattanBench', build_rattanBench, (1180, 400, 450)),
    ('travertineTable', build_travertineTable, (480, 480, 520)),
    ('islandStool', build_islandStool, (420, 420, 750)),
    ('knitPouf', build_knitPouf, (520, 520, 380)),
    ('rattanCabinet', build_rattanCabinet, (1380, 420, 780)),
    ('magazineRack', build_magazineRack, (440, 300, 480)),
    ('turntableStand', build_turntableStand, (640, 420, 740)),
    ('rubberTree', build_rubberTree, (680, 640, 1480)),
    ('hangingPlanter', build_hangingPlanter, (380, 380, 680)),
    ('ceramicVaseSet', build_ceramicVaseSet, (380, 240, 340)),
    ('chaiseSofa', build_chaiseSofa, (1680, 820, 720)),
    ('wishboneChair', build_wishboneChair, (550, 530, 760)),
    ('velvetBench', build_velvetBench, (1050, 420, 440)),
    ('roundDining', build_roundDining, (1050, 1050, 740)),
    ('glassCoffeeTable', build_glassCoffeeTable, (1000, 560, 380)),
    ('consoleDesk', build_consoleDesk, (1100, 340, 780)),
    ('openBookshelf', build_openBookshelf, (920, 320, 1540)),
    ('trolleyCart', build_trolleyCart, (580, 400, 720)),
    ('linearPendant', build_linearPendant, (1100, 120, 360)),
    ('pleatedLamp', build_pleatedLamp, (340, 340, 480)),
    ('wallClock', build_wallClock, (380, 42, 380)),
    ('layeredRug', build_layeredRug, (1400, 980, 14)),
    ('fireplaceConsole', build_fireplaceConsole, (1200, 360, 880)),
    # General catalog (16)
    ('sofa', build_sofa, (2800, 950, 850)),
    ('fridge', build_fridge, (910, 880, 1850)),
    ('bed', build_bed, (1650, 2200, 970)),
    ('dining', build_dining, (1450, 800, 745)),
    ('frameDesk', build_frameDesk, (1200, 600, 740)),
    ('desk', build_desk, (1400, 680, 740)),
    ('tv', build_tv, (1440, 245, 910)),
    ('tvstand', build_tvstand, (1800, 390, 470)),
    ('washer', build_washer, (700, 760, 990)),
    ('dryer', build_dryer, (700, 750, 980)),
    ('closet', build_closet, (1600, 600, 2140)),
    ('drawers', build_drawers, (1120, 440, 920)),
    ('table', build_table, (1060, 550, 410)),
    ('lamp', build_lamp, (380, 380, 1590)),
    ('curtain', build_curtain, (2740, 110, 2190)),
    ('homeGamingMonitor', build_homeGamingMonitor, (820, 260, 540)),
]


def main():
    only = {s.strip() for s in os.getenv('ONLY', '').split(',') if s.strip()}
    built = []
    for kind, fn, target_mm in CATALOG_BUILDERS:
        if only and kind not in only:
            continue
        clear_scene()
        fn()
        path = normalize_and_export(kind, target_mm)
        built.append((kind, path.stat().st_size))
        print(f'Built {kind}: {path} ({path.stat().st_size:,} bytes)')
    print(f'Finished {len(built)} catalog & decor GLB assets.')


if __name__ == '__main__':
    main()
