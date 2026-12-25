/** The keys this phone can open private things with, kept in the browser's own database. They never leave the phone. */
export type SavedKey = {
  publicKey: string
  privateKey: CryptoKey
  /** Kept so it can be shown again (to write down, or for a new phone). */
  code: string
}

const DB = 'purple-corn'
const STORE = 'locks'

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'publicKey' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('storage'))
  })
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = work(tx.objectStore(STORE))
      // Only once it's really written.
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('storage'))
    })
  } finally {
    db.close()
  }
}

let saved: SavedKey[] | null = null
let loading = false
const listeners = new Set<() => void>()
const changed = (next: SavedKey[]) => {
  saved = next
  listeners.forEach((l) => l())
}

/** For useSyncExternalStore. Null until they're read. */
export const savedKeys = () => saved
export function subscribeKeys(listener: () => void) {
  listeners.add(listener)
  if (saved === null && !loading) {
    loading = true
    run<SavedKey[]>('readonly', (s) => s.getAll())
      .then(changed)
      // No storage (private mode): this phone just has no keys yet.
      .catch(() => changed([]))
  }
  return () => void listeners.delete(listener)
}

export async function saveKey(key: SavedKey) {
  await run('readwrite', (s) => s.put(key))
  // Ask the phone not to clear it when space runs low.
  void navigator.storage?.persist?.().catch(() => false)
  changed([...(saved ?? []).filter((k) => k.publicKey !== key.publicKey), key])
}

/** The account is deleted: its keys open nothing any more. */
export async function forgetKeys(publicKeys: string[]) {
  for (const k of publicKeys) await run('readwrite', (s) => s.delete(k))
  changed((saved ?? []).filter((k) => !publicKeys.includes(k.publicKey)))
}
