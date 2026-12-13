import { HerBackHair, HerBody, HerHead, HisBody, HisHead } from './Characters'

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

function Earbud({ x }: { x: number }) {
  return (
    <g className="music-bud">
      <circle cx={x} cy="3" r="6" />
      <circle className="music-bud-inner" cx={x} cy="3" r="2.4" />
    </g>
  )
}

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
          <HisBody />
          <HisHead tilt={6}>
            {playing && <Bob x={25} y={3} angle={-3} delay="2.1s" />}
            <Earbud x={25} />
          </HisHead>
        </g>
      </g>

      {/* Her (purple), on the right, her shoulder just in front of his. */}
      <g className="music-in right">
        <g transform="translate(166 116) scale(1.24)">
          <HerBackHair tilt={-6}>{playing && <Bob x={-25} y={3} angle={3} delay="2.55s" />}</HerBackHair>
          <HerBody />
          <HerHead tilt={-6}>
            {playing && <Bob x={-25} y={3} angle={3} delay="2.55s" />}
            <Earbud x={-25} />
          </HerHead>
        </g>
      </g>

      {/* One cable from both earbuds, joining at the chest and running down to the phone below. */}
      <g className="music-cable" aria-hidden="true">
        <path pathLength="100" d="M114.5 102 C113 128 116 148 123 160" />
        <path pathLength="100" d="M132.4 130.5 C133 144 130 153 123 160" />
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
