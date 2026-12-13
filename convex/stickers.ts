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
