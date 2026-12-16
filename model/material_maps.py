"""Deterministic, seamless grayscale PBR detail maps (not photographs).

Blender bundles NumPy; PNG writing needs only the standard library.
User-supplied reviewed maps in model/assets/materials take precedence.
"""
import math
import struct
import zlib
from pathlib import Path
import numpy as np

SIZE=512
VERSION='v1'
def png(path, data):
    image=np.rint(np.clip(data,0,1)*255).astype(np.uint8)
    h,w=image.shape
    def chunk(tag,payload):
        return struct.pack('>I',len(payload))+tag+payload+struct.pack('>I',zlib.crc32(tag+payload)&0xffffffff)
    rows=b''.join(b'\x00'+row.tobytes() for row in image)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,0,0,0,0))+chunk(b'IDAT',zlib.compress(rows,9))+chunk(b'IEND',b''))

def normalize(a):
    lo,hi=np.percentile(a,[1,99])
    return np.clip((a-lo)/max(1e-8,hi-lo),0,1)

def noise(rng,x,y,gx,gy):
    # Wrapped lattice interpolation ensures no visible tile discontinuity.
    grid=rng.random((gy,gx))
    X=x*gx; Y=y*gy
    ix=np.floor(X).astype(int); iy=np.floor(Y).astype(int)
    fx=X-ix; fy=Y-iy
    fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy)
    return ((1-fy)*((1-fx)*grid[iy%gy,ix%gx]+fx*grid[iy%gy,(ix+1)%gx])+
            fy*((1-fx)*grid[(iy+1)%gy,ix%gx]+fx*grid[(iy+1)%gy,(ix+1)%gx]))

def leather(rng,x,y):
    cells=72
    jitter=rng.uniform(.15,.85,(cells,cells,2))
    X=x*cells; Y=y*cells
    ix=np.floor(X).astype(int); iy=np.floor(Y).astype(int)
    first=np.full(X.shape,np.inf); second=first.copy()
    for dy in (-1,0,1):
        for dx in (-1,0,1):
            j=jitter[(iy+dy)%cells,(ix+dx)%cells]
            dist=(X-(ix+dx+j[:,:,0]))**2+(Y-(iy+dy+j[:,:,1]))**2
            second=np.minimum(second,np.maximum(first,dist))
            first=np.minimum(first,dist)
    pore=np.clip((np.sqrt(second)-np.sqrt(first))/.22,0,1)
    fine=noise(rng,x,y,150,150)
    broad=noise(rng,x,y,9,9)
    height=.70*pore+.18*fine+.12*broad
    return (.44+.12*broad+.09*pore, .45+.18*(1-pore)+.06*fine, height)

def cloth(rng,x,y):
    warp=.5+.5*np.sin(math.tau*92*x)
    weft=.5+.5*np.sin(math.tau*92*y)
    checker=np.cos(math.tau*46*x)*np.cos(math.tau*46*y)
    fibers=noise(rng,x,y,155,155)
    weave=(warp+weft)*.5+.13*checker
    return (.39+.23*weave+.10*fibers,.62+.12*(1-weave),normalize(.8*weave+.2*fibers))

def oak(rng,x,y):
    broad=noise(rng,x,y,18,3)
    fine=noise(rng,x,y,120,7)
    waviness=noise(rng,x,y,7,4)
    grain=.5+.5*np.sin(math.tau*(36*x+.7*waviness))
    texture=normalize(.52*broad+.28*fine+.20*grain)
    return (.34+.30*texture,.41+.16*(1-texture),.27+.5*texture)

def ensure_material_maps(base):
    folder=Path(base)/VERSION
    y,x=np.mgrid[0:SIZE,0:SIZE]/SIZE
    for name,fn,seed in [('leather',leather,1701),('cloth',cloth,1702),('oak',oak,1703)]:
        dest=folder/name
        paths=[dest/(key+'.png') for key in ('albedo','roughness','height')]
        if all(p.is_file() for p in paths): continue
        dest.mkdir(parents=True,exist_ok=True)
        maps=fn(np.random.default_rng(seed),x,y)
        for p,data in zip(paths,maps): png(p,data)
    return folder

if __name__=='__main__':
    import sys
    print(ensure_material_maps(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parent.parent/'artifacts/tour/material-maps'))
