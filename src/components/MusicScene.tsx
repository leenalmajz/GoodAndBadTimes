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

/**
 * Where everyone sits. Taller + shorter: the taller one on the left, bigger and higher. Same height: side by
 * side, level. Buds are where the earbuds sit in the scene (the notes come out of them); cables run from
 * them to the splitter and on down to the phone below.
 */
const LAYOUTS = {
  tall: {
    viewBox: '0 30 240 168',
    left: { at: 'translate(78 86) scale(1.35)', tall: true },
    right: { at: 'translate(166 116) scale(1.24)' },
    leftBud: { x: 114.5, y: 93.7 },
    rightBud: { x: 132.4, y: 123.1 },
    cables: ['M114.5 102 C113 128 116 148 123 160', 'M132.4 130.5 C133 144 130 153 123 160', 'M123 160 C123 174 119 188 121 204'],
    splitter: { x: 123, y: 160 },
  },
  even: {
    viewBox: '0 58 240 140',
    left: { at: 'translate(80 116) scale(1.24)', tall: false },
    right: { at: 'translate(160 116) scale(1.24)' },
    leftBud: { x: 113.6, y: 123.1 },
    rightBud: { x: 126.4, y: 123.1 },
    cables: [
      'M113.6 130.5 C113.5 144 116 153 120 160',
      'M126.4 130.5 C126.5 144 124 153 120 160',
      'M120 160 C120 174 117 188 119 204',
    ],
    splitter: { x: 120, y: 160 },
  },
}

/**
 * Two characters (the sender's and the receiver's), head and shoulders, leaning in and sharing a pair of
 * earbuds on one cable. The earbuds pop in and the cable draws itself. While `dancing` (the song is playing)
 * their eyes close, their heads bob to the beat and notes come out of both earbuds; paused, they sit still.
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
  const L = tall.tall ? LAYOUTS.tall : LAYOUTS.even
  return (
    <svg
      className={`music-scene${animated ? ' playing' : ''}${bob ? ' dancing' : ''}`}
      style={{ maxWidth: size }}
      viewBox={L.viewBox}
      role="img"
      aria-label={bob ? 'Two people sharing earbuds and listening to music' : 'Two people sharing a pair of earbuds'}
    >
      {/* Same height: the right one's long hair goes behind the left one, off their earbud. */}
      {!L.left.tall && (
        <g className="music-in right">
          <g transform={L.right.at}>
            <BackHair look={short} tilt={-6}>
              {bob && <Bob x={-25} y={3} angle={3} delay="0s" />}
            </BackHair>
          </g>
        </g>
      )}

      {/* The taller one, or the sender when they're the same height (teal), on the left. */}
      <g className="music-in left">
        <g transform={L.left.at}>
          <BackHair look={tall} tilt={6}>
            {bob && <Bob x={25} y={3} angle={-3} delay="0s" />}
          </BackHair>
          {L.left.tall ? <TallBody /> : <ShortBody side="right" />}
          <Head look={tall} side="right" tilt={6}>
            {bob && <Bob x={25} y={3} angle={-3} delay="0s" />}
            <Earbud x={25} />
          </Head>
        </g>
      </g>

      {/* The other one (purple), on the right, their shoulder just in front. */}
      <g className="music-in right">
        <g transform={L.right.at}>
          {L.left.tall && (
            <BackHair look={short} tilt={-6}>
              {bob && <Bob x={-25} y={3} angle={3} delay="0s" />}
            </BackHair>
          )}
          <ShortBody />
          <Head look={short} side="left" tilt={-6}>
            {bob && <Bob x={-25} y={3} angle={3} delay="0s" />}
            <Earbud x={-25} />
          </Head>
        </g>
      </g>

      {/* One cable from both earbuds, joining at the chest and running down to the phone below. */}
      <g className="music-cable" aria-hidden="true">
        <path pathLength="100" d={L.cables[0]} />
        <path pathLength="100" d={L.cables[1]} />
        <path pathLength="100" className="tail" d={L.cables[2]} />
        <circle className="music-splitter" cx={L.splitter.x} cy={L.splitter.y} r="2.6" />
      </g>

      {/* The same song coming out of both earbuds: the left one's notes drift up-left, the right one's up-right. */}
      <g className="music-notes" aria-hidden="true">
        {['♪', '♫', '♪'].map((n, i) => (
          <text key={`his${i}`} className="from-his" x={L.leftBud.x - 4} y={L.leftBud.y - 4}>
            {n}
          </text>
        ))}
        {['♫', '♪', '♫'].map((n, i) => (
          <text key={`her${i}`} className="from-her" x={L.rightBud.x + 4} y={L.rightBud.y - 4}>
            {n}
          </text>
        ))}
      </g>
    </svg>
  )
}
