import { memo } from 'react'
import { lookOf } from '../../lib/characters'

/** Things that stand around in both study rooms, drawn flat. Coordinates are in the scene's 900 × 900. */

export const INK = '#1b1430'
const BOOKS = ['#7a3b46', '#355c6b', '#8a6a34', '#4d5f3f', '#5b4680', '#a4553b', '#2f4d6e', '#c09a56']

/** Always the same "random" numbers for a seed, so a shelf never rearranges itself. */
function randomOf(seed: number) {
  let t = seed
  return () => {
    t = (t + 0x6d2b79f5) | 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** A bookcase full of books. One path per colour keeps it light, however many books there are. */
export const Shelf = memo(function Shelf({
  x,
  y,
  w,
  h,
  rows,
  seed,
  book = 11,
  wood = '#7d4e2b',
}: {
  x: number
  y: number
  w: number
  h: number
  rows: number
  seed: number
  /** How wide a book is, about. */
  book?: number
  wood?: string
}) {
  const random = randomOf(seed)
  const edge = Math.max(4, book * 0.7)
  const rowH = (h - edge) / rows
  const paths = BOOKS.map(() => '')
  for (let r = 0; r < rows; r++) {
    const floor = y + edge + (r + 1) * rowH - edge
    let at = x + edge + 1
    while (at < x + w - edge - book * 0.7) {
      const wide = Math.min(book * (0.7 + random() * 0.7), x + w - edge - at)
      if (random() < 0.07) {
        at += wide * 1.4
        continue
      }
      const tall = (rowH - edge) * (0.62 + random() * 0.3)
      paths[Math.floor(random() * BOOKS.length)] +=
        `M${at.toFixed(1)} ${floor.toFixed(1)}v${(-tall).toFixed(1)}h${wide.toFixed(1)}v${tall.toFixed(1)}z`
      at += wide
    }
  }
  return (
    <g strokeLinejoin="round">
      <rect x={x} y={y} width={w} height={h} fill={wood} stroke={INK} strokeWidth="2.5" />
      <rect x={x + edge} y={y + edge} width={w - edge * 2} height={h - edge * 2} fill="#3f2618" />
      {paths.map((d, i) => d && <path key={i} d={d} fill={BOOKS[i]} stroke="#2a1a18" strokeWidth={book > 8 ? 1.2 : 0.6} />)}
      {Array.from({ length: rows }, (_, r) => (
        <rect key={r} x={x + edge / 2} y={y + edge + (r + 1) * rowH - edge} width={w - edge} height={edge} fill={wood} stroke="#4f2f1a" strokeWidth="1" />
      ))}
    </g>
  )
})

/** A banker's lamp with a green shade, standing on (x, y). */
export function DeskLamp({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="2.4" strokeLinejoin="round">
      <ellipse cx="0" cy="-3" rx="19" ry="6" fill="#a97a34" />
      <rect x="-3" y="-54" width="6" height="50" fill="#c99a4b" />
      <path d="M-34 -52 Q-32 -80 0 -80 Q32 -80 34 -52 Z" fill="#2f7d57" />
      <path d="M-24 -58 Q-20 -72 -4 -74" fill="none" stroke="#7cc79c" strokeWidth="3" strokeLinecap="round" />
    </g>
  )
}

/** A lamp hanging from (x, 0) down to y. */
export function HangingLamp({ x, y, s = 1, shade = '#f2d49a' }: { x: number; y: number; s?: number; shade?: string }) {
  return (
    <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
      <path d={`M${x} 0V${y - 26 * s}`} fill="none" stroke="#3a2618" strokeWidth="3" />
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-9 -28H9L13 -18H-13Z" fill="#8a5a2c" />
        <path d="M-32 -2 Q-30 -20 0 -20 Q30 -20 32 -2 Z" fill="#8a5a2c" />
        <path d="M-30 -2 Q-26 20 0 20 Q26 20 30 -2 Z" fill={shade} />
      </g>
    </g>
  )
}

export function Mug({ x, y, s = 1, fill = '#f3ead8' }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
      <path d="M21 -34 Q40 -36 38 -20 Q36 -8 19 -10" fill="none" strokeWidth="9" />
      <path d="M21 -34 Q40 -36 38 -20 Q36 -8 19 -10" fill="none" stroke={fill} strokeWidth="4.5" />
      <path d="M-22 -44 L-19 -4 Q0 6 19 -4 L22 -44 Z" fill={fill} />
      <ellipse cx="0" cy="-44" rx="22" ry="7" fill={fill} />
      <ellipse cx="0" cy="-43" rx="17" ry="4.6" fill="#5a3420" stroke="none" />
    </g>
  )
}

/** Books lying on each other, the lowest on (x, y). */
export function BookPile({ x, y, colors }: { x: number; y: number; colors: string[] }) {
  return (
    <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
      {colors.map((c, i) => {
        const w = 104 - i * 9
        const dx = i % 2 ? 6 : 0
        const top = y - (i + 1) * 25
        return (
          <g key={c}>
            <rect x={x - w / 2 + dx + 4} y={top + 4} width={w - 6} height="17" fill="#f1e4c8" strokeWidth="1.6" />
            <path d={`M${x + w / 2 + dx} ${top}H${x - w / 2 + dx + 8}Q${x - w / 2 + dx - 5} ${top + 12} ${x - w / 2 + dx + 8} ${top + 25}H${x + w / 2 + dx}V${top + 20}H${x - w / 2 + dx + 10}Q${x - w / 2 + dx + 4} ${top + 12} ${x - w / 2 + dx + 10} ${top + 5}H${x + w / 2 + dx}Z`} fill={c} />
          </g>
        )
      })}
    </g>
  )
}

/** A wooden chair back, its seat at (x, y). */
export function ChairBack({ x, y, s = 1, wood = '#8a552d' }: { x: number; y: number; s?: number; wood?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={wood} stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
      <path d="M-58 0V-112Q-58 -122 -48 -122H48Q58 -122 58 -112V0H46V-88H-46V0Z" />
      {[-30, -10, 10, 30].map((dx) => (
        <rect key={dx} x={dx - 4} y="-90" width="8" height="90" />
      ))}
    </g>
  )
}

/** Someone else studying, seen from behind. */
export function Guest({ x, y, s = 1, top, hair, bun = false }: { x: number; y: number; s?: number; top: string; hair: string; bun?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="2" strokeLinejoin="round">
      <path d="M-30 44 Q-32 12 0 10 Q32 12 30 44 Z" fill={top} />
      {bun && <circle cx="0" cy="-32" r="9" fill={hair} />}
      <circle cx="0" cy="-8" r="20" fill={hair} />
    </g>
  )
}

export function Hand({ character, at: [cx, cy] }: { character: number; at: [number, number] }) {
  return <circle className={`hug-hand skin-${lookOf(character).skin}`} cx={cx} cy={cy} r="16" style={{ strokeWidth: 3.6 }} />
}

/** A sleeve and hand of a character, from shoulder to hand, in their own colours. */
export function Arm({ character, d, hand }: { character: number; d: string; hand?: [number, number] }) {
  const look = lookOf(character)
  return (
    <>
      {hand && <Hand character={character} at={hand} />}
      <path d={d} fill="none" stroke={INK} strokeWidth="50" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={look.tall ? '#26b5a0' : '#8b5cf6'} strokeWidth="42" strokeLinecap="round" strokeLinejoin="round" />
    </>
  )
}
