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
      ) : k === 'archMirror' ? (
        <>
          <path d="M28 74V32a22 22 0 0 1 44 0v42Z" fill="#d3e0e5" stroke={color} strokeWidth="4" />
          <path d="M33 56L62 24M38 66L67 36" stroke="#fff" strokeWidth="3" opacity=".65" />
        </>
      ) : k === 'woodRelief' ? (
        <>
          <rect x="18" y="8" width="64" height="64" fill="#efe4d3" stroke={color} strokeWidth="3.5" />
          <rect x="25" y="15" width="22" height="28" rx="2" fill={color} />
          <rect x="52" y="16" width="23" height="20" rx="2" fill="#d7be9e" />
          <rect x="25" y="48" width="25" height="17" rx="2" fill="#8d623f" />
          <circle cx="62" cy="54" r="11" fill={color} />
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
      ) : k === 'phPendant' ? (
        <>
          <path d="M50 6v20" stroke="#444" strokeWidth="2.2" />
          <ellipse cx="50" cy="48" rx="14" ry="5" fill="#ffe4ab" />
          <path d="M18 42Q50 22 82 42Z" fill={color} stroke="#9d8d78" strokeWidth="1.6" />
          <path d="M26 49Q50 35 74 49Z" fill={color} stroke="#9d8d78" strokeWidth="1.5" />
          <path d="M35 55Q50 46 65 55Z" fill={color} stroke="#9d8d78" strokeWidth="1.4" />
        </>
      ) : k === 'mushroomLamp' ? (
        <>
          <ellipse cx="50" cy="40" rx="24" ry="8" fill="#ffe5b0" opacity=".7" />
          <path d="M22 39a28 24 0 0 1 56 0Z" fill={color} stroke="#9e835c" strokeWidth="2" />
          <path d="M43 39h14l4 31H39Z" fill={color} stroke="#9e835c" strokeWidth="1.8" />
        </>
      ) : k === 'arcFloorLamp' ? (
        <>
          <rect x="20" y="60" width="16" height="14" rx="2" fill={color} stroke="#8f8372" strokeWidth="1.8" />
          <path d="M28 60V28Q28 10 56 10Q76 10 76 28" stroke="#b8955e" strokeWidth="2.8" fill="none" />
          <path d="M62 34a14 12 0 0 1 28 0Z" fill="#b8955e" />
          <circle cx="76" cy="35" r="4" fill="#ffe4a8" />
        </>
      ) : k === 'wallSconce' ? (
        <>
          <circle cx="44" cy="42" r="8" fill={color} />
          <path d="M52 14v54M44 42h12" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="58" cy="36" r="13" fill="#fff7e2" stroke="#e4cfa1" strokeWidth="2" />
        </>
      ) : k === 'boucleChair' ? (
        <>
          <path d="M30 58v14M70 58v14M37 56v12M63 56v12" stroke="#8e6946" strokeWidth="3" strokeLinecap="round" />
          <path d="M22 44a28 24 0 0 1 56 0v12a8 8 0 0 1-8 8H30a8 8 0 0 1-8-8Z" fill={color} stroke="#bfb6a6" strokeWidth="2.2" />
          <ellipse cx="50" cy="49" rx="21" ry="8" fill="#f9f6f0" stroke="#cbc2b3" strokeWidth="1.8" />
        </>
      ) : k === 'rattanBench' ? (
        <>
          <path d="M20 44v26M80 44v26M27 44v22M73 44v22" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
          <rect x="13" y="37" width="74" height="8" rx="3" fill={color} />
          <rect x="18" y="35" width="64" height="4" rx="2" fill="#e5cca3" />
          <ellipse cx="70" cy="32" rx="10" ry="4.5" fill="#eee7db" stroke="#c8bfb0" strokeWidth="1.5" />
        </>
      ) : k === 'travertineTable' ? (
        <>
          <rect x="35" y="24" width="30" height="48" rx="4" fill={color} stroke="#b7ab98" strokeWidth="2" />
          <path d="M41 25v46M47 25v46M53 25v46M59 25v46" stroke="#c2b6a2" strokeWidth="1.4" />
          <ellipse cx="50" cy="22" rx="28" ry="7" fill={color} stroke="#a89c89" strokeWidth="2.2" />
        </>
      ) : k === 'islandStool' ? (
        <>
          <path d="M35 32L29 73M65 32L71 73M40 32L37 69M60 32L63 69" stroke="#2c2f34" strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="50" cy="56" rx="18" ry="4" stroke="#2c2f34" strokeWidth="2.2" />
          <rect x="30" y="25" width="40" height="7" rx="3.5" fill={color} />
          <rect x="32" y="16" width="36" height="8" rx="3" fill={color} opacity=".88" />
        </>
      ) : k === 'knitPouf' ? (
        <>
          <ellipse cx="50" cy="68" rx="22" ry="4" fill="#7f6246" />
          <ellipse cx="50" cy="48" rx="30" ry="20" fill={color} stroke="#bdb3a3" strokeWidth="2.2" />
          <ellipse cx="50" cy="36" rx="22" ry="6" fill="none" stroke="#c4baa9" strokeWidth="1.8" />
        </>
      ) : k === 'rattanCabinet' ? (
        <>
          <path d="M18 58v14M82 58v14" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
          <rect x="12" y="22" width="76" height="37" rx="3" fill={color} />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={17 + i * 23} y="27" width="20" height="27" rx="1.5" fill="#e5cda6" />
          ))}
        </>
      ) : k === 'magazineRack' ? (
        <>
          <path d="M26 24h48L58 52H42Z" fill="#efe7d8" stroke="#cfc4b0" strokeWidth="1.6" />
          <rect x="34" y="13" width="14" height="19" rx="1.5" fill="#b96546" transform="rotate(-8 34 13)" />
          <rect x="50" y="14" width="14" height="18" rx="1.5" fill="#4b6b68" transform="rotate(7 50 14)" />
          <path d="M24 18L72 72M76 18L28 72" stroke={color} strokeWidth="3.6" strokeLinecap="round" />
        </>
      ) : k === 'turntableStand' ? (
        <>
          <path d="M26 58v14M74 58v14" stroke={color} strokeWidth="3" strokeLinecap="round" />
          <rect x="20" y="28" width="60" height="31" rx="2.5" fill={color} />
          <rect x="25" y="33" width="50" height="22" fill="#3a2a1e" />
          <path d="M32 35v18M37 35v18M42 35v18M55 33v22" stroke="#d5b27c" strokeWidth="2.4" />
          <rect x="26" y="19" width="48" height="9" rx="1.5" fill="#26292e" />
          <ellipse cx="46" cy="19" rx="13" ry="3.5" fill="#16181c" stroke="#c5a46d" strokeWidth="1.5" />
        </>
      ) : k === 'bonsaiPine' ? (
        <>
          <ellipse cx="50" cy="67" rx="24" ry="7" fill={color} />
          <path d="M48 63Q36 48 52 36Q60 30 52 22M43 49L30 42M54 36L69 32" stroke="#684a33" strokeWidth="3.4" strokeLinecap="round" />
          <ellipse cx="30" cy="40" rx="12" ry="6" fill="#3b633c" />
          <ellipse cx="69" cy="31" rx="11" ry="5.5" fill="#4c7647" />
          <ellipse cx="50" cy="20" rx="15" ry="7" fill="#2f5633" />
        </>
      ) : (
        <>
          <path
            d="M50 61Q49 29 50 15M50 58Q47 36 29 26M50 49Q56 29 71 20"
            stroke={tree ? '#856039' : '#477046'}
            strokeWidth="2"
          />
          {Array.from({ length: tree ? 32 : vase ? 9 : k === 'monstera' ? 8 : 6 }, (_, i) => {
            const a = i * 2.4,
              r = Math.sqrt((i + 1) / 32)
            return (
              <ellipse
                key={i}
                rx={tree ? 3 : vase ? 3 : k === 'monstera' ? 9 : 7}
                ry={tree ? 6 : vase ? 7 : k === 'monstera' ? 12 : 15}
                fill={['#2d5b3a', '#4d7a45', '#3d6938'][i % 3]}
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
