(() => {
  'use strict';
  const cv = document.getElementById('f');
  const ctx = cv.getContext('2d');
  const anchors = Array.from(document.querySelectorAll('a[data-c]'));
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const rand = (s => () => (s = (s + 0x6D2B79F5) | 0, s = Math.imul(s ^ (s >>> 15), s | 1),
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61), ((s ^ (s >>> 14)) >>> 0) / 4294967296))(20261204);
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

  // fluorescence palette
  const GFP = [90, 255, 150], CHERRY = [255, 80, 175], DAPI = [95, 135, 255];
  const conf = { tesla: { c: CHERRY, size: 1, dx: -1, hy: .47 }, ref: { c: GFP, size: .86, dx: 1, hy: .55 } };

  let W = 0, H = 0, dpr = 1, reduce = mq.matches, raf = 0, last = 0, T = reduce ? 14 : 0;
  let mx = 0, my = 0, sx = 0, sy = 0, go = null;

  const cells = anchors.map(el => {
    const k = conf[el.dataset.c];
    const org = [];
    for (let i = 0; i < 16; i++) org.push({ a: rand() * TAU, p: .2 + rand() * .55, w: (rand() - .5) * .12, ph: rand() * TAU,
      s: .018 + rand() * .03, long: i % 3 === 0, rot: rand() * TAU });
    const gr = [];
    for (let i = 0; i < 46; i++) gr.push({ a: rand() * TAU, p: Math.sqrt(rand()) * .85, w: (rand() - .5) * .05, ph: rand() * TAU });
    return { el, c: k.c, k, org, gr, ph: Array.from({ length: 8 }, () => rand() * TAU), h: 0, hov: false,
      x: 0, y: 0, R: 0, s: 1 };
  });

  // out-of-focus background: pre-rendered soft sprites, three depths
  const sprites = {};
  const sprite = (c, rim) => {
    const k = rgba(c, 0) + c + rim, n = 128;
    if (sprites[k]) return sprites[k];
    const o = document.createElement('canvas'); o.width = o.height = n;
    const g = o.getContext('2d'), r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, rgba(c, rim ? .55 : 1)); r.addColorStop(rim ? .72 : .35, rgba(c, rim ? .7 : .45));
    r.addColorStop(rim ? .9 : .7, rgba(c, rim ? 1 : .12)); r.addColorStop(1, rgba(c, 0));
    g.fillStyle = r; g.fillRect(0, 0, n, n);
    return (sprites[k] = o);
  };
  const tints = [DAPI, DAPI, [70, 200, 230], GFP, CHERRY];
  const parts = [];
  const mk = (n, r0, r1, a0, a1, depth, rim) => {
    for (let i = 0; i < n; i++) parts.push({ x: rand(), y: rand(), r: r0 + rand() * (r1 - r0), a: a0 + rand() * (a1 - a0),
      d: depth, c: tints[(rand() * tints.length) | 0], rim, ph: rand() * TAU, v: .004 + rand() * .01, ang: rand() * TAU,
      tw: .15 + rand() * .3 });
  };
  mk(14, 70, 190, .018, .045, 1, true);
  mk(34, 12, 48, .03, .08, .6, true);
  mk(46, 1.2, 4.5, .12, .4, .25, false);

  // closed smooth blob around (cx,cy) deformed by layered periodic noise
  const N = 88, pts = new Float32Array(N * 2);
  function blob(cx, cy, R, t, ph, m, e, rot) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU;
      const r = R * (1 + m * (.050 * Math.sin(2 * a + ph[0] + .23 * t) + .040 * Math.sin(3 * a + ph[1] - .31 * t) +
        .026 * Math.sin(5 * a + ph[2] + .47 * t) + .014 * Math.sin(8 * a + ph[3] - .63 * t)));
      const lx = r * Math.cos(a) * (1 + e), ly = r * Math.sin(a) * (1 - e);
      pts[2 * i] = cx + lx * cr - ly * sr; pts[2 * i + 1] = cy + lx * sr + ly * cr;
    }
  }
  function trace(p) {
    p.moveTo((pts[2 * N - 2] + pts[0]) / 2, (pts[2 * N - 1] + pts[1]) / 2);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      p.quadraticCurveTo(pts[2 * i], pts[2 * i + 1], (pts[2 * i] + pts[2 * j]) / 2, (pts[2 * i + 1] + pts[2 * j + 1]) / 2);
    }
    p.closePath();
  }

  function drawCell(c, t, fade) {
    const { x, y, R, h } = c, col = c.c, ph = c.ph;
    const e = .07 * Math.sin(.17 * t + ph[4]), rot = .5 * Math.sin(.05 * t + ph[5]);
    const breathe = 1 + .018 * Math.sin(.5 * t + ph[6]);
    const r = R * breathe;
    blob(x, y, r, t, ph, 1, e, rot);
    const body = new Path2D(); trace(body);
    const lum = fade * (.82 + .18 * h);
    ctx.globalAlpha = lum;

    // soft halo outside the membrane
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(col, .014 * (1 + .6 * h));
    for (let i = 0; i < 14; i++) { const u = 1 - i / 14; ctx.lineWidth = r * (.03 + .4 * u * u); ctx.stroke(body); }
    // cytoplasm
    let g = ctx.createRadialGradient(x - r * .1, y - r * .1, 0, x, y, r * 1.02);
    g.addColorStop(0, rgba(col, .05)); g.addColorStop(.7, rgba(col, .1 + .03 * h)); g.addColorStop(1, rgba(col, .26));
    ctx.fillStyle = g; ctx.fill(body);

    ctx.save(); ctx.clip(body);
    // inner glow hugging the membrane
    ctx.strokeStyle = rgba(col, .017 * (1 + .5 * h));
    for (let i = 0; i < 16; i++) { const u = 1 - i / 16; ctx.lineWidth = r * (.03 + .55 * u * u); ctx.stroke(body); }
    // granules + organelles
    for (const o of c.gr) {
      const a = o.a + o.w * t, p = o.p + .02 * Math.sin(.4 * t + o.ph);
      ctx.fillStyle = rgba(col, .16); ctx.fillRect(x + Math.cos(a) * p * r * .92 - .6, y + Math.sin(a) * p * r * .92 - .6, 1.3, 1.3);
    }
    for (const o of c.org) {
      const a = o.a + o.w * t, p = o.p + .05 * Math.sin(.3 * t + o.ph);
      const ox = x + Math.cos(a) * p * r * .9, oy = y + Math.sin(a) * p * r * .9, s = o.s * r;
      if (o.long) {
        ctx.save(); ctx.translate(ox, oy); ctx.rotate(o.rot + .3 * Math.sin(.2 * t + o.ph)); ctx.scale(2.6, 1);
        const q = ctx.createRadialGradient(0, 0, 0, 0, 0, s);
        q.addColorStop(0, rgba(col, .5)); q.addColorStop(1, rgba(col, 0)); ctx.fillStyle = q;
        ctx.fillRect(-s, -s, s * 2, s * 2); ctx.restore();
      } else {
        const q = ctx.createRadialGradient(ox, oy, 0, ox, oy, s);
        q.addColorStop(0, rgba(col, .6)); q.addColorStop(.4, rgba(col, .2)); q.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = q; ctx.fillRect(ox - s, oy - s, s * 2, s * 2);
      }
    }
    // nucleus (DAPI)
    const nx = x + r * .12 * Math.sin(.19 * t + ph[7]), ny = y + r * .1 * Math.cos(.15 * t + ph[0]), nr = r * .33;
    blob(nx, ny, nr, t * 1.1, ph, .8, e * .6, rot * 2);
    const nuc = new Path2D(); trace(nuc);
    g = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 1.15);
    g.addColorStop(0, rgba(DAPI, .5 + .1 * h)); g.addColorStop(.75, rgba(DAPI, .3)); g.addColorStop(1, rgba(DAPI, .12));
    ctx.fillStyle = g; ctx.fill(nuc);
    ctx.lineWidth = Math.max(1, r * .012); ctx.strokeStyle = rgba(DAPI, .55); ctx.stroke(nuc);
    const nu = ctx.createRadialGradient(nx + nr * .2, ny - nr * .15, 0, nx + nr * .2, ny - nr * .15, nr * .3);
    nu.addColorStop(0, rgba([190, 205, 255], .55)); nu.addColorStop(1, rgba(DAPI, 0));
    ctx.fillStyle = nu; ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
    ctx.restore();

    // crisp membrane with uneven brightness, as in live imaging
    blob(x, y, r, t, ph, 1, e, rot);
    const rim = new Path2D(); trace(rim);
    ctx.lineWidth = Math.max(1.2, r * .012) * (1 + .5 * h);
    if (ctx.createConicGradient) {
      const cg = ctx.createConicGradient(.1 * t + ph[1], x, y);
      [[0, .95], [.12, .45], [.25, .85], [.4, .35], [.55, 1], [.7, .45], [.85, .85], [1, .95]]
        .forEach(([s, a]) => cg.addColorStop(s, rgba(col, Math.min(1, a * (.8 + .3 * h)))));
      ctx.strokeStyle = cg;
    } else ctx.strokeStyle = rgba(col, .8);
    ctx.stroke(rim);
    ctx.globalAlpha = 1;
  }

  function drawField(t) {
    for (const p of parts) {
      const drift = t * p.v, wob = .02 * Math.sin(.3 * t + p.ph);
      const x = ((p.x + Math.cos(p.ang) * drift + wob) % 1 + 1) % 1, y = ((p.y + Math.sin(p.ang) * drift + wob * .7) % 1 + 1) % 1;
      const px = x * (W + 2 * p.r) - p.r - sx * 26 * p.d, py = y * (H + 2 * p.r) - p.r - sy * 26 * p.d;
      ctx.globalAlpha = p.a * (.8 + .2 * Math.sin(p.tw * t + p.ph));
      const s = sprite(p.c, p.rim);
      ctx.drawImage(s, px - p.r, py - p.r, p.r * 2, p.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function layout() {
    const b = cv.getBoundingClientRect();
    W = Math.max(1, b.width); H = Math.max(1, b.height); dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    place();
  }
  function place() {
    const port = W < H * .95;
    const base = port ? Math.min(W * .24, H * .14) : Math.min(H * .17, W * .12);
    cells.forEach((c, i) => {
      c.R = Math.min(170, Math.max(56, base)) * c.k.size;
      c.hx = port ? W * (.5 + c.k.dx * .07) : W * (.5 + c.k.dx * .18);
      c.hy = port ? H * (i ? .68 : .31) : H * c.k.hy;
      c.el.style.width = c.el.style.height = (c.R * 2) + 'px';
    });
  }
  function update(t) {
    cells.forEach((c, i) => {
      const A = c.R * .22, k = i ? 1.3 : 1;
      c.x = c.hx + (reduce ? 0 : A * (Math.sin(.11 * t * k + c.ph[0]) + .5 * Math.sin(.23 * t + c.ph[1])) - sx * 8);
      c.y = c.hy + (reduce ? 0 : A * (Math.cos(.09 * t * k + c.ph[2]) + .5 * Math.sin(.19 * t + c.ph[3])) - sy * 8);
      let s = 1 + .06 * c.h, fade = 1;
      if (go) {
        const z = go.z;
        if (c === go.c) {
          const f = Math.hypot(W, H) * .62 / c.R;
          s *= Math.exp(Math.log(f) * z); c.x += (W / 2 - c.x) * z * .6; c.y += (H / 2 - c.y) * z * .6;
        } else fade = 1 - Math.min(1, z * 2.2);
      }
      c.s = s; c.f = fade;
      c.el.style.transform = `translate3d(${(c.x - c.R).toFixed(1)}px,${(c.y - c.R).toFixed(1)}px,0)`;
    });
  }
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const fadeBg = go ? 1 - Math.min(1, go.z * 1.2) : 1;
    ctx.globalAlpha = fadeBg; drawField(T); ctx.globalAlpha = 1;
    for (const c of cells) {
      const keep = c.R; c.R *= c.s;
      drawCell(c, T, c.f);
      c.R = keep;
    }
    ctx.globalCompositeOperation = 'source-over';
    if (go && go.c.bg && go.z > .55) {
      const k = Math.min(1, (go.z - .55) / .45);
      ctx.fillStyle = rgba(go.c.bg, k * k * (3 - 2 * k)); ctx.fillRect(0, 0, W, H);
    }
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    T += dt;
    sx += (mx - sx) * Math.min(1, dt * 2.5); sy += (my - sy) * Math.min(1, dt * 2.5);
    for (const c of cells) c.h += ((c.hov ? 1 : 0) - c.h) * Math.min(1, dt * 7);
    if (go) { go.z = Math.min(1, (now - go.t0) / 720); go.z = ease(go.z); }
    update(T); render();
    raf = reduce ? 0 : requestAnimationFrame(frame);
  }
  function still() { // reduced motion: draw on demand, no animation
    for (const c of cells) c.h = c.hov ? 1 : 0;
    update(T); render();
  }
  function start() {
    cancelAnimationFrame(raf); raf = 0;
    if (reduce) still(); else { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  const hex = h => h && /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
  cells.forEach(c => {
    c.bg = hex(c.el.dataset.bg);
    if ('pf' in c.el.dataset) { // warm the HTTP cache so the crossfade starts at once
      let done = false;
      const pf = () => { if (done) return; done = true; fetch(c.el.href, { credentials: 'same-origin' }).catch(() => { done = false; }); };
      ['pointerenter', 'focus', 'touchstart'].forEach(t => c.el.addEventListener(t, pf, { passive: true }));
    }
    const on = v => () => { c.hov = v; if (reduce) still(); };
    c.el.addEventListener('pointerenter', on(true)); c.el.addEventListener('pointerleave', on(false));
    c.el.addEventListener('focus', () => { if (c.el.matches(':focus-visible')) on(true)(); });
    c.el.addEventListener('blur', on(false));
    c.el.addEventListener('click', e => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || go) return;
      if (reduce) return;
      e.preventDefault();
      go = { c, z: 0, t0: performance.now() };
      document.body.classList.add('go');
      setTimeout(() => { location.href = c.el.href; }, 700);
    });
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1;
  }, { passive: true });
  addEventListener('pageshow', e => { // back/forward cache: undo the zoom
    if (e.persisted) { go = null; document.body.classList.remove('go'); cells.forEach(c => c.hov = false); start(); }
  });
  new ResizeObserver(() => { layout(); if (reduce) still(); }).observe(cv);
  mq.addEventListener('change', () => { reduce = mq.matches; if (reduce) T = 14; start(); });
  layout(); start();
})();
