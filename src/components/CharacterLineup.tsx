import { type KeyboardEvent, useEffect, useState } from 'react'
import { type Look, lookOf } from '../lib/characters'
import { BackHairArt, HeadArt } from './Characters'

/*
 * All six characters standing, in pairs (5–6 and 3–4 on top, 1–2 below), so their heights show.
 * Every few seconds one of them, picked at random, waves, blows a kiss or raises both hands
 * (animations in index.css under "Character lineup"). Tap one to pick it.
 */

/** Body measurements, feet at y = 0. Head radius 24 as everywhere else. */
const BUILD = {
  tall: { head: -150, shoulder: -121, waist: -64, arm: 46, legTop: -68, half: 25 },
  short: { head: -124, shoulder: -97, waist: -48, arm: 40, legTop: -52, half: 21 },
}

const ACTIONS = ['wave', 'kiss', 'cheer'] as const
type Action = (typeof ACTIONS)[number]

/** How long one movement lasts (matches index.css), and the quiet gap between movements. */
const MOVE_MS = 1800
const GAP_MS = [700, 2700] as const

/** Where each character stands: [x, ground y]. */
const SPOTS: Record<number, [number, number]> = {
  5: [44, 196],
  6: [118, 196],
  3: [242, 196],
  4: [316, 196],
  1: [143, 392],
  2: [217, 392],
}

function StandingFace() {
  return (
    <>
      <ellipse className="hug-pupil" cx="-7" cy="1" rx="3" ry="3.6" />
      <ellipse className="hug-pupil" cx="7" cy="1" rx="3" ry="3.6" />
      <circle className="hug-glint" cx="-6" cy="-0.4" r="1.1" />
      <circle className="hug-glint" cx="8" cy="-0.4" r="1.1" />
      <path className="hug-eye hug-smile stand-smile" d="M-4.5 9 q4.5 4.5 9 0" />
      {/* Lips pursed for a kiss: shown only while blowing one. */}
      <path className="hug-eye stand-pucker" d="M-1 7.5 q3 1.5 0 3 q3 1.5 0 3" />
      <circle className="hug-blush" cx="-13" cy="9" r="4" />
      <circle className="hug-blush" cx="13" cy="9" r="4" />
    </>
  )
}

/** `action` is the movement they're doing right now, if any. They wave with the arm away from their pair. */
function StandingCharacter({ look, action, waveArm }: { look: Look; action: Action | null; waveArm: 'l' | 'r' }) {
  const b = look.tall ? BUILD.tall : BUILD.short
  const top = look.tall ? 'right' : 'left'
  const arm = (side: 'l' | 'r') => {
    const x = side === 'l' ? -b.half - 5 : b.half + 5
    return (
      <g transform={`translate(${x} ${b.shoulder + 6})`}>
        <g className={`stand-arm stand-arm-${side}`}>
          <rect className={`hug-side-arm ${top}`} x="-5.5" y="0" width="11" height={b.arm} rx="5.5" />
          <circle className={`hug-hand skin-${look.skin}`} cx="0" cy={b.arm} r="6" />
        </g>
      </g>
    )
  }
  return (
    <g className={action ? `stand stand-${action} wave-${waveArm}` : 'stand'}>
      <ellipse className="stand-shadow" cx="0" cy="0" rx="30" ry="5" />
      <g className="stand-body">
        <g transform={`translate(0 ${b.head})`}>
          <BackHairArt look={look} />
        </g>
        {/* Legs and shoes */}
        <rect className="stand-leg" x="-13" y={b.legTop} width="11" height={-b.legTop - 6} rx="4" />
        <rect className="stand-leg" x="2" y={b.legTop} width="11" height={-b.legTop - 6} rx="4" />
        <ellipse className="stand-shoe" cx="-9" cy="-4" rx="9" ry="4.5" />
        <ellipse className="stand-shoe" cx="9" cy="-4" rx="9" ry="4.5" />
        {arm('l')}
        {arm('r')}
        <path
          className={`hug-body ${top}`}
          d={`M${-b.half} ${b.shoulder + 4} Q0 ${b.shoulder - 10} ${b.half} ${b.shoulder + 4} L${b.half + 4} ${b.waist} Q0 ${b.waist + 8} ${-b.half - 4} ${b.waist} Z`}
        />
        <g transform={`translate(0 ${b.head})`}>
          <HeadArt look={look} face={<StandingFace />} />
          <path className="stand-kiss-heart" d="M4 4 c-3 -4 -9 -1 -6 4 l6 6 l6 -6 c3 -5 -3 -8 -6 -4 z" />
        </g>
      </g>
    </g>
  )
}

/** Every few seconds, one random character does one random movement. Never the same one twice in a row. */
function useRandomMoves(characters: number[]) {
  const [move, setMove] = useState<{ character: number; action: Action; n: number } | null>(null)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let last = 0
    let n = 0
    let timer: number
    const next = (delay: number) => {
      timer = window.setTimeout(() => {
        const options = characters.filter((c) => c !== last)
        const character = options[Math.floor(Math.random() * options.length)]
        const action = ACTIONS[Math.floor(Math.random() * ACTIONS.length)]
        last = character
        setMove({ character, action, n: ++n })
        timer = window.setTimeout(() => {
          setMove(null)
          next(GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0]))
        }, MOVE_MS)
      }, delay)
    }
    next(1200)
    return () => window.clearTimeout(timer)
  }, [characters])
  return move
}

const CHARACTERS = Object.keys(SPOTS).map(Number)

export function CharacterLineup({ picked, onPick }: { picked: number | null; onPick: (character: number) => void }) {
  const characters = CHARACTERS
  const move = useRandomMoves(characters)
  const keys = (c: number) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onPick(c)
    }
  }
  return (
    <svg className="character-lineup" viewBox="0 0 360 410" role="radiogroup" aria-label="Pick your character">
      <line className="stand-ground" x1="8" x2="352" y1="196" y2="196" />
      <line className="stand-ground" x1="96" x2="264" y1="392" y2="392" />
      {characters.map((c) => {
        const [x, y] = SPOTS[c]
        const look = lookOf(c)
        return (
          <g
            key={c}
            transform={`translate(${x} ${y})`}
            className={picked === c ? 'stand-pick picked' : 'stand-pick'}
            role="radio"
            aria-checked={picked === c}
            aria-label={`Character ${c}, ${look.tall ? 'tall' : 'short'}`}
            tabIndex={0}
            onClick={() => onPick(c)}
            onKeyDown={keys(c)}
          >
            {/* A bigger, invisible target so a tap anywhere near them counts. */}
            <rect className="stand-hit" x="-32" y={look.tall ? -182 : -156} width="64" height={look.tall ? 190 : 164} />
            <ellipse className="stand-picked-ring" cx="0" cy="0" rx="32" ry="7" />
            <StandingCharacter
              key={move?.character === c ? move.n : 'still'}
              look={look}
              action={move?.character === c ? move.action : null}
              waveArm={c % 2 === 1 ? 'l' : 'r'}
            />
          </g>
        )
      })}
    </svg>
  )
}
