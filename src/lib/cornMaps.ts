/** The Corn Path is a run of maps, 21 days (squares) each. Each map has its own scenery. */
export const MAP_DAYS = 21

export type Theme = 'corn' | 'forest' | 'seaside' | 'mountains'

export const MAPS: { theme: Theme; name: string }[] = [
  { theme: 'corn', name: 'The corn field' },
  { theme: 'forest', name: 'The forest' },
  { theme: 'seaside', name: 'The seaside' },
  { theme: 'mountains', name: 'The mountains' },
]

/**
 * Which map a square is on, and how far along it. Square 0 is the start of map 0; square 21 is the end of
 * map 0 (they stay there, at the finish, until the next step takes them onto map 1).
 */
export function mapOf(square: number) {
  const index = square === 0 ? 0 : Math.floor((square - 1) / MAP_DAYS)
  return { index, day: square - index * MAP_DAYS, first: index * MAP_DAYS, ...MAPS[index % MAPS.length] }
}

/** Whether this square finishes a map. */
export function finishesMap(square: number) {
  return square > 0 && square % MAP_DAYS === 0
}
