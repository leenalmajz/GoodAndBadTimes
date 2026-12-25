import { type KeyboardEvent, useState } from 'react'
import { isBonusSquare } from '../../convex/boardSquares'
import { MAP_DAYS, MAP_H, MAP_W, mapOf } from '../lib/cornMaps'
import { type DayKernels, dailyOf } from '../lib/dayKernels'
import { CharacterFigure } from './Characters'
import { KernelShape } from './Kernel'

/** Keep the little popup inside the map. */
const popX = (x: number, width: number) => Math.max(width / 2 + 6, Math.min(MAP_W - width / 2 - 6, x))

/** How much of the map's height shows around the character, unless the whole map is open. */
const CLOSE_H = 210

/** For screen readers: "2 of 3 kernels". */
function earnedText(day: DayKernels) {
  const kernels = dailyOf(day)
  return `${kernels.filter((k) => k.earned).length} of ${kernels.length} kernels`
}

/**
 * One map, with the character on its square: the part around it, or the whole map. Tapping a square already stepped on
 * shows a little popup above it with that day's kernels.
 */
export function CornMap({
  square,
  character,
  accessory,
  steps,
  whole,
}: {
  square: number
  character: number
  accessory: string | null
  steps: ({ square: number } & DayKernels)[]
  whole: boolean
}) {
  const [open, setOpen] = useState<number | null>(null)
  const map = mapOf(square)
  const days = new Map(steps.map((s) => [s.square, s]))
  const openDay = open === null ? undefined : days.get(open)
  const spot = (i: number) => ({ x: map.spots[i][0], y: map.spots[i][1] })
  const me = spot(map.day)
  const height = whole ? MAP_H : CLOSE_H
  // The character stands above its square, so a little more room goes above.
  const top = whole ? 0 : Math.max(0, Math.min(MAP_H - CLOSE_H, me.y - CLOSE_H * 0.62))

  return (
    <svg
      className={`corn-map map-${map.theme}`}
      viewBox={`0 ${top.toFixed(1)} ${MAP_W} ${height.toFixed(1)}`}
      role="group"
      aria-label={`${map.name}: day ${map.day} of ${MAP_DAYS}`}
    >
      {/* The colour shows while the picture loads. */}
      <rect className="map-ground" width={MAP_W} height={MAP_H} onClick={() => setOpen(null)} />
      <image href={map.picture} width={MAP_W} height={MAP_H} pointerEvents="none" />
      {Array.from({ length: MAP_DAYS + 1 }, (_, i) => {
        const abs = map.first + i
        const p = spot(i)
        if (p.y < top - 20 || p.y > top + height + 20) return null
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
              'aria-label': `Day ${i}: ${earnedText(day)}`,
              onClick: toggle,
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  toggle()
                }
              },
            })}
          >
            {/* A bigger, see-through area to tap. */}
            {day && <circle className="square-tap" r="22" />}
            {i === 0 ? <rect className="start-sign" x="-20" y="-11" width="40" height="22" rx="11" /> : <circle className="square-disc" r={isFinish ? 18 : 15} />}
            {bonus && passed ? (
              // An emptied bag: a kernel where the gift was.
              <g transform="scale(0.85)">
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
      <g className="board-me" transform={`translate(${me.x} ${me.y - 42}) scale(0.32)`}>
        <CharacterFigure character={character} accessory={accessory} />
      </g>
      {open !== null && openDay && (
        <SquarePop
          top={top}
          x={spot(open - map.first).x}
          y={spot(open - map.first).y}
          day={open - map.first}
          kernels={openDay}
        />
      )}
    </svg>
  )
}

/** The popup above a tapped square: its day and the kernels earned that day. */
function SquarePop({
  top,
  x,
  y,
  day,
  kernels,
}: {
  top: number
  x: number
  y: number
  day: number
  kernels: DayKernels
}) {
  const all = dailyOf(kernels)
  // Wide enough for its kernels, 24 apart.
  const width = Math.max(112, all.length * 24 + 16)
  const left = popX(x, width)
  // Near the top of what shows it opens below its square instead.
  const below = y - top < 90
  const tip = below ? y + 18 : y - 18
  const base = below ? tip + 10 : tip - 10
  const edge = below ? base - 0.8 : base + 0.8
  return (
    <g className="square-pop" aria-hidden="true">
      <g transform={`translate(${left} ${below ? base + 55 : base + 7})`}>
        <rect x={-width / 2} y="-56" width={width} height="50" rx="12" />
        <text className="square-pop-title" y="-41">
          Day {day}
        </text>
        {all.map((k, i) => (
          <g key={k.label} transform={`translate(${(i - (all.length - 1) / 2) * 24} -20) scale(0.62)`}>
            <KernelShape empty={!k.earned} />
          </g>
        ))}
      </g>
      {/* The little point between the popup and its square. */}
      <path className="square-pop-point" d={`M${x - 8.5} ${base} L${x} ${tip} L${x + 8.5} ${base} Z`} />
      <path className="square-pop-edge" d={`M${x - 8} ${edge} L${x} ${tip} L${x + 8} ${edge}`} />
    </g>
  )
}
