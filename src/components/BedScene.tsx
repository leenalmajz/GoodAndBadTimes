import { lookOf } from '../lib/characters'
import { BackHair, HeadArt } from './Characters'

/** Eyes shut, a small sleepy mouth. Same local units as Characters.tsx (head centred on 0, 0, radius 24). */
const ASLEEP = (
  <>
    <path className="hug-eye" d="M-11 2 q4 3.5 8 0" />
    <path className="hug-eye" d="M3 2 q4 3.5 8 0" />
    <path className="hug-eye hug-smile" d="M-2.5 11.5 q2.5 1.8 5 0" />
    <circle className="hug-blush" cx="-13" cy="9" r="4" />
    <circle className="hug-blush" cx="13" cy="9" r="4" />
  </>
)

/** Someone's character asleep in bed, tucked in under a corn-yellow blanket, with floating z's. */
export function BedScene({ character, size = 240 }: { character?: number; size?: number }) {
  const look = lookOf(character)
  return (
    <svg className="bed-scene" width={size} height={(size * 140) / 200} viewBox="-100 -70 200 140" aria-hidden="true">
      <rect className="bed-headboard" x="-84" y="-52" width="168" height="92" rx="16" />
      <ellipse className="bed-pillow" cx="0" cy="12" rx="50" ry="17" />
      <g transform="rotate(-14 0 10)">
        <BackHair look={look} />
        <HeadArt look={look} face={ASLEEP} />
      </g>
      <path className="bed-blanket" d="M-90 26 Q0 16 90 26 L92 62 L-92 62 Z" />
      <path className="bed-fold" d="M-90 26 Q0 16 90 26 L90 35 Q0 25 -90 35 Z" />
      <rect className="bed-frame" x="-96" y="60" width="192" height="8" rx="4" />
      <g className="bed-zzz">
        <text x="36" y="-28" fontSize="12">z</text>
        <text x="48" y="-42" fontSize="16">z</text>
        <text x="62" y="-58" fontSize="20">Z</text>
      </g>
    </svg>
  )
}
