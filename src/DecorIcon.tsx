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
      ) : k === 'rubberTree' ? (
        <>
          <path d="M50 56V14M50 45L36 28M50 38L65 23" stroke="#573d2c" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M50 9l-2 7h4Z" fill="#aa463b" />
          {[
            [50, 18, 0],
            [35, 25, -36],
            [65, 22, 34],
            [34, 38, -28],
            [66, 35, 30],
            [44, 31, -12],
            [57, 43, 22],
          ].map(([cx, cy, rot], i) => (
            <g key={i} transform={`translate(${cx} ${cy}) rotate(${rot})`}>
              <ellipse rx="7.2" ry="11" fill={i % 2 ? '#234c30' : '#183a23'} />
              <path d="M0 -8V8" stroke="#9d6d5c" strokeWidth="1.1" />
            </g>
          ))}
          <ellipse cx="50" cy="74.5" rx="17" ry="3" fill="#dbd7cf" />
          <path d="M35 51h30l-3 23H38Z" fill={color} stroke="#cbc6bc" strokeWidth="1.8" />
          <ellipse cx="50" cy="51.5" rx="15" ry="2.6" fill="#34271d" />
          <path d="M40 55v16" stroke="#fff" strokeWidth="2.2" opacity=".75" strokeLinecap="round" />
        </>
      ) : k === 'hangingPlanter' ? (
        <>
          <circle cx="50" cy="8" r="3" stroke="#b8945d" strokeWidth="2" />
          <path d="M50 11L35 36M50 11v25M50 11L65 36" stroke="#bfb199" strokeWidth="1.6" />
          <path d="M33 36h34a17 15 0 0 1-34 0Z" fill={color} stroke="#beb5a6" strokeWidth="1.8" />
          <path d="M36 39Q27 53 31 70M45 41Q41 58 43 74M56 41Q60 57 57 73M64 39Q73 53 68 69" stroke="#3f6b3a" strokeWidth="2" fill="none" />
          {[
            [29, 49],
            [31, 63],
            [42, 55],
            [43, 69],
            [58, 54],
            [57, 68],
            [70, 50],
            [68, 63],
            [42, 34],
            [58, 34],
          ].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="4.2" ry="5.6" fill={i % 2 ? '#457642' : '#2d5834'} />
          ))}
        </>
      ) : k === 'ceramicVaseSet' ? (
        <>
          <ellipse cx="50" cy="69" rx="34" ry="5.5" fill="#d7cbb9" />
          <path d="M58 15Q63 26 59 38M63 13Q67 25 61 38" stroke="#9d815e" strokeWidth="1.6" />
          <ellipse cx="58" cy="14" rx="2.6" ry="5" fill="#e6dcc8" />
          <ellipse cx="64" cy="13" rx="2.5" ry="4.8" fill="#e6dcc8" />
          <path d="M53 35h13l3 32H50Z" fill="#dfd5c5" stroke="#bfb4a2" strokeWidth="1.6" />
          <circle cx="35" cy="52" r="13" fill="none" stroke={color} strokeWidth="7" />
          <rect x="32" y="32" width="6" height="6" rx="1.5" fill={color} />
          <circle cx="49" cy="60" r="8.5" fill="#ba7557" />
        </>
      ) : k === 'chaiseSofa' ? (
        <>
          <path d="M18 62v9M82 62v9" stroke="#8c6745" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="14" y="30" width="46" height="18" rx="7" fill={color} stroke="#c2b9a9" strokeWidth="1.8" />
          <rect x="11" y="44" width="78" height="18" rx="7" fill={color} stroke="#bdb3a3" strokeWidth="2" />
          <ellipse cx="22" cy="43" rx="6" ry="7.5" fill="#ded5c5" stroke="#bfb5a5" strokeWidth="1.5" />
        </>
      ) : k === 'wishboneChair' ? (
        <>
          <path d="M33 45L29 73M67 45L71 73M37 22v50M63 22v50" stroke={color} strokeWidth="3" strokeLinecap="round" />
          <path d="M27 25Q50 14 73 25" stroke={color} strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M50 44V30M50 31L42 20M50 31L58 20" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
          <rect x="30" y="43" width="40" height="6" rx="2.5" fill="#e5d0aa" stroke={color} strokeWidth="1.5" />
        </>
      ) : k === 'velvetBench' ? (
        <>
          <rect x="20" y="61" width="60" height="7" rx="2" fill="#b8945c" />
          <rect x="13" y="35" width="74" height="27" rx="13" fill={color} stroke="#ab9b8a" strokeWidth="2" />
          <path d="M31 36v25M43 36v25M57 36v25M69 36v25" stroke="#9e8e7d" strokeWidth="1.6" opacity=".65" />
        </>
      ) : k === 'roundDining' ? (
        <>
          <ellipse cx="50" cy="70" rx="19" ry="4.5" fill={color} stroke="#bfb8ad" strokeWidth="1.6" />
          <path d="M42 26h16l5 43H37Z" fill={color} stroke="#c2bbb0" strokeWidth="1.8" />
          <ellipse cx="50" cy="23" rx="36" ry="9" fill={color} stroke="#b6afa4" strokeWidth="2.2" />
        </>
      ) : k === 'glassCoffeeTable' ? (
        <>
          <rect x="16" y="30" width="68" height="36" rx="4" stroke="#acb6bf" strokeWidth="2.8" fill="none" />
          <rect x="22" y="49" width="56" height="5" rx="1.5" fill="#8b6443" />
          <ellipse cx="50" cy="30" rx="36" ry="7" fill={color} opacity=".72" stroke="#94a5b0" strokeWidth="2" />
        </>
      ) : k === 'consoleDesk' ? (
        <>
          <path d="M20 34v39M80 34v39M26 34v35M74 34v35" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="21" y="57" width="58" height="4" rx="1.5" fill={color} opacity=".85" />
          <rect x="14" y="22" width="72" height="13" rx="2.5" fill={color} />
          <path d="M50 23v11" stroke="#855f3c" strokeWidth="1.6" />
          <circle cx="33" cy="28.5" r="1.8" fill="#c7a165" />
          <circle cx="67" cy="28.5" r="1.8" fill="#c7a165" />
        </>
      ) : k === 'openBookshelf' ? (
        <>
          <path d="M24 8v66M76 8v66" stroke="#2f3238" strokeWidth="3" strokeLinecap="round" />
          {[16, 34, 52, 68].map((y) => (
            <rect key={y} x="20" y={y} width="60" height="4" rx="1.5" fill={color} />
          ))}
          <rect x="29" y="22" width="5" height="12" fill="#c26b4a" />
          <rect x="35" y="24" width="5" height="10" fill="#4a6765" />
          <rect x="41" y="21" width="5" height="13" fill="#dfd5c3" />
          <rect x="57" y="40" width="5" height="12" fill="#334454" />
          <rect x="63" y="41" width="5" height="11" fill="#c9a15e" />
          <ellipse cx="38" cy="13.5" rx="7" ry="3" fill="#ece5d9" />
        </>
      ) : k === 'trolleyCart' ? (
        <>
          <path d="M24 17v49M74 23v43M17 17h9" stroke="#aeb7c0" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="23" y="27" width="52" height="6" rx="2" fill={color} stroke="#b6afa4" strokeWidth="1.5" />
          <rect x="23" y="51" width="52" height="6" rx="2" fill={color} stroke="#b6afa4" strokeWidth="1.5" />
          <rect x="34" y="15" width="7" height="12" rx="2" fill="#355245" />
          <rect x="52" y="21" width="7" height="6" rx="1.5" fill="#f5f1e9" stroke="#bfb8ac" strokeWidth="1.2" />
          <circle cx="25" cy="70" r="4.5" fill="#2a2d32" />
          <circle cx="73" cy="70" r="4.5" fill="#2a2d32" />
        </>
      ) : k === 'linearPendant' ? (
        <>
          <rect x="38" y="8" width="24" height="4" rx="1.5" fill="#2d3036" />
          <path d="M28 12v32M72 12v32" stroke="#454952" strokeWidth="1.6" />
          <rect x="10" y="44" width="80" height="7" rx="3" fill={color} />
          <rect x="14" y="51" width="72" height="4" rx="2" fill="#ffe4a8" />
        </>
      ) : k === 'pleatedLamp' ? (
        <>
          <path d="M38 14h24l13 24H25Z" fill={color} stroke="#c8beab" strokeWidth="1.8" />
          <path d="M38 14l-6 24M44 14l-3 24M50 14v24M56 14l3 24M62 14l6 24" stroke="#cfc4b0" strokeWidth="1.3" />
          <rect x="46" y="38" width="8" height="5" fill="#b9955d" />
          <path d="M42 43h16q9 14 4 29H38q-5-15 4-29Z" fill="#dfd6c8" stroke="#bfb5a5" strokeWidth="1.6" />
        </>
      ) : k === 'wallClock' ? (
        <>
          <circle cx="50" cy="40" r="30" fill="#f8f4ec" stroke={color} strokeWidth="4.5" />
          <path d="M50 14v4M50 62v4M24 40h4M72 40h4" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M50 40L39 31M50 40L63 26" stroke="#2a2d33" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="50" cy="40" r="2.6" fill={color} />
        </>
      ) : k === 'layeredRug' ? (
        <>
          <path d="M14 44Q12 20 46 18Q84 16 87 40Q89 63 53 64Q16 66 14 44Z" fill={color} stroke="#c2b8a8" strokeWidth="2" />
          <path d="M28 45Q27 28 53 27Q76 26 77 42Q78 56 53 56Q29 57 28 45Z" fill="#f1ece2" opacity=".88" />
        </>
      ) : k === 'fireplaceConsole' ? (
        <>
          <rect x="14" y="16" width="72" height="7" rx="2" fill={color} stroke="#cbc3b6" strokeWidth="1.8" />
          <rect x="17" y="23" width="66" height="47" fill={color} stroke="#cbc3b6" strokeWidth="1.8" />
          <path d="M35 70V43a15 13 0 0 1 30 0v27Z" fill="#26282d" />
          <ellipse cx="50" cy="63" rx="9" ry="4" fill="#ff9642" />
          <path d="M41 65l18-4M42 61l16 4" stroke="#7b583b" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="13" y="68" width="74" height="6" rx="1.5" fill={color} stroke="#c4bcb0" strokeWidth="1.6" />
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
