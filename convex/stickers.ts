// Sticker ids shared by the journal backend (validation) and frontend (artwork).
export const STICKER_IDS = ['corn', 'heart', 'star', 'sun', 'rainbow', 'flower', 'tea', 'cloud', 'proud'] as const
export type StickerId = (typeof STICKER_IDS)[number]
export const MAX_STICKERS = 12

export const isStickerId = (s: string): s is StickerId => (STICKER_IDS as readonly string[]).includes(s)

export const STICKER_NAMES: Record<StickerId, string> = {
  corn: 'Purple corn',
  heart: 'Happy heart',
  star: 'Shining star',
  sun: 'Sunshine',
  rainbow: 'Rainbow',
  flower: 'Flower',
  tea: 'Cup of tea',
  cloud: 'Rain cloud',
  proud: 'Proud of me',
}

/** A sticker dropped on a surface: x/y are percentages, r is a tilt in degrees. */
export type Placement = { id: string; x: number; y: number; r: number }

const inRange = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi
export const isValidPlacement = (s: Placement) =>
  isStickerId(s.id) && inRange(s.x, 0, 100) && inRange(s.y, 0, 100) && inRange(s.r, -30, 30)
