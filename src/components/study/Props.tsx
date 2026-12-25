import { lookOf } from '../../lib/characters'

/** Things drawn in front of the study rooms' paintings. */

/** The brown line of the paintings, and the darker one of the characters. */
export const INK = '#2b1712'
const BODY_INK = '#1b1430'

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

type ChairProps = { x: number; y: number; s?: number }

/** The library's chair: a slatted wooden back, its seat at (x, y). */
export function WoodenChair({ x, y, s = 1 }: ChairProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#84491f" stroke={INK} strokeWidth="1.8" strokeLinejoin="round">
      {[-36, -18, 0, 18, 36].map((dx) => (
        <rect key={dx} x={dx - 5} y="-100" width="10" height="100" fill="#6f3b18" />
      ))}
      <path d="M-62 0L-60 -116Q-59 -122 -53 -122Q-47 -122 -47 -116V0ZM62 0L60 -116Q59 -122 53 -122Q47 -122 47 -116V0Z" />
      <path d="M-58 -114Q0 -132 58 -114V-90Q0 -106 -58 -90Z" fill="#9a5a29" />
      <path d="M-50 -109Q0 -125 50 -109" fill="none" stroke="#c98a4e" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  )
}

/** The café's chair: a round bamboo frame with a cream and green weave, its seat at (x, y). */
export function RattanChair({ x, y, s = 1 }: ChairProps) {
  const back = 'M-52 0V-70Q-50 -124 0 -124Q50 -124 52 -70V0'
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} strokeLinejoin="round">
      <pattern id="study-weave" width="10" height="10" patternUnits="userSpaceOnUse">
        <rect width="10" height="10" fill="#ecdfbd" />
        <path d="M2.5 0.6l1.9 1.9l-1.9 1.9l-1.9 -1.9zM7.5 5.6l1.9 1.9l-1.9 1.9l-1.9 -1.9z" fill="#5d6b45" />
      </pattern>
      <path d={`${back}Z`} fill="url(#study-weave)" />
      <path d={back} fill="none" stroke={INK} strokeWidth="13" />
      <path d={back} fill="none" stroke="#b98243" strokeWidth="9.4" />
      <path d="M-54 -30V-70Q-52 -125 0 -126" fill="none" stroke="#e0b272" strokeWidth="2" strokeLinecap="round" />
      <path d="M-57 -24h10M-57 -58h10M-44 -98l8 6M44 -98l-8 6M57 -24h-10M57 -58h-10M0 -129v10" stroke="#6b4220" strokeWidth="2.6" />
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
      <path d={d} fill="none" stroke={BODY_INK} strokeWidth="50" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={look.tall ? '#26b5a0' : '#8b5cf6'} strokeWidth="42" strokeLinecap="round" strokeLinejoin="round" />
    </>
  )
}
