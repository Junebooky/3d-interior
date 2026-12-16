# 실사 VR · 거실과 주방

일반 편집과 1인칭은 기존 Three.js 화면을 사용합니다. **실사 VR**에서만 별도의 Photo Sphere Viewer가 열립니다. 기본 이미지는 좌우 반전된 56A 시안 A의 Blender Cycles 렌더입니다. 눈높이는 1,600 mm이고, 해상도는 4,096 × 2,048입니다. 창밖은 같은 가상 아파트 단지를 두 지점에서 바라본 예시입니다.

## 둘러보기

- 드래그로 위아래와 좌우를 둘러봅니다. 휠을 아래로 돌리면 확대되고 위로 돌리면 축소됩니다.
- 다른 공간을 바라보면 바닥에 화살표가 나타납니다. 하단 썸네일과 미니 평면도의 점으로도 이동할 수 있습니다. 현재 공간의 썸네일을 누르면 정면으로 돌아옵니다.
- 눈 모양 버튼으로 도구를 숨깁니다. **편집기** 또는 Esc로 나가면 편집하던 화면이 유지됩니다.
- 자유롭게 걸어 다니거나 가구를 조작하려면 하단 **실시간 3D**를 선택합니다. **WebXR 헤드셋**은 기존 실시간 장면을 사용합니다.
- 움직이는 사람과 가전 문 애니메이션은 정지 사진에 포함하지 않습니다. 치수와 충돌은 편집기에서 확인하세요.

## 현재 배치로 교체

1. 우측 상단 **이미지 관리**에서 원하는 눈높이를 입력하고 **렌더링용 시안 저장**을 누릅니다. 필요하면 **현재 3D 참조 이미지 저장**으로 같은 위치의 편집기 화면도 받습니다.
2. 아래 명령으로 시안을 렌더링합니다. 파일 이름과 높이를 입력값에 맞추세요. 렌더링 도중 배치를 수정했다면 입력 파일을 다시 저장하세요.
3. 거실과 주방에서 각각 **파노라마 교체**를 선택합니다. 도면 위쪽이 이미지 중앙인 2:1 정거원통도법 사진을 사용하세요. JPG, PNG, WebP를 지원하며 가로 1,024~8,192 px, 최대 48 MB입니다. 원본의 실제 픽셀 수를 표시합니다.
4. 미리보기에서 문틀·창문·가구 윤곽, 좌우 경계와 천장·바닥 극점을 대조한 뒤 **현재 시안으로 등록**을 누릅니다. 이미지 내용의 정확성은 자동 검증되지 않습니다. 어긋난 AI 결과는 폐기하고 Blender 원본을 사용하세요.

등록본과 직전 버전은 시안 ID와 촬영 지점별로 브라우저 IndexedDB에 보관됩니다. 프로젝트 JSON에는 개인 파노라마가 포함되지 않습니다. 브라우저 데이터를 지우거나 기기를 바꾸기 전 **360° VR 저장**으로 각각 내려받으세요. 등록 뒤 **이전 이미지 복원** 또는 **기본 이미지 복원**으로 돌아갈 수 있습니다.

두 촬영 지점은 같은 개방 공간에 있습니다. 건축, 가구, 마감, 조명 설정이 바뀌면 반사와 간접광까지 고려해 두 위치 모두 보수적으로 갱신 대상으로 표시합니다. 시안명이나 가격은 제외합니다. 수정한 시안에 등록 사진이 없으면 기본 시안 A와 갱신 안내가 보입니다. 시안을 되돌리면 다시 일치 여부를 계산합니다.

## 로컬 촬영

Node.js 22.18 이상, Blender 4.3 계열, Python 3과 Pillow, NumPy를 사용합니다. 아래는 프로젝트 루트 기준입니다. 기본 시안은 JSON 경로 자리에 하이픈을 넣습니다. 결과는 artifacts/tour에 생성되므로 다른 시안을 렌더링하기 전에 폴더를 별도로 보관하세요.

```sh
npm ci
python3 -m pip install numpy Pillow
node model/tour.ts studio-1600.json 1600
WIDTH=4096 SAMPLES=32 DENOISE=1 blender -b --factory-startup --python-exit-code 1 -P model/tour.py
python3 model/projections.py
```

Blender에 디노이저가 빠진 환경에서는 DENOISE=0으로 렌더링하고 다음 명령을 사용합니다. 외부 노이즈 제거는 지원되는 운영체제에서 선택적으로 사용할 수 있습니다. 가상 도시를 합성하는 두 번째 패스는 같은 크기의 living.jpg와 kitchen.jpg를 입력으로 사용합니다.

```sh
python3 -m pip install oidn==0.2.1
python3 model/clean.py artifacts/tour/living.png artifacts/tour/kitchen.png
for room in living kitchen; do
  ROOM=$room OUTLOOK=1 WIDTH=4096 blender -b --factory-startup --python-exit-code 1 -P model/tour.py
done
python3 model/projections.py
```

최종 등록 파일은 living-tour.jpg와 kitchen-tour.jpg입니다. 원본 PNG, JPG와 외부 패스를 구분해 관리합니다. 깊이와 오브젝트·재질 Cryptomatte는 별도 멀티레이어 EXR로 저장합니다. 아래는 가벼운 검수용 설정입니다. 픽셀 단위 합성에는 본 렌더와 같은 WIDTH를 사용하세요.

```sh
PASSES=1 WIDTH=1536 SAMPLES=1 blender -b --factory-startup --python-exit-code 1 -P model/tour.py
```

camera.json은 촬영 지점, 방향, 인접 공간과 시안 식별자를 담습니다. furniture.json은 제품별 mm 단위 좌표와 크기를 담습니다. 등록된 제품 사진은 reference-번호 파일로 추출됩니다. 공개 저장소에 개인 자료를 커밋하지 마세요. 기본 카탈로그 크기는 모델 기본값이며 실제 측정값과 차이가 있을 수 있습니다. 셰이더는 웹 마감의 대표 색과 광택을 재해석합니다. 사용자 벽지 이미지, 타일 무늬 등 모든 세부 마감이 일치하지는 않습니다.

각 방의 preview.jpg, 큐브 6면과 prompt.md는 ChatGPT 실사화 참조용입니다. 여섯 면은 한 원본에서 투영합니다. 개별 생성 결과의 경계가 어긋나면 원본을 유지하세요. 8K 렌더는 WIDTH=8192로 생성하며 기본 제공 4K를 확대하지 않습니다.
