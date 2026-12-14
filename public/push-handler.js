// Loaded into the generated service worker (see vite.config.ts → workbox.importScripts).
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: 'Purple Corn', body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Purple Corn', {
      body: data.body || '',
      tag: data.tag,
      renotify: true,
      // SOS alerts stay on screen and buzz hard; gentle ones (gifts) don't.
      requireInteraction: !data.gentle,
      vibrate: data.gentle ? [120, 80, 120] : [400, 150, 400, 150, 400, 150, 800],
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          // A notification for a particular screen (like the journal) goes there.
          if (url !== self.location.origin + '/' && 'navigate' in client) {
            return client.navigate(url).then((c) => (c || client).focus())
          }
          return client.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
