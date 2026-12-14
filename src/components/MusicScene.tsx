import { pair } from '../lib/characters'
import { BackHair, Head, ShortBody, TallBody } from './Characters'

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

// Where the earbuds sit in the scene: the notes come out of them.
const HIS_BUD = { x: 114.5, y: 93.7 }
const HER_BUD = { x: 132.4, y: 123.1 }

/**
 * Two characters (the sender's and the receiver's, the taller on the left), head and shoulders, leaning in and sharing a pair of earbuds on one cable.
 * The earbuds pop in and the cable draws itself. While `dancing` (the song is playing) their eyes close,
 * their heads bob to the beat and notes come out of both earbuds; paused, they sit still and look up.
 * Pure SVG: the intro is CSS (index.css, "Send a song"); the bob is SMIL so it rotates around each earbud.
 */
export function MusicScene({
  size = 240,
  animated = true,
  dancing = true,
  from,
  to,
}: {
  size?: number
  /** The sender's and the receiver's character numbers. */
  from?: number
  to?: number
  /** Play the intro (lean in, earbuds, cable). Off for small still pictures. */
  animated?: boolean
  /** The music is playing. */
  dancing?: boolean
}) {
  const bob = animated && dancing
  const { tall, short } = pair(from, to)
  return (
    <svg
      className={`music-scene${animated ? ' playing' : ''}${bob ? ' dancing' : ''}`}
      style={{ maxWidth: size }}
      viewBox="0 30 240 168"
      role="img"
      aria-label={bob ? 'Two people sharing earbuds and listening to music' : 'Two people sharing a pair of earbuds'}
    >
      {/* The taller one (teal), on the left. */}
      <g className="music-in left">
        <g transform="translate(78 86) scale(1.35)">
          <BackHair look={tall} tilt={6}>
            {bob && <Bob x={25} y={3} angle={-3} delay="0s" />}
          </BackHair>
          <TallBody />
          <Head look={tall} side="right" tilt={6}>
            {bob && <Bob x={25} y={3} angle={-3} delay="0s" />}
            <Earbud x={25} />
          </Head>
        </g>
      </g>

      {/* The shorter one (purple), on the right, their shoulder just in front. */}
      <g className="music-in right">
        <g transform="translate(166 116) scale(1.24)">
          <BackHair look={short} tilt={-6}>
            {bob && <Bob x={-25} y={3} angle={3} delay="0s" />}
          </BackHair>
          <ShortBody />
          <Head look={short} side="left" tilt={-6}>
            {bob && <Bob x={-25} y={3} angle={3} delay="0s" />}
            <Earbud x={-25} />
          </Head>
        </g>
      </g>

      {/* One cable from both earbuds, joining at the chest and running down to the phone below. */}
      <g className="music-cable" aria-hidden="true">
        <path pathLength="100" d="M114.5 102 C113 128 116 148 123 160" />
        <path pathLength="100" d="M132.4 130.5 C133 144 130 153 123 160" />
        <path pathLength="100" className="tail" d="M123 160 C123 174 119 188 121 204" />
        <circle className="music-splitter" cx="123" cy="160" r="2.6" />
      </g>

      {/* The same song coming out of both earbuds: his notes drift up-left, hers up-right. */}
      <g className="music-notes" aria-hidden="true">
        {['♪', '♫', '♪'].map((n, i) => (
          <text key={`his${i}`} className="from-his" x={HIS_BUD.x - 4} y={HIS_BUD.y - 4}>
            {n}
          </text>
        ))}
        {['♫', '♪', '♫'].map((n, i) => (
          <text key={`her${i}`} className="from-her" x={HER_BUD.x + 4} y={HER_BUD.y - 4}>
            {n}
          </text>
        ))}
      </g>
    </svg>
  )
}
