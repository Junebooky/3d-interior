"""Optional CPU denoiser for Cycles distributions without built-in denoising."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
import oidn
device=oidn.NewDevice()
oidn.CommitDevice(device)
for filename in sys.argv[1:]:
    path=Path(filename)
    src=np.asarray(Image.open(path).convert('RGB'),dtype=np.float32)/255
    # Wrap across the 360 seam to avoid left/right filter discontinuities.
    rgb=np.ascontiguousarray(np.pad(src,((0,0),(96,96),(0,0)),mode='wrap')**2.2)
    h,w,_=rgb.shape
    result=np.empty_like(rgb)
    f=oidn.NewFilter(device,'RT')
    for key,buf in [('color',rgb),('output',result)]:
        oidn.SetSharedFilterImage(f,key,buf,oidn.FORMAT_FLOAT3,w,h)
    oidn.CommitFilter(f)
    oidn.ExecuteFilter(f)
    assert oidn.GetDeviceError(device)==0
    Image.fromarray(np.uint8(np.clip(result[:,96:-96],0,1)**(1/2.2)*255+.5)).save(path.with_suffix('.jpg'),quality=94,subsampling=0)
    oidn.ReleaseFilter(f)
oidn.ReleaseDevice(device)
