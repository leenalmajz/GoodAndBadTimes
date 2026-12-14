export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const STOPS: [number, [number, number, number]][] = [
  [0, [150, 166, 204]], // grey-blue
  [0.5, [246, 222, 150]], // soft yellow
  [1, [255, 206, 84]], // sunny yellow
]

/** The mood colour for a score: grey-blue (low), soft yellow (middle), sunny yellow (high). */
export function moodColor(score: number): string {
  return mixStops(Math.min(Math.max(score, 0), 100) / 100)
}

export function mixStops(t: number): string {
  const i = t <= 0.5 ? 0 : 1
  const [t0, c0] = STOPS[i]
  const [t1, c1] = STOPS[i + 1]
  const k = (t - t0) / (t1 - t0)
  const [r, g, b] = c0.map((c, j) => Math.round(lerp(c, c1[j], k)))
  return `rgb(${r} ${g} ${b})`
}
