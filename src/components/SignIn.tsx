import { useSignInWithUsernamePasskey } from '@convex-dev/auth/methods/username-passkey/react'
import type { SignInWithUsernamePasskeyResult } from '@convex-dev/auth/methods/username-passkey/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { CornIcon } from './CornIcon'
import { SkyHero } from './SkyHero'

type UserError = Extract<SignInWithUsernamePasskeyResult, { status: 'error' }>['userError']

function errorMessage(userError: UserError): string | null {
  switch (userError.error) {
    case 'CEREMONY_ABORTED':
      return null // the user closed the Face ID / Touch ID prompt — no need to scold them
    case 'UNKNOWN_CREDENTIAL':
      return "That passkey isn't recognised. Try typing your username instead."
    case 'PASSKEY_ALREADY_REGISTERED':
      return 'This device already has a passkey for that account. Try signing in.'
    case 'CHALLENGE_EXPIRED':
      return 'That took a little too long. Please try again.'
    case 'WEBAUTHN_UNSUPPORTED':
      return "This browser doesn't support passkeys. On iPhone, use Safari."
    case 'ALREADY_PENDING':
      return null
    case 'USERNAME_TOO_SHORT':
      return `Usernames need at least ${userError.minimumLength} characters.`
    case 'USERNAME_TOO_LONG':
      return `Usernames can have at most ${userError.maximumLength} characters.`
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
      return 'Remove the spaces at the start or end of your username.'
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return 'Use only letters, numbers, dots, dashes and underscores.'
    case 'USERNAME_TAKEN':
      return 'That username is taken. Try another one.'
    case 'PROTOCOL_ERROR':
    case 'OTHER_ERROR':
      return 'Something went wrong. Please try again.'
    default:
      userError satisfies never
      return 'Something went wrong. Please try again.'
  }
}

export function SignIn() {
  const { signIn, pending, autofill } = useSignInWithUsernamePasskey(api.auth)
  const [username, setUsername] = useState('')
  const [error, setError] = useState<string | null>(null)
  const autofillError = autofill.lastError ? errorMessage(autofill.lastError) : null

  return (
    <main className="screen center">
      <div className="signin">
        <SkyHero portrait={<CornIcon size={96} />}>
          {() => (
            <>
              <h1>Purple Corn</h1>
              <p>For the good and the bad times, with your buddies beside you.</p>
            </>
          )}
        </SkyHero>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault()
            setError(null)
            const result = await signIn({ username: username.trim() })
            if (result.status === 'error') setError(errorMessage(result.userError))
          }}
        >
          <label className="field">
            <span>Username</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username webauthn"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              disabled={pending}
            />
          </label>
          {(error ?? autofillError) && (
            <p role="alert" className="error">
              {error ?? autofillError}
            </p>
          )}
          <p className="muted small">
            Pick a username. Your phone’s Face ID, Touch ID or screen lock keeps it safe, so there’s no password.
          </p>
          <button type="submit" className="primary" disabled={pending || !username.trim()}>
            {pending ? 'Waiting for your passkey…' : 'Continue'}
          </button>
        </form>
      </div>
    </main>
  )
}
