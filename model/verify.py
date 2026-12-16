"""Read back the GLB by node ID, independent of Blender. Run after model generation."""
import json
import math
import struct
from pathlib import Path

root = Path(__file__).resolve().parents[1]/'artifacts'
with (root/'home.glb').open('rb') as stream:
    magic,version,total=struct.unpack('<4sII',stream.read(12))
    assert magic == b'glTF' and version==2 and total==(root/'home.glb').stat().st_size
    length,kind=struct.unpack('<I4s',stream.read(8))
    assert kind==b'JSON'
    glb=json.loads(stream.read(length))
data=json.loads((root/'shell.json').read_text())
nodes={n['extras']['source_id']:n for n in glb['nodes']}
errors=[]
expected={p['id'] for p in data['parts'] if p['role']!='ceiling'}
assert set(nodes)==expected and len(nodes)==len(glb['nodes'])
for p in data['parts']:
    if p['role']=='ceiling':
        continue
    n=nodes[p['id']]
    prim=glb['meshes'][n['mesh']]['primitives'][0]
    accessor=glb['accessors'][prim['attributes']['POSITION']]
    x,y,z=n['translation']
    measured=[x*1000,z*1000,y*1000]
    reference=[p['x'],p['y'],p['z']+p['h']/2]
    reference.extend([p['w'],p['h'],p['d']])
    measured.extend([(a-b)*1000 for a,b in zip(accessor['max'],accessor['min'])])
    errors.extend(abs(a-b) for a,b in zip(measured,reference))
    # Blender Z rotations become rotations around glTF Y.
    q=n.get('rotation',[0,0,0,1])
    t=-math.radians(p['a'])/2
    assert abs(abs(q[1]*math.sin(t)+q[3]*math.cos(t))-1)<1e-5
report={'GLB_nodes':len(nodes),'maxErrorMm':max(errors),'yUp':True}
print(report)
assert report['maxErrorMm']<1
(root/'glb-check.json').write_text(json.dumps(report,indent=2))
