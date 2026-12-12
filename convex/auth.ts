import { components, internal } from './_generated/api'
import { env } from './_generated/server'
import { setupConvexAuth } from '@convex-dev/auth/server'
import { setupUsernamePasskey } from '@convex-dev/auth/methods/username-passkey/server'

const auth = setupConvexAuth({ component: components.auth })
export const { signOut, refreshSession, isAuthenticated } = auth

export const {
  startSignInWithUsernamePasskey,
  startAutofillSignInWithUsernamePasskey,
  finishSignUpWithUsernamePasskey,
  finishSignInWithUsernamePasskey,
} = setupUsernamePasskey(auth, {
  component: components.authPasskey,
  usernameComponent: components.authUsername,
  // Must match the domain the app is served from. Production values are set
  // on the Convex production deployment (see README).
  rpId: env.PASSKEY_RP_ID ?? 'localhost',
  origin: env.PASSKEY_ORIGIN?.split(',') ?? 'http://localhost:5173',
}).attachUserCallbacks({ createUser: internal.users.createUser })
