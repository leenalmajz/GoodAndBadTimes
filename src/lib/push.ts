export type PushSupport = 'supported' | 'needs-install' | 'unsupported'

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export function pushSupport(): PushSupport {
  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (hasApis) return 'supported'
  // On iPhone, push only exists once the app is added to the Home Screen.
  if (isIos() && !isStandalone()) return 'needs-install'
  return 'unsupported'
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'supported') return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Ask permission (must be called from a tap) and subscribe this device. */
export async function subscribeDevice(publicKey: string) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('PERMISSION_DENIED')
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }))
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error('BAD_SUBSCRIPTION')
  return { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth }
}

const WANTED_KEY = 'pc-alerts-on-for'

/** Whether this person turned alerts on, on this phone (and not off again). */
export function alertsWanted(username: string) {
  try {
    return localStorage.getItem(WANTED_KEY) === username
  } catch {
    return false
  }
}

/** null: turned off. */
export function setAlertsWanted(username: string | null) {
  try {
    if (username) localStorage.setItem(WANTED_KEY, username)
    else localStorage.removeItem(WANTED_KEY)
  } catch {
    // Private mode: they just aren't turned back on by themselves.
  }
}
