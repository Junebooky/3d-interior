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
