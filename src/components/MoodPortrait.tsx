import { useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { MOOD_LEVELS, moodLevel } from '../emotions'
import { lookOf } from '../lib/characters'
import { moodColor } from '../lib/moodColor'
import { Accessory } from './Accessory'
import { BackHair, HeadArt, ShortBody, TallBody } from './Characters'

/*
 * A character's face for each of the ten mood levels. Same local units as Characters.tsx:
 * head centred on (0, 0), radius 24, eyes at x = ±7, mouth around y = 10.
 */

const OPEN_EYES = (
  <>
    <ellipse className="hug-pupil" cx="-7" cy="1" rx="3" ry="3.6" />
    <ellipse className="hug-pupil" cx="7" cy="1" rx="3" ry="3.6" />
  </>
)
const SMALL_EYES = (
  <>
    <ellipse className="hug-pupil" cx="-7" cy="1.5" rx="2.4" ry="2.8" />
    <ellipse className="hug-pupil" cx="7" cy="1.5" rx="2.4" ry="2.8" />
  </>
)
const GLINTS = (
  <>
    <circle className="hug-glint" cx="-6" cy="-0.4" r="1.1" />
    <circle className="hug-glint" cx="8" cy="-0.4" r="1.1" />
  </>
)
/** Inner ends raised: worried. `lift` is how steep. */
const worriedBrows = (lift: number) => (
  <>
    <path className="mood-brow" d={`M-12 -5 L-3 ${-5 - lift}`} />
    <path className="mood-brow" d={`M12 -5 L3 ${-5 - lift}`} />
  </>
)
const blush = (opacity: number) => (
  <>
    <circle className="hug-blush" cx="-13" cy="9" r="4" opacity={opacity} />
    <circle className="hug-blush" cx="13" cy="9" r="4" opacity={opacity} />
  </>
)

const EXPRESSIONS = [
  // Can't take it anymore: eyes squeezed shut, steep worried brows, crying open mouth, tears both sides.
  <>
    {worriedBrows(5)}
    <path className="hug-eye" d="M-10.5 -2 L-5 1 L-10.5 4" />
    <path className="hug-eye" d="M10.5 -2 L5 1 L10.5 4" />
    <path className="mood-tear" d="M-8 5 q-2 6 -1 11 q2.5 0 2.5 -3 q0 -4 -1.5 -8 z" />
    <path className="mood-tear" d="M8 5 q2 6 1 11 q-2.5 0 -2.5 -3 q0 -4 1.5 -8 z" />
    <path className="mood-mouth-open" d="M-5 15 q5 -9 10 0 q-5 -2 -10 0 z" />
  </>,
  // Really struggling: eyes closed, worried brows, deep frown, a tear.
  <>
    {worriedBrows(4)}
    <path className="hug-eye" d="M-10 1 q3 2.5 6 0" />
    <path className="hug-eye" d="M4 1 q3 2.5 6 0" />
    <path className="mood-tear" d="M-8 5 q-2.5 4 0 6 q2.5 -2 0 -6 z" />
    <path className="hug-eye hug-smile" d="M-5 13.5 q5 -5.5 10 0" />
  </>,
  // Struggling: small eyes, worried brows, frown.
  <>
    {worriedBrows(3.5)}
    {SMALL_EYES}
    <path className="hug-eye hug-smile" d="M-5 13 q5 -4.5 10 0" />
  </>,
  // Not doing well: open eyes, slightly worried brows, small frown.
  <>
    {worriedBrows(2)}
    {OPEN_EYES}
    <path className="hug-eye hug-smile" d="M-4 12 q4 -3 8 0" />
  </>,
  // A bit low: heavy eyelids, nearly flat mouth turned down.
  <>
    {OPEN_EYES}
    <path className="mood-lid" d="M-10.5 -0.5 q3.5 -2.5 7 0 z" />
    <path className="mood-lid" d="M3.5 -0.5 q3.5 -2.5 7 0 z" />
    <path className="hug-eye hug-smile" d="M-4 11.5 q4 -1.4 8 0" />
  </>,
  // Up and down: open eyes, wavy mouth. No brows.
  <>
    {OPEN_EYES}
    <path className="hug-eye hug-smile" d="M-6 11 q1.5 -2 3 0 t3 0 t3 0 t3 0" />
  </>,
  // Okay: open eyes with a glint, a small calm smile.
  <>
    {OPEN_EYES}
    {GLINTS}
    <path className="hug-eye hug-smile" d="M-4 10.5 q4 2 8 0" />
  </>,
  // Good: the usual smile, a little blush.
  <>
    {OPEN_EYES}
    {GLINTS}
    <path className="hug-eye hug-smile" d="M-4.5 9 q4.5 4.5 9 0" />
    {blush(0.6)}
  </>,
  // Pretty good: a bigger smile, more blush.
  <>
    {OPEN_EYES}
    {GLINTS}
    <path className="hug-eye hug-smile" d="M-6 8.5 q6 6.5 12 0" />
    {blush(0.85)}
  </>,
  // Really good: happy closed eyes, big open smile.
  <>
    <path className="hug-eye" d="M-10 2 q3 -4 6 0" />
    <path className="hug-eye" d="M4 2 q3 -4 6 0" />
    <path className="mood-mouth-open" d="M-6.5 8 q6.5 9 13 0 z" />
    {blush(1)}
  </>,
]

/** A character's head and shoulders wearing the face for this mood, on the mood's colour. */
export function MoodPortrait({
  character,
  accessory,
  score,
  size = 48,
}: {
  character?: number
  accessory?: string | null
  score: number
  size?: number
}) {
  const look = lookOf(character)
  const level = moodLevel(score)
  // When the level changes, the old face fades out while the new one fades in.
  const [current, setCurrent] = useState(level)
  const [previous, setPrevious] = useState<number | null>(null)
  if (level !== current) {
    setPrevious(current)
    setCurrent(level)
  }
  const face = (
    <>
      {previous !== null && (
        <g key={`out-${previous}-${level}`} className="mood-expr-out">
          {EXPRESSIONS[previous]}
        </g>
      )}
      <g key={`in-${level}`} className={previous === null ? undefined : 'mood-expr-in'}>
        {EXPRESSIONS[level]}
      </g>
    </>
  )
  return (
    <svg
      className="mood-portrait"
      width={size}
      height={size}
      viewBox="-38 -34 76 76"
      role="img"
      aria-label={MOOD_LEVELS[level]}
      // A ring in the mood's colour, so it shows even when long hair fills the circle.
      style={{ background: moodColor(score), borderColor: moodColor(score) }}
    >
      <BackHair look={look} />
      {look.tall ? <TallBody /> : <ShortBody />}
      <HeadArt look={look} face={face} />
      <Accessory id={accessory} />
    </svg>
  )
}

/** My own character with the face for this mood, wearing my accessory from the store. */
export function MyMoodPortrait({ score, size }: { score: number; size?: number }) {
  const me = useQuery(api.users.me)
  return <MoodPortrait character={me?.character} accessory={me?.accessory} score={score} size={size} />
}
