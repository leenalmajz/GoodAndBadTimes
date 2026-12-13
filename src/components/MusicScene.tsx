const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Gentle head bob to the beat, rotating around the earbud so the cable stays put. */
function Bob({ x, y, angle, delay }: { x: number; y: number; angle: number; delay: string }) {
  if (reduceMotion) return null
  return (
    <animateTransform
      attributeName="transform"
      type="rotate"
      additive="sum"
      values={`0 ${x} ${y}; ${angle} ${x} ${y}; 0 ${x} ${y}`}
      keyTimes="0; 0.5; 1"
      calcMode="spline"
      keySplines="0.45 0 0.55 1; 0.45 0 0.55 1"
      dur="0.9s"
      begin={delay}
      repeatCount="indefinite"
    />
  )
}

function Face() {
  return (
    <>
      <g className="hug-eyes-open">
        <ellipse className="hug-pupil" cx="-7" cy="1" rx="3" ry="3.6" />
        <ellipse className="hug-pupil" cx="7" cy="1" rx="3" ry="3.6" />
        <circle className="hug-glint" cx="-6" cy="-0.4" r="1.1" />
        <circle className="hug-glint" cx="8" cy="-0.4" r="1.1" />
      </g>
      <g className="hug-eyes-closed">
        <path className="hug-eye" d="M-11 0 q4 4 8 0" />
        <path className="hug-eye" d="M3 0 q4 4 8 0" />
      </g>
      <path className="hug-eye hug-smile" d="M-4.5 9 q4.5 4.5 9 0" />
      <circle className="hug-blush" cx="-13" cy="9" r="4" />
      <circle className="hug-blush" cx="13" cy="9" r="4" />
    </>
  )
}

const HIS_COILS: [number, number, number][] = [
  [-25.6, -4.5, 5.5],
  [-23.8, -10.6, 5.5],
  [-20.5, -16, 5.5],
  [-16, -20.5, 5.5],
  [-10.6, -23.8, 5.5],
  [-4.5, -25.6, 5.5],
  [1.8, -25.9, 5.5],
  [8, -24.7, 5.5],
  [13.8, -22, 5.5],
  [18.7, -18.1, 5.5],
  [22.5, -13, 5.5],
  [25, -7.2, 5.5],
  [-19.7, -3.5, 5],
  [-17.7, -9.4, 5],
  [-13.9, -14.4, 5],
  [-8.8, -18, 5],
  [-2.8, -19.8, 5],
  [3.5, -19.7, 5],
  [9.4, -17.7, 5],
  [14.4, -13.9, 5],
  [18, -8.8, 5],
]

const HER_BACK_CURLS: [number, number, number][] = [
  [0, -28, 8],
  [-16, -20, 9],
  [-6, -25, 9.5],
  [6, -25, 9.5],
  [16, -20, 9],
  [-25, -10, 8.5],
  [-27, 4, 8.5],
  [-26, 18, 8],
  [-26, 31, 8],
  [-21, 41, 7],
  [25, -10, 8.5],
  [27, 4, 8.5],
  [26, 18, 8],
  [26, 31, 8],
  [21, 41, 7],
]

const HER_DOTS = [
  [-26, 52],
  [-12, 62],
  [4, 50],
  [20, 64],
  [30, 48],
  [-30, 70],
  [10, 72],
]

/**
 * The hug characters, head and shoulders, leaning in and sharing a pair of earbuds on one cable.
 * The earbuds pop in, the cable draws itself, their eyes close, then they bob to the beat while notes float up.
 * Pure SVG: the intro is CSS (index.css, "Send a song"); the bob is SMIL so it rotates around each earbud.
 */
export function MusicScene({ size = 240, playing = true }: { size?: number; playing?: boolean }) {
  return (
    <svg
      className={`music-scene${playing ? ' playing' : ''}`}
      style={{ maxWidth: size }}
      viewBox="0 -8 240 206"
      role="img"
      aria-label="Two people sharing earbuds and listening to music"
    >
      {/* Him (teal), on the left. */}
      <g className="music-in left">
        <g transform="translate(78 86) scale(1.35)">
          <rect className="hug-face right" x="-8" y="14" width="16" height="22" rx="4" />
          <path className="hug-body right" d="M-48 96 L-47 56 Q-44 34 -16 30 Q0 37 16 30 Q44 34 47 56 L48 96 Z" />
          <g className="music-beads">
            {[-12, -8, -4, 0, 4, 8, 12].map((x) => (
              <circle key={x} cx={x} cy={33 + (x * x) / 60} r="1.7" />
            ))}
          </g>
          <g className="music-head right" transform="rotate(6 0 24)">
            {playing && <Bob x={25} y={3} angle={-3} delay="2.1s" />}
            <circle className="hug-face right" cx="0" cy="0" r="24" />
            <g className="hug-hair right">
              <path d="M-23 -4 Q-24 -26 0 -27 Q24 -26 23 -4 Q12 -16 0 -16 Q-12 -16 -23 -4 Z" />
              {HIS_COILS.map(([cx, cy, r]) => (
                <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} />
              ))}
            </g>
            <Face />
            <g className="music-bud">
              <circle cx="25" cy="3" r="6" />
              <circle className="music-bud-inner" cx="25" cy="3" r="2.4" />
            </g>
          </g>
        </g>
      </g>

      {/* Her (purple), on the right, her shoulder just in front of his. */}
      <g className="music-in right">
        <g transform="translate(166 100) scale(1.3)">
          {/* Her curls fall behind her shoulders. */}
          <g transform="rotate(-6 0 24)">
            {playing && <Bob x={-25} y={3} angle={3} delay="2.55s" />}
            <g className="hug-hair left">
              <ellipse cx="0" cy="-2" rx="28" ry="28" />
              {HER_BACK_CURLS.map(([cx, cy, r]) => (
                <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} />
              ))}
            </g>
          </g>
          <rect className="hug-face left" x="-8" y="14" width="16" height="22" rx="4" />
          <path className="hug-body left" d="M-44 90 L-43 54 Q-40 34 -14 30 Q0 37 14 30 Q40 34 43 54 L44 90 Z" />
          <g className="music-dots">
            {HER_DOTS.map(([cx, cy]) => (
              <circle key={`${cx},${cy}`} cx={cx} cy={cy} r="2.2" />
            ))}
          </g>
          <g className="music-head left" transform="rotate(-6 0 24)">
            {playing && <Bob x={-25} y={3} angle={3} delay="2.55s" />}
            <circle className="hug-face left" cx="0" cy="0" r="24" />
            <g className="hug-hair left">
              <path d="M-24 -5 Q-25 -28 0 -28 Q25 -28 24 -5 Q13 -17 0 -16 Q-13 -17 -24 -5 Z" />
              <circle cx="-12" cy="-17" r="7" />
              <circle cx="0" cy="-20" r="7.5" />
              <circle cx="12" cy="-17" r="7" />
            </g>
            <Face />
            <g className="music-bud">
              <circle cx="-25" cy="3" r="6" />
              <circle className="music-bud-inner" cx="-25" cy="3" r="2.4" />
            </g>
          </g>
        </g>
      </g>

      {/* One cable from both earbuds, joining at the chest and running down to the phone below. */}
      <g className="music-cable" aria-hidden="true">
        <path pathLength="100" d="M114.5 102 C113 128 116 148 123 160" />
        <path pathLength="100" d="M130.8 115.5 C132 134 129 150 123 160" />
        <path pathLength="100" className="tail" d="M123 160 C123 174 119 188 121 204" />
        <circle className="music-splitter" cx="123" cy="160" r="2.6" />
      </g>

      <g className="music-notes" aria-hidden="true">
        <text x="30" y="52">
          ♪
        </text>
        <text x="116" y="38">
          ♫
        </text>
        <text x="205" y="44">
          ♪
        </text>
        <text x="12" y="120">
          ♫
        </text>
        <text x="216" y="112">
          ♪
        </text>
      </g>
    </svg>
  )
}
