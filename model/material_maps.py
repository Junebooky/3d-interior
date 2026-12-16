"""Deterministic, seamless PBR detail maps including RGB tangent-space normal maps.

Blender bundles NumPy; PNG writing needs only the standard library.
User-supplied reviewed maps in model/assets/materials take precedence.
"""
import math
import struct
import zlib
from pathlib import Path
import numpy as np

SIZE = 1024
VERSION = 'v3'


def _write_png(path: Path, image: np.ndarray, color_type: int):
    h, w = image.shape[:2]

    def chunk(tag, payload):
        return (
            struct.pack('>I', len(payload))
            + tag
            + payload
            + struct.pack('>I', zlib.crc32(tag + payload) & 0xFFFFFFFF)
        )

    rows = b''.join(b'\x00' + image[r].tobytes() for r in range(h))
    path.write_bytes(
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, color_type, 0, 0, 0))
        + chunk(b'IDAT', zlib.compress(rows, 6))
        + chunk(b'IEND', b'')
    )


def png(path: Path, data: np.ndarray):
    arr = np.rint(np.clip(data, 0.0, 1.0) * 255.0).astype(np.uint8)
    color_type = 2 if (arr.ndim == 3 and arr.shape[2] == 3) else 0
    _write_png(path, arr, color_type)


def normalize(a: np.ndarray):
    lo, hi = np.percentile(a, [1, 99])
    return np.clip((a - lo) / max(1e-8, hi - lo), 0.0, 1.0)


def height_to_normal(height: np.ndarray, strength: float = 2.0) -> np.ndarray:
    """Convert seamless 0..1 heightfield into OpenGL tangent-space RGB normal map."""
    h = np.asarray(height, dtype=np.float32)
    # Seamless wrapped Sobel-like central gradient
    dx = (
        (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
        + (np.roll(np.roll(h, -1, axis=0), -1, axis=1) - np.roll(np.roll(h, -1, axis=0), 1, axis=1)) * 0.25
        + (np.roll(np.roll(h, 1, axis=0), -1, axis=1) - np.roll(np.roll(h, 1, axis=0), 1, axis=1)) * 0.25
    )
    dy = (
        (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
        + (np.roll(np.roll(h, -1, axis=1), -1, axis=0) - np.roll(np.roll(h, -1, axis=1), 1, axis=0)) * 0.25
        + (np.roll(np.roll(h, 1, axis=1), -1, axis=0) - np.roll(np.roll(h, 1, axis=1), 1, axis=0)) * 0.25
    )
    nx = -dx * strength * 16.0
    ny = dy * strength * 16.0
    nz = np.ones_like(h)
    inv_len = 1.0 / np.maximum(1e-8, np.sqrt(nx * nx + ny * ny + nz * nz))
    rgb = np.stack([nx * inv_len * 0.5 + 0.5, ny * inv_len * 0.5 + 0.5, nz * inv_len * 0.5 + 0.5], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def noise(rng, x, y, gx, gy):
    """Wrapped smooth value noise for seamless 2D tiling."""
    grid = rng.random((gy, gx), dtype=np.float32)
    X = x * gx
    Y = y * gy
    ix = np.floor(X).astype(int)
    iy = np.floor(Y).astype(int)
    fx = X - ix
    fy = Y - iy
    fx = fx * fx * (3.0 - 2.0 * fx)
    fy = fy * fy * (3.0 - 2.0 * fy)
    return (1.0 - fy) * ((1.0 - fx) * grid[iy % gy, ix % gx] + fx * grid[iy % gy, (ix + 1) % gx]) + fy * (
        (1.0 - fx) * grid[(iy + 1) % gy, ix % gx] + fx * grid[(iy + 1) % gy, (ix + 1) % gx]
    )


def leather(rng, x, y):
    # Fine natural top-grain upholstery cowhide pebble + micro-creases
    cells = 112
    jitter = rng.uniform(0.16, 0.84, (cells, cells, 2)).astype(np.float32)
    X = x * cells
    Y = y * cells
    ix = np.floor(X).astype(int)
    iy = np.floor(Y).astype(int)
    first = np.full(X.shape, np.inf, dtype=np.float32)
    second = first.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            j = jitter[(iy + dy) % cells, (ix + dx) % cells]
            dist = (X - (ix + dx + j[:, :, 0])) ** 2 + (Y - (iy + dy + j[:, :, 1])) ** 2
            second = np.minimum(second, np.maximum(first, dist))
            first = np.minimum(first, dist)
    pore = np.clip((np.sqrt(second) - np.sqrt(first)) / 0.19, 0.0, 1.0)
    micro = noise(rng, x, y, 260, 260)
    crease_a = np.abs(noise(rng, x, y, 26, 26) - 0.5) * 2.0
    crease_b = np.abs(noise(rng, x, y, 44, 44) - 0.5) * 2.0
    creases = np.clip(0.65 * (crease_a ** 0.55) + 0.35 * (crease_b ** 0.65), 0.0, 1.0)
    broad = noise(rng, x, y, 7, 7)
    height = normalize(0.62 * (pore ** 0.68) + 0.20 * creases + 0.12 * micro + 0.06 * broad)
    albedo = np.clip(0.45 + 0.06 * broad + 0.08 * pore + 0.03 * creases, 0.0, 1.0)
    roughness = np.clip(0.36 + 0.28 * (1.0 - pore) + 0.08 * (1.0 - creases) + 0.05 * micro, 0.0, 1.0)
    normal = height_to_normal(height, strength=2.4)
    return (albedo, roughness, height, normal)


def cloth(rng, x, y):
    # Fine woven interior upholstery fabric
    warp = 0.5 + 0.5 * np.sin(math.tau * 144 * x)
    weft = 0.5 + 0.5 * np.sin(math.tau * 144 * y)
    twill = 0.5 + 0.5 * np.cos(math.tau * 72 * (x + y))
    fibers = noise(rng, x, y, 256, 256)
    broad = noise(rng, x, y, 10, 10)
    weave = normalize(0.42 * warp + 0.42 * weft + 0.16 * twill + 0.18 * fibers)
    albedo = np.clip(0.44 + 0.13 * weave + 0.06 * broad, 0.0, 1.0)
    roughness = np.clip(0.70 + 0.20 * (1.0 - weave), 0.0, 1.0)
    height = normalize(0.78 * weave + 0.22 * fibers)
    normal = height_to_normal(height, strength=2.2)
    return (albedo, roughness, height, normal)


def rug(rng, x, y):
    # High-relief woven bouclé / chenille low-pile area rug with subtle heather yarn tufts
    tuft_x = 0.5 + 0.5 * np.sin(math.tau * 96 * x + 0.9 * noise(rng, x, y, 32, 32))
    tuft_y = 0.5 + 0.5 * np.sin(math.tau * 128 * y + 0.9 * noise(rng, x, y, 32, 32))
    loops = (tuft_x * 0.52 + tuft_y * 0.48) ** 0.85
    fuzz = noise(rng, x, y, 320, 320)
    heather = noise(rng, x, y, 64, 64)
    nap = noise(rng, x, y, 8, 8)
    height = normalize(0.64 * loops + 0.24 * fuzz + 0.12 * heather)
    albedo = np.clip(0.42 + 0.16 * heather + 0.10 * loops + 0.06 * nap, 0.0, 1.0)
    roughness = np.clip(0.80 + 0.16 * (1.0 - loops) + 0.04 * fuzz, 0.0, 1.0)
    normal = height_to_normal(height, strength=3.6)
    return (albedo, roughness, height, normal)


def oak(rng, x, y):
    # Realistic semi-satin Korean oak flooring & furniture veneer with open latewood pores
    macro = noise(rng, x, y, 3, 22)
    fibers = noise(rng, x, y, 6, 210)
    pores_raw = noise(rng, x, y, 14, 340)
    pores = np.clip((pores_raw - 0.62) / 0.38, 0.0, 1.0)
    rays = noise(rng, x, y, 28, 96)
    ripple = noise(rng, x, y, 2, 10)
    rings = 0.5 + 0.5 * np.sin(math.tau * (11 * y + 1.55 * ripple + 0.65 * macro))
    cathedral = rings ** 1.35
    texture = normalize(0.42 * cathedral + 0.32 * fibers + 0.16 * macro + 0.10 * rays - 0.22 * pores)
    albedo = np.clip(0.42 + 0.18 * texture - 0.06 * pores, 0.0, 1.0)
    roughness = np.clip(0.24 + 0.20 * (1.0 - texture) + 0.18 * pores, 0.0, 1.0)
    height = normalize(0.75 * texture - 0.35 * pores + 0.15 * fibers)
    normal = height_to_normal(height, strength=1.85)
    return (albedo, roughness, height, normal)


def wall(rng, x, y):
    # Korean silk wallpaper (실크벽지) embossed linen cross-grain
    weave_x = 0.5 + 0.5 * np.sin(math.tau * 196 * x + 0.4 * noise(rng, x, y, 24, 24))
    weave_y = 0.5 + 0.5 * np.cos(math.tau * 112 * y + 0.4 * noise(rng, x, y, 24, 24))
    fine = noise(rng, x, y, 200, 200)
    plaster = noise(rng, x, y, 9, 9)
    tex = normalize(0.42 * fine + 0.32 * weave_x + 0.16 * weave_y + 0.10 * plaster)
    albedo = np.clip(0.48 + 0.05 * tex, 0.0, 1.0)
    roughness = np.clip(0.66 + 0.16 * (1.0 - tex), 0.0, 1.0)
    normal = height_to_normal(tex, strength=1.55)
    return (albedo, roughness, tex, normal)


def stone(rng, x, y):
    # Subtle warm travertine / porcelain stone tile sedimentary veining (for art-wall & countertops)
    band = noise(rng, x, y, 3, 28)
    vein = 0.5 + 0.5 * np.sin(math.tau * (6.0 * y + 1.1 * band + 0.35 * noise(rng, x, y, 8, 16)))
    fine = noise(rng, x, y, 140, 180)
    pitting = np.clip((noise(rng, x, y, 42, 220) - 0.68) / 0.32, 0.0, 1.0)
    tex = normalize(0.46 * vein + 0.30 * band + 0.24 * fine - 0.18 * pitting)
    albedo = np.clip(0.46 + 0.11 * tex - 0.04 * pitting, 0.0, 1.0)
    roughness = np.clip(0.24 + 0.18 * (1.0 - tex) + 0.14 * pitting, 0.0, 1.0)
    normal = height_to_normal(tex, strength=1.35)
    return (albedo, roughness, tex, normal)


def ensure_material_maps(base):
    folder = Path(base) / VERSION
    y, x = (np.mgrid[0:SIZE, 0:SIZE] / SIZE).astype(np.float32)
    specs = [
        ('leather', leather, 1701),
        ('cloth', cloth, 1702),
        ('rug', rug, 1705),
        ('oak', oak, 1703),
        ('wall', wall, 1704),
        ('stone', stone, 1706),
    ]
    keys = ('albedo', 'roughness', 'height', 'normal')
    for name, fn, seed in specs:
        dest = folder / name
        paths = [dest / (key + '.png') for key in keys]
        if all(p.is_file() for p in paths):
            continue
        dest.mkdir(parents=True, exist_ok=True)
        maps = fn(np.random.default_rng(seed), x, y)
        for p, data in zip(paths, maps):
            png(p, data)
    return folder


if __name__ == '__main__':
    import sys

    extra = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
    target = extra[0] if extra else Path(__file__).resolve().parent.parent / 'artifacts/tour/material-maps'
    print(ensure_material_maps(target))
