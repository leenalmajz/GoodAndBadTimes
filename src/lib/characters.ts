/** How each Purple Corn character looks. Users get one of these by number (users.character). */
export type HairStyle = 'long-curls' | 'coils' | 'long-straight' | 'short-straight'

export type Look = {
  tall: boolean
  skin: 'light' | 'deep'
  hair: 'black' | 'dark-blonde' | 'blonde' | 'brown'
  style: HairStyle
}

export const LOOKS: Record<number, Look> = {
  1: { tall: false, skin: 'light', hair: 'black', style: 'long-curls' },
  2: { tall: true, skin: 'deep', hair: 'black', style: 'coils' },
  3: { tall: false, skin: 'light', hair: 'dark-blonde', style: 'long-curls' },
  4: { tall: true, skin: 'light', hair: 'dark-blonde', style: 'long-curls' },
  5: { tall: false, skin: 'light', hair: 'blonde', style: 'long-straight' },
  6: { tall: true, skin: 'light', hair: 'brown', style: 'short-straight' },
}

export const DEFAULT_CHARACTER = 1

export function lookOf(character: number | undefined): Look {
  return LOOKS[character ?? DEFAULT_CHARACTER] ?? LOOKS[DEFAULT_CHARACTER]
}

/**
 * Who stands where in a two-person scene. The taller one takes the tall spot (in the hug, the one whose
 * arms go around the other). When they're the same height, the sender (`from`) takes it.
 */
export function pair(from: number | undefined, to: number | undefined): { tall: Look; short: Look } {
  const a = lookOf(from)
  const b = lookOf(to)
  if (!a.tall && b.tall) return { tall: b, short: a }
  return { tall: a, short: b }
}
