import { query } from './_generated/server'

// Tiny query used to confirm the frontend is talking to the backend.
export const ping = query({
  args: {},
  handler: async () => 'ok',
})
