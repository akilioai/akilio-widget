/* Serve this file on the website's origin, or import it into its service worker. */
self.addEventListener('push', (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    return;
  }
  if (payload?.type !== 'akilio-support-reply') return;
  let target;
  try {
    target = new URL(payload.url);
  } catch {
    return;
  }
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      data: { type: payload.type, url: target.href },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  const { type, url } = event.notification.data || {};
  if (type !== 'akilio-support-reply') return;
  const target = new URL(url, self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.notification.close();
  event.waitUntil(self.clients.openWindow(target.href));
});
