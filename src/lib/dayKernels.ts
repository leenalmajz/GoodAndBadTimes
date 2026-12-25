/**
 * A day's kernels: one each for waking up on time, the day's goals and each routine. Goals: enough of them were done
 * (goalKernelsFor in convex/board.ts). A routine is missing when it wasn't on that day: then it isn't shown at all.
 */
export type DayKernels = { goals: number; wake: boolean; morning?: boolean; evening?: boolean }

/** The kernels a day could have, in the order of the day, and whether each was earned: two, up to four with both routines. */
export function dailyOf(day: DayKernels): { label: string; earned: boolean }[] {
  return [
    { label: 'Up on time', earned: day.wake },
    ...(day.morning === undefined ? [] : [{ label: 'Morning routine', earned: day.morning }]),
    { label: 'Goals', earned: day.goals >= 1 },
    ...(day.evening === undefined ? [] : [{ label: 'Evening routine', earned: day.evening }]),
  ]
}
