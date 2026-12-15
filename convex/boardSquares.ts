/**
 * The Corn Path's gift squares: landing on one unlocks an accessory for your character.
 * Shared by the server (what you may wear) and the app (what the board shows).
 * Drawings are in src/components/Accessory.tsx.
 */
export type AccessoryId = 'flower' | 'scarf' | 'glasses' | 'headphones' | 'sun-hat' | 'corn-crown'

export type Gift = { id: AccessoryId; square: number; emoji: string; name: string }

export const GIFTS: Gift[] = [
  { id: 'flower', square: 5, emoji: '🌸', name: 'Flower in your hair' },
  { id: 'scarf', square: 10, emoji: '🧣', name: 'Scarf' },
  { id: 'glasses', square: 15, emoji: '👓', name: 'Round glasses' },
  { id: 'headphones', square: 20, emoji: '🎧', name: 'Headphones' },
  { id: 'sun-hat', square: 25, emoji: '👒', name: 'Sun hat' },
  { id: 'corn-crown', square: 30, emoji: '👑', name: 'Corn crown' },
]

/** The gift on this square, if it is a gift square. */
export function giftAt(square: number): Gift | null {
  return GIFTS.find((g) => g.square === square) ?? null
}

/** The next gift square after this one, or null when every gift is unlocked. */
export function nextGift(square: number): Gift | null {
  return GIFTS.find((g) => g.square > square) ?? null
}

export function isAccessory(id: string): id is AccessoryId {
  return GIFTS.some((g) => g.id === id)
}

/** Whether someone on this square has unlocked this accessory. */
export function hasUnlocked(square: number, id: string): boolean {
  return GIFTS.some((g) => g.id === id && g.square <= square)
}
