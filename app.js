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
  const GFP = [118, 226, 164], CHERRY = [232, 112, 178], DAPI = [118, 146, 236];
  const conf = { tesla: { c: CHERRY, size: 1, dx: -1, hy: .47 }, ref: { c: GFP, size: .86, dx: 1, hy: .55 } };

  let W = 0, H = 0, dpr = 1, reduce = mq.matches, raf = 0, last = 0, T = reduce ? 14 : 0;
  let mx = 0, my = 0, sx = 0, sy = 0, go = null;

  const cells = anchors.map(el => {
    const k = conf[el.dataset.c];
    return { el, c: k.c, k, ph: Array.from({ length: 8 }, () => rand() * TAU), h: 0, hov: false,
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
  mk(7, 90, 220, .012, .026, 1, false);
  mk(10, 1, 2.2, .08, .18, .3, false);

  const grain = (() => {
    const o = document.createElement('canvas'); o.width = o.height = 128;
    const g = o.getContext('2d'), d = g.createImageData(128, 128);
    for (let i = 0; i < d.data.length; i += 4) { const v = rand() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); return ctx.createPattern(o, 'repeat');
  })();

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
    const e = .045 * Math.sin(.12 * t + ph[4]), rot = .4 * Math.sin(.04 * t + ph[5]);
    const r = R * (1 + .02 * Math.sin(.42 * t + ph[6]));   // slow breathing
    blob(x, y, r, t * .7, ph, .62, e, rot);
    const body = new Path2D(); trace(body);
    ctx.globalAlpha = fade * (.85 + .15 * h);
    ctx.lineJoin = 'round';

    // soft halo outside the membrane (many faint layers: no banding)
    ctx.strokeStyle = rgba(col, .0075 * (1 + .7 * h));
    for (let i = 0; i < 24; i++) { const u = 1 - i / 24; ctx.lineWidth = r * (.02 + .46 * u * u); ctx.stroke(body); }
    // cytoplasm
    let g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.02);
    g.addColorStop(0, rgba(col, .025)); g.addColorStop(.6, rgba(col, .05 + .02 * h)); g.addColorStop(1, rgba(col, .16));
    ctx.fillStyle = g; ctx.fill(body);

    ctx.save(); ctx.clip(body);
    ctx.strokeStyle = rgba(col, .0095 * (1 + .5 * h));
    for (let i = 0; i < 26; i++) { const u = 1 - i / 26; ctx.lineWidth = r * (.02 + .6 * u * u); ctx.stroke(body); }
    // one soft nucleus
    const nx = x + r * .08 * Math.sin(.13 * t + ph[7]), ny = y + r * .07 * Math.cos(.11 * t + ph[0]), nr = r * .34;
    g = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 1.5);
    g.addColorStop(0, rgba(DAPI, .34 + .08 * h)); g.addColorStop(.45, rgba(DAPI, .22)); g.addColorStop(.68, rgba(DAPI, .07));
    g.addColorStop(1, rgba(DAPI, 0));
    ctx.fillStyle = g; ctx.fillRect(nx - nr * 1.5, ny - nr * 1.5, nr * 3, nr * 3);
    ctx.restore();

    // thin membrane line, gently uneven
    ctx.lineWidth = Math.max(1, r * .009) * (1 + .4 * h);
    if (ctx.createConicGradient) {
      const cg = ctx.createConicGradient(.06 * t + ph[1], x, y);
      [[0, .8], [.2, .55], [.45, .85], [.7, .6], [1, .8]].forEach(([s, a]) => cg.addColorStop(s, rgba(col, a * (.85 + .2 * h))));
      ctx.strokeStyle = cg;
    } else ctx.strokeStyle = rgba(col, .75);
    ctx.stroke(body);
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
  const mainEl = document.querySelector('main');
  let safe = [0, 0, 0, 0], placed = false, pW = 0, pH = 0;
  function place() {
    const cs = getComputedStyle(mainEl);
    safe = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(v => parseFloat(v) || 0);
    const port = W < H * .95;
    const base = port ? Math.min(W * .24, H * .14) : Math.min(H * .17, W * .12);
    cells.forEach((c, i) => {
      c.R = Math.min(170, Math.max(56, base)) * c.k.size;
      c.hx = port ? W * (.5 + c.k.dx * .07) : W * (.5 + c.k.dx * .18);   // starting / reduced-motion layout
      c.hy = port ? H * (i ? .68 : .31) : H * c.k.hy;
      if (!placed || reduce) { c.px = c.hx; c.py = c.hy; c.vx = c.vy = 0; }
      else { c.px *= W / pW; c.py *= H / pH; }   // resize / rotation: keep relative position
      c.el.style.width = c.el.style.height = (c.R * 2) + 'px';
    });
    placed = true; pW = W; pH = H;
    if (!reduce) for (let k = 0; k < 40; k++) physics(0, .05, true);   // settle into bounds without a visible jump
  }
  // bounds for a cell's centre: whole cell (with hover growth) and its label stay inside the safe area
  const box = c => {
    const m = c.R * 1.12 + 10;
    return [safe[3] + m, W - safe[1] - m, safe[0] + m, H - safe[2] - m - 40 - 26];
  };
  // free drift: smooth noise-driven heading, soft walls, soft mutual repulsion; positions only change through velocity
  function physics(t, dt, settle) {
    const sp = Math.min(W, H) * .028;   // cruising speed, px/s
    for (const c of cells) {
      const p = c.ph;
      const ang = p[0] + 1.9 * Math.sin(.031 * t + p[1]) + 1.3 * Math.sin(.053 * t + p[2]) + .7 * Math.sin(.089 * t + p[3]);
      c.slow = (c.slow ?? 1) + ((c.hov ? .08 : 1) - (c.slow ?? 1)) * Math.min(1, dt * 4);   // ease to a near-stop under the pointer
      const tv = settle ? 0 : sp * c.slow;
      let ax = (Math.cos(ang) * tv - c.vx) * .6, ay = (Math.sin(ang) * tv - c.vy) * .6;
      const [x0, x1, y0, y1] = box(c), soft = c.R * .9, k = sp * 1.6;
      const wall = (v, lo, hi) => lo > hi ? ((lo + hi) / 2 - v) * .5 :
        (v < lo + soft ? k * Math.pow((lo + soft - v) / soft, 2) : 0) - (v > hi - soft ? k * Math.pow((v - hi + soft) / soft, 2) : 0);
      ax += wall(c.px, x0, x1); ay += wall(c.py, y0, y1);
      for (const o of cells) if (o !== c) {
        const dx = c.px - o.px, dy = c.py - o.py, d = Math.hypot(dx, dy) || 1, min = (c.R + o.R) * 1.25 + 40;
        if (d < min * 1.6) { const f = k * 1.4 * Math.pow(1 - d / (min * 1.6), 2) * 4; ax += dx / d * f; ay += dy / d * f; }
      }
      c.ax = ax; c.ay = ay;
    }
    for (const c of cells) {
      c.vx += c.ax * dt; c.vy += c.ay * dt;
      const v = Math.hypot(c.vx, c.vy), max = sp * 2.2;
      if (v > max) { c.vx *= max / v; c.vy *= max / v; }
      if (settle) { c.px += c.ax * dt * 4; c.py += c.ay * dt * 4; c.vx = c.vy = 0; }
      else { c.px += c.vx * dt; c.py += c.vy * dt; }
      const [x0, x1, y0, y1] = box(c);   // hard limits only as a safety net
      c.px = x0 > x1 ? (x0 + x1) / 2 : Math.min(x1, Math.max(x0, c.px));
      c.py = y0 > y1 ? (y0 + y1) / 2 : Math.min(y1, Math.max(y0, c.py));
    }
    const [a, b] = cells;   // never overlap: separate gently if ever too close
    const dx = b.px - a.px, dy = b.py - a.py, d = Math.hypot(dx, dy) || 1, min = (a.R + b.R) * 1.12 + 30;
    if (d < min) { const m = (min - d) / 2; a.px -= dx / d * m; a.py -= dy / d * m; b.px += dx / d * m; b.py += dy / d * m; }
  }
  function update(t, dt) {
    if (!reduce && !go && dt) physics(t, dt, false);
    cells.forEach(c => {
      c.x = c.px - (reduce ? 0 : sx * 8);
      c.y = c.py - (reduce ? 0 : sy * 8);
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
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = .025; ctx.fillStyle = grain; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // dither: hides banding
    const z0 = go && go.light ? .4 : .55;   // a bright target fades in a little earlier and longer
    if (go && go.bg && go.z > z0) {
      const k = Math.min(1, (go.z - z0) / (1 - z0));
      ctx.fillStyle = rgba(go.bg, k * k * (3 - 2 * k)); ctx.fillRect(0, 0, W, H);
    }
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    T += dt;
    sx += (mx - sx) * Math.min(1, dt * 2.5); sy += (my - sy) * Math.min(1, dt * 2.5);
    for (const c of cells) c.h += ((c.hov ? 1 : 0) - c.h) * Math.min(1, dt * 7);
    if (go) { go.z = Math.min(1, (now - go.t0) / 720); go.z = ease(go.z); }
    update(T, dt); render();
    raf = reduce ? 0 : requestAnimationFrame(frame);
  }
  function still() { // reduced motion: draw on demand, no animation
    for (const c of cells) c.h = c.hov ? 1 : 0;
    update(T, 0); render();
  }
  function start() {
    cancelAnimationFrame(raf); raf = 0;
    if (reduce) still(); else { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  const hex = h => h && /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
  cells.forEach(c => {
    c.bg = hex(c.el.dataset.bg);
    c.bgLight = hex(c.el.dataset.bgLight);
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
      let bg = c.bg, light = false;
      if (c.bgLight) {   // match the theme the target will pick (its localStorage 'theme', else the system setting)
        let m = null; try { m = localStorage.getItem('theme'); } catch (_) {}
        light = m === 'light' || (m !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches);
        if (light) bg = c.bgLight;
      }
      go = { c, z: 0, t0: performance.now(), bg, light };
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
