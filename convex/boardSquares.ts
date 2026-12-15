/**
 * Kernels on the Corn Path, shared by the server and the app:
 * - every 5th square is a bonus square with a bag of kernels;
 * - the corn shop sells outfits for kernels (drawings in src/components/Accessory.tsx).
 */

/** Kernels in the bag on a bonus square. */
export const BONUS_KERNELS = 5
/** Every this many squares is a bonus square. */
const BONUS_EVERY = 5

export function isBonusSquare(square: number) {
  return square > 0 && square % BONUS_EVERY === 0
}

/** The next bonus square after this one. */
export function nextBonusSquare(square: number) {
  return (Math.floor(square / BONUS_EVERY) + 1) * BONUS_EVERY
}

/** Kernels for a finished weekly goal. */
export const WEEKLY_GOAL_KERNELS = 5

export type AccessoryId = 'flower' | 'scarf' | 'glasses' | 'headphones' | 'sun-hat' | 'corn-crown'

export type ShopItem = { id: AccessoryId; emoji: string; name: string; price: number }

export const SHOP: ShopItem[] = [
  { id: 'flower', emoji: '🌸', name: 'Flower in your hair', price: 10 },
  { id: 'glasses', emoji: '👓', name: 'Round glasses', price: 15 },
  { id: 'scarf', emoji: '🧣', name: 'Scarf', price: 20 },
  { id: 'headphones', emoji: '🎧', name: 'Headphones', price: 25 },
  { id: 'sun-hat', emoji: '👒', name: 'Sun hat', price: 30 },
  { id: 'corn-crown', emoji: '👑', name: 'Corn crown', price: 50 },
]

export function shopItem(id: string): ShopItem | null {
  return SHOP.find((i) => i.id === id) ?? null
}
