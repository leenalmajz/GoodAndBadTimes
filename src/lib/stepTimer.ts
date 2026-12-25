const KEY = 'purple-corn-routine-timer'
/** The running timer of the current routine step, kept on this device. */
export type SavedTimer = { step: string; endsAt: number; rang: boolean }

export function loadStepTimer(): SavedTimer | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedTimer | null
  } catch {
    return null
  }
}
export function storeStepTimer(timer: SavedTimer | null) {
  try {
    if (timer) localStorage.setItem(KEY, JSON.stringify(timer))
    else localStorage.removeItem(KEY)
  } catch {
    // Private mode: the timer starts again if the app is reloaded.
  }
}

/** The step was left (done, later or skipped): it gets a fresh timer if it comes back. */
export const clearStepTimer = () => storeStepTimer(null)
