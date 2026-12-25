/**
 * A day's kernels: up to 2 for its goals (half, then three quarters done), 1 for waking up on time, and 1 for each
 * routine. A routine is missing when it wasn't on that day: then it isn't shown at all.
 */
export type DayKernels = { goals: number; wake: boolean; morning?: boolean; evening?: boolean }

/** The kernels a day could have, in order, and whether each was earned: three, up to five with both routines. */
export function dailyOf(day: DayKernels): { label: string; earned: boolean }[] {
  return [
    { label: 'Half your goals', earned: day.goals >= 1 },
    { label: '¾ of your goals', earned: day.goals >= 2 },
    { label: 'Up on time', earned: day.wake },
    ...(day.morning === undefined ? [] : [{ label: 'Morning routine', earned: day.morning }]),
    ...(day.evening === undefined ? [] : [{ label: 'Evening routine', earned: day.evening }]),
  ]
}
