import { useId } from 'react'

/**
 * Two little people walk toward each other, wrap their arms around each other, and sway.
 * Pure SVG + CSS: the timeline lives in index.css under "Virtual hugs".
 */
export function HugScene({ size = 240, className = '' }: { size?: number; className?: string }) {
  // Each scene needs its own clip id: more than one can be on the page.
  const clipId = `hug-top-${useId().replace(/:/g, '')}`
  return (
    <svg
      className={`hug-scene ${className}`}
      width={size}
      height={size * (200 / 240)}
      viewBox="0 0 240 200"
      role="img"
      aria-label="Two people hugging"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M118 108 Q150 92 182 108 L188 182 Q150 190 112 182 Z" />
        </clipPath>
      </defs>
      <ellipse className="hug-shadow" cx="120" cy="186" rx="78" ry="8" />
      <g className="hug-sway">
        {/* Left person: soft black curls. */}
        <g className="hug-person hug-left">
          <path className="hug-body left" d="M58 108 Q90 92 122 108 L128 182 Q90 190 52 182 Z" />
          <g className="hug-head left">
            <g className="hug-hair left">
              <ellipse cx="90" cy="70" rx="29" ry="31" />
              <circle cx="64" cy="58" r="11" />
              <circle cx="60" cy="74" r="11" />
              <circle cx="62" cy="90" r="11" />
              <circle cx="68" cy="103" r="10" />
              <circle cx="116" cy="58" r="11" />
              <circle cx="120" cy="74" r="11" />
              <circle cx="118" cy="90" r="11" />
              <circle cx="112" cy="103" r="10" />
              <circle cx="70" cy="44" r="11" />
              <circle cx="82" cy="36" r="12" />
              <circle cx="98" cy="36" r="12" />
              <circle cx="110" cy="44" r="11" />
            </g>
            <circle className="hug-face left" cx="90" cy="68" r="25" />
            <g className="hug-hair left">
              <circle cx="73" cy="50" r="8" />
              <circle cx="84" cy="44" r="9" />
              <circle cx="96" cy="44" r="9" />
              <circle cx="107" cy="50" r="8" />
            </g>
            <path className="hug-eye" d="M80 68 q4 4 8 0" />
            <path className="hug-eye" d="M94 68 q4 4 8 0" />
            <circle className="hug-blush" cx="78" cy="77" r="4" />
            <circle className="hug-blush" cx="104" cy="77" r="4" />
          </g>
        </g>
        {/* Right person: West African, deep brown skin, short coily hair, a kente-inspired band on their top. */}
        <g className="hug-person hug-right">
          <path className="hug-body right" d="M118 108 Q150 92 182 108 L188 182 Q150 190 112 182 Z" />
          <g className="hug-kente" clipPath={`url(#${clipId})`}>
            <rect x="110" y="131" width="80" height="18" fill="#f2b705" />
            <rect x="113" y="134" width="6" height="12" fill="#1f8a4c" />
            <rect x="121" y="134" width="6" height="12" fill="#c62828" />
            <rect x="129" y="134" width="6" height="12" fill="#1a1a1a" />
            <rect x="137" y="134" width="6" height="12" fill="#1f8a4c" />
            <rect x="145" y="134" width="6" height="12" fill="#c62828" />
            <rect x="153" y="134" width="6" height="12" fill="#1a1a1a" />
            <rect x="161" y="134" width="6" height="12" fill="#1f8a4c" />
            <rect x="169" y="134" width="6" height="12" fill="#c62828" />
            <rect x="177" y="134" width="6" height="12" fill="#1a1a1a" />
            <rect x="185" y="134" width="6" height="12" fill="#1f8a4c" />
          </g>
          <g className="hug-head right">
            <circle className="hug-face right" cx="150" cy="68" r="25" />
            <g className="hug-hair right">
              <path d="M127 63 Q126 42 150 41 Q174 42 173 63 Q163 51 150 51 Q137 51 127 63 Z" />
              <circle cx="125.9" cy="59.5" r="5.2" />
              <circle cx="127.9" cy="54.3" r="5.2" />
              <circle cx="131.1" cy="49.6" r="5.2" />
              <circle cx="135.3" cy="45.8" r="5.2" />
              <circle cx="140.2" cy="43.0" r="5.2" />
              <circle cx="145.7" cy="41.4" r="5.2" />
              <circle cx="151.3" cy="41.0" r="5.2" />
              <circle cx="156.9" cy="42.0" r="5.2" />
              <circle cx="162.1" cy="44.1" r="5.2" />
              <circle cx="166.7" cy="47.4" r="5.2" />
              <circle cx="170.5" cy="51.7" r="5.2" />
              <circle cx="173.2" cy="56.6" r="5.2" />
              <circle cx="131.6" cy="61.1" r="5" />
              <circle cx="133.9" cy="55.9" r="5" />
              <circle cx="137.5" cy="51.7" r="5" />
              <circle cx="142.3" cy="48.6" r="5" />
              <circle cx="147.7" cy="47.1" r="5" />
              <circle cx="153.3" cy="47.3" r="5" />
              <circle cx="158.6" cy="49.1" r="5" />
              <circle cx="163.2" cy="52.3" r="5" />
              <circle cx="166.6" cy="56.8" r="5" />
            </g>
            <path className="hug-eye" d="M138 68 q4 4 8 0" />
            <path className="hug-eye" d="M152 68 q4 4 8 0" />
            <circle className="hug-blush" cx="136" cy="77" r="4" />
            <circle className="hug-blush" cx="162" cy="77" r="4" />
          </g>
          {/* Right person's arm reaches across the left person's back. */}
          <rect className="hug-arm right" x="104" y="104" width="15" height="56" rx="7.5" />
        </g>
        {/* Left person's arm comes last, so it wraps in front. */}
        <g className="hug-person hug-left">
          <rect className="hug-arm left" x="121" y="104" width="15" height="56" rx="7.5" />
        </g>
      </g>
      <g className="hug-hearts" aria-hidden="true">
        <path d="M120 22 c-6 -8 -18 -2 -12 8 l12 12 l12 -12 c6 -10 -6 -16 -12 -8 z" />
        <path d="M78 18 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
        <path d="M166 14 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
      </g>
    </svg>
  )
}
