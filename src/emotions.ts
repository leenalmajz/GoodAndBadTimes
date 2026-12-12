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

export function moodLabel(score: number): string {
  if (score < 15) return 'Really struggling'
  if (score < 35) return 'Having a hard time'
  if (score < 55) return 'Up and down'
  if (score < 75) return 'Okay'
  if (score < 90) return 'Good'
  return 'Really good'
}
