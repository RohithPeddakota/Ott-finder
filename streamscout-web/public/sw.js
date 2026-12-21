/* StreamScout service worker: only shows push notifications. No caching, no offline mode. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (e) {
    data = {}
  }
  const title = typeof data.title === 'string' && data.title ? data.title.slice(0, 120) : 'StreamScout'
  const body = typeof data.body === 'string' ? data.body.slice(0, 200) : ''
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/'
  const icon = typeof data.icon === 'string' && data.icon.startsWith('https://image.tmdb.org/') ? data.icon : '/icon-192.png'
  event.waitUntil(
    self.registration
      .showNotification(title, { body, icon, badge: '/icon-192.png', data: { url }, tag: url, renotify: true })
      // If the rich notification is rejected for any reason, still show a plain one so the alert is never lost.
      .catch(() => self.registration.showNotification(title, { body, data: { url } })),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(target)
          return c.focus()
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
