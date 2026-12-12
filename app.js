(() => {
  'use strict';
  document.querySelectorAll('a.row').forEach(r => {
    let warm = false;
    const prefetch = () => { if (warm) return; warm = true; fetch(r.href, { credentials: 'same-origin' }).catch(() => { warm = false; }); };
    ['pointerenter', 'focus', 'touchstart'].forEach(e => r.addEventListener(e, prefetch, { passive: true }));
  });

  // MyTesla notifications: push-only worker at /. Setup shows only in the Home Screen app, and only until the code is copied.
  if (!('serviceWorker' in navigator)) return;
  const ready = navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  const box = document.getElementById('push'), on = document.getElementById('push-on'), copy = document.getElementById('push-copy');
  const msg = document.getElementById('push-msg'), field = document.getElementById('push-code');
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (!box || !standalone || !('PushManager' in window) || !('Notification' in window)) { ready.catch(() => {}); return; }
  const say = t => { msg.textContent = t; msg.hidden = !t; };
  const show = el => { box.hidden = false; on.hidden = el !== on; copy.hidden = el !== copy; };
  const b64 = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  let reg, sub, key;
  const code = () => {
    const n = crypto.getRandomValues(new Uint8Array(16)), s = sub.toJSON();
    const nonce = Array.from(n, x => x.toString(16).padStart(2, '0')).join('');
    return 'MYTESLA1.' + b64(JSON.stringify({ v: 1, nonce, subscription: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } } }));
  };
  (async () => {
    try {
      await ready; reg = await navigator.serviceWorker.ready;
      const res = await fetch('data/push-config.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('config');
      key = new Uint8Array((await res.json()).applicationServerKey);
      sub = await reg.pushManager.getSubscription();
      if (Notification.permission === 'denied') { box.hidden = false; say('Notifications are off. Turn them on in Settings, Notifications, MyHome.'); return; }
      if (sub && Notification.permission === 'granted') { if (localStorage.getItem('pushCopied') !== '1') show(copy); return; }
      show(on);
    } catch (_) { /* setup unavailable: stay hidden */ }
  })();
  on.addEventListener('click', async () => {
    on.disabled = true;
    try {
      // Ask straight from the tap, before any other await (required on iPhone).
      if (await Notification.requestPermission() !== 'granted') { show(null); say('Notifications weren\u2019t turned on. You can change this in Settings.'); return; }
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      show(copy); say('Notifications are on. Copy the pairing code and paste it into the secure box Driver sends you.');
    } catch (_) { say('Couldn\u2019t turn on notifications. Please try again.'); }
    finally { on.disabled = false; }
  });
  copy.addEventListener('click', async () => {
    const c = code();
    try { await navigator.clipboard.writeText(c); field.hidden = true; say('Copied. Paste it into the secure box Driver sends you.'); }
    catch (_) { field.value = c; field.hidden = false; field.focus(); field.select(); say('Select and copy the code, then paste it into the secure box Driver sends you.'); }
    try { localStorage.setItem('pushCopied', '1'); } catch (_) {}
  });
})();
