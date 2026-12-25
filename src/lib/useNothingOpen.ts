import { useEffect, useState } from 'react'

const anyDialog = () => document.querySelector('[role="dialog"]') !== null

/**
 * Whether no pop-up or full-screen moment has been open for `settleMs`, so a gentle prompt can wait its turn
 * instead of landing on top of one. Only watches while `active`.
 */
export function useNothingOpen(active: boolean, settleMs = 1800) {
  const [clear, setClear] = useState(false)
  useEffect(() => {
    if (!active) return
    let timer: number | undefined
    const check = () => {
      if (anyDialog()) {
        window.clearTimeout(timer)
        timer = undefined
        setClear(false)
      } else timer ??= window.setTimeout(() => setClear(true), settleMs)
    }
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      setClear(false)
    }
  }, [active, settleMs])
  return active && clear
}
