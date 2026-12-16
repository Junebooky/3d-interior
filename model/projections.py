"""Reproject a north-centered Cycles equirectangular render into a perspective view and cube faces."""
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]/'artifacts/tour'
faces = {'front':(0,0),'right':(90,0),'back':(180,0),'left':(-90,0),'top':(0,90),'bottom':(0,-90)}

def render(rgb, yaw, pitch, width, height, vertical):
    h,w,_=rgb.shape
    yaw,pitch=math.radians(yaw),math.radians(pitch)
    scale=2*math.tan(math.radians(vertical/2))/height
    x=(np.arange(width)+.5-width/2)*scale
    out=np.empty((height,width,3),dtype='uint8')
    for i in range(0,height,128):
        y=(height/2-.5-np.arange(i,min(i+128,height))[:,None])*scale
        ahead=math.cos(pitch)-y*math.sin(pitch)
        up=math.sin(pitch)+y*math.cos(pitch)
        u=(((np.arctan2(x,ahead)+yaw)/(math.pi*2)+.5)*w-.5)%w
        v=np.clip((.5-np.arctan2(up,np.hypot(ahead,x))/math.pi)*h-.5,0,h-1)
        a,b=u.astype(int),v.astype(int)
        right=(a+1)%w
        low=np.minimum(b+1,h-1)
        t,k=(u-a)[...,None],(v-b)[...,None]
        out[i:i+128]=(rgb[b,a]*(1-t)+rgb[b,right]*t)*(1-k)+(rgb[low,a]*(1-t)+rgb[low,right]*t)*k+.5
    return Image.fromarray(out)

for camera in json.loads((root/'camera.json').read_text())['cameras']:
    name=camera['id']
    path=root/(name+'.jpg')
    raw=path.with_suffix('.png')
    if not path.exists() or (raw.exists() and raw.stat().st_mtime>path.stat().st_mtime): path=raw
    composite=root/(name+'-window.png')
    if composite.exists() and composite.stat().st_mtime>=path.stat().st_mtime:
        path=composite
    rgb=np.asarray(Image.open(path).convert('RGB'))
    Image.fromarray(rgb).save(root/(name+'-tour.jpg'),quality=91,optimize=True)
    size=rgb.shape[1]//4
    folder=root/name
    folder.mkdir(exist_ok=True)
    render(rgb,camera['yaw'],camera['pitch'],size*3//2,size,camera['fov']).save(folder/'preview.jpg',quality=95)
    for side,(yaw,pitch) in faces.items():
        render(rgb,yaw,pitch,size,size,90).save(folder/(side+'.png'))
    (folder/'prompt.md').write_text(f'''# {name} · 파노라마 실사 보정

{name}-tour.jpg 전체를 하나의 360°×180° 정거원통도법 이미지로 유지해 주세요. 비율은 2:1입니다.
평면도 위쪽이 이미지 중앙이며 양끝은 하나의 방향입니다. 카메라 높이는 {camera["height"]}mm입니다.
원본 투영, 수평선, 창틀 개수, 문과 가구의 윤곽과 배치, 마감 색상, 조명 방향을 고정해 주세요.
이 공간의 실제 사진은 재질과 광택 참고용으로만 사용하세요. 새 가구와 소품, 글자, 사람은 추가하지 마세요.
자연스러운 노출, 유리의 약한 반사, 가구 접촉 그림자와 표면 미세 질감을 살려 실제 한국 아파트 실내 사진처럼 보정해 주세요.
양끝, 천장과 바닥 극점이 이어져야 합니다. 여섯 방향 이미지는 구조 대조용입니다.
''',encoding='utf8')
