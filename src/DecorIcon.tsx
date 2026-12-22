import type { DecorKind } from './decor.ts'

export function DecorIcon({ kind: k, color }: { kind: DecorKind; color: string }) {
  const art = k === 'archPrint',
    vase = k === 'budVase',
    tree = k === 'oliveTree'
  return (
    <svg className="decorIcon" viewBox="0 0 100 80" fill="none" aria-hidden="true">
      {art || k === 'mistPrint' ? (
        <>
          <rect
            x={art ? 23 : 6}
            y={art ? 5 : 14}
            width={art ? 54 : 88}
            height={art ? 70 : 52}
            fill="#f8f0e3"
            stroke="#956940"
            strokeWidth="3"
          />
          <circle cx={art ? 62 : 68} cy={art ? 20 : 29} r="6" fill="#d4945b" />
          {art ? (
            [0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d={`M${30 + i * 4} 64V43a${20 - i * 4} ${20 - i * 4} 0 0 1 ${40 - i * 8} 0V64`}
                stroke={i % 2 ? color : '#834132'}
                strokeWidth="2.6"
              />
            ))
          ) : (
            <>
              <path fill="#bdc6b8" d="M12 35Q28 17 62 40L88 31V60H12Z" />
              <path fill={color} d="M12 48Q32 52 58 37Q73 30 88 45V60H12Z" />
              <path fill="#324b4a" d="M12 51Q22 46 48 51T88 49V60H12Z" />
            </>
          )}
        </>
      ) : k === 'haloMirror' ? (
        <>
          <circle cx="50" cy="40" r="33" fill="#cddbe0" stroke={color} strokeWidth="4" />
          <path fill="#fff" opacity=".6" d="M22 40L49 13H60L23 51ZM32 57L68 21L71 24L35 60Z" />
        </>
      ) : k === 'entrySlider' ? (
        <>
          <rect x="22" y="4" width="56" height="72" fill="#e2eeef" stroke={color} strokeWidth="3" />
          <path d="M40 5V75M60 5V75" stroke={color} strokeWidth="2.4" />
          <path d="M72 35V46" stroke="#b98b51" strokeWidth="3" />
        </>
      ) : k === 'oakScreen' ? (
        <>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
            <rect key={i} x={30 + i * 3.8} y="6" width="2.3" height="68" fill={color} />
          ))}
          <path d="M29 6H71M29 74H71" stroke="#91613c" strokeWidth="4" />
        </>
      ) : (
        <>
          <path
            d="M50 61Q49 29 50 15M50 58Q47 36 29 26M50 49Q56 29 71 20"
            stroke={tree ? '#856039' : '#477046'}
            strokeWidth="2"
          />
          {Array.from({ length: tree ? 32 : vase ? 9 : 6 }, (_, i) => {
            const a = i * 2.4,
              r = Math.sqrt((i + 1) / 32)
            return (
              <ellipse
                key={i}
                rx={tree ? 3 : vase ? 3 : 7}
                ry={tree ? 6 : vase ? 7 : 15}
                fill={['#33563a', '#6d854e', '#4f7445'][i % 3]}
                transform={
                  tree
                    ? `translate(${50 + 26 * r * Math.cos(a)} ${24 + 18 * r * Math.sin(a)}) rotate(${i * 41})`
                    : `translate(${[50, 31, 68, 38, 61, 53, 24, 72, 43][i]} ${[16, 27, 19, 39, 36, 25, 21, 12, 16][i]}) rotate(${[9, -45, 44, -56, 55, 18, -12, 33, -45][i]})`
                }
              />
            )
          })}
          <path
            fill={color}
            d={vase ? 'M45 43H55V52Q73 70 56 76H44Q27 70 45 52Z' : 'M34 53H66L62 75Q50 78 38 75Z'}
          />
          <path
            stroke="#53351c"
            opacity=".27"
            strokeWidth="3"
            d={vase ? 'M44 56Q33 73 47 73' : 'M36 56H64'}
          />
        </>
      )}
    </svg>
  )
}
