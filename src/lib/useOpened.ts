import { useEffect, useState } from 'react'
import { openFile, openJson } from './seal'

/** 'wait' while opening; 'locked' when this phone has no key that fits. */
export type Opened<T> = { is: 'open'; value: T } | { is: 'wait' } | { is: 'locked' } | { is: 'failed' }

type Slot<T> = { of: string; keys: number; result: Opened<T> }

/** The locked text of something, opened on this phone. `sealed` undefined: it isn't locked, so there's nothing to open. */
export function useOpenedJson<T extends object>(sealed: string | undefined, keys: CryptoKey[]): Opened<Partial<T>> {
  const [slot, setSlot] = useState<Slot<Partial<T>> | null>(null)
  useEffect(() => {
    if (sealed === undefined || keys.length === 0) return
    let gone = false
    const done = (result: Opened<Partial<T>>) => !gone && setSlot({ of: sealed, keys: keys.length, result })
    openJson(keys, sealed).then(
      (value) => done({ is: 'open', value: value as Partial<T> }),
      () => done({ is: 'locked' }),
    )
    return () => {
      gone = true
    }
  }, [sealed, keys])
  if (sealed === undefined) return { is: 'open', value: {} }
  if (keys.length === 0) return { is: 'locked' }
  return slot?.of === sealed && slot.keys === keys.length ? slot.result : { is: 'wait' }
}

/** Files opened lately, by address, so turning a page back doesn't fetch them again. */
const opened = new Map<string, string>()
const KEEP = 12
function keep(url: string, objectUrl: string) {
  opened.set(url, objectUrl)
  for (const [oldUrl, old] of opened) {
    if (opened.size <= KEEP) break
    opened.delete(oldUrl)
    URL.revokeObjectURL(old)
  }
}
/** Signing out: nothing opened stays behind. */
export function forgetOpened() {
  for (const objectUrl of opened.values()) URL.revokeObjectURL(objectUrl)
  opened.clear()
}

/** An address the app can show or play for a file. Locked ones are fetched and opened on this phone first. */
export function useOpenedFile(url: string | undefined, locked: boolean, keys: CryptoKey[]): Opened<string | undefined> {
  const [slot, setSlot] = useState<Slot<string> | null>(null)
  useEffect(() => {
    if (!url || !locked || keys.length === 0) return
    let gone = false
    const done = (result: Opened<string>) => !gone && setSlot({ of: url, keys: keys.length, result })
    const load = async () => {
      const kept = opened.get(url)
      if (kept) return done({ is: 'open', value: kept })
      let data: ArrayBuffer
      try {
        const res = await fetch(url)
        if (!res.ok) throw new Error('download')
        data = await res.arrayBuffer()
      } catch {
        return done({ is: 'failed' })
      }
      try {
        const objectUrl = URL.createObjectURL(await openFile(keys, data))
        keep(url, objectUrl)
        done({ is: 'open', value: objectUrl })
      } catch {
        done({ is: 'locked' })
      }
    }
    void load()
    return () => {
      gone = true
    }
  }, [url, locked, keys])
  if (!url || !locked) return { is: 'open', value: url }
  if (keys.length === 0) return { is: 'locked' }
  return slot?.of === url && slot.keys === keys.length ? slot.result : { is: 'wait' }
}
