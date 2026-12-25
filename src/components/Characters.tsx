import type { ReactNode } from 'react'
import { type HairStyle, type Look, lookOf } from '../lib/characters'
import { Accessory } from './Accessory'

/**
 * The Purple Corn characters, head and shoulders, shared by the hug and the song scenes.
 * Everything is in local units with the head centred on (0, 0), radius 24. Place them with a transform.
 * Children of a head (earbuds, SMIL animations) move with it. Looks are in src/lib/characters.ts.
 */

function Face() {
  return (
    <>
      {/* Eyes open first, then close in a slow blink (timing in index.css). */}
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

type Circle = [number, number, number]

/** Circles of radius `r` on a ring of radius `ring`, from angle `from` to `to` (degrees, 0 = right, -90 = top). */
function ring(ringR: number, from: number, to: number, step: number, r: number): Circle[] {
  const out: Circle[] = []
  for (let a = from; a <= to + 0.01; a += step) {
    const rad = (a * Math.PI) / 180
    out.push([Math.round(ringR * Math.cos(rad) * 10) / 10, Math.round(ringR * Math.sin(rad) * 10) / 10, r])
  }
  return out
}

const COILS: Circle[] = [...ring(26, -170, -16, 14, 5.5), ...ring(20, -170, -26, 18, 5)]

// One full mass of loose curls behind the head that opens out over the shoulders and back.
const LONG_CURLS: Circle[] = [
  [0, -28, 8],
  [-16, -20, 9],
  [-6, -25, 9.5],
  [6, -25, 9.5],
  [16, -20, 9],
  [-25, -10, 8.5],
  [25, -10, 8.5],
  [-28, 4, 9],
  [28, 4, 9],
  [-31, 18, 9.5],
  [31, 18, 9.5],
  [-35, 31, 10],
  [35, 31, 10],
  [-38, 44, 10],
  [38, 44, 10],
  [-30, 52, 9],
  [30, 52, 9],
  [-16, 54, 9],
  [0, 55, 9],
  [16, 54, 9],
]

function Circles({ list }: { list: Circle[] }) {
  return list.map(([cx, cy, r]) => <circle key={`${cx},${cy},${r}`} cx={cx} cy={cy} r={r} />)
}

function backHairShapes(style: HairStyle): ReactNode {
  switch (style) {
    case 'long-curls':
      return (
        <>
          <path d="M-27 -6 Q-28 -30 0 -30 Q28 -30 27 -6 L38 46 Q0 60 -38 46 Z" />
          <Circles list={LONG_CURLS} />
        </>
      )
    case 'long-straight':
      return <path d="M-27 -6 Q-28 -30 0 -30 Q28 -30 27 -6 L33 46 Q34 54 26 54 L-26 54 Q-34 54 -33 46 Z" />
    default:
      return null
  }
}

function frontHair(style: HairStyle): ReactNode {
  switch (style) {
    case 'long-curls':
      return (
        <>
          <path d="M-24 -5 Q-25 -28 0 -28 Q25 -28 24 -5 Q13 -17 0 -16 Q-13 -17 -24 -5 Z" />
          <circle cx="-12" cy="-17" r="7" />
          <circle cx="0" cy="-20" r="7.5" />
          <circle cx="12" cy="-17" r="7" />
        </>
      )
    case 'coils':
      return (
        <>
          <path d="M-23 -4 Q-24 -26 0 -27 Q24 -26 23 -4 Q12 -16 0 -16 Q-12 -16 -23 -4 Z" />
          <Circles list={COILS} />
        </>
      )
    case 'long-straight':
      // Parted in the middle, no fringe: the forehead shows, the hair falls straight past the cheeks.
      return (
        <>
          <path d="M-27 20 L-27 -4 Q-27 -29 0 -29 Q27 -29 27 -4 L27 20 L21 20 Q21 -6 16 -13 Q8 -21 0 -21 Q-8 -21 -16 -13 Q-21 -6 -21 20 Z" />
          <path className="hug-strand" d="M0 -28 L0 -22" />
        </>
      )
    case 'short-straight':
      // Short back and sides, a soft side-swept fringe.
      return (
        <>
          <path d="M-25 3 L-26 -6 Q-25 -29 2 -29 Q26 -28 26 -6 L25 3 Q23 -8 17 -12 Q4 -8 -12 -13 Q-19 -9 -21 2 Z" />
          <path className="hug-strand" d="M16 -24 Q2 -18 -14 -18" />
          <path className="hug-strand" d="M20 -18 Q8 -12 -4 -12" />
        </>
      )
  }
}

/** The hair that falls behind the shoulders: draw before the body. Nothing for short hair. */
export function BackHairArt({ look }: { look: Look }) {
  const shapes = backHairShapes(look.style)
  if (!shapes) return null
  return (
    <>
      <g className="hug-hair-outline">{shapes}</g>
      <g className={`hug-hair hair-${look.hair}`}>{shapes}</g>
    </>
  )
}

/** The face and the hair in front of it. `face` replaces the usual smiling face (mood expressions). */
export function HeadArt({ look, face }: { look: Look; face?: ReactNode }) {
  return (
    <g className={`skin-${look.skin}`}>
      <circle className="hug-face" cx="0" cy="0" r="24" />
      <g className="hug-hair-outline">{frontHair(look.style)}</g>
      <g className={`hug-hair hair-${look.hair}`}>{frontHair(look.style)}</g>
      {face ?? <Face />}
    </g>
  )
}

/** Back hair tilted `tilt` degrees around the neck, like the head. Children move with it. */
export function BackHair({ look, tilt = 0, children }: { look: Look; tilt?: number; children?: ReactNode }) {
  if (!backHairShapes(look.style)) return null
  return (
    <g transform={`rotate(${tilt} 0 24)`}>
      <BackHairArt look={look} />
      {children}
    </g>
  )
}

/** A head tilted `tilt` degrees around the neck. `side` is the scene spot: tall = 'right', short = 'left'. */
export function Head({
  look,
  side,
  tilt = 0,
  children,
}: {
  look: Look
  side: 'left' | 'right'
  tilt?: number
  children?: ReactNode
}) {
  return (
    <g className={`hug-head ${side}`} transform={`rotate(${tilt} 0 24)`}>
      <HeadArt look={look} />
      {children}
    </g>
  )
}

/** The taller one's teal top: rounded shoulders just under the head. */
export function TallBody() {
  return <path className="hug-body right" d="M-36 34 Q0 18 36 34 L44 96 L-44 96 Z" />
}

/** The shorter one's top: purple, or teal (`side="right"`) when both are short. */
export function ShortBody({ side = 'left' }: { side?: 'left' | 'right' }) {
  return <path className={`hug-body ${side}`} d="M-26 35 Q0 19 26 35 L38 90 L-38 90 Z" />
}

/** A character's head and shoulders as an SVG group (head centred on 0, 0), wearing an accessory if given. */
export function CharacterFigure({
  character,
  accessory,
  face,
}: {
  character?: number
  accessory?: string | null
  face?: ReactNode
}) {
  const look = lookOf(character)
  return (
    <>
      <BackHair look={look} />
      {look.tall ? <TallBody /> : <ShortBody />}
      <HeadArt look={look} face={face} />
      <Accessory id={accessory} />
    </>
  )
}

/** One person's character on their own, head and shoulders, eyes open: for lists and profiles. */
export function CharacterPortrait({
  character,
  accessory,
  size = 48,
}: {
  character?: number
  accessory?: string | null
  size?: number
}) {
  return (
    <svg className="character-portrait" width={size} height={size} viewBox="-52 -42 104 104" aria-hidden="true">
      <CharacterFigure character={character} accessory={accessory} />
    </svg>
  )
}

/** Eyes shut, and a big slow yawn (timing in index.css). */
const YAWN = (
  <>
    <path className="hug-eye" d="M-11 1 q4 -3 8 0" />
    <path className="hug-eye" d="M3 1 q4 -3 8 0" />
    <ellipse className="yawn-mouth" cx="0" cy="11" rx="4" ry="5" />
    <circle className="hug-blush" cx="-13" cy="9" r="4" />
    <circle className="hug-blush" cx="13" cy="9" r="4" />
  </>
)

/** Like CharacterPortrait, but yawning. */
export function YawningPortrait({
  character,
  accessory,
  size,
}: {
  character?: number
  accessory?: string | null
  size: number
}) {
  return (
    <svg className="character-portrait" width={size} height={size} viewBox="-52 -42 104 104" aria-hidden="true">
      <CharacterFigure character={character} accessory={accessory} face={YAWN} />
    </svg>
  )
}
