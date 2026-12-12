type Props = { score: number; size?: number }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** A face that goes from sad (0) to happy (100). */
export function MoodFace({ score, size = 180 }: Props) {
  const t = Math.min(Math.max(score, 0), 100) / 100
  const sadness = Math.max(0, 0.5 - t) * 2 // 1 at score 0, 0 from 50 up
  const joy = Math.max(0, t - 0.5) * 2 // 0 up to 50, 1 at 100

  // Grey-blue when low → lavender in the middle → sunny yellow when high.
  const fill = mixStops(t)
  const browOpacity = Math.max(0, 0.6 - joy * 0.6) + sadness * 0.4
  const ink = '#3b2a63'

  const mouthY = 132
  const curve = lerp(-34, 38, t) // negative = frown
  const mouthWidth = lerp(34, 46, t)
  const browLift = sadness * 12 // inner ends of the brows rise when sad
  const eyeH = lerp(9, 11, t) - joy * 4 // eyes squint a little when very happy

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label={`Mood face, ${Math.round(score)} out of 100`}
      className="mood-face"
    >
      <circle cx="100" cy="100" r="88" fill={fill} stroke={ink} strokeWidth="5" />
      {/* cheeks */}
      <circle cx="58" cy="118" r="13" fill="#ff7aa8" opacity={joy * 0.45} />
      <circle cx="142" cy="118" r="13" fill="#ff7aa8" opacity={joy * 0.45} />
      {/* brows */}
      <path
        d={`M 54 ${66 + browLift * 0.2} L 84 ${66 - browLift}`}
        stroke={ink}
        strokeWidth="6"
        strokeLinecap="round"
        opacity={browOpacity}
      />
      <path
        d={`M 146 ${66 + browLift * 0.2} L 116 ${66 - browLift}`}
        stroke={ink}
        strokeWidth="6"
        strokeLinecap="round"
        opacity={browOpacity}
      />
      {/* eyes */}
      <ellipse cx="70" cy="90" rx="9" ry={eyeH} fill={ink} />
      <ellipse cx="130" cy="90" rx="9" ry={eyeH} fill={ink} />
      {/* tear when really low */}
      <path
        d="M 66 106 q -6 10 0 14 q 6 -4 0 -14 z"
        fill="#7cc4ff"
        opacity={Math.max(0, sadness - 0.6) * 2.5}
      />
      {/* mouth */}
      <path
        d={`M ${100 - mouthWidth} ${mouthY} Q 100 ${mouthY + curve} ${100 + mouthWidth} ${mouthY}`}
        stroke={ink}
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  )
}

const STOPS: [number, [number, number, number]][] = [
  [0, [150, 166, 204]], // grey-blue
  [0.5, [208, 192, 245]], // lavender
  [1, [255, 206, 84]], // sunny yellow
]

function mixStops(t: number): string {
  const i = t <= 0.5 ? 0 : 1
  const [t0, c0] = STOPS[i]
  const [t1, c1] = STOPS[i + 1]
  const k = (t - t0) / (t1 - t0)
  const [r, g, b] = c0.map((c, j) => Math.round(lerp(c, c1[j], k)))
  return `rgb(${r} ${g} ${b})`
}
