import { useId } from 'react'

/** The purple corn cob that fills from the bottom as steps get done. */
export function RoutineCob({ done, total, size = 120 }: { done: number; total: number; size?: number }) {
  const id = useId()
  const share = total === 0 ? 0 : done / total
  return (
    <svg
      className="routine-cob"
      width={size * 0.7}
      height={size}
      viewBox="10 2 44 62"
      role="img"
      aria-label={`${done} of ${total} steps done`}
    >
      <defs>
        <pattern id={`k-${id}`} width="6" height="6" patternUnits="userSpaceOnUse">
          <rect x="0.7" y="0.7" width="4.6" height="4.6" rx="1.8" fill="#c2a8ff" />
        </pattern>
        <clipPath id={`c-${id}`}>
          <ellipse cx="32" cy="27" rx="13" ry="22" />
        </clipPath>
      </defs>
      <ellipse className="routine-cob-empty" cx="32" cy="27" rx="13" ry="22" />
      <g clipPath={`url(#c-${id})`}>
        <g className="routine-cob-fill" style={{ transform: `translateY(${(1 - share) * 44}px)` }}>
          <rect x="18" y="5" width="28" height="44" fill="#8a55f6" />
          <rect x="18" y="5" width="28" height="44" fill={`url(#k-${id})`} opacity="0.75" />
        </g>
      </g>
      <ellipse cx="32" cy="27" rx="13" ry="22" fill="none" stroke="#4a2a99" strokeWidth="2" />
      <path d="M32 60 C20 58 12 46 13 30 C19 38 25 44 32 50 Z" fill="#5cb85c" stroke="#2e7d32" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M32 60 C44 58 52 46 51 30 C45 38 39 44 32 50 Z" fill="#7ccf6a" stroke="#2e7d32" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}
