/** The sentence the server wrote, out of the error Convex wraps it in. */
export function errorText(e: unknown, fallback = 'Something went wrong. Try again.') {
  const message = e instanceof Error ? e.message : ''
  return message.match(/Uncaught Error: (.*?)(?:\n|$)/)?.[1] ?? fallback
}
