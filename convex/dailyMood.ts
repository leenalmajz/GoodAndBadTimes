const HOUR = 60 * 60 * 1000
/** A check-in counts until the next one, but no longer than this: nobody feels exactly the same all day. */
const LONGEST = 4 * HOUR
/** How long the last check-in of a day (or of the time shown) counts. */
const LAST = HOUR

/**
 * One mood for several check-ins, weighted by how long each lasted, like the area under the graph.
 * Feeling 20 from 1:00 to 4:00 and then 80 gives (20 × 3 + 80 × 1) / 4 = 35, where a plain average says 50.
 * `logs` in any order, not empty.
 */
export function moodOverTime(logs: { at: number; score: number }[]): number {
  const sorted = [...logs].sort((a, b) => a.at - b.at)
  let total = 0
  let weight = 0
  sorted.forEach((log, i) => {
    const next = sorted[i + 1]
    const lasted = next ? Math.min(next.at - log.at, LONGEST) : LAST
    total += log.score * lasted
    weight += lasted
  })
  return total / weight
}
