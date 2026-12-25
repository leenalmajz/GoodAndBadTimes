import { useState } from 'react'
import type { useLock } from '../lib/useLock'

/** "3 older pages aren't locked yet": locks them one by one, when its owner says so. Safe to stop and start again. */
export function LockOlder<T>({
  items,
  one,
  many,
  lock,
  lockOne,
}: {
  items: T[]
  one: string
  many: string
  lock: ReturnType<typeof useLock>
  lockOne: (item: T, publicKey: string, keys: CryptoKey[]) => Promise<unknown>
}) {
  const [left, setLeft] = useState<number | null>(null)
  const [error, setError] = useState(false)
  if (lock.state !== 'open' || !lock.publicKey || (items.length === 0 && left === null)) return null
  const { publicKey, keys } = lock

  const run = async () => {
    setError(false)
    try {
      for (let i = 0; i < items.length; i++) {
        setLeft(items.length - i)
        await lockOne(items[i], publicKey, keys)
      }
    } catch {
      setError(true)
    } finally {
      setLeft(null)
    }
  }

  return (
    <section className="lock-older">
      <p className="small">
        {left !== null
          ? `Locking… ${left} to go. Keep this open.`
          : `🔓 ${items.length} older ${items.length === 1 ? `${one} isn’t` : `${many} aren’t`} locked yet.`}
      </p>
      {left === null && (
        <button type="button" className="small-button" onClick={() => void run()}>
          Lock {items.length === 1 ? 'it' : 'them'} now
        </button>
      )}
      {error && (
        <p className="error small" role="alert">
          Couldn’t lock everything. Nothing is lost: try again when you’re online.
        </p>
      )}
    </section>
  )
}
