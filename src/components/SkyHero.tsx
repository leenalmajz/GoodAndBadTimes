import type { ReactNode } from 'react'
import { useNow } from '../lib/useNow'

type Sky = 'dawn' | 'day' | 'dusk' | 'night'

const skyAt = (hour: number): Sky => (hour < 5 || hour >= 21 ? 'night' : hour < 9 ? 'dawn' : hour < 17 ? 'day' : 'dusk')
const GREETINGS: Record<Sky, string> = {
  dawn: 'Good morning',
  day: 'Good day',
  dusk: 'Good evening',
  night: 'Hello',
}

/** One corn plant, portrait on (0, 0): 70 tall. `lean` tilts it, so a row doesn't look printed. */
function Plant({ x, y, scale, lean }: { x: number; y: number; scale: number; lean: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${lean}) scale(${scale})`}>
      <path className="field-stem" d="M0 0 C1 -20 -1 -40 0 -64" />
      <path className="field-leaf" d="M0 -8 C-13 -14 -22 -26 -24 -42 C-11 -38 0 -26 0 -8 Z" />
      <path className="field-leaf light" d="M0 -10 C12 -16 21 -28 23 -45 C10 -40 0 -28 0 -10 Z" />
      <ellipse className="field-cob" cx="0" cy="-44" rx="9.5" ry="18" />
      <path className="field-kernels" d="M-3.2 -58 V-32 M3.2 -58 V-32" />
      <path className="field-husk" d="M0 -20 C-9 -24 -12 -34 -10 -44 C-6 -37 -2 -32 0 -28 C2 -32 6 -37 10 -44 C12 -34 9 -24 0 -20 Z" />
      <path className="field-tassel" d="M0 -62 L-4 -71 M0 -62 L0 -74 M0 -62 L4 -71" />
    </g>
  )
}

/** x, y, size, lean. Small ones stand further away. */
const FAR = [14, 50, 86, 122, 158, 194, 230, 266, 302, 338, 374].map((x, i) => [x, 181 - 7 * Math.sin(x / 62), 0.42 + (i % 3) * 0.03, (i % 5) - 2])
const NEAR = [4, 52, 104, 158, 212].map((x, i) => [x, 224 + 3 * Math.sin(x / 40), 0.74 + (i % 3) * 0.07, ((i * 3) % 7) - 3])

/** The purple cornfield, under a sky that follows the time of day. `portrait` sits in its corner. */
export function SkyHero({ portrait, children }: { portrait?: ReactNode; children: (greeting: string) => ReactNode }) {
  const sky = skyAt(new Date(useNow()).getHours())
  return (
    <section className={`sky-hero sky-${sky}`}>
      <svg className="sky-scene" viewBox="0 0 400 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        {sky === 'night' &&
          [[52, 92, 1.6], [246, 40, 1.8], [292, 96, 1.2], [334, 30, 1.4], [372, 88, 1.7], [18, 130, 1.2]].map(
            ([cx, cy, r]) => <circle key={cx} className="sky-star" cx={cx} cy={cy} r={r} />,
          )}
        <circle className="sky-glow" cx="322" cy={sky === 'day' ? 52 : 104} r="46" />
        <circle className="sky-light" cx="322" cy={sky === 'day' ? 52 : 104} r="24" />
        <path className="hill-back" d="M0 166 C70 138 130 150 200 160 C280 171 330 140 400 150 V230 H0 Z" />
        <path className="hill-mid" d="M0 184 C60 168 120 172 190 182 C270 193 330 170 400 176 V230 H0 Z" />
        {FAR.map(([x, y, s, l]) => (
          <Plant key={x} x={x} y={y + 8} scale={s} lean={l} />
        ))}
        <path className="hill-front" d="M0 208 C80 196 150 204 220 210 C290 216 340 204 400 206 V230 H0 Z" />
        {NEAR.map(([x, y, s, l]) => (
          <Plant key={x} x={x} y={y + 6} scale={s} lean={l} />
        ))}
      </svg>
      <div className="sky-text">{children(GREETINGS[sky])}</div>
      {portrait && <div className="sky-portrait">{portrait}</div>}
    </section>
  )
}
