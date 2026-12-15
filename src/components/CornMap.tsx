import { type KeyboardEvent, type ReactNode, useState } from 'react'
import { isBonusSquare } from '../../convex/boardSquares'
import { MAP_DAYS, type Theme, mapOf } from '../lib/cornMaps'
import { DAILY, type DayKernels } from '../lib/dayKernels'
import { CharacterFigure } from './Characters'
import { KernelShape } from './Kernel'

/*
 * One 21-day map of the Corn Path: a board-game road of rows of four squares, winding back and forth upward,
 * with scenery for the map's theme and a landmark at the end.
 */

const W = 380
const COLS = 4
const COL_GAP = 80
const ROW_GAP = 96
const LEFT = 70
const ROWS = Math.ceil((MAP_DAYS + 1) / COLS)
const TOP = 170 // room for the landmark above the last row
const H = TOP + (ROWS - 1) * ROW_GAP + 70

/** Where spot `i` (0 = the start, 21 = the finish) sits. */
function spot(i: number) {
  const row = Math.floor(i / COLS)
  const col = i % COLS
  const x = LEFT + (row % 2 === 0 ? col : COLS - 1 - col) * COL_GAP
  return { x, y: H - 70 - row * ROW_GAP }
}

/** The road through every spot: straight along a row, a round bend up to the next. */
function roadPath() {
  let d = ''
  for (let i = 0; i <= MAP_DAYS; i++) {
    const p = spot(i)
    if (i === 0) {
      d = `M${p.x - 40} ${p.y} L${p.x} ${p.y}`
      continue
    }
    const prev = spot(i - 1)
    if (prev.y === p.y) {
      d += ` L${p.x} ${p.y}`
    } else {
      const out = prev.x > W / 2 ? 52 : -52
      d += ` C${prev.x + out} ${prev.y} ${p.x + out} ${p.y} ${p.x} ${p.y}`
    }
  }
  return d
}
const ROAD = roadPath()

/** Points along the road, to keep scenery off it. */
const ROAD_POINTS = (() => {
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= MAP_DAYS; i++) {
    const p = spot(i)
    pts.push(p)
    if (i === 0) continue
    const prev = spot(i - 1)
    if (prev.y === p.y) {
      for (let t = 0.2; t < 1; t += 0.2) pts.push({ x: prev.x + (p.x - prev.x) * t, y: p.y })
    } else {
      const out = prev.x > W / 2 ? 40 : -40
      for (let t = 0.1; t < 1; t += 0.1) pts.push({ x: prev.x + out * Math.sin(Math.PI * t), y: prev.y + (p.y - prev.y) * t })
    }
  }
  return pts
})()

/** A small seeded random, so each map always looks the same. */
function seeded(seed: number) {
  let a = seed * 2654435761
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Kind =
  | 'corn'
  | 'sunflower'
  | 'hay'
  | 'flower'
  | 'tuft'
  | 'pine'
  | 'tree'
  | 'mushroom'
  | 'palm'
  | 'shell'
  | 'starfish'
  | 'wave'
  | 'peak'
  | 'snowpine'
  | 'rock'

const SCENERY: Record<Theme, Kind[]> = {
  corn: ['corn', 'corn', 'corn', 'sunflower', 'hay', 'flower', 'tuft'],
  forest: ['pine', 'pine', 'tree', 'tree', 'mushroom', 'flower', 'tuft'],
  seaside: ['palm', 'shell', 'starfish', 'wave', 'wave', 'tuft'],
  mountains: ['peak', 'snowpine', 'snowpine', 'rock', 'tuft'],
}

/** About how tall each piece stands, to keep its top off the road too. */
const HEIGHT: Partial<Record<Kind, number>> = { corn: 30, sunflower: 38, pine: 40, tree: 35, palm: 48, peak: 32, snowpine: 36 }

/** Scatter scenery on the free ground: away from the road, the landmark and each other. */
function scenery(theme: Theme, seed: number) {
  const rand = seeded(seed)
  const kinds = SCENERY[theme]
  const placed: { x: number; y: number; kind: Kind }[] = []
  for (let tries = 0; tries < 400 && placed.length < 26; tries++) {
    const x = 18 + rand() * (W - 36)
    const y = TOP - 20 + rand() * (H - TOP + 10)
    const kind = kinds[Math.floor(rand() * kinds.length)]
    const height = HEIGHT[kind] ?? 14
    // Check the piece's foot, middle and top against the road (half its width plus the piece's).
    const clear = [0, height / 2, height].every((up) => ROAD_POINTS.every((p) => Math.hypot(p.x - x, p.y - (y - up)) > 32))
    if (!clear) continue
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 36)) continue
    placed.push({ x, y, kind })
  }
  return placed.sort((a, b) => a.y - b.y)
}

/** One piece of scenery standing at (0, 0): its base. */
function Piece({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'corn':
      return (
        <g className="sc-corn">
          <path className="sc-stem" d="M0 0 L0 -30" />
          <path className="sc-leaf" d="M0 -8 Q-10 -12 -12 -22 Q-4 -16 0 -14 Z" />
          <path className="sc-leaf" d="M0 -14 Q10 -18 12 -28 Q4 -22 0 -20 Z" />
          <ellipse className="sc-cob" cx="3" cy="-24" rx="3.6" ry="7" />
        </g>
      )
    case 'sunflower':
      return (
        <g>
          <path className="sc-stem" d="M0 0 L0 -24" />
          <path className="sc-leaf" d="M0 -8 Q8 -10 10 -16 Q3 -14 0 -12 Z" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <ellipse key={a} className="sc-petal-yellow" cx="0" cy="-34" rx="2.6" ry="5" transform={`rotate(${a} 0 -28)`} />
          ))}
          <circle className="sc-seed" cx="0" cy="-28" r="4.2" />
        </g>
      )
    case 'hay':
      return (
        <g>
          <rect className="sc-hay" x="-13" y="-16" width="26" height="16" rx="4" />
          <path className="sc-line" d="M-13 -8 L13 -8 M-6 -16 L-6 0 M6 -16 L6 0" />
        </g>
      )
    case 'flower':
      return (
        <g>
          <path className="sc-stem thin" d="M0 0 L0 -8" />
          {[0, 90, 180, 270].map((a) => (
            <circle key={a} className="sc-petal-pink" cx="0" cy="-13" r="2.6" transform={`rotate(${a} 0 -10)`} />
          ))}
          <circle className="sc-petal-middle" cx="0" cy="-10" r="1.8" />
        </g>
      )
    case 'tuft':
      return <path className="sc-tuft" d="M-6 0 Q-5 -7 -8 -10 M0 0 Q0 -8 0 -12 M6 0 Q5 -7 8 -10" />
    case 'pine':
      return (
        <g>
          <rect className="sc-trunk" x="-2.5" y="-6" width="5" height="6" />
          <path className="sc-pine" d="M0 -40 L-12 -20 L-6 -20 L-15 -6 L15 -6 L6 -20 L12 -20 Z" />
        </g>
      )
    case 'tree':
      return (
        <g>
          <rect className="sc-trunk" x="-3" y="-12" width="6" height="12" />
          <circle className="sc-tree" cx="0" cy="-22" r="13" />
          <circle className="sc-tree-light" cx="-4" cy="-26" r="4" />
        </g>
      )
    case 'mushroom':
      return (
        <g>
          <rect className="sc-mush-stem" x="-3" y="-8" width="6" height="8" rx="2" />
          <path className="sc-mush-cap" d="M-10 -7 Q0 -22 10 -7 Z" />
          <circle className="sc-dot" cx="-3" cy="-11" r="1.6" />
          <circle className="sc-dot" cx="4" cy="-12" r="1.3" />
        </g>
      )
    case 'palm':
      return (
        <g>
          <path className="sc-palm-trunk" d="M-2 0 Q-4 -18 3 -34 L7 -33 Q2 -18 3 0 Z" />
          <path className="sc-leaf" d="M5 -34 Q-8 -40 -16 -30 Q-6 -34 5 -32 Z" />
          <path className="sc-leaf" d="M5 -34 Q18 -42 24 -30 Q14 -36 5 -32 Z" />
          <path className="sc-leaf" d="M5 -34 Q2 -48 -8 -46 Q0 -42 4 -33 Z" />
          <path className="sc-leaf" d="M5 -34 Q12 -48 20 -44 Q12 -42 6 -33 Z" />
        </g>
      )
    case 'shell':
      return (
        <g>
          <path className="sc-shell" d="M0 0 L-9 -8 Q0 -16 9 -8 Z" />
          <path className="sc-line" d="M0 0 L-4 -11 M0 0 L0 -12 M0 0 L4 -11" />
        </g>
      )
    case 'starfish':
      return (
        <path
          className="sc-star"
          d="M0 -14 L3 -6 L11 -6 L5 -1 L7 7 L0 3 L-7 7 L-5 -1 L-11 -6 L-3 -6 Z"
          transform="translate(0 -6)"
        />
      )
    case 'wave':
      return (
        <g>
          <ellipse className="sc-water" cx="0" cy="-6" rx="17" ry="7" />
          <path className="sc-wave" d="M-10 -6 q2.5 -3 5 0 t5 0 t5 0 t5 0" />
        </g>
      )
    case 'peak':
      return (
        <g>
          <path className="sc-mountain" d="M-20 0 L0 -32 L20 0 Z" />
          <path className="sc-snow" d="M-7 -21 L0 -32 L7 -21 L3 -23 L0 -20 L-3 -23 Z" />
        </g>
      )
    case 'snowpine':
      return (
        <g>
          <rect className="sc-trunk" x="-2.5" y="-6" width="5" height="6" />
          <path className="sc-pine" d="M0 -36 L-11 -18 L-5 -18 L-13 -6 L13 -6 L5 -18 L11 -18 Z" />
          <path className="sc-snow" d="M0 -36 L-5 -28 L0 -30 L5 -28 Z" />
        </g>
      )
    case 'rock':
      return <path className="sc-rock" d="M-11 0 Q-12 -9 -3 -11 Q8 -13 11 -4 Q12 0 10 0 Z" />
  }
}

/** The landmark at the end of each map, centred on (0, 0) at its base. */
function Landmark({ theme }: { theme: Theme }): ReactNode {
  switch (theme) {
    case 'corn':
      return (
        <g>
          <rect className="lm-red" x="-30" y="-40" width="60" height="40" />
          <path className="lm-roof" d="M-36 -38 L0 -66 L36 -38 Z" />
          <rect className="lm-white" x="-11" y="-26" width="22" height="26" />
          <path className="lm-line" d="M-11 -26 L11 0 M11 -26 L-11 0" />
          <circle className="lm-white" cx="0" cy="-50" r="6" />
        </g>
      )
    case 'forest':
      return (
        <g>
          <rect className="lm-wood" x="-28" y="-34" width="56" height="34" rx="2" />
          <path className="lm-line" d="M-28 -23 L28 -23 M-28 -12 L28 -12" />
          <path className="lm-roof-dark" d="M-34 -32 L0 -58 L34 -32 Z" />
          <rect className="lm-wood" x="14" y="-62" width="8" height="18" />
          <rect className="lm-window" x="-20" y="-28" width="12" height="10" rx="1" />
          <rect className="lm-door" x="4" y="-22" width="12" height="22" rx="1" />
        </g>
      )
    case 'seaside':
      return (
        <g>
          <ellipse className="sc-water" cx="0" cy="0" rx="44" ry="9" />
          <path className="lm-white" d="M-12 0 L-8 -70 L8 -70 L12 0 Z" />
          <path className="lm-red" d="M-11 -14 L11 -14 L10.4 -28 L-10.4 -28 Z M-9.8 -42 L9.8 -42 L9.2 -56 L-9.2 -56 Z" />
          <rect className="lm-light" x="-7" y="-80" width="14" height="10" />
          <path className="lm-roof" d="M-10 -80 L0 -90 L10 -80 Z" />
        </g>
      )
    case 'mountains':
      return (
        <g>
          <path className="sc-mountain" d="M-56 0 L0 -70 L56 0 Z" />
          <path className="sc-snow" d="M-18 -48 L0 -70 L18 -48 L8 -52 L0 -44 L-8 -52 Z" />
          <path className="lm-line" d="M0 -70 L0 -96" />
          <path className="lm-flag" d="M0 -96 L20 -90 L0 -84 Z" />
        </g>
      )
  }
}

/** Keep the little popup inside the map. */
const POP_W = 112
const popX = (x: number) => Math.max(POP_W / 2 + 6, Math.min(W - POP_W / 2 - 6, x))

/**
 * One map of the Corn Path, with the character on its square. Tapping a square already stepped on
 * shows a little popup above it with that day's kernels.
 */
export function CornMap({
  square,
  character,
  accessory,
  steps,
}: {
  square: number
  character: number
  accessory: string | null
  steps: ({ square: number } & DayKernels)[]
}) {
  const [open, setOpen] = useState<number | null>(null)
  const map = mapOf(square)
  const days = new Map(steps.map((s) => [s.square, s]))
  const openDay = open === null ? undefined : days.get(open)
  const pieces = scenery(map.theme, map.index + 1)
  const finish = spot(MAP_DAYS)
  const me = spot(map.day)

  return (
    <svg
      className={`corn-map map-${map.theme}`}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${map.name}: day ${map.day} of ${MAP_DAYS}`}
    >
      <rect className="map-ground" x="0" y="0" width={W} height={H} rx="22" onClick={() => setOpen(null)} />
      <g transform={`translate(${W / 2} ${TOP - 70})`}>
        <Landmark theme={map.theme} />
      </g>
      {pieces.map((p, i) => (
        <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
          <Piece kind={p.kind} />
        </g>
      ))}
      {/* A little path from the last square up to the landmark. */}
      <path className="board-road-edge" d={`M${finish.x} ${finish.y} Q${finish.x} ${TOP - 40} ${W / 2} ${TOP - 66}`} />
      <path className="board-road" d={`M${finish.x} ${finish.y} Q${finish.x} ${TOP - 40} ${W / 2} ${TOP - 66}`} />
      <path className="board-road-edge" d={ROAD} />
      <path className="board-road" d={ROAD} />
      <path className="map-road-dash" d={ROAD} />
      {Array.from({ length: MAP_DAYS + 1 }, (_, i) => {
        const abs = map.first + i
        const p = spot(i)
        const bonus = i > 0 && i < MAP_DAYS && isBonusSquare(abs)
        const passed = abs <= square
        const isFinish = i === MAP_DAYS
        const kind =
          i === 0 ? 'start' : isFinish ? 'finish' : bonus ? (passed ? 'gift open' : 'gift') : passed ? 'passed' : 'ahead'
        const day = i > 0 ? days.get(abs) : undefined
        const toggle = () => setOpen((o) => (o === abs ? null : abs))
        return (
          <g
            key={i}
            className={`board-square ${kind}${passed && isFinish ? ' passed' : ''}${day ? ' tappable' : ''}`}
            transform={`translate(${p.x} ${p.y})`}
            {...(day && {
              role: 'button',
              tabIndex: 0,
              'aria-label': `Day ${i}: ${DAILY.filter((k) => k.earned(day)).length} of 3 kernels`,
              onClick: toggle,
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  toggle()
                }
              },
            })}
          >
            <circle r={isFinish ? 24 : 20} />
            {bonus && passed ? (
              // An emptied bag: a kernel where the gift was.
              <g transform="scale(1.05)">
                <KernelShape />
              </g>
            ) : (
              <text className={i === 0 || !(bonus || isFinish) ? 'board-number' : 'board-emoji'} dy="0.35em">
                {i === 0 ? 'Start' : isFinish ? '🏁' : bonus ? '🎁' : i}
              </text>
            )}
          </g>
        )
      })}
      <g className="board-me" transform={`translate(${me.x} ${me.y - 58}) scale(0.4)`}>
        <CharacterFigure character={character} accessory={accessory} />
      </g>
      {open !== null && openDay && (
        <SquarePop x={spot(open - map.first).x} y={spot(open - map.first).y} day={open - map.first} kernels={openDay} />
      )}
    </svg>
  )
}

/** The popup above a tapped square: its day and the kernels earned that day. */
function SquarePop({ x, y, day, kernels }: { x: number; y: number; day: number; kernels: DayKernels }) {
  const left = popX(x)
  const earned = DAILY.filter((k) => k.earned(kernels)).length
  return (
    <g className="square-pop" aria-hidden="true">
      <g transform={`translate(${left} ${y - 26})`}>
        <rect x={-POP_W / 2} y="-56" width={POP_W} height="50" rx="12" />
        <text className="square-pop-title" y="-41">
          Day {day} · {earned}/3
        </text>
        {DAILY.map((k, i) => (
          <g key={k.label} transform={`translate(${(i - 1) * 24} -20) scale(0.62)`}>
            <KernelShape empty={!k.earned(kernels)} />
          </g>
        ))}
      </g>
      {/* The little point under the popup, over the square. */}
      <path className="square-pop-point" d={`M${x - 8.5} ${y - 33} L${x} ${y - 23} L${x + 8.5} ${y - 33} Z`} />
      <path className="square-pop-edge" d={`M${x - 8} ${y - 32.2} L${x} ${y - 23} L${x + 8} ${y - 32.2}`} />
    </g>
  )
}
