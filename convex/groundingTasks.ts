// Grounding situations and tasks, shared by the backend (validation, ranking) and the frontend (labels).

export const SITUATIONS = ['split', 'numb', 'overwhelmed'] as const
export type Situation = (typeof SITUATIONS)[number]

export const TASK_IDS = [
  'check-facts',
  'both-and',
  'wise-mind',
  'tiny-tasks',
  'senses',
  'opposite-action',
  'tipp',
  'categories',
] as const
export type TaskId = (typeof TASK_IDS)[number]

export const RATINGS = ['yes', 'bit', 'no'] as const
export type Rating = (typeof RATINGS)[number]

/** Default order per situation (best first) before any "Did that help?" answers. */
export const TASKS_FOR: Record<Situation, TaskId[]> = {
  split: ['check-facts', 'both-and', 'wise-mind'],
  numb: ['tiny-tasks', 'senses', 'opposite-action'],
  'overwhelmed': ['tipp', 'senses', 'categories'],
}

/** At crisis level there's no suggestion step: this task starts straight away. */
export const STARTS_RIGHT_AWAY: Partial<Record<Situation, TaskId>> = { 'overwhelmed': 'tipp' }

export const SITUATION_INFO: Record<Situation, { emoji: string; title: string; sub: string }> = {
  split: { emoji: '⚖️', title: "I'm splitting on someone", sub: 'Someone (or me) feels all good or all bad right now' },
  numb: { emoji: '🌫️', title: 'I feel empty or numb', sub: 'Flat, far away, nothing feels real' },
  'overwhelmed': { emoji: '🌊', title: "It's too much right now", sub: 'Overwhelmed, panicking, about to explode' },
}

export const TASK_INFO: Record<TaskId, { emoji: string; title: string; blurb: string }> = {
  'check-facts': {
    emoji: '🔎',
    title: 'Check the facts',
    blurb: 'Separate what happened from the story your feelings are telling.',
  },
  'both-and': {
    emoji: '🤲',
    title: 'Both / and',
    blurb: 'Hold the anger and the other truth at the same time.',
  },
  'wise-mind': {
    emoji: '🦉',
    title: 'Wise mind',
    blurb: 'Hear emotion mind and reason mind, then find the wise middle.',
  },
  'tiny-tasks': {
    emoji: '🪴',
    title: 'Tiny tasks',
    blurb: 'One small, doable thing at a time. Every one counts.',
  },
  senses: {
    emoji: '🖐️',
    title: '5 · 4 · 3 · 2 · 1',
    blurb: 'Come back to the room through your five senses.',
  },
  'opposite-action': {
    emoji: '🔄',
    title: 'Opposite action',
    blurb: 'Notice what the feeling wants, then do a little of the opposite.',
  },
  tipp: {
    emoji: '🧊',
    title: 'Cool down your body',
    blurb: 'Cold, movement, then slow breathing. Fast relief for your nervous system.',
  },
  categories: {
    emoji: '🧩',
    title: 'Mind games',
    blurb: 'Small puzzles that pull your mind out of the spiral.',
  },
}

const POINTS: Record<Rating, number> = { yes: 2, bit: 1, no: -2 }

/** Order a situation's tasks by how much they've helped (pinned crisis task stays first). */
export function rankTasks(situation: Situation, ratings: { taskId: string; rating: Rating }[]): TaskId[] {
  const score = new Map<string, number>()
  for (const r of ratings) score.set(r.taskId, (score.get(r.taskId) ?? 0) + POINTS[r.rating])
  const pinned = STARTS_RIGHT_AWAY[situation]
  const defaults = TASKS_FOR[situation]
  return [...defaults].sort((a, b) => {
    if (a === pinned) return -1
    if (b === pinned) return 1
    return (score.get(b) ?? 0) - (score.get(a) ?? 0) || defaults.indexOf(a) - defaults.indexOf(b)
  })
}
