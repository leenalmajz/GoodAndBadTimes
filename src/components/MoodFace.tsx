import { lerp, mixStops } from '../lib/moodColor'

type Props = { score: number; size?: number }

/** A face that goes from sad (0) to happy (100). */
export function MoodFace({ score, size = 180 }: Props) {
  const t = Math.min(Math.max(score, 0), 100) / 100
  const sadness = Math.max(0, 0.5 - t) * 2 // 1 at score 0, 0 from 50 up
  const joy = Math.max(0, t - 0.5) * 2 // 0 up to 50, 1 at 100

  // Grey-blue when low → soft yellow in the middle → sunny yellow when high.
  const fill = mixStops(t)
  // Brows only on the lower moods: gone by "Up and down" (from 46).
  const browOpacity = Math.min(1, Math.max(0, (0.44 - t) / 0.44) * 2)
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
