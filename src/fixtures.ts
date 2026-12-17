import { offset, type Part, type House } from './architecture.ts'
import { bathBounds } from './finishes.ts'
import type { Fixtures } from './fixture-options.ts'

// A render-only layer in plan mm. Keep the editable solids and owners untouched.
export function fixtureParts(h: House, choices: Fixtures = {}): Part[] {
  const removed = new Set<string>(),
    extra: Part[] = []
  const enabled = (k: keyof Fixtures) => choices[k] && choices[k] !== 'standard'
  const sign = h.mirrored ? -1 : 1
  for (const b of h.builtIns) {
    if (b.hidden || !/^(main|en)-(basin|wc|tub)$/.test(b.id)) continue
    const side = b.id.startsWith('en-')
    const angle = b.a + (side ? -90 * sign : 0)
    // Local +Y points from the wall toward the person using the fixture.
    const w = side ? b.d : b.w,
      d = side ? b.w : b.d,
      H = b.h
    const cut = (suffix: string) => removed.add(b.id + '.' + suffix)
    function add(
      key: string,
      mat: string,
      x: number,
      y: number,
      z: number,
      width: number,
      depth: number,
      height: number,
      shape = 'box',
      color?: string,
    ) {
      extra.push({
        ...offset(b, angle, x, y),
        id: b.id + '.design-' + key,
        owner: b.id,
        a: angle,
        role: 'fixture',
        mat,
        shape,
        color,
        z,
        w: width,
        d: depth,
        h: height,
      })
    }
    if (b.id.endsWith('wc')) {
      if (!enabled('wc')) continue
      for (const key of ['seat', 'lid', 'tank']) cut(key)
      const hung = choices.wc === 'suspended'
      const base = hung ? H * 0.36 : 0
      add('pedestal', 'china', 0, d * 0.04, base, w * 0.77, d * 0.7, H * 0.75 - base, 'round', b.color)
      add('bowl', 'china', 0, d * 0.07, H * 0.6, w, d * 0.85, H * 0.37, 'round', b.color)
      add('seat', 'china', 0, d * 0.07, H * 0.98, w * 0.97, d * 0.84, H * 0.07, 'round', b.color)
      add(
        'back',
        'china',
        0,
        -d * 0.4,
        base,
        w * 0.9,
        d * 0.2,
        (hung ? H * 0.96 : H * 1.26) - base,
        'box',
        b.color,
      )
      if (hung) {
        add('plate', 'hardware', 0, -d * 0.49, H * 2, w * 0.46, d * 0.02, H * 0.24)
        add('button', 'charcoal', 0, -d * 0.475, H * 2.06, w * 0.29, d * 0.012, H * 0.12)
      } else add('flush', 'hardware', 0, -d * 0.4, H * 1.26, w * 0.17, d * 0.09, H * 0.015, 'round')
      continue
    }
    const tub = b.id === 'main-tub'
    const rim = Math.min(100, H * 0.4),
      base = H - rim
    if (!tub && enabled('basin')) {
      cut('base')
      add('under', 'china', 0, 0, base * 0.88, w * 0.94, d * 0.94, base * 0.12, 'box', b.color)
      if (choices.basin === 'oak') {
        add('body', 'walnut', 0, -d * 0.03, base * 0.3, w * 0.97, d * 0.9, base * 0.58)
        for (const i of [0, 1]) {
          add(
            'drawer' + i,
            'oak',
            0,
            d * 0.44,
            base * (0.3 + i * 0.29),
            w * 0.96,
            d * 0.04,
            base * 0.28,
            'box',
            '#bc9168',
          )
          add(
            'pull' + i,
            'hardware',
            0,
            d * 0.47,
            base * (0.515 + i * 0.29),
            w * 0.32,
            d * 0.02,
            base * 0.017,
          )
        }
      } else
        add('trap', 'hardware', 0, -d * 0.15, base * 0.55, w * 0.085, d * 0.12, base * 0.33, 'round')
    }
    if (tub && enabled('tub')) {
      cut('base')
      cut('recess')
      const skin = choices.tub === 'oak' ? 'oak' : 'stone'
      const px = Math.min(60, w * 0.25),
        py = Math.min(60, d * 0.25)
      add('bottom', 'china', sign * 3, 0, 0, w - 6, d, base * 0.24, 'box', b.color)
      for (const i of [-1, 1]) {
        const inset = i === -sign ? 6 : 0
        add(
          'side' + i * sign,
          'china',
          (i * (w - px - inset)) / 2,
          0,
          base * 0.24,
          px - inset,
          d,
          base * 0.76,
          'box',
          b.color,
        )
        add(
          'end' + i,
          'china',
          0,
          (i * (d - py)) / 2,
          base * 0.24,
          w - 2 * px,
          py,
          base * 0.76,
          'box',
          b.color,
        )
      }
      add('drain', 'steel', 0, -d * 0.32, base * 0.24, w * 0.09, w * 0.09, 2, 'round')
      const n = skin === 'oak' ? 16 : 1
      for (let i = 0; i < n; i++)
        add(
          'apron' + i,
          skin,
          -sign * (w / 2 - 3),
          ((i + 0.5) / n - 0.5) * d,
          0,
          6,
          d / n,
          base,
          'box',
          skin === 'oak' ? (i % 2 ? '#b38d68' : '#b99270') : '#ada8a0',
        )
    }
    if (enabled('tap')) {
      cut('tap')
      const shape = choices.tap === 'round' ? 'round' : 'box',
        r = Math.min(38, w * 0.14, d * 0.09),
        y = -d / 2 + r
      const reach = Math.min(165, d * 0.38)
      add('stem', 'hardware', 0, y, H, r, r, 145, shape)
      add('spout', 'hardware', 0, y + reach / 2, H + 100, r * 0.85, reach, 23)
      add('nozzle', 'hardware', 0, y + reach - r * 0.32, H + 87, r * 0.64, r * 0.64, 16, shape)
      add('lever', 'hardware', 0, y + 18, H + 145, r * 0.78, 70, 9)
    }
  }
  if (enabled('shower'))
    for (const room of h.rooms.filter((r) => r.id === 'bath' || r.id === 'ensuite')) {
      const { x0, x1, y0 } = bathBounds(h, room)
      const tub = h.builtIns.find((b) => b.id === 'main-tub' && !b.hidden)
      const main = room.id === 'bath'
      const x = main && tub ? Math.max(x0 + 145, Math.min(x1 - 145, tub.x)) : (x0 + x1) / 2
      const top = Math.min(h.config.height - 85, 2050)
      function add(
        key: string,
        z: number,
        y: number,
        w: number,
        d: number,
        height: number,
        mat = 'hardware',
        shape = 'box',
      ) {
        extra.push({
          id: (main ? 'main' : 'en') + '-shower.' + key,
          role: 'fixture',
          mat,
          x,
          y: y0 + y,
          z,
          w,
          d,
          h: height,
          a: 0,
          shape,
        })
      }
      const shape = choices.shower === 'round' ? 'round' : 'box'
      add('mixer', 980, 65, 246, 65, 55)
      add('rail', 1035, 58, 23, 23, top - 1035, 'hardware', shape)
      for (const z of [1000, top - 130]) add('mount' + z, z, 33, 32, 50, 32)
      add('arm', top - 20, 203, 24, 310, 20)
      add('neck', top - 64, 350, 26, 26, 44, 'hardware', shape)
      add('head', top - 82, 350, 245, 245, 18, 'hardware', shape)
      add('spray', top - 85, 350, 221, 221, 3, 'charcoal', shape)
    }
  return h.parts.filter((p) => !removed.has(p.id)).concat(extra)
}
