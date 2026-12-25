import { useMutation, useQuery } from 'convex/react'
import { useMemo, useSyncExternalStore } from 'react'
import { api } from '../../convex/_generated/api'
import { savedKeys, saveKey, subscribeKeys } from './lockStore'
import { createLock, unwrapLock } from './seal'

/** off: never turned on. closed: on, but this phone needs the code. open: this phone has the key. */
export type LockState = 'loading' | 'off' | 'closed' | 'open'

/** My private lock: what's on, what this phone can open, and turning it on. */
export function useLock() {
  const locks = useQuery(api.locks.mine)
  const saved = useSyncExternalStore(subscribeKeys, savedKeys)
  const create = useMutation(api.locks.create)

  const mine = useMemo(
    () => (locks && saved ? locks.flatMap((l) => saved.filter((k) => k.publicKey === l.publicKey)) : []),
    [locks, saved],
  )
  const keys = useMemo(() => mine.map((k) => k.privateKey), [mine])
  const newest = locks?.[0]
  const state: LockState =
    locks === undefined || saved === null
      ? 'loading'
      : !newest
        ? 'off'
        : mine.some((k) => k.publicKey === newest.publicKey)
          ? 'open'
          : 'closed'

  return {
    state,
    /**
     * What my own new things are locked with, or null while it's off. A key this phone holds itself comes first, so
     * a key slipped into the database can't be used to read them.
     */
    publicKey: mine[0]?.publicKey ?? newest?.publicKey ?? null,
    keys,
    code: mine[0]?.code ?? null,
    publicKeys: locks?.map((l) => l.publicKey) ?? [],
    /** Turn it on with a code they've saved. On this phone first, so the server never has a lock nobody can open. */
    turnOn: async (code: string) => {
      const { publicKey, wrapped, privateKey } = await createLock(code)
      await saveKey({ publicKey, privateKey, code })
      await create({ publicKey, wrapped })
    },
    /** Open it on this phone. False if the code fits none of my locks. */
    unlock: async (code: string) => {
      let fits = false
      for (const l of locks ?? []) {
        const privateKey = await unwrapLock(l.wrapped, code)
        if (!privateKey) continue
        await saveKey({ publicKey: l.publicKey, privateKey, code })
        fits = true
      }
      return fits
    },
  }
}
