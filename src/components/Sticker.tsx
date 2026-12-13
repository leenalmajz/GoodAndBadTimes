import { STICKER_NAMES, type StickerId } from '../../convex/stickers'
import { CornIcon } from './CornIcon'

const face = (cx: number, cy: number, s = 1) => (
  <g>
    <circle cx={cx - 5 * s} cy={cy} r={2 * s} fill="#2a1f45" />
    <circle cx={cx + 5 * s} cy={cy} r={2 * s} fill="#2a1f45" />
    <path
      d={`M${cx - 4 * s} ${cy + 4.5 * s} Q${cx} ${cy + 8.5 * s} ${cx + 4 * s} ${cy + 4.5 * s}`}
      fill="none"
      stroke="#2a1f45"
      strokeWidth={2 * s}
      strokeLinecap="round"
    />
  </g>
)

function Art({ id }: { id: StickerId }) {
  switch (id) {
    case 'corn':
      return null
    case 'heart':
      return (
        <>
          <path d="M32 54 C10 40 6 26 12 18 C18 10 28 12 32 20 C36 12 46 10 52 18 C58 26 54 40 32 54 Z" fill="#ff6b9d" stroke="#c2185b" strokeWidth="2" />
          <ellipse cx="20" cy="22" rx="4" ry="2.5" fill="#fff" opacity="0.6" transform="rotate(-30 20 22)" />
          {face(32, 30)}
        </>
      )
    case 'star':
      return (
        <>
          <path
            d="M32 6 L39.5 22 L57 24 L44 36 L47.5 53 L32 44.5 L16.5 53 L20 36 L7 24 L24.5 22 Z"
            fill="#ffd54f"
            stroke="#f2a100"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {face(32, 30)}
        </>
      )
    case 'sun':
      return (
        <>
          <g stroke="#ffa726" strokeWidth="4" strokeLinecap="round">
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4
              return <line key={i} x1={32 + Math.cos(a) * 21} y1={32 + Math.sin(a) * 21} x2={32 + Math.cos(a) * 28} y2={32 + Math.sin(a) * 28} />
            })}
          </g>
          <circle cx="32" cy="32" r="16" fill="#ffd54f" stroke="#ffa726" strokeWidth="2" />
          <circle cx="24" cy="36" r="2.2" fill="#ff8fb8" opacity="0.8" />
          <circle cx="40" cy="36" r="2.2" fill="#ff8fb8" opacity="0.8" />
          {face(32, 30)}
        </>
      )
    case 'rainbow':
      return (
        <>
          {['#ef5350', '#ffa726', '#ffee58', '#66bb6a', '#42a5f5', '#9c6bff'].map((c, i) => (
            <path key={c} d={`M${8 + i * 3.5} 44 A${24 - i * 3.5} ${24 - i * 3.5} 0 0 1 ${56 - i * 3.5} 44`} fill="none" stroke={c} strokeWidth="3.8" />
          ))}
          <g fill="#fff" stroke="#c9d3e6" strokeWidth="1.5">
            <path d="M3 48 a6 6 0 0 1 8 -6 a6 6 0 0 1 11 3 a5 5 0 0 1 -1 9 h-15 a4 4 0 0 1 -3 -6 Z" />
            <path d="M42 48 a6 6 0 0 1 8 -6 a6 6 0 0 1 11 3 a5 5 0 0 1 -1 9 h-15 a4 4 0 0 1 -3 -6 Z" />
          </g>
        </>
      )
    case 'flower':
      return (
        <>
          <path d="M32 40 C32 48 30 54 28 60" stroke="#43a047" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M30 52 C22 50 18 54 16 56 C22 58 28 56 30 52 Z" fill="#66bb6a" />
          {Array.from({ length: 6 }, (_, i) => (
            <ellipse key={i} cx="32" cy="12" rx="7" ry="10" fill="#e1bee7" stroke="#ab47bc" strokeWidth="1.5" transform={`rotate(${i * 60} 32 26)`} />
          ))}
          <circle cx="32" cy="26" r="10" fill="#ffd54f" stroke="#f2a100" strokeWidth="1.5" />
          {face(32, 24, 0.75)}
        </>
      )
    case 'tea':
      return (
        <>
          <path d="M24 8 C20 12 28 14 24 18 M32 6 C28 10 36 12 32 16 M40 8 C36 12 44 14 40 18" stroke="#b0a4cf" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M46 30 h4 a7 7 0 0 1 0 14 h-5" fill="none" stroke="#7c4dff" strokeWidth="4" />
          <path d="M12 24 h36 v16 a14 14 0 0 1 -14 14 h-8 a14 14 0 0 1 -14 -14 Z" fill="#b39ddb" stroke="#5a2fd6" strokeWidth="2" />
          <path d="M8 56 h44" stroke="#5a2fd6" strokeWidth="3" strokeLinecap="round" />
          <path d="M30 34 C26 30 21 34 30 41 C39 34 34 30 30 34 Z" fill="#ff6b9d" />
        </>
      )
    case 'cloud':
      return (
        <>
          <g stroke="#64b5f6" strokeWidth="3" strokeLinecap="round">
            <line x1="20" y1="46" x2="17" y2="54" />
            <line x1="32" y1="46" x2="29" y2="56" />
            <line x1="44" y1="46" x2="41" y2="54" />
          </g>
          <path d="M14 42 a10 10 0 0 1 2 -19 a14 14 0 0 1 26 -5 a10 10 0 0 1 10 20 a6 6 0 0 1 -2 4 Z" fill="#cfd8e6" stroke="#8a9bb5" strokeWidth="2" />
          <circle cx="27" cy="30" r="1.8" fill="#2a1f45" />
          <circle cx="37" cy="30" r="1.8" fill="#2a1f45" />
          <path d="M28 36 Q32 33.5 36 36" fill="none" stroke="#2a1f45" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )
    case 'proud':
      return (
        <>
          <path d="M22 40 L16 60 L24 55 L28 62 L32 44 Z M42 40 L48 60 L40 55 L36 62 L32 44 Z" fill="#9c6bff" stroke="#5a2fd6" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="32" cy="28" r="22" fill="#ffd54f" stroke="#f2a100" strokeWidth="2.5" />
          <circle cx="32" cy="28" r="17" fill="none" stroke="#f2a100" strokeWidth="1.2" strokeDasharray="2 2" />
          <text x="32" y="26" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="8" fontWeight="800" fill="#5a2fd6">
            PROUD
          </text>
          <text x="32" y="35" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="8" fontWeight="800" fill="#5a2fd6">
            OF ME
          </text>
        </>
      )
  }
}

/** A die-cut style sticker (white outline via CSS drop shadows). */
export function Sticker({ id, size = 56 }: { id: StickerId; size?: number }) {
  return (
    <span className="sticker" role="img" aria-label={STICKER_NAMES[id]} style={{ width: size, height: size }}>
      {id === 'corn' ? (
        <CornIcon size={size} />
      ) : (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
          <Art id={id} />
        </svg>
      )}
    </span>
  )
}
