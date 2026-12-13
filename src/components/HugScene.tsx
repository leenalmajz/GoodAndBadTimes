/**
 * Two little people walk toward each other, wrap their arms around each other, and sway.
 * Pure SVG + CSS: the timeline lives in index.css under "Virtual hugs".
 */
export function HugScene({ size = 240, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`hug-scene ${className}`}
      width={size}
      height={size * (200 / 240)}
      viewBox="0 0 240 200"
      role="img"
      aria-label="Two people hugging"
    >
      <ellipse className="hug-shadow" cx="120" cy="186" rx="78" ry="8" />
      <g className="hug-sway">
        {/* Left person: back arm first so the other person's arm can rest over it. */}
        <g className="hug-person hug-left">
          <path className="hug-body left" d="M58 108 Q90 92 122 108 L128 182 Q90 190 52 182 Z" />
          <g className="hug-head left">
            {/* Long hair falls behind the face to the shoulders. */}
            <path
              className="hug-hair left"
              d="M62 72 Q58 38 90 39 Q122 38 118 72 L121 101 Q107 108 99 97 L81 97 Q73 108 59 101 Z"
            />
            <circle cx="90" cy="68" r="25" />
            <path className="hug-hair left" d="M65 66 Q64 40 90 41 Q116 40 115 66 Q108 52 94 55 Q80 51 65 66 Z" />
            <path className="hug-eye" d="M80 68 q4 4 8 0" />
            <path className="hug-eye" d="M94 68 q4 4 8 0" />
            <circle className="hug-blush" cx="78" cy="77" r="4" />
            <circle className="hug-blush" cx="104" cy="77" r="4" />
          </g>
        </g>
        <g className="hug-person hug-right">
          <path className="hug-body right" d="M118 108 Q150 92 182 108 L188 182 Q150 190 112 182 Z" />
          <g className="hug-head right">
            <circle cx="150" cy="68" r="25" />
            {/* Short curls. */}
            <g className="hug-hair right">
              <path d="M126 64 Q124 42 150 40 Q176 42 174 64 Q162 54 150 55 Q138 54 126 64 Z" />
              <circle cx="129" cy="57" r="8" />
              <circle cx="134" cy="46" r="9" />
              <circle cx="145" cy="40" r="9" />
              <circle cx="157" cy="40" r="9" />
              <circle cx="167" cy="46" r="9" />
              <circle cx="171" cy="57" r="8" />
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
