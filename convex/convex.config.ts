import { defineApp } from 'convex/server'
import { v } from 'convex/values'
import auth from '@convex-dev/auth/convex.config.js'
import authPasskey from '@convex-dev/auth/components/passkey/convex.config.js'
import authUsername from '@convex-dev/auth/components/username/convex.config.js'

const app = defineApp({
  env: {
    PASSKEY_RP_ID: v.optional(v.string()),
    PASSKEY_ORIGIN: v.optional(v.string()), // comma-separated for several origins
    // Web Push (alerts to support buddies). Generate with `npx web-push generate-vapid-keys`.
    VAPID_PUBLIC_KEY: v.optional(v.string()),
    VAPID_PRIVATE_KEY: v.optional(v.string()),
    VAPID_SUBJECT: v.optional(v.string()), // https URL or mailto:
  },
})
app.use(auth)
app.use(authPasskey)
app.use(authUsername)
export default app
