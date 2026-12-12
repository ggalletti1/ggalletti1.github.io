/* Push only (MyTesla alerts on the MyHome Home Screen app). Never cache or intercept fetch/navigation. Scope /. */
'use strict';
const APP = '/mytesla/';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
function eventTitle(id) {
  if (id.startsWith('rollout:')) return 'New build';
  if (id.startsWith('car:')) return 'Your update';
  if (id.startsWith('odds:')) return 'Update Odds';
  if (id.includes(':breakeven:')) return 'Gas Break-Even';
  if (id.includes(':plan_value:')) return 'Plan Value';
  if (id.startsWith('summary:')) return 'Monthly summary';
  return 'Update';
}
const TITLES = new Set(['New build', 'Your update', 'Update Odds', 'Gas Break-Even', 'Plan Value', 'Monthly summary', 'Update']);
self.addEventListener('push', event => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch (_) {}
  const id = typeof message.id === 'string' ? message.id : '';
  const title = TITLES.has(message.title) ? message.title : eventTitle(id);
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof message.body === 'string' ? message.body.slice(0, 240) : 'Your Tesla rings have an update.',
    icon: APP + 'assets/icon-192.png', badge: APP + 'assets/icon-192.png',
    tag: typeof message.id === 'string' ? message.id.slice(0, 140) : 'mytesla-update',
    renotify: false, data: {url: APP}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(APP, self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(async clients => {
    // Reuse any open window on this origin (MyTesla first, then MyHome), else open MyTesla.
    const own = clients.filter(c => new URL(c.url).origin === self.location.origin);
    own.sort((a, b) => new URL(b.url).pathname.startsWith(APP) - new URL(a.url).pathname.startsWith(APP));
    for (const client of own) {
      try { await client.navigate(url); return await client.focus(); } catch (_) {}
    }
    return self.clients.openWindow(url);
  }));
});
