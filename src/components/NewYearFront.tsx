import { NEW_YEAR } from '../../convex/newYearEvent'
import { CornIcon } from './CornIcon'

const BURSTS = [
  { x: 52, y: 48, r: 34, color: '#ffd54f', delay: 0 },
  { x: 246, y: 42, r: 38, color: '#ff8fc7', delay: 0.9 },
  { x: 152, y: 30, r: 24, color: '#8fe3ff', delay: 1.7 },
]
const RAYS = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6)

const CONFETTI_COLORS = ['#ffd54f', '#ff8fc7', '#8fe3ff', '#b388ff', '#a5e887']
/** Scattered by the golden angle, so it looks random but is always the same. */
const CONFETTI = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 137.5) % 300,
  y: 8 + ((i * 61.8) % 184),
  turn: (i * 47) % 180,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}))

/** The picture side of the New Year postcard: purple corn under the fireworks. */
export function NewYearFront() {
  return (
    <svg
      className="new-year-front"
      viewBox="0 0 300 200"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`Happy New Year ${NEW_YEAR.year}, with purple corn and fireworks`}
    >
      <rect className="ny-sky" width="300" height="200" />
      {BURSTS.map((b) => (
        <g key={b.x} transform={`translate(${b.x} ${b.y})`}>
          <g className="ny-burst" style={{ animationDelay: `${b.delay}s` }} stroke={b.color} fill={b.color}>
            {RAYS.map((a) => (
              <g key={a}>
                <line
                  x1={Math.cos(a) * b.r * 0.3}
                  y1={Math.sin(a) * b.r * 0.3}
                  x2={Math.cos(a) * b.r * 0.82}
                  y2={Math.sin(a) * b.r * 0.82}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <circle cx={Math.cos(a) * b.r} cy={Math.sin(a) * b.r} r="1.7" stroke="none" />
              </g>
            ))}
          </g>
        </g>
      ))}
      {CONFETTI.map((c, i) => (
        <rect
          key={i}
          x={c.x}
          y={c.y}
          width="5"
          height="2.6"
          rx="0.8"
          fill={c.color}
          opacity="0.75"
          transform={`rotate(${c.turn} ${c.x} ${c.y})`}
        />
      ))}
      <path className="ny-hill" d="M0 176 Q75 158 150 172 T300 168 V200 H0 Z" />
      <g transform="translate(24 128)">
        <CornIcon size={58} />
      </g>
      <g transform="translate(218 128)">
        <CornIcon size={58} />
      </g>
      <g textAnchor="middle">
        <text className="ny-words" x="150" y="98">
          Happy New Year
        </text>
        <text className="ny-year" x="150" y="150">
          {NEW_YEAR.year}
        </text>
      </g>
    </svg>
  )
}
