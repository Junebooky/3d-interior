"""Blender second pass. A fictional outdoor setting, never part of the editing mesh."""
import bpy, math, random
from pathlib import Path
from collections import defaultdict

def exterior(s, out, shot):
    # Hold the exact indoor silhouette, including balcony rails. Every camera
    # sees the same three-dimensional streets, trees and apartment facades.
    original=out/(shot['id']+'.jpg')
    if not original.exists(): original=out/(shot['id']+'.png')
    if not original.exists(): raise FileNotFoundError(original)
    for o in s.objects:
        if o.type=='LIGHT':o.hide_render=True
        if o.type!='MESH':continue
        if o.name.startswith(('skyline','balconies','ledges','green')) or '.glass' in o.name:
            o.hide_render=True
        else: o.is_holdout=True
    s.render.film_transparent=False
    s.cycles.max_bounces=0
    s.cycles.samples=3
    s.cycles.use_denoising=False
    s.cycles.use_adaptive_sampling=False
    s.world.node_tree.nodes['Background'].inputs[0].default_value=(.77,.89,1,1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value=1
    s.view_settings.view_transform='Standard'
    s.view_settings.look='None'
    rng=random.Random(510)
    uni=rng.uniform
    batch=defaultdict(lambda:([],[]))
    def face(c,*p):
        v,f=batch[c]
        f.append(tuple(range(len(v),len(v)+len(p))))
        v.extend(p)
    def plane(c,x,y,z,w,h,dx=0):
        face(c,(x,y,z),(x+w,y+dx,z),(x+w,y+dx,z+h),(x,y,z+h))
    # Color values include distance haze, in display RGB.
    for sign in [-1,1]:
        for row,spacing in enumerate([61,41,32]):
            for i in range(-8,9):
                x=spacing*i+uni(-7,7)+9
                y=sign*([390,256,141][row]+uni(0,52))
                floors=rng.randint(19,31)
                if row==2: floors=rng.randint(19,25)
                z=-39; h=floors*2.95
                wall=[(222,231,241),(213,222,232),(237,236,230)][row]
                side=[(204,216,229),(186,201,216),(184,199,212)][row]
                plane(wall,x,y,z,23,h)
                plane(side,x+23,y,z,-4,h,sign*13)
                plane(side,x,y,z,-4,h,sign*13)
                plane(wall,x+4,y+sign,z+h,9,1.85)
                plane(side,x+5,y+sign,z+h+1.85,6,.42)
                plane(side,x+10,y-sign*.1,z,1.9,h-3.15)
                for col in [0.8,4.4,7.2,12.8,15.8,19.15]:
                    w=2.9 if col in (.8,19.15) else 2.22
                    plane(side,x+col-.22,y-sign*.15,z,w+.45,h-1.2)
                    for j in range(1,floors):
                        b=z+j*2.95
                        tone=rng.choice([0,0,0,8,-7,23,36])
                        v=[176,151,119][row]+tone
                        plane((v,v+17,v+33),x+col,y-sign*.22,b,w,1.97)
                        if row!=0:
                            plane(wall,x+col+.03,y-sign*.25,b,w,.14)
                            plane(wall,x+col+w*.54,y-sign*.26,b,.089,1.97)
                if row==2:
                    for j in (0,1,6,12):
                        plane(side,x,y-sign*.31,z+j*2.95,23,.19)
        def strip(c,y,d,z,width=545,offset=0):
            face(c,(offset-width/2,sign*y,z),(offset+width/2,sign*y,z),(offset+width/2,sign*(y+d),z),(offset-width/2,sign*(y+d),z))
        strip((151,177,133),0,240,-39)
        strip((148,157,163),92,15,-38.92)
        strip((235,227,186),99,.23,-38.89)
        for k in range(-32,33):
            for pos in (96,103):
                strip((211,214,210),pos,.22,-38.88,3.5,k*8)
        strip((199,192,175),67,3,-38.92)
        for i in range(40):
            strip(rng.choice([(140,168,97),(146,174,106),(150,177,114)]),i*1.6,1.62,-38.98)
        for i in range(480):
            x=uni(-128,128)
            y=sign*(uni(110,145) if i<280 else uni(72,92))
            z=uni(-36,-29)
            r=uni(1.7,4.3)
            base=rng.choice([(92,129,103),(85,122,105),(113,143,106),(102,138,111),(127,157,115)])
            plane((96,108,97),x,y,-39,.4,z+39)
            for j in range(23):
                a=uni(0,math.tau); d=math.sqrt(uni(0,1))*r
                cx=x+math.cos(a)*d; cz=z+math.sin(a)*d
                size=r*uni(.18,.47); shade=int((cz-z)/r*19+uni(-12,12))
                color=tuple(n+shade for n in base)
                face(color,*[(cx+math.sin(k*math.tau/7)*size,y-sign*j*.015,cz+math.cos(k*math.tau/7)*size) for k in range(7)])
    # All exterior primitives share one emissive shader via a face-color attribute.
    verts=[];polys=[];colors=[]
    for rgb,(v,f) in batch.items():
        start=len(verts)
        verts.extend(v)
        polys.extend(tuple(ix+start for ix in face) for face in f)
        colors.extend([(*( (q/255)**2.2 for q in rgb),1)]*len(f))
    data=bpy.data.meshes.new('District')
    data.from_pydata(verts,[],polys)
    attr=data.attributes.new('haze','FLOAT_COLOR','FACE')
    attr.data.foreach_set('color',[q for rgba in colors for q in rgba])
    mat=bpy.data.materials.new('Distance light')
    mat.use_nodes=True
    n=mat.node_tree.nodes;link=mat.node_tree.links.new
    a=n.new('ShaderNodeAttribute');a.attribute_name='haze'
    e=n.new('ShaderNodeEmission');link(a.outputs[0],e.inputs[0])
    link(e.outputs[0],n['Material Output'].inputs[0])
    data.materials.append(mat)
    s.collection.objects.link(bpy.data.objects.new('District',data))
    s.use_nodes=True
    n=s.node_tree.nodes; link=s.node_tree.links.new
    n.clear()
    sky=n.new('CompositorNodeRLayers')
    interior=n.new('CompositorNodeImage')
    interior.image=bpy.data.images.load(str(original))
    over=n.new('CompositorNodeAlphaOver')
    over.inputs[0].default_value=.91
    link(interior.outputs[0],over.inputs[1])
    link(sky.outputs[0],over.inputs[2])
    link(over.outputs[0],n.new('CompositorNodeComposite').inputs[0])
