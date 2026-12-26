import * as T from 'three'
import type { TilePattern, TileSize, WallpaperPattern } from './project.ts'

export type WallpaperPBR = {
  map: T.Texture
  bumpMap: T.Texture
  roughness: number
  bumpScale: number
  repeatMm: [number, number]
}

export type TilePBR = {
  map: T.Texture
  bumpMap: T.Texture
  roughnessMap: T.Texture
  roughness: number
  bumpScale: number
  clearcoat: number
  repeatMm: [number, number]
}

const canvasCache = new Map<string, HTMLCanvasElement>()

function seeded(seedInit = 1337) {
  let n = seedInit >>> 0
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0
    return n / 4294967296
  }
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function parseHexRgb(hex: string) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : 'f5f2ec'
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ] as const
}

function toTex(canvas: HTMLCanvasElement, srgb: boolean, rx = 1, ry = 1) {
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(rx, ry)
  tex.anisotropy = 4
  if (srgb) tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function getWallpaperCanvases(pattern: WallpaperPattern, color: string) {
  const key = `wp:${pattern}:${color}`
  const mapKey = `${key}:m`
  const bumpKey = `${key}:b`
  const cachedM = canvasCache.get(mapKey)
  const cachedB = canvasCache.get(bumpKey)
  if (cachedM && cachedB) return { mapC: cachedM, bumpC: cachedB }

  const size = pattern === 'temba' || pattern === 'wainscot' ? 256 : 128
  const mapC = makeCanvas(size, size)
  const bumpC = makeCanvas(size, size)
  const mc = mapC.getContext('2d')!
  const bc = bumpC.getContext('2d')!
  const [r, g, b] = parseHexRgb(color)
  const rand = seeded(r * 73 + g * 151 + b * 31 + pattern.length * 19)

  mc.fillStyle = color
  mc.fillRect(0, 0, size, size)
  bc.fillStyle = '#808080'
  bc.fillRect(0, 0, size, size)

  if (pattern === 'silk') {
    for (let y = 0; y < size; y += 2) {
      const n = (rand() - 0.5) * 10
      mc.fillStyle = `rgba(${n > 0 ? 255 : 0},${n > 0 ? 255 : 0},${n > 0 ? 255 : 0},${Math.abs(n) / 255})`
      mc.fillRect(0, y, size, 1.5)
      const bv = Math.round(128 + n * 1.4)
      bc.fillStyle = `rgb(${bv},${bv},${bv})`
      bc.fillRect(0, y, size, 1.5)
    }
    for (let i = 0; i < 900; i++) {
      const x = rand() * size
      const y = rand() * size
      const shade = rand() > 0.5 ? 255 : 40
      mc.fillStyle = `rgba(${shade},${shade},${shade},0.03)`
      mc.fillRect(x, y, 6 + rand() * 14, 1.2)
      const bv = rand() > 0.5 ? 148 : 110
      bc.fillStyle = `rgb(${bv},${bv},${bv})`
      bc.fillRect(x, y, 4 + rand() * 8, 1.2)
    }
  } else if (pattern === 'linen') {
    for (let i = 0; i < size; i += 4) {
      mc.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,45,30,0.045)'
      mc.fillRect(0, i, size, 2)
      mc.fillRect(i, 0, 2, size)
      bc.fillStyle = i % 8 === 0 ? '#a2a2a2' : '#5e5e5e'
      bc.fillRect(0, i, size, 2)
      bc.fillRect(i, 0, 2, size)
    }
  } else if (pattern === 'paint') {
    for (let i = 0; i < 1200; i++) {
      const x = rand() * size
      const y = rand() * size
      const v = rand() > 0.5 ? 255 : 0
      mc.fillStyle = `rgba(${v},${v},${v},0.018)`
      mc.fillRect(x, y, 3, 3)
      const bv = Math.round(118 + rand() * 20)
      bc.fillStyle = `rgb(${bv},${bv},${bv})`
      bc.fillRect(x, y, 2.5, 2.5)
    }
  } else if (pattern === 'temba') {
    // 16 vertical fluted half-round louvers across 256px (represents ~600mm width)
    const slats = 16
    const sw = size / slats
    for (let i = 0; i < slats; i++) {
      const x = i * sw
      const grad = mc.createLinearGradient(x, 0, x + sw, 0)
      grad.addColorStop(0, 'rgba(35,28,22,0.22)')
      grad.addColorStop(0.28, 'rgba(255,255,255,0.12)')
      grad.addColorStop(0.65, 'rgba(0,0,0,0.02)')
      grad.addColorStop(1, 'rgba(25,20,16,0.28)')
      mc.fillStyle = grad
      mc.fillRect(x, 0, sw, size)

      const bGrad = bc.createLinearGradient(x, 0, x + sw, 0)
      bGrad.addColorStop(0, '#303030')
      bGrad.addColorStop(0.5, '#eaeaea')
      bGrad.addColorStop(1, '#262626')
      bc.fillStyle = bGrad
      bc.fillRect(x, 0, sw, size)
    }
  } else if (pattern === 'wainscot') {
    mc.strokeStyle = 'rgba(0,0,0,0.13)'
    mc.lineWidth = 4
    mc.strokeRect(18, 18, size - 36, size - 36)
    mc.strokeStyle = 'rgba(255,255,255,0.45)'
    mc.lineWidth = 2
    mc.strokeRect(23, 23, size - 46, size - 46)
    bc.strokeStyle = '#ffffff'
    bc.lineWidth = 7
    bc.strokeRect(20, 20, size - 40, size - 40)
    bc.strokeStyle = '#383838'
    bc.lineWidth = 2
    bc.strokeRect(15, 15, size - 30, size - 30)
  } else if (pattern === 'concrete') {
    for (let i = 0; i < 48; i++) {
      const cx = rand() * size
      const cy = rand() * size
      const cr = 18 + rand() * 54
      const v = rand() > 0.45 ? 255 : 40
      const gRad = mc.createRadialGradient(cx, cy, 2, cx, cy, cr)
      gRad.addColorStop(0, `rgba(${v},${v},${v},0.065)`)
      gRad.addColorStop(1, `rgba(${v},${v},${v},0)`)
      mc.fillStyle = gRad
      mc.fillRect(cx - cr, cy - cr, cr * 2, cr * 2)
      const bv = Math.round(108 + rand() * 44)
      bc.fillStyle = `rgba(${bv},${bv},${bv},0.35)`
      bc.beginPath()
      bc.arc(cx, cy, cr * 0.45, 0, Math.PI * 2)
      bc.fill()
    }
  }

  canvasCache.set(mapKey, mapC)
  canvasCache.set(bumpKey, bumpC)
  return { mapC, bumpC }
}

const WP_REPEAT: Record<WallpaperPattern, [number, number]> = {
  silk: [900, 900],
  linen: [750, 750],
  paint: [1000, 1000],
  temba: [640, 2400],
  wainscot: [950, 1150],
  concrete: [1400, 1400],
  custom: [1400, 1400],
}

export function createWallpaperPBR(
  pattern: WallpaperPattern,
  color: string,
  wMm: number,
  hMm: number,
  customImage?: string,
  onReady?: () => void,
): WallpaperPBR {
  const [unitW, unitH] = WP_REPEAT[pattern]
  const rx = Math.max(0.25, wMm / unitW)
  const ry = Math.max(0.25, hMm / unitH)

  if (pattern === 'custom' && customImage) {
    const fallback = getWallpaperCanvases('silk', color)
    const tex = new T.Texture()
    tex.wrapS = T.RepeatWrapping
    tex.wrapT = T.RepeatWrapping
    tex.repeat.set(rx, ry)
    tex.colorSpace = T.SRGBColorSpace
    const img = new Image()
    img.onload = () => {
      tex.image = img
      tex.needsUpdate = true
      onReady?.()
    }
    img.src = customImage
    return {
      map: tex,
      bumpMap: toTex(fallback.bumpC, false, rx, ry),
      roughness: 0.78,
      bumpScale: 0.004,
      repeatMm: [unitW, unitH],
    }
  }

  const { mapC, bumpC } = getWallpaperCanvases(pattern, color)
  return {
    map: toTex(mapC, true, rx, ry),
    bumpMap: toTex(bumpC, false, rx, ry),
    roughness: pattern === 'temba' ? 0.62 : pattern === 'paint' ? 0.88 : pattern === 'concrete' ? 0.72 : 0.82,
    bumpScale: pattern === 'temba' ? 0.016 : pattern === 'wainscot' ? 0.012 : 0.005,
    repeatMm: [unitW, unitH],
  }
}

export function parseTileSize(size: TileSize): [number, number] {
  const [a, b] = size.split('x').map(Number)
  return [a || 600, b || 600]
}

function getTileCanvases(
  pattern: TilePattern,
  size: TileSize,
  color: string,
  groutColor: string,
  groutWidthMm: number,
) {
  const key = `tl:${pattern}:${size}:${color}:${groutColor}:${groutWidthMm.toFixed(1)}`
  const mKey = `${key}:m`
  const bKey = `${key}:b`
  const rKey = `${key}:r`
  const cm = canvasCache.get(mKey)
  const cb = canvasCache.get(bKey)
  const cr = canvasCache.get(rKey)
  if (cm && cb && cr) return { mapC: cm, bumpC: cb, roughC: cr }

  const W = 128
  const H = 128
  const mapC = makeCanvas(W, H)
  const bumpC = makeCanvas(W, H)
  const roughC = makeCanvas(W, H)
  const mc = mapC.getContext('2d')!
  const bc = bumpC.getContext('2d')!
  const rc = roughC.getContext('2d')!
  const rand = seeded(key.length * 97 + color.charCodeAt(1) * 13)

  mc.fillStyle = color
  mc.fillRect(0, 0, W, H)
  bc.fillStyle = '#e0e0e0'
  bc.fillRect(0, 0, W, H)
  // Brighter = rougher grout, darker = sleek tile face
  const faceR = pattern === 'marble' ? '#3a3a3a' : pattern === 'subway' ? '#464646' : '#787878'
  rc.fillStyle = faceR
  rc.fillRect(0, 0, W, H)

  if (pattern === 'porcelain') {
    for (let i = 0; i < 40; i++) {
      const x = rand() * W
      const y = rand() * H
      const rad = 12 + rand() * 44
      const v = rand() > 0.5 ? 255 : 40
      mc.fillStyle = `rgba(${v},${v},${v},0.032)`
      mc.beginPath()
      mc.arc(x, y, rad, 0, Math.PI * 2)
      mc.fill()
    }
  } else if (pattern === 'marble') {
    for (let v = 0; v < 7; v++) {
      mc.strokeStyle = v % 2 === 0 ? 'rgba(130,126,120,0.24)' : 'rgba(255,255,255,0.34)'
      mc.lineWidth = 1 + rand() * 2.4
      mc.beginPath()
      let x = rand() * W
      let y = rand() * H
      mc.moveTo(x, y)
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.3) * 70
        y += (rand() - 0.3) * 70
        mc.lineTo(x, y)
      }
      mc.stroke()
    }
  } else if (pattern === 'terrazzo') {
    const chips = ['#6b6761', '#a68970', '#ffffff', '#4a535c', '#c9a684']
    for (let i = 0; i < 190; i++) {
      mc.fillStyle = chips[i % chips.length]
      mc.globalAlpha = 0.55 + rand() * 0.35
      mc.beginPath()
      const cx = rand() * W
      const cy = rand() * H
      const s = 2.2 + rand() * 5.2
      mc.moveTo(cx, cy)
      mc.lineTo(cx + s, cy + (rand() - 0.5) * s)
      mc.lineTo(cx + s * 0.4, cy + s)
      mc.closePath()
      mc.fill()
    }
    mc.globalAlpha = 1
  }

  const [tw, th] = parseTileSize(size)
  const cols = pattern === 'mosaic' ? 6 : pattern === 'subway' ? 2 : 1
  const rows = pattern === 'mosaic' ? 6 : pattern === 'subway' ? 4 : 1
  const gx = groutWidthMm * W / tw
  const gy = groutWidthMm * H / th
  function joint(ctx: CanvasRenderingContext2D, tint: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = tint
    ctx.fillRect(x - gx / 2, y, gx, h)
    ctx.fillRect(x, y - gy / 2, w, gy)
    if (y + h >= H - 0.001) ctx.fillRect(x, H - gy / 2, w, gy)
  }

  for (let r = 0; r < rows; r++) {
    const y0 = (r * H) / rows
    const cellH = H / rows
    const shift = pattern === 'subway' && r % 2 === 1 ? W / (cols * 2) : 0
    for (let c = -1; c <= cols; c++) {
      const x0 = (c * W) / cols + shift
      const cellW = W / cols
      // Slight per-tile shade variation for natural ceramic look
      mc.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)'
      mc.fillRect(x0, y0, cellW, cellH)
      joint(mc, groutColor, x0, y0, cellW, cellH)
      joint(bc, '#383838', x0, y0, cellW, cellH)
      joint(rc, '#ececec', x0, y0, cellW, cellH)
    }
  }

  canvasCache.set(mKey, mapC)
  canvasCache.set(bKey, bumpC)
  canvasCache.set(rKey, roughC)
  return { mapC, bumpC, roughC }
}

export function createTilePBR(
  pattern: TilePattern,
  size: TileSize,
  color: string,
  groutColor: string,
  groutWidthMm: number,
  wMm: number,
  hMm: number,
  gloss = 0.25,
  photo?: string,
  onReady?: () => void,
): TilePBR {
  const [tw, th] = parseTileSize(size)
  const { mapC, bumpC, roughC } = getTileCanvases(pattern, size, color, groutColor, groutWidthMm)
  const rx = wMm / tw
  const ry = hMm / th
  const map = toTex(mapC, true, rx, ry)
  if(photo){
    const img=new Image()
    let disposed=false
    map.addEventListener('dispose',()=>{disposed=true})
    img.onload=()=>{
      if(disposed)return
      const canvas=makeCanvas(512,512),ctx=canvas.getContext('2d')!
      ctx.fillStyle=groutColor
      ctx.fillRect(0,0,512,512)
      const x=256*groutWidthMm/tw,y=256*groutWidthMm/th
      ctx.drawImage(img,x,y,512-2*x,512-2*y)
      map.image=canvas
      map.needsUpdate=true
      onReady?.()
    }
    img.src=photo
  }
  return {
    map,
    bumpMap: toTex(bumpC, false, rx, ry),
    roughnessMap: toTex(roughC, false, rx, ry),
    roughness: Math.max(0.18, 0.72 - gloss * 0.48),
    bumpScale: 0.008,
    clearcoat: pattern === 'marble' || pattern === 'subway' ? Math.max(0.45, gloss) : gloss * 0.65,
    repeatMm: [tw, th],
  }
}

export function createWoodBumpMap(rx = 1, ry = 1) {
  const key = 'wood:bump'
  let canvas = canvasCache.get(key)
  if (!canvas) {
    canvas = makeCanvas(128, 128)
    const c = canvas.getContext('2d')!
    const rand = seeded(409)
    c.fillStyle = '#8a8a8a'
    c.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 320; i++) {
      const bv = Math.round(115 + rand() * 48)
      c.fillStyle = `rgb(${bv},${bv},${bv})`
      c.fillRect(rand() * 128, rand() * 128, 16 + rand() * 48, 1.5)
    }
    canvasCache.set(key, canvas)
  }
  return toTex(canvas, false, rx, ry)
}

// UI swatches use the same base-color canvas and physical repeat as the editor.
// These are material samples, not a claim of matching Cycles illumination.
export function materialSwatch(kind:'wallpaper'|'tile',variant:string,color:string,size:TileSize='600x600',grout='#dad4ca',gap=2):string|undefined {
  if(typeof document==='undefined')return
  let source:HTMLCanvasElement, repeat:[number,number]
  if(kind==='wallpaper'){
    if(variant==='custom'||!Object.hasOwn(WP_REPEAT,variant))return
    const pattern=variant as WallpaperPattern
    source=getWallpaperCanvases(pattern,color).mapC
    repeat=WP_REPEAT[pattern]
  }else{
    if(!['porcelain','marble','terrazzo','subway','mosaic'].includes(variant))return
    source=getTileCanvases(variant as TilePattern,size,color,grout,gap).mapC
    repeat=parseTileSize(size)
  }
  const canvas=makeCanvas(288,184),ctx=canvas.getContext('2d')
  if(!ctx)return
  const w=288*repeat[0]/1200,h=288*repeat[1]/1200
  if(w<=0||h<=0)return
  for(let y=0;y<184;y+=h)for(let x=0;x<288;x+=w)ctx.drawImage(source,x,y,w,h)
  return canvas.toDataURL('image/png')
}

export type FurnitureSurface =
  | 'oak'
  | 'cloth'
  | 'rug'
  | 'leather'
  | 'china'
  | 'stone'
  | 'rattan'
  | 'foliage'
  | 'metal'
  | 'painted'
  | 'furniture-glass'
  | 'mirror'
  | 'screen'

type SharedSurfaceMaps = {
  map?: T.Texture
  bumpMap?: T.Texture
  bumpScale: number
}

const sharedSurfaceCache = new Map<string, SharedSurfaceMaps>()
const sharedShadowCache = new Map<boolean, T.Texture>()

function sharedTex(canvas: HTMLCanvasElement, srgb: boolean, rx: number, ry: number) {
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(rx, ry)
  tex.anisotropy = 4
  if (srgb) tex.colorSpace = T.SRGBColorSpace
  tex.userData.shared = true
  tex.needsUpdate = true
  return tex
}

function getSharedSurfaceMaps(surface: FurnitureSurface): SharedSurfaceMaps | undefined {
  if (typeof document === 'undefined') return undefined
  if (sharedSurfaceCache.has(surface)) return sharedSurfaceCache.get(surface)!

  let res: SharedSurfaceMaps = { bumpScale: 0 }
  if (surface === 'oak') {
    const S = 256
    const mapC = makeCanvas(S, S)
    const bumpC = makeCanvas(S, S)
    const mc = mapC.getContext('2d')!
    const bc = bumpC.getContext('2d')!
    const rand = seeded(811)
    mc.fillStyle = '#fcfbfa'
    mc.fillRect(0, 0, S, S)
    bc.fillStyle = '#808080'
    bc.fillRect(0, 0, S, S)
    for (let y = 0; y < S; y++) {
      const wave = Math.sin((y / S) * Math.PI * 10) * 0.5 + Math.sin((y / S) * Math.PI * 26 + 1.1) * 0.3
      const v = Math.round(247 + wave * 8 + (rand() - 0.5) * 6)
      mc.fillStyle = `rgb(${v},${Math.max(228, v - 3)},${Math.max(220, v - 7)})`
      mc.fillRect(0, y, S, 1)
      const bv = Math.round(128 + wave * 20)
      bc.fillStyle = `rgb(${bv},${bv},${bv})`
      bc.fillRect(0, y, S, 1)
    }
    for (let i = 0; i < 620; i++) {
      const x = rand() * S
      const y = rand() * S
      const len = 18 + rand() * 72
      const dark = rand() > 0.38
      mc.fillStyle = dark ? 'rgba(95,62,32,0.065)' : 'rgba(255,255,255,0.07)'
      mc.fillRect(x, y, len, 1.2)
      bc.fillStyle = dark ? 'rgba(62,62,62,0.45)' : 'rgba(195,195,195,0.35)'
      bc.fillRect(x, y, len, 1.2)
    }
    res = { map: sharedTex(mapC, true, 2.2, 2.2), bumpMap: sharedTex(bumpC, false, 2.2, 2.2), bumpScale: 0.0032 }
  } else if (surface === 'cloth' || surface === 'rug') {
    const S = 128
    const isRugSurf = surface === 'rug'
    const mapC = makeCanvas(S, S)
    const bumpC = makeCanvas(S, S)
    const mc = mapC.getContext('2d')!
    const bc = bumpC.getContext('2d')!
    const rand = seeded(isRugSurf ? 1907 : 1201)
    mc.fillStyle = '#fafafa'
    mc.fillRect(0, 0, S, S)
    bc.fillStyle = '#808080'
    bc.fillRect(0, 0, S, S)
    const step = isRugSurf ? 4 : 3
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const cross = ((x / step + y / step) & 1) === 0
        const jitter = (rand() - 0.5) * (isRugSurf ? 20 : 12)
        const mv = Math.max(222, Math.min(255, Math.round((cross ? 252 : 242) + jitter * 0.5)))
        mc.fillStyle = `rgb(${mv},${mv},${mv})`
        mc.fillRect(x, y, step, step)
        const bv = Math.max(55, Math.min(210, Math.round((cross ? 156 : 102) + jitter * 1.4)))
        bc.fillStyle = `rgb(${bv},${bv},${bv})`
        bc.fillRect(x, y, step - 0.5, step - 0.5)
      }
    }
    const rep = isRugSurf ? 14 : 9
    res = {
      map: sharedTex(mapC, true, rep, rep),
      bumpMap: sharedTex(bumpC, false, rep, rep),
      bumpScale: isRugSurf ? 0.0075 : 0.0038,
    }
  } else if (surface === 'leather') {
    const S = 128
    const bumpC = makeCanvas(S, S)
    const bc = bumpC.getContext('2d')!
    const rand = seeded(3301)
    bc.fillStyle = '#7c7c7c'
    bc.fillRect(0, 0, S, S)
    for (let i = 0; i < 1100; i++) {
      const cx = rand() * S
      const cy = rand() * S
      const r = 1.3 + rand() * 2.3
      const bv = Math.round(135 + rand() * 60)
      bc.fillStyle = `rgba(${bv},${bv},${bv},0.65)`
      bc.beginPath()
      bc.arc(cx, cy, r, 0, Math.PI * 2)
      bc.fill()
    }
    res = { bumpMap: sharedTex(bumpC, false, 8, 8), bumpScale: 0.0026 }
  } else if (surface === 'rattan') {
    const S = 128
    const mapC = makeCanvas(S, S)
    const bumpC = makeCanvas(S, S)
    const mc = mapC.getContext('2d')!
    const bc = bumpC.getContext('2d')!
    mc.fillStyle = '#fcfaf5'
    mc.fillRect(0, 0, S, S)
    bc.fillStyle = '#9e9e9e'
    bc.fillRect(0, 0, S, S)
    const cell = 16
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        // Woven cane octagonal hole
        mc.fillStyle = 'rgba(72,50,28,0.34)'
        bc.fillStyle = '#303030'
        mc.beginPath()
        mc.arc(x + cell * 0.5, y + cell * 0.5, cell * 0.24, 0, Math.PI * 2)
        mc.fill()
        bc.beginPath()
        bc.arc(x + cell * 0.5, y + cell * 0.5, cell * 0.25, 0, Math.PI * 2)
        bc.fill()
        mc.strokeStyle = 'rgba(255,250,238,0.45)'
        mc.lineWidth = 2.2
        mc.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
        bc.strokeStyle = '#dcdcdc'
        bc.lineWidth = 2.4
        bc.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
      }
    }
    res = { map: sharedTex(mapC, true, 5, 5), bumpMap: sharedTex(bumpC, false, 5, 5), bumpScale: 0.0055 }
  } else if (surface === 'stone' || surface === 'china') {
    const S = 128
    const isStone = surface === 'stone'
    const mapC = makeCanvas(S, S)
    const bumpC = makeCanvas(S, S)
    const mc = mapC.getContext('2d')!
    const bc = bumpC.getContext('2d')!
    const rand = seeded(isStone ? 5107 : 6203)
    mc.fillStyle = '#fdfcfb'
    mc.fillRect(0, 0, S, S)
    bc.fillStyle = '#848484'
    bc.fillRect(0, 0, S, S)
    for (let i = 0; i < (isStone ? 280 : 120); i++) {
      const x = rand() * S
      const y = rand() * S
      const w = isStone ? 4 + rand() * 22 : 1.5 + rand() * 2.2
      const h = isStone ? 1.2 + rand() * 2.6 : 1.5 + rand() * 2.2
      const dark = rand() > 0.35
      mc.fillStyle = dark
        ? `rgba(85,74,62,${isStone ? 0.085 : 0.03})`
        : `rgba(255,255,255,${isStone ? 0.08 : 0.04})`
      mc.fillRect(x, y, w, h)
      bc.fillStyle = dark ? (isStone ? '#4c4c4c' : '#6e6e6e') : '#a6a6a6'
      bc.fillRect(x, y, w, h)
    }
    res = {
      map: sharedTex(mapC, true, 3, 3),
      bumpMap: sharedTex(bumpC, false, 3, 3),
      bumpScale: isStone ? 0.0045 : 0.0009,
    }
  } else if (surface === 'foliage') {
    const S = 128
    const bumpC = makeCanvas(S, S)
    const bc = bumpC.getContext('2d')!
    bc.fillStyle = '#7e7e7e'
    bc.fillRect(0, 0, S, S)
    bc.strokeStyle = '#bdbdbd'
    bc.lineWidth = 2.4
    bc.beginPath()
    bc.moveTo(S * 0.5, 0)
    bc.lineTo(S * 0.5, S)
    bc.stroke()
    bc.lineWidth = 1.4
    for (let y = 10; y < S; y += 12) {
      bc.beginPath()
      bc.moveTo(S * 0.5, y)
      bc.lineTo(8, Math.max(0, y - 16))
      bc.moveTo(S * 0.5, y)
      bc.lineTo(S - 8, Math.max(0, y - 16))
      bc.stroke()
    }
    res = { bumpMap: sharedTex(bumpC, false, 1, 1), bumpScale: 0.0022 }
  } else if (surface === 'metal') {
    const S = 128
    const bumpC = makeCanvas(S, S)
    const bc = bumpC.getContext('2d')!
    const rand = seeded(7717)
    bc.fillStyle = '#808080'
    bc.fillRect(0, 0, S, S)
    for (let y = 0; y < S; y++) {
      const bv = Math.round(118 + rand() * 20)
      bc.fillStyle = `rgb(${bv},${bv},${bv})`
      bc.fillRect(0, y, S, 1)
    }
    res = { bumpMap: sharedTex(bumpC, false, 4, 4), bumpScale: 0.0008 }
  }

  sharedSurfaceCache.set(surface, res)
  return res
}

export function createFurniturePBRMaterial(
  color: string,
  surface: FurnitureSurface,
  opts: {
    roughness?: number
    metalness?: number
    opacity?: number
    clearcoat?: number
    sheen?: number
    doubleSided?: boolean
  } = {},
): T.MeshStandardMaterial {
  const glass = surface === 'furniture-glass'
  const mirror = surface === 'mirror'
  const screen = surface === 'screen'
  const opacity = opts.opacity ?? (glass ? 0.25 : 1)
  const transparent = glass || opacity < 1
  const maps = getSharedSurfaceMaps(surface)

  const defaultRoughness: Record<FurnitureSurface, number> = {
    oak: 0.48,
    cloth: 0.86,
    rug: 0.92,
    leather: 0.48,
    china: 0.14,
    stone: 0.46,
    rattan: 0.64,
    foliage: 0.26,
    metal: 0.26,
    painted: 0.4,
    'furniture-glass': 0.05,
    mirror: 0.02,
    screen: 0.12,
  }
  const defaultMetalness: Record<FurnitureSurface, number> = {
    oak: 0.02,
    cloth: 0,
    rug: 0,
    leather: 0.03,
    china: 0.02,
    stone: 0.02,
    rattan: 0.01,
    foliage: 0.01,
    metal: 0.82,
    painted: 0.04,
    'furniture-glass': 0.06,
    mirror: 0.98,
    screen: 0.22,
  }
  const roughness = opts.roughness ?? defaultRoughness[surface]
  const metalness = opts.metalness ?? defaultMetalness[surface]

  const clearcoat =
    opts.clearcoat ??
    (glass || mirror
      ? 1
      : surface === 'china' || screen
        ? 0.88
        : surface === 'foliage'
          ? 0.34
          : surface === 'leather'
            ? 0.14
            : 0)

  const sheen =
    opts.sheen ??
    (surface === 'cloth'
      ? 0.62
      : surface === 'rug'
        ? 0.5
        : 0)

  const envMapIntensity = mirror
    ? 1.55
    : glass
      ? 1.38
      : metalness > 0.45
        ? 1.12
        : surface === 'china' || screen
          ? 0.92
          : surface === 'oak' || surface === 'leather'
            ? 0.45
            : 0.26

  const common: T.MeshStandardMaterialParameters = {
    color,
    ...(maps?.map ? { map: maps.map } : {}),
    ...(maps?.bumpMap ? { bumpMap: maps.bumpMap, bumpScale: maps.bumpScale } : {}),
    roughness,
    metalness,
    envMapIntensity,
    transparent,
    opacity,
    depthWrite: !transparent,
    ...(opts.doubleSided ? { side: T.DoubleSide } : {}),
  }

  if (clearcoat > 0 || sheen > 0) {
    const clearcoatRoughness = glass || mirror ? 0.03 : surface === 'china' || screen ? 0.08 : 0.28
    const sheenColor = sheen > 0 ? new T.Color(color).lerp(new T.Color('#ffffff'), 0.35) : undefined
    return new T.MeshPhysicalMaterial({
      ...common,
      ...(clearcoat > 0 ? { clearcoat, clearcoatRoughness } : {}),
      ...(sheen > 0 ? { sheen, sheenRoughness: 0.68, sheenColor } : {}),
    })
  }
  return new T.MeshStandardMaterial(common)
}

export function createContactShadowTexture(round: boolean): T.Texture | undefined {
  if (typeof document === 'undefined') return undefined
  if (sharedShadowCache.has(round)) return sharedShadowCache.get(round)!
  const S = 128
  const c = makeCanvas(S, S)
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, S, S)
  if (round) {
    const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.08, S / 2, S / 2, S * 0.48)
    g.addColorStop(0, 'rgba(36, 26, 16, 0.44)')
    g.addColorStop(0.52, 'rgba(38, 28, 18, 0.22)')
    g.addColorStop(0.82, 'rgba(42, 31, 20, 0.06)')
    g.addColorStop(1, 'rgba(42, 31, 20, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  } else {
    for (const [inset, blur, alpha] of [
      [22, 18, 0.22],
      [17, 11, 0.17],
      [14, 6, 0.11],
    ] as const) {
      ctx.save()
      ctx.shadowColor = `rgba(34, 24, 15, ${alpha})`
      ctx.shadowBlur = blur
      ctx.fillStyle = `rgba(34, 24, 15, ${alpha * 0.85})`
      ctx.beginPath()
      ctx.roundRect(inset, inset, S - inset * 2, S - inset * 2, 18)
      ctx.fill()
      ctx.restore()
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.userData.shared = true
  tex.needsUpdate = true
  sharedShadowCache.set(round, tex)
  return tex
}
