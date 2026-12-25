import { useConvex, useMutation, useQuery } from 'convex/react'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import { alertsWanted, currentSubscription, pushSupport, setAlertsWanted, subscribeDevice } from './push'

/**
 * On opening the app: keep this phone reachable.
 * - Browsers sometimes drop a phone's notifications by themselves. If they were on, turn them back on, so a buddy's
 *   corn still gets through. Never when they were turned off here, or by someone else on this phone.
 * - Travelled? Reminders follow this phone's local time.
 */
export function useKeepInTouch() {
  const convex = useConvex()
  const me = useQuery(api.users.me)
  const publicKey = useQuery(api.pushStore.publicKey)
  const subscribe = useMutation(api.pushStore.subscribe)
  const syncTimeZone = useMutation(api.routines.syncTimeZone)
  const username = me?.username
  const savedZone = me?.timeZone

  useEffect(() => {
    if (!username || !publicKey || pushSupport() !== 'supported' || Notification.permission !== 'granted') return
    const keep = async () => {
      if (!alertsWanted(username)) {
        // On and working: remember that for next time.
        const sub = await currentSubscription()
        if (sub && (await convex.query(api.pushStore.isSubscribed, { endpoint: sub.endpoint }))) setAlertsWanted(username)
        return
      }
      // Also when the phone still has it: the server may have dropped its side.
      await subscribe(await subscribeDevice(publicKey))
    }
    void keep().catch(() => {})
  }, [username, publicKey, subscribe, convex])

  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    // Nothing saved: nothing of theirs goes by it yet.
    if (savedZone && savedZone !== timeZone) void syncTimeZone({ timeZone }).catch(() => {})
  }, [savedZone, syncTimeZone])
}
