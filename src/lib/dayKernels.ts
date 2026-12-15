/** A day's kernels: up to 2 for its goals (half, then three quarters done) and 1 for waking up on time. */
export type DayKernels = { goals: number; wake: boolean }

/** The day's three kernels, in order. */
export const DAILY = [
  { label: 'Half your goals', earned: (d: DayKernels) => d.goals >= 1 },
  { label: '¾ of your goals', earned: (d: DayKernels) => d.goals >= 2 },
  { label: 'Up on time', earned: (d: DayKernels) => d.wake },
]
