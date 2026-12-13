import type { ReactNode } from 'react'

/**
 * The two Purple Corn characters, head and shoulders, shared by the hug and the song scenes.
 * Everything is in local units with the head centred on (0, 0), radius 24. Place them with a transform.
 * Children of a head (earbuds, SMIL animations) move with it.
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

const HIS_COILS: [number, number, number][] = [
  [-25.6, -4.5, 5.5],
  [-23.8, -10.6, 5.5],
  [-20.5, -16, 5.5],
  [-16, -20.5, 5.5],
  [-10.6, -23.8, 5.5],
  [-4.5, -25.6, 5.5],
  [1.8, -25.9, 5.5],
  [8, -24.7, 5.5],
  [13.8, -22, 5.5],
  [18.7, -18.1, 5.5],
  [22.5, -13, 5.5],
  [25, -7.2, 5.5],
  [-19.7, -3.5, 5],
  [-17.7, -9.4, 5],
  [-13.9, -14.4, 5],
  [-8.8, -18, 5],
  [-2.8, -19.8, 5],
  [3.5, -19.7, 5],
  [9.4, -17.7, 5],
  [14.4, -13.9, 5],
  [18, -8.8, 5],
]

// One full mass of loose curls behind her head that opens out over her shoulders and back.
const HER_BACK_CURLS: [number, number, number][] = [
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

/** His teal top: rounded shoulders just under his head, like the hug. */
export function HisBody() {
  return <path className="hug-body right" d="M-36 34 Q0 18 36 34 L44 96 L-44 96 Z" />
}

/** His face and short coily hair, tilted `tilt` degrees around the neck. */
export function HisHead({ tilt = 0, children }: { tilt?: number; children?: ReactNode }) {
  return (
    <g className="hug-head right" transform={`rotate(${tilt} 0 24)`}>
      <circle className="hug-face right" cx="0" cy="0" r="24" />
      <g className="hug-hair right">
        <path d="M-23 -4 Q-24 -26 0 -27 Q24 -26 23 -4 Q12 -16 0 -16 Q-12 -16 -23 -4 Z" />
        {HIS_COILS.map(([cx, cy, r]) => (
          <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      <Face />
      {children}
    </g>
  )
}

/** Her curls that fall behind her shoulders: draw before her body. Tilt and children as for her head. */
export function HerBackHair({ tilt = 0, children }: { tilt?: number; children?: ReactNode }) {
  return (
    <g transform={`rotate(${tilt} 0 24)`}>
      <g className="hug-hair left">
        <path d="M-27 -6 Q-28 -30 0 -30 Q28 -30 27 -6 L38 46 Q0 60 -38 46 Z" />
        {HER_BACK_CURLS.map(([cx, cy, r]) => (
          <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      {children}
    </g>
  )
}

/** Her purple top: rounded shoulders just under her head, like the hug. */
export function HerBody() {
  return <path className="hug-body left" d="M-26 35 Q0 19 26 35 L38 90 L-38 90 Z" />
}

/** Her face and fringe of soft curls. */
export function HerHead({ tilt = 0, children }: { tilt?: number; children?: ReactNode }) {
  return (
    <g className="hug-head left" transform={`rotate(${tilt} 0 24)`}>
      <circle className="hug-face left" cx="0" cy="0" r="24" />
      <g className="hug-hair left">
        <path d="M-24 -5 Q-25 -28 0 -28 Q25 -28 24 -5 Q13 -17 0 -16 Q-13 -17 -24 -5 Z" />
        <circle cx="-12" cy="-17" r="7" />
        <circle cx="0" cy="-20" r="7.5" />
        <circle cx="12" cy="-17" r="7" />
      </g>
      <Face />
      {children}
    </g>
  )
}
