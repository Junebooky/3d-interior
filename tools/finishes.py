"""Render-only physical scale detail. Positions and sizes are supplied by the plan."""
import bpy


def surface(mat, kind):
    if not mat or not mat.use_nodes or mat.get('finish'):
        return
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not shader:
        return
    mat['finish'] = kind
    connect = links.new
    xyz = nodes.new('ShaderNodeTexCoord')
    scale = nodes.new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    scale.inputs[1].default_value = (3, 90, 8) if kind == 'oak' else (1, 1, 1)
    connect(xyz.outputs['Object'], scale.inputs[0])
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = {'oak': 2.1,'wall': 225,'leather': 310,'cloth': 450}[kind]
    noise.inputs['Detail'].default_value = 3.5
    connect(scale.outputs[0], noise.inputs['Vector'])
    relief = nodes.new('ShaderNodeBump')
    relief.inputs['Distance'].default_value = .0004
    relief.inputs['Strength'].default_value = .25
    connect(noise.outputs['Fac'], relief.inputs['Height'])
    connect(relief.outputs[0], shader.inputs['Normal'])
    shader.inputs['Roughness'].default_value = dict(oak=.42, wall=.8, leather=.48, cloth=.89)[kind]
    if kind == 'cloth':
        shader.inputs['Sheen Weight'].default_value = .28
    if kind != 'oak':
        return
    grain = nodes.new('ShaderNodeMixRGB')
    grain.inputs[1].default_value = (.36, .18, .075, 1)
    grain.inputs[2].default_value = (.85, .64, .42, 1)
    connect(noise.outputs['Fac'], grain.inputs[0])
    boards = nodes.new('ShaderNodeTexBrick')
    boards.inputs['Scale'].default_value = 1
    boards.inputs['Brick Width'].default_value = 1.2
    boards.inputs['Row Height'].default_value = .145
    boards.inputs['Mortar Size'].default_value = .0008
    boards.inputs['Mortar Smooth'].default_value = .5
    boards.inputs['Color1'].default_value = (.72,.68,.62,1)
    boards.inputs['Color2'].default_value = (1,1,1,1)
    boards.inputs['Mortar'].default_value = (.28,.23,.19,1)
    connect(xyz.outputs['Object'],boards.inputs['Vector'])
    mix = nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    connect(boards.outputs[0],mix.inputs[1])
    connect(grain.outputs[0],mix.inputs[2])
    connect(mix.outputs[0],shader.inputs['Base Color'])


def decorate(capture):
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            continue
        role = obj.name.split('-')[0]
        if role in ('wall','sill','header','floor'):
            surface(obj.active_material,'oak' if role=='floor' else 'wall')
            bevel = obj.modifiers.new('Finish edge','BEVEL')
            bevel.width = .002
            bevel.segments = 3
        root = obj
        while root.parent:
            root = root.parent
        if root.name.startswith('product-'):
            index = int(root.name.split('-')[1])
            finish = capture['finishes'][index]
            kind = {'가죽':'leather','패브릭':'cloth','직물':'cloth'}.get(finish)
            if kind:
                for slot in obj.material_slots:
                    surface(slot.material,kind)
