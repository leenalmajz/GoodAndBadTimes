export const HARD_EMOTIONS = [
  'Self-hate',
  'Anxiety',
  'Panic',
  'Emptiness',
  'Sadness',
  'Loneliness',
  'Fear of abandonment',
  'Shame',
  'Guilt',
  'Anger',
  'Irritable',
  'Jealousy',
  'Overwhelmed',
  'Numb',
  'Feeling unreal',
  'Hopeless',
  'Self-harm urges',
] as const

export const LIGHTER_EMOTIONS = ['Calm', 'Hopeful', 'Loved', 'Grateful', 'Content', 'Energetic'] as const

/** Emotions that should surface support resources straight away. */
export const URGENT_EMOTIONS = new Set<string>(['Self-harm urges', 'Hopeless', 'Panic'])

/** A check-in low or urgent enough to point to support first. */
export function needsSupport(saved: { score: number; emotions: string[] } | null): boolean {
  return saved !== null && (saved.score < 20 || saved.emotions.some((e) => URGENT_EMOTIONS.has(e)))
}

/** The ten mood levels, worst first. Each has its own face (src/components/MoodPortrait.tsx). */
export const MOOD_LEVELS = [
  "Can't take it anymore", // 0
  'Really struggling', // 1–10
  'Struggling', // 11–20
  'Not doing well', // 21–30
  'A bit low', // 31–40
  'Up and down', // 41–50
  'Okay', // 51–60
  'Good', // 61–79
  'Pretty good', // 80–99
  'Really good', // 100
] as const

/** Which of the ten levels a score (0 worst – 100 best) is, 0–9. */
export function moodLevel(score: number): number {
  const s = Math.round(score)
  if (s <= 0) return 0
  if (s <= 10) return 1
  if (s <= 20) return 2
  if (s <= 30) return 3
  if (s <= 40) return 4
  if (s <= 50) return 5
  if (s <= 60) return 6
  if (s < 80) return 7
  if (s < 100) return 8
  return 9
}

export function moodLabel(score: number): string {
  return MOOD_LEVELS[moodLevel(score)]
}
