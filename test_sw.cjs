/* Offline tests for sw.js and the app.js push setup. No browser, permission, real subscription, key or network.
   Usage: node test_sw.cjs [REPO]  (build.py runs it) */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const R = process.argv[2] || __dirname, O = 'https://ggalletti1.github.io', APP = O + '/mytesla/';
const tick = () => new Promise(r => setTimeout(r, 0));
(async () => {
  // --- sw.js: push titles, body, tag, icon, click ---
  const src = fs.readFileSync(path.join(R, 'sw.js'), 'utf8');
  assert(!/addEventListener\(\s*['"]fetch|caches\.|importScripts|unregister|unsubscribe/.test(src), 'sw.js must stay push-only');
  const h = {}, shown = [];
  const self = { addEventListener(k, f) { h[k] = f; }, skipWaiting() {}, location: { origin: O },
    registration: { async showNotification(title, options) { shown.push({ title, options }); } } };
  vm.runInNewContext(src, { self, URL });
  let wait;
  const receive = async data => { h.push({ data: data === undefined ? null : { json: () => data }, waitUntil(p) { wait = p; } }); await wait; return shown.at(-1); };
  const cases = [['rollout:2026.40.1', 'New build'], ['car:2026.40.1|wifi_wait', 'Your update'], ['car:2026.40.1|pending', 'Your update'],
    ['car:2026.40.1|downloading', 'Your update'], ['car:2026.40.1|installing', 'Your update'], ['car:2026.40.1|installed', 'Your update'],
    ['odds:7', 'Update Odds'], ['2026-11:breakeven:1', 'Gas Break-Even'], ['2026-11:plan_value:2', 'Plan Value'], ['summary:2026-11', 'Monthly summary'],
    ['test:pairing', 'Update']];
  for (const [id, title] of cases) {
    let n = await receive({ id, title, body: 'Short update.' });
    assert.equal(n.title, title); assert.equal(n.options.tag, id); assert.equal(n.options.body, 'Short update.');
    assert.equal(n.options.renotify, false); assert.equal(n.options.data.url, '/mytesla/');
    assert.equal(n.options.icon, '/mytesla/assets/icon-192.png'); assert.equal(n.options.badge, '/mytesla/assets/icon-192.png');
    n = await receive({ id, body: 'Old payload.' }); assert.equal(n.title, title); // payload without title
  }
  assert.equal((await receive({ id: 'x', title: 'MyTesla', body: 'b' })).title, 'Update'); // unknown title
  assert.equal((await receive({ id: 'x', body: 'y'.repeat(500) })).options.body.length, 240);
  h.push({ data: { json() { throw new Error('bad'); } }, waitUntil(p) { wait = p; } }); await wait;
  assert.equal(shown.at(-1).title, 'Update'); assert.equal(shown.at(-1).options.tag, 'mytesla-update'); assert(shown.at(-1).options.body);
  assert.equal((await receive()).title, 'Update'); // empty push
  const click = async clients => { let opened, closed = false; self.clients = { async matchAll(o) { assert(o.includeUncontrolled && o.type === 'window'); return clients; }, async openWindow(u) { opened = u; } };
    h.notificationclick({ notification: { close() { closed = true; } }, waitUntil(p) { wait = p; } }); await wait; assert(closed); return opened; };
  assert.equal(await click([]), APP);
  const win = (url, fail) => ({ url, nav: null, focused: false, async navigate(u) { if (fail) throw new Error('uncontrolled'); this.nav = u; }, async focus() { this.focused = true; } });
  let home = win(O + '/'), tesla = win(APP + '#x'), other = win('https://example.com/');
  assert.equal(await click([other, home, tesla]), undefined); assert(tesla.focused && tesla.nav === APP && !home.focused && !other.focused);
  home = win(O + '/'); assert.equal(await click([other, home]), undefined); assert(home.focused && home.nav === APP); // reuse the MyHome window
  home = win(O + '/', true); assert.equal(await click([home]), APP); // navigate refused -> open a window
  assert.equal(await click([other]), APP);
  h.install(); let claimed = false; self.clients = { async claim() { claimed = true; } }; h.activate({ waitUntil(p) { wait = p; } }); await wait; assert(claimed);

  // --- app.js: registration everywhere, setup only in the Home Screen app ---
  const js = fs.readFileSync(path.join(R, 'app.js'), 'utf8');
  const key = JSON.parse(fs.readFileSync(path.join(R, 'data/push-config.json'), 'utf8')).applicationServerKey;
  assert.equal(key.length, 65); assert.equal(key[0], 4);
  function page({ standalone, permission = 'default', existing = null, copied = null, clip = true }) {
    const el = {}, regs = [], asked = [], subs = [], store = {};
    if (copied) store.pushCopied = copied;
    for (const id of ['push', 'push-on', 'push-copy', 'push-msg', 'push-code']) el[id] = { id, hidden: true, disabled: false, value: '', textContent: '', l: {}, addEventListener(k, f) { this.l[k] = f; }, focus() {}, select() {} };
    const sub = { toJSON: () => ({ endpoint: 'https://web.push.apple.com/QAbc-_9', expirationTime: null, keys: { p256dh: 'B' + 'A'.repeat(86), auth: 'q'.repeat(22) } }) };
    let current = existing ? sub : null;
    const reg = { pushManager: { async getSubscription() { return current; }, async subscribe(o) { subs.push(o); current = sub; return sub; } } };
    const ctx = { console, URL, Uint8Array, JSON, Array, Promise, Error, btoa: s => Buffer.from(s, 'binary').toString('base64'),
      crypto: { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = (i * 37 + 11) & 255; return a; } },
      localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
      matchMedia: q => ({ matches: q === '(display-mode: standalone)' && standalone }),
      document: { querySelectorAll: () => [], getElementById: id => el[id] },
      fetch: async u => { assert.equal(u, 'data/push-config.json'); return { ok: true, json: async () => ({ applicationServerKey: key }) }; },
      Notification: { permission, async requestPermission() { asked.push(1); return ctx.Notification.permission = 'granted'; } },
      clip: [], navigator: { standalone: false, serviceWorker: { ready: Promise.resolve(reg), register(u, o) { regs.push([u, o]); return Promise.resolve(reg); } },
        clipboard: { async writeText(t) { if (!clip) throw new Error('denied'); ctx.clip.push(t); } } } };
    ctx.window = ctx; ctx.PushManager = function () {};
    vm.runInNewContext(js, ctx);
    return { el, regs, asked, subs, store, ctx };
  }
  let p = page({ standalone: false }); await tick(); await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(p.regs)), [['/sw.js', { scope: '/', updateViaCache: 'none' }]]);
  assert(p.el.push.hidden && !p.asked.length, 'browser tab: no setup, no prompt');
  p = page({ standalone: true }); for (let i = 0; i < 6; i++) await tick();
  assert(!p.el.push.hidden && !p.el['push-on'].hidden && p.el['push-copy'].hidden && !p.asked.length, 'Home Screen: Turn On shown, no prompt on load');
  await p.el['push-on'].l.click(); assert.equal(p.asked.length, 1); assert.equal(p.subs.length, 1);
  assert.equal(p.subs[0].userVisibleOnly, true); assert(p.subs[0].applicationServerKey instanceof Uint8Array); assert.deepEqual([...p.subs[0].applicationServerKey], key);
  assert(p.el['push-on'].hidden && !p.el['push-copy'].hidden);
  await p.el['push-copy'].l.click(); await p.el['push-copy'].l.click();
  const [c1, c2] = p.ctx.clip; assert.equal(p.store.pushCopied, '1'); assert(p.el['push-code'].hidden);
  for (const c of [c1, c2]) { // same checks as web_push.py import_code
    assert(/^MYTESLA1\.[A-Za-z0-9_-]+$/.test(c) && c.length <= 12000);
    const d = JSON.parse(Buffer.from(c.slice(9), 'base64url').toString());
    assert.equal(d.v, 1); assert(/^[0-9a-f]{32}$/.test(d.nonce)); assert.deepEqual(Object.keys(d.subscription), ['endpoint', 'keys']);
    assert.equal(d.subscription.endpoint, 'https://web.push.apple.com/QAbc-_9'); assert.deepEqual(Object.keys(d.subscription.keys), ['p256dh', 'auth']);
  }
  p = page({ standalone: true, permission: 'granted', existing: true }); for (let i = 0; i < 6; i++) await tick();
  assert(!p.el['push-copy'].hidden && p.el['push-on'].hidden, 'subscribed, not yet copied: Copy shown');
  p.ctx.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
  await p.el['push-copy'].l.click(); assert(!p.el['push-code'].hidden && p.el['push-code'].value.startsWith('MYTESLA1.'), 'clipboard fallback shows the code');
  p = page({ standalone: true, permission: 'granted', existing: true, copied: '1' }); for (let i = 0; i < 6; i++) await tick();
  assert(p.el.push.hidden, 'after copy: setup hidden');
  p = page({ standalone: true, permission: 'denied' }); for (let i = 0; i < 6; i++) await tick();
  assert(!p.el.push.hidden && p.el['push-on'].hidden && p.el['push-copy'].hidden && /Settings/.test(p.el['push-msg'].textContent));
  console.log('sw tests passed: ' + cases.length + ' titles, fallbacks, click reuse/open; app.js registration, Home Screen pairing, code format, clipboard fallback, denied');
})().catch(e => { console.error(e); process.exit(1); });
