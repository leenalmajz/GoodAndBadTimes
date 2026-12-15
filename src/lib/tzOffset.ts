/** The device's Date.getTimezoneOffset(), so the server's "today" is the user's own day (see convex/days.ts). */
export function tzOffset() {
  return new Date().getTimezoneOffset()
}
