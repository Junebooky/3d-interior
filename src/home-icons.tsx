import type { Kind } from './project.ts'

export function HomeIcon({ kind }: { kind: Kind }) {
  const wrap = (body: React.ReactNode) => (
    <svg className="home-icon" data-home-icon={kind} viewBox="0 0 48 40" aria-hidden="true">
      {body}
    </svg>
  )
  switch (kind) {
    case 'homeWardrobe1':
      return wrap(
        <>
          <rect x="7" y="4" width="34" height="3" rx="1" fill="#6b5446" />
          <rect x="8" y="6" width="2" height="30" fill="#272b32" />
          <rect x="24" y="6" width="2" height="30" fill="#272b32" />
          <rect x="38" y="6" width="2" height="30" fill="#272b32" />
          <line x1="10" y1="9" x2="38" y2="9" stroke="#272b32" strokeWidth="1.3" />
          <rect x="9.5" y="18" width="15" height="2" rx="0.5" fill="#1e2228" />
          <rect x="9.5" y="20" width="15" height="16" rx="1" fill="#7c6352" />
          {[24, 28, 32].map((y) => (
            <line key={y} x1="10" y1={y} x2="24" y2={y} stroke="#4e3d31" strokeWidth="0.9" />
          ))}
          <rect x="26" y="22" width="12" height="2" fill="#6b5446" />
          <rect x="26" y="34" width="12" height="2" fill="#6b5446" />
        </>,
      )
    case 'homeWardrobe2':
      return wrap(
        <>
          <rect x="4" y="5" width="40" height="30" rx="1.5" fill="#5b4536" />
          <rect x="5.5" y="6.5" width="37" height="27" fill="#2b3038" />
          {[6.2, 15.3, 24.5, 33.6].map((x) => (
            <g key={x}>
              <rect x={x} y="7" width="8.3" height="26" rx="0.6" fill="#46505c" stroke="#181b20" strokeWidth="0.9" />
              <line x1={x + 1.5} y1="10" x2={x + 6.5} y2="29" stroke="#9fb1c4" strokeWidth="1" opacity="0.45" />
            </g>
          ))}
        </>,
      )
    case 'homeSofa':
      return wrap(
        <>
          <rect x="4" y="13" width="40" height="10" rx="2.5" fill="#9a8c79" />
          {[5.5, 14.5, 24.5, 33.5].map((x) => (
            <rect key={x} x={x} y="14" width="8.5" height="8" rx="1.5" fill="#aa9c89" stroke="#7c6f5e" strokeWidth="0.7" />
          ))}
          <rect x="3" y="19" width="42" height="10" rx="2" fill="#b4a692" />
          <rect x="3" y="17" width="4.5" height="12" rx="1.5" fill="#9a8c79" />
          <rect x="40.5" y="17" width="4.5" height="12" rx="1.5" fill="#9a8c79" />
          <rect x="6" y="29" width="2.5" height="4" fill="#3a2f28" />
          <rect x="39.5" y="29" width="2.5" height="4" fill="#3a2f28" />
        </>,
      )
    case 'homeFridge':
      return wrap(
        <>
          <rect x="11" y="3" width="26" height="34" rx="2" fill="#282c32" />
          <rect x="12.2" y="4.5" width="11.3" height="17" rx="1" fill="#d2d9dd" />
          <rect x="24.5" y="4.5" width="11.3" height="17" rx="1" fill="#cfaab4" />
          <rect x="12.2" y="22.8" width="11.3" height="12.7" rx="1" fill="#9ebcd4" />
          <rect x="24.5" y="22.8" width="11.3" height="12.7" rx="1" fill="#aca59c" />
        </>,
      )
    case 'homeRecycleBin':
      return wrap(
        <>
          {[4, 15, 26].map((y) => (
            <g key={y}>
              <rect x="15" y={y} width="18" height="9.5" rx="1.2" fill="#eef1f5" stroke="#c3cad4" strokeWidth="0.9" />
              <rect x="16.5" y={y + 1.5} width="15" height="4.5" rx="0.7" fill="#ffffff" stroke="#d5dce5" strokeWidth="0.7" />
              <line x1="21" y1={y + 3.8} x2="27" y2={y + 3.8} stroke="#636b78" strokeWidth="1" />
            </g>
          ))}
        </>,
      )
    case 'homeBed':
      return wrap(
        <>
          <rect x="9" y="5" width="30" height="11" rx="2" fill="#bba48d" />
          <rect x="9" y="14" width="30" height="21" rx="2" fill="#e5d9cb" />
          <rect x="12" y="13.5" width="10.5" height="5" rx="1.5" fill="#faf7f2" />
          <rect x="25.5" y="13.5" width="10.5" height="5" rx="1.5" fill="#faf7f2" />
          <rect x="9" y="21" width="30" height="13" rx="1.5" fill="#d1bfaa" />
          <rect x="10.5" y="34" width="2.5" height="2.5" fill="#524338" />
          <rect x="35" y="34" width="2.5" height="2.5" fill="#524338" />
        </>,
      )
    case 'homeGamingDesk':
      return wrap(
        <>
          <rect x="6" y="7" width="36" height="3.5" rx="0.8" fill="#23272f" />
          <rect x="14" y="10.5" width="20" height="11" rx="1" fill="#13161b" stroke="#38bdf8" strokeWidth="0.9" />
          <rect x="5" y="23" width="38" height="3.5" rx="1" fill="#1e2229" />
          <line x1="8" y1="26.5" x2="40" y2="26.5" stroke="#38bdf8" strokeWidth="1.2" />
          <rect x="7" y="26.5" width="3" height="10" fill="#1c2026" />
          <rect x="38" y="26.5" width="3" height="10" fill="#1c2026" />
        </>,
      )
    case 'homeGamingMonitor':
      return wrap(
        <>
          <rect x="5" y="7" width="38" height="20" rx="1.5" fill="#14181e" stroke="#2f3642" strokeWidth="1" />
          <rect x="7" y="9" width="34" height="16" rx="0.8" fill="#1e293b" />
          <line x1="9" y1="26" x2="39" y2="26" stroke="#38bdf8" strokeWidth="1.2" />
          <rect x="22" y="27" width="4" height="6" fill="#232830" />
          <path d="M16 34 L24 31 L32 34" fill="none" stroke="#1f242c" strokeWidth="2.2" strokeLinecap="round" />
        </>,
      )
    case 'homeWasherTower':
      return wrap(
        <>
          <rect x="14" y="3" width="20" height="34" rx="1.8" fill="#2d3138" />
          <line x1="14" y1="20" x2="34" y2="20" stroke="#181b20" strokeWidth="1.2" />
          <circle cx="24" cy="11.5" r="5.5" fill="#111318" stroke="#5c6470" strokeWidth="1.1" />
          <circle cx="24" cy="28" r="5.8" fill="#111318" stroke="#5c6470" strokeWidth="1.1" />
          <circle cx="24" cy="4.8" r="1" fill="#cbd5e1" />
          <circle cx="24" cy="21.5" r="1" fill="#cbd5e1" />
        </>,
      )
    case 'homeAirPurifier':
      return wrap(
        <>
          <rect x="12" y="5" width="24" height="30" rx="2.5" fill="#e6e4df" stroke="#c8c6c0" strokeWidth="0.9" />
          <rect x="12.5" y="5.5" width="23" height="5" rx="1.2" fill="#bfc2c7" />
          <line x1="25" y1="7" x2="33" y2="7" stroke="#2ba6ff" strokeWidth="1.4" strokeLinecap="round" />
          {[14.5, 17.5, 20.5, 23.5, 26.5, 29.5, 32.5].map((x) => (
            <line key={x} x1={x} y1="12" x2={x} y2="33" stroke="#1a1d22" strokeWidth="1.4" />
          ))}
        </>,
      )
    case 'homeDishwasher':
      return wrap(
        <>
          <rect x="9" y="6" width="30" height="27" rx="2" fill="#f1f2f4" stroke="#d0d4da" strokeWidth="0.9" />
          <rect x="10" y="7" width="28" height="19.5" rx="1.4" fill="#e6d9ca" />
          <line x1="18" y1="10" x2="30" y2="10" stroke="#9e9284" strokeWidth="1.2" />
          <rect x="10" y="26.5" width="28" height="1.5" fill="#2a2d32" />
        </>,
      )
    case 'homeTv':
      return wrap(
        <>
          <rect x="4" y="8" width="40" height="23" rx="1.2" fill="#111318" stroke="#2c313a" strokeWidth="1.2" />
          <rect x="6" y="10" width="36" height="19" fill="#1c222c" />
          <line x1="21" y1="32.5" x2="27" y2="32.5" stroke="#525a66" strokeWidth="1.5" strokeLinecap="round" />
        </>,
      )
    case 'homeTvStand':
      return wrap(
        <>
          <rect x="3" y="21" width="12" height="9" fill="#d8c1aa" stroke="#b99e84" strokeWidth="0.8" />
          <rect x="33" y="21" width="12" height="9" fill="#d8c1aa" stroke="#b99e84" strokeWidth="0.8" />
          <rect x="14" y="22.5" width="20" height="7.5" fill="#f5f5f2" stroke="#d4d4cf" strokeWidth="0.8" />
          <line x1="24" y1="22.5" x2="24" y2="30" stroke="#d0d0ca" strokeWidth="0.8" />
          <rect x="17" y="19.5" width="14" height="2.4" rx="0.8" fill="#181a1f" />
        </>,
      )
    case 'homeSpeaker':
      return wrap(
        <>
          <rect x="16" y="6" width="16" height="28" rx="1.8" fill="#181b20" />
          <rect x="18" y="8" width="12" height="22" rx="1" fill="#0d0f12" stroke="#2c313a" strokeWidth="0.8" />
          <rect x="21" y="31.5" width="6" height="1.2" fill="#9ca3af" />
        </>,
      )
    case 'homeShelf':
      return wrap(
        <>
          {[6, 13, 20, 27, 34].map((y) => (
            <rect key={y} x="7" y={y} width="34" height="2.2" rx="0.6" fill="#c39b6e" />
          ))}
          <rect x="38.5" y="8" width="2.5" height="5" fill="#b48b5e" />
          <rect x="9" y="8" width="1.8" height="5" fill="#cbd5e1" />
          <rect x="7" y="15" width="2.5" height="5" fill="#b48b5e" />
          <rect x="37" y="15" width="1.8" height="5" fill="#cbd5e1" />
          <rect x="38.5" y="22" width="2.5" height="5" fill="#b48b5e" />
          <rect x="9" y="22" width="1.8" height="5" fill="#cbd5e1" />
          <rect x="7" y="29" width="2.5" height="5" fill="#b48b5e" />
          <rect x="37" y="29" width="1.8" height="5" fill="#cbd5e1" />
        </>,
      )
    case 'homeMiniFridge':
      return wrap(
        <>
          <rect x="13" y="7" width="22" height="27" rx="2.2" fill="#e6e8ec" stroke="#bdc3cc" strokeWidth="1" />
          <rect x="15" y="9" width="3.5" height="4" rx="0.7" fill="#9aa2ad" />
          <rect x="15" y="34" width="3" height="1.5" fill="#646b75" />
          <rect x="30" y="34" width="3" height="1.5" fill="#646b75" />
        </>,
      )
    case 'homeLiftTable':
      return wrap(
        <>
          <rect x="6" y="13.5" width="11.5" height="3.2" rx="0.6" fill="#ebe8e0" stroke="#cfcac0" strokeWidth="0.7" />
          <rect x="18" y="13.5" width="24" height="3.2" rx="0.6" fill="#d4be9f" stroke="#bfa482" strokeWidth="0.7" />
          <rect x="6" y="17.5" width="36" height="9" rx="0.8" fill="#d9c5aa" stroke="#b99e7d" strokeWidth="0.7" />
          <rect x="7.5" y="18.8" width="3" height="1" fill="#9ca3af" />
          <line x1="11" y1="26.5" x2="11.5" y2="35" stroke="#d4bc9b" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="37" y1="26.5" x2="36.5" y2="35" stroke="#d4bc9b" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="15" y1="26.5" x2="15.3" y2="33" stroke="#bfa482" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="33" y1="26.5" x2="32.7" y2="33" stroke="#bfa482" strokeWidth="1.6" strokeLinecap="round" />
        </>,
      )
    case 'homeUmbrellaStand':
      return wrap(
        <>
          <rect x="15" y="21" width="18" height="15" rx="1" fill="none" stroke="#2d3138" strokeWidth="1.6" />
          <line x1="19" y1="7" x2="19" y2="34" stroke="#233c6e" strokeWidth="2.4" />
          <path d="M19 7 Q22 4 23 8" fill="none" stroke="#7c5338" strokeWidth="1.4" />
          <line x1="24" y1="9" x2="24" y2="34" stroke="#b9c6d4" strokeWidth="2.4" />
          <line x1="29" y1="8" x2="29" y2="34" stroke="#2b5b44" strokeWidth="2.4" />
        </>,
      )
    case 'homeFloorLamp':
      return wrap(
        <>
          <circle cx="24" cy="14" r="9" fill="#f7c873" opacity="0.28" />
          <polygon points="17,18 31,18 28.5,10 19.5,10" fill="#f3dfbe" stroke="#bfa47c" strokeWidth="1" />
          <line x1="24" y1="18" x2="24" y2="35" stroke="#8a7456" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="24" cy="36" rx="6.5" ry="1.8" fill="#2c3037" />
        </>,
      )
    default:
      return wrap(<rect x="10" y="10" width="28" height="20" rx="3" fill="#94a3b8" />)
  }
}
