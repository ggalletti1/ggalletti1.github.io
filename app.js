(() => {
  'use strict';
  /* A quiet live-imaging scene. MyTesla = CD8 T cell (Cybercab gold), MyReferrals = macrophage (green).
     The T cell crawls, scans, forms a synapse with infected or cancer cells and triggers apoptosis; the macrophage
     phagocytoses bacteria and clears the apoptotic bodies (efferocytosis). Killed targets drift back in from the edges. */
  const cv = document.getElementById('f');
  const ctx = cv.getContext('2d');
  const anchors = Array.from(document.querySelectorAll('a[data-c]'));
  const probe = document.getElementById('safe'), legend = document.querySelector('.legend');
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2, PI = Math.PI;
  const rand = (s => () => (s = (s + 0x6D2B79F5) | 0, s = Math.imul(s ^ (s >>> 15), s | 1),
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61), ((s ^ (s >>> 14)) >>> 0) / 4294967296))(20261204);
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
  const gauss = (d, w) => Math.exp(-(d * d) / (w * w));

  // palette: Cybercab gold = the MyReferrals Tesla card (#946B12 > #7D5A0E > #634608, sheen rgba(255,232,160), tile #E8C566)
  const G1 = [148, 107, 18], G2 = [125, 90, 14], G3 = [99, 70, 8], GSHEEN = [255, 232, 160], GLOW = [232, 197, 102];
  const GFP = [118, 226, 164], DAPI = [118, 146, 236];
  const VIR = [128, 150, 170], PUNCTA = [214, 128, 160], CAN = [150, 136, 170], BAC = [176, 182, 146];

  let W = 0, H = 0, dpr = 1, reduce = mq.matches, raf = 0, last = 0, T = 0;
  let mx = 0, my = 0, sx = 0, sy = 0, go = null, RT = 40, RM = 68, SP = 20;
  let safe = [0, 0, 0, 0], placed = false, pW = 0, pH = 0, floor = 0;

  const ph = () => Array.from({ length: 8 }, () => rand() * TAU);
  const cells = anchors.map(el => {
    const t = el.dataset.c === 'tesla';
    return { el, t, ph: ph(), h: 0, hov: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, R: 0, s: 1, f: 1, slow: 1,
      st: t ? 'wander' : 'probe', timer: 6, scan: 0, cool: t ? 4 : 3, tg: null, t0: 0, hd: rand() * TAU, pol: 0, syn: 0,
      sa: 0, gran: 1, pa: 0, lobe: 0, ek: 0, phago: [], pods: [0, 1, 2].map(() => ({ a: rand() * TAU, ph: rand() * TAU, w: .1 + rand() * .08 })) };
  });
  const TC = cells.find(c => c.t), MC = cells.find(c => !c.t);

  // ---------- background: very faint out-of-focus specks + grain (dither) ----------
  const bokeh = {};
  const soft = c => {
    const k = c.join(); if (bokeh[k]) return bokeh[k];
    const o = document.createElement('canvas'); o.width = o.height = 128;
    const g = o.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, rgba(c, 1)); r.addColorStop(.35, rgba(c, .45)); r.addColorStop(.7, rgba(c, .12)); r.addColorStop(1, rgba(c, 0));
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return (bokeh[k] = o);
  };
  const parts = [];
  for (let i = 0; i < 15; i++) {
    const big = i < 6;
    parts.push({ x: rand(), y: rand(), r: big ? 90 + rand() * 130 : 1 + rand() * 1.2, a: big ? .01 + rand() * .014 : .07 + rand() * .1,
      d: big ? 1 : .3, c: [DAPI, [70, 200, 230], GFP][(rand() * 3) | 0], ph: rand() * TAU, v: .003 + rand() * .008, ang: rand() * TAU });
  }
  const grain = (() => {
    const o = document.createElement('canvas'); o.width = o.height = 128;
    const g = o.getContext('2d'), d = g.createImageData(128, 128);
    for (let i = 0; i < d.data.length; i += 4) { const v = rand() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); return ctx.createPattern(o, 'repeat');
  })();

  // ---------- shapes ----------
  const N = 120, pts = new Float32Array(320);
  function shape(cx, cy, fn, n = N) {   // smooth closed path from a radius function r(angle)
    for (let i = 0; i < n; i++) { const a = i / n * TAU, r = fn(a); pts[2 * i] = cx + r * Math.cos(a); pts[2 * i + 1] = cy + r * Math.sin(a); }
    const p = new Path2D();
    p.moveTo((pts[2 * n - 2] + pts[0]) / 2, (pts[2 * n - 1] + pts[1]) / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      p.quadraticCurveTo(pts[2 * i], pts[2 * i + 1], (pts[2 * i] + pts[2 * j]) / 2, (pts[2 * i + 1] + pts[2 * j + 1]) / 2);
    }
    p.closePath(); return p;
  }
  const wob = (q, t, a, k) => k * (.05 * Math.sin(2 * a + q[0] + .23 * t) + .04 * Math.sin(3 * a + q[1] - .31 * t) +
    .026 * Math.sin(5 * a + q[2] + .41 * t) + .014 * Math.sin(8 * a + q[3] - .53 * t));
  function glow(path, col, r, haloA, innerA, layers) {   // many faint strokes = smooth falloff, no banding
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(col, haloA);
    for (let i = 0; i < layers; i++) { const u = 1 - i / layers; ctx.lineWidth = r * (.02 + .42 * u * u); ctx.stroke(path); }
    ctx.save(); ctx.clip(path);
    ctx.strokeStyle = rgba(col, innerA);
    for (let i = 0; i < layers; i++) { const u = 1 - i / layers; ctx.lineWidth = r * (.02 + .5 * u * u); ctx.stroke(path); }
    ctx.restore();
  }
  function rim(path, x, y, col, w, rot, lo, hi) {
    ctx.lineWidth = w;
    if (ctx.createConicGradient) {
      const g = ctx.createConicGradient(rot, x, y);
      [[0, hi], [.2, lo], [.45, hi * .95], [.7, lo * 1.1], [1, hi]].forEach(([s, a]) => g.addColorStop(s, rgba(col, a)));
      ctx.strokeStyle = g;
    } else ctx.strokeStyle = rgba(col, (lo + hi) / 2);
    ctx.stroke(path);
  }
  function softDot(x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(.45, rgba(col, a * .35)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // ---------- targets: pre-rendered, slightly out of focus, dim ----------
  const targets = [], bodies = [], respawn = [];
  function sprite(t) {
    const S = Math.ceil(t.r * 3.2 * dpr), o = document.createElement('canvas'); o.width = o.height = S;
    const g = o.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, S / 2, S / 2);
    const c = t.type === 'virus' ? VIR : t.type === 'cancer' ? CAN : BAC;
    const draw = (path, fillA, rimA, haloA) => {
      g.strokeStyle = rgba(c, haloA); g.lineJoin = 'round';
      for (let i = 0; i < 10; i++) { const u = 1 - i / 10; g.lineWidth = t.r * (.04 + .5 * u * u); g.stroke(path); }
      g.fillStyle = rgba(c, fillA); g.fill(path);
      g.strokeStyle = rgba(c, rimA); g.lineWidth = 1; g.stroke(path);
    };
    const blobAt = (r, k, q, n = 72) => {   // shape() writes into the shared buffer and builds on ctx coordinates
      const p = new Path2D();
      for (let i = 0; i <= n; i++) {
        const a = i / n * TAU, rr = r * (1 + k * (.07 * Math.sin(2 * a + q[0]) + .05 * Math.sin(3 * a + q[1]) + .03 * Math.sin(5 * a + q[2])));
        i ? p.lineTo(rr * Math.cos(a), rr * Math.sin(a)) : p.moveTo(rr * Math.cos(a), rr * Math.sin(a));
      }
      p.closePath(); return p;
    };
    if (t.type === 'bact') {
      const p = new Path2D();
      if (t.kind === 'rod') { const L = t.r * .95, w = t.r * .36; p.moveTo(-L, -w); p.lineTo(L, -w); p.arc(L, 0, w, -PI / 2, PI / 2); p.lineTo(-L, w); p.arc(-L, 0, w, PI / 2, PI * 1.5); }
      else { p.arc(-t.r * .42, 0, t.r * .44, 0, TAU); p.moveTo(t.r * .86, 0); p.arc(t.r * .42, 0, t.r * .44, 0, TAU); }
      g.strokeStyle = rgba(c, .03); g.lineJoin = 'round';
      for (let i = 0; i < 8; i++) { g.lineWidth = t.r * (.1 + .9 * (1 - i / 8) ** 2); g.stroke(p); }
      g.fillStyle = rgba(c, .27); g.fill(p); g.strokeStyle = rgba(c, .64); g.lineWidth = 1; g.stroke(p);
    } else if (t.type === 'virus') {
      draw(blobAt(t.r, 1, t.q), .09, .42, .014);
      const n = blobAt(t.r * .38, .6, t.q.slice(3));
      g.fillStyle = rgba(DAPI, .12); g.fill(n); g.strokeStyle = rgba(DAPI, .18); g.stroke(n);
      for (let i = 0; i < 9; i++) {   // viral replication puncta, perinuclear
        const a = rand() * TAU, d = t.r * (.42 + rand() * .3), x = Math.cos(a) * d, y = Math.sin(a) * d, s = 1.6 + rand() * 1.4;
        const q = g.createRadialGradient(x, y, 0, x, y, s * 2.2);
        q.addColorStop(0, rgba(PUNCTA, .72)); q.addColorStop(.4, rgba(PUNCTA, .27)); q.addColorStop(1, rgba(PUNCTA, 0));
        g.fillStyle = q; g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6);
      }
    } else {
      draw(blobAt(t.r, 2, t.q), .08, .4, .013);
      const n = blobAt(t.r * .52, 1.6, t.q.slice(2));   // large, dark, irregular nucleus
      g.fillStyle = 'rgba(0,0,0,.42)'; g.fill(n); g.fillStyle = rgba(CAN, .05); g.fill(n);
      g.strokeStyle = rgba(CAN, .34); g.stroke(n);
      for (let i = 0; i < 2; i++) { const x = (rand() - .5) * t.r * .4, y = (rand() - .5) * t.r * .4; g.fillStyle = rgba(CAN, .16); g.beginPath(); g.arc(x, y, t.r * .06, 0, TAU); g.fill(); }
    }
    return o;
  }
  const tRad = (t, ang) => {   // a target's membrane radius toward a direction (matches its sprite outline)
    if (t.type === 'bact') return t.r;
    const k = t.type === 'cancer' ? 2 : 1, a = ang - t.rot, q = t.q, s = t.st === 'dying' ? 1 - .22 * sstep(0, 4, t.age) : 1;
    return s * t.r * (1 + k * (.07 * Math.sin(2 * a + q[0]) + .05 * Math.sin(3 * a + q[1]) + .03 * Math.sin(5 * a + q[2])));
  };
  const small = () => Math.min(W, H) < 560;
  const wanted = () => small() || q > 2 ? { virus: 1, cancer: 1, bact: 2 } : { virus: 2, cancer: 1, bact: 3 };
  const tBox = t => {   // where targets may live: away from edges so the hero cells can reach them
    const m = RM * 1.25 + t.r;
    return [safe[3] + m, W - safe[1] - m, safe[0] + m, floor - m];
  };
  function spawn(type, edge, slot) {
    const r = type === 'cancer' ? RT * 1.55 : type === 'virus' ? RT * 1.08 : RT * (.3 + rand() * .07);
    const t = { type, r, q: ph(), kind: rand() < .6 ? 'rod' : 'cocci', st: 'alive', age: 0, rot: rand() * TAU, vr: (rand() - .5) * .06,
      vx: 0, vy: 0, a: 0, hd: rand() * TAU, p: ph() };
    const [x0, x1, y0, y1] = tBox(t);
    if (edge) {   // enter from the edge point farthest from everything else, so the field stays balanced
      let best = -1;
      for (let i = 0; i < 10; i++) {
        const e = (rand() * 4) | 0, u = rand();
        const x = e === 0 ? -r * 2 : e === 1 ? W + r * 2 : x0 + u * Math.max(0, x1 - x0);
        const y = e === 2 ? -r * 2 : e === 3 ? H + r * 2 : y0 + u * Math.max(0, y1 - y0);
        let m = 1e9;
        for (const o of [...targets, ...cells.map(c => ({ x: c.px, y: c.py }))]) m = Math.min(m, Math.hypot(o.x - x, o.y - y));
        if (m > best) { best = m; t.x = x; t.y = y; }
      }
      t.a = 0;
    } else { t.x = x0 + (slot ?? rand()) * Math.max(0, x1 - x0); t.y = y0 + rand() * Math.max(0, y1 - y0); t.a = 1; }
    t.sp = sprite(t); targets.push(t); return t;
  }
  function kill(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); respawn.push({ type: t.type, at: T + 22 + rand() * 14 }); }

  // ---------- adaptive quality: step the pixel ratio down (2 > 1.5 > 1), then the target count ----------
  const coarse = matchMedia('(pointer: coarse)').matches;
  const DPR = [2, 1.5, 1, 1];
  let q = 0, slowFor = 0, ema = 16, settleQ = 0;
  function size(resprite) {
    dpr = Math.min(window.devicePixelRatio || 1, DPR[q]);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (resprite) for (const t of targets) t.sp = sprite(t);
  }
  function adapt(ms, budget) {   // ms: measured interval between drawn frames
    ema += (ms - ema) * .1;
    if (settleQ > 0) { settleQ -= ms; return; }
    slowFor = ema > budget * 1.3 ? slowFor + ms : 0;
    if (slowFor > 2000 && q < 3) { q++; slowFor = 0; settleQ = 3000; ema = budget; if (q < 3) size(true); }
  }

  // ---------- layout ----------
  function layout() {
    const b = cv.getBoundingClientRect();
    W = Math.max(1, b.width); H = Math.max(1, b.height); size();
    const cs = getComputedStyle(probe);
    safe = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(v => parseFloat(v) || 0);
    floor = legend.getBoundingClientRect().top - 6;   // cells and targets stay just above the legend
    const oRT = RT;
    RT = clamp(Math.min(W, H) * .066, 27, 56); RM = RT * 1.75; SP = Math.min(W, H) * .03;
    const port = W < H * .95;
    cells.forEach(c => {
      c.R = c.t ? RT : RM;
      c.hx = port ? W * (c.t ? .42 : .58) : W * (c.t ? .28 : .72);   // loose home: T cell one half, macrophage the other
      c.hy = port ? floor * (c.t ? .3 : .7) : floor * (c.t ? .4 : .6);
      c.kx = port ? 0 : .01; c.ky = port ? .01 : 0;   // the bias pulls on one axis only
      if (!placed || reduce) { c.px = c.hx; c.py = c.hy; c.vx = c.vy = 0; } else { c.px *= W / pW; c.py *= H / pH; }
    });
    if (!placed) {
      const w = wanted();
      const kinds = []; for (const k in w) for (let i = 0; i < w[k]; i++) kinds.push(k);
      const order = [0, 3, 1, 4, 2, 5].filter(i => i < kinds.length);   // spread the starting targets across the field
      kinds.forEach((k, i) => spawn(k, false, (order[i] + .2 + rand() * .6) / kinds.length));
      if (reduce) staticScene();
    } else {
      for (const t of targets) { t.r *= RT / oRT; t.x *= W / pW; t.y *= H / pH; t.sp = sprite(t); }
      for (const b of bodies) { b.x *= W / pW; b.y *= H / pH; }
    }
    placed = true; pW = W; pH = H;
    if (!reduce) for (let k = 0; k < 30; k++) heroPhysics(.05, true);
  }
  function staticScene() {   // reduced motion: one composed, still frame
    const v = targets.find(t => t.type === 'virus'), b = targets.find(t => t.type === 'bact');
    if (v) { v.x = TC.px + RT * 2.6; v.y = TC.py - RT * .4; TC.hd = Math.atan2(v.y - TC.py, v.x - TC.px); TC.pol = .7; }
    if (b) { b.x = MC.px - RM * 1.7; b.y = MC.py + RM * .3; }
    const others = targets.filter(t => t !== v && t !== b);
    others.forEach((t, i) => { t.x = W * (.18 + .64 * ((i + .5) / others.length)); t.y = H * (i % 2 ? .82 : .14); });
  }

  // ---------- behaviour ----------
  const hBox = c => {   // hero centre limits: whole cell and its protrusions stay on screen, above the legend
    const m = c.R * (c.t ? 1.4 : 1.45) + 8;
    return [safe[3] + m, W - safe[1] - m, safe[0] + m, floor - m];
  };
  const wander = (c, k) => c.ph[0] + 1.9 * Math.sin(.031 * T * k + c.ph[1]) + 1.3 * Math.sin(.053 * T * k + c.ph[2]) + .7 * Math.sin(.089 * T + c.ph[3]);
  const inside = t => { const [x0, x1, y0, y1] = tBox(t); return t.x > x0 - 20 && t.x < x1 + 20 && t.y > y0 - 20 && t.y < y1 + 20; };
  function nearest(c, list) {   // prefers prey in the cell's own half of the field
    let best = null, bd = 1e9;
    for (const t of list) {
      const own = W >= H * .95 ? (t.x < W / 2) === c.t : (t.y < H / 2) === c.t;
      const d = Math.hypot(t.x - c.px, t.y - c.py) * (own ? 1 : 1.6);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }
  function tcell(c, dt) {   // CD8 T cell: amoeboid crawl, scanning pauses, synapse, granule release, serial killing
    const sp = SP * 1.05, pulse = .5 + .5 * Math.sin(T * 1.05 + c.ph[4]);   // crawl in pulses
    let vx = 0, vy = 0;
    if (c.st === 'wander') {
      c.cool -= dt; c.timer -= dt;
      if (c.scan > 0) c.scan -= dt; else if (c.timer <= 0) { c.scan = 2.5 + rand() * 2.5; c.timer = 8 + rand() * 7; }
      if (c.scan <= 0) { const a = wander(c, 1); vx = Math.cos(a) * sp * (.35 + .65 * pulse); vy = Math.sin(a) * sp * (.35 + .65 * pulse); }
      if (c.cool <= 0) {
        const t = nearest(c, targets.filter(t => t.st === 'alive' && t.type !== 'bact' && t.a > .9 && inside(t)));
        if (t) { c.tg = t; t.claim = c; c.st = 'hunt'; c.t0 = T; }
      }
    } else if (c.st === 'hunt') {
      const t = c.tg;
      if (!targets.includes(t) || t.st !== 'alive' || T - c.t0 > 45) { c.st = 'wander'; c.cool = 4; if (t) t.claim = null; c.tg = null; }
      else {
        const dx = t.x - c.px, dy = t.y - c.py, d = Math.hypot(dx, dy) || 1, contact = c.R * .94 + tRad(t, Math.atan2(-dy, -dx)) * .95;
        const s = sp * (.4 + .6 * pulse) * (d - contact < c.R ? .6 : 1);
        vx = dx / d * s; vy = dy / d * s;
        if (d <= contact + 3) { c.st = 'syn'; c.t0 = T; t.st = 'held'; c.fired = false; }
      }
    } else if (c.st === 'syn') {
      const t = c.tg, k = T - c.t0, dx = c.px - t.x, dy = c.py - t.y, d = Math.hypot(dx, dy) || 1;
      c.sa = Math.atan2(-dy, -dx);
      const want = c.R * .9 + tRad(t, Math.atan2(dy, dx)) * .93;   // tight, flattened contact
      c.vx = (t.x + dx / d * want - c.px) * 1.5; c.vy = (t.y + dy / d * want - c.py) * 1.5;
      if (k > 4.6 && !c.fired) { c.fired = true; t.st = 'dying'; t.age = 0; c.gran = 0; }
      if (k > 7.5) { c.st = 'detach'; c.t0 = T; c.away = c.sa + PI + (rand() - .5); c.tg = null; t.claim = null; }
      return null;
    } else if (c.st === 'detach') {
      vx = Math.cos(c.away) * sp * .7; vy = Math.sin(c.away) * sp * .7;
      if (T - c.t0 > 5) { c.st = 'wander'; c.cool = 10 + rand() * 8; c.timer = 3; }
    }
    return [vx, vy];
  }
  function macro(c, dt) {   // macrophage: probing, chemotaxis, phagocytosis, efferocytosis
    const sp = SP * .62;
    let vx = 0, vy = 0;
    const prey = () => {
      const b = nearest(c, bodies.filter(b => !b.held && b.age > 2));
      if (b && Math.hypot(b.x - c.px, b.y - c.py) < Math.max(W, H) * .7) return b;
      return nearest(c, targets.filter(t => t.type === 'bact' && t.st === 'alive' && t.a > .9 && inside(t)));
    };
    if (c.st === 'probe') {
      c.cool -= dt;
      const a = wander(c, .7); vx = Math.cos(a) * sp * .55; vy = Math.sin(a) * sp * .55;
      if (c.cool <= 0) { const p = prey(); if (p) { c.tg = p; c.st = 'chase'; c.t0 = T; } }
    } else if (c.st === 'chase') {
      const p = c.tg, alive = p && (p.body ? bodies.includes(p) : targets.includes(p) && p.st === 'alive');
      if (!alive || T - c.t0 > 50) { c.st = 'probe'; c.cool = 3; c.tg = null; }
      else {
        const dx = p.x - c.px, dy = p.y - c.py, d = Math.hypot(dx, dy) || 1;
        vx = dx / d * sp; vy = dy / d * sp; c.hd = Math.atan2(dy, dx);
        if (d < c.R * 1.32 + p.r) { c.st = 'eng'; c.t0 = T; p.st = 'held'; p.held = true; c.pd = d; }
      }
    } else if (c.st === 'eng') {
      const p = c.tg, k = clamp((T - c.t0) / 6, 0, 1);
      const dx = p.x - c.px, dy = p.y - c.py, d = Math.hypot(dx, dy) || 1;
      c.pa = Math.atan2(dy, dx); c.ek = k;
      if (k > .5) {   // the cup closes and draws the prey in
        const goal = c.R * .5, nd = d + (goal - d) * Math.min(1, dt * .9);
        p.x = c.px + dx / d * nd; p.y = c.py + dy / d * nd;
      }
      c.vx *= .9; c.vy *= .9;
      if (k >= 1) {
        c.phago.push({ rx: p.x - c.px, ry: p.y - c.py, r: p.r * (p.body ? 1.15 : 1.25), age: 0, col: p.col || BAC, a0: p.body ? .3 : .4 });
        if (p.body) bodies.splice(bodies.indexOf(p), 1); else kill(p);
        c.tg = null; c.st = 'probe'; c.cool = 8 + rand() * 7;
      }
      return null;
    }
    return [vx, vy];
  }
  function heroPhysics(dt, settle) {
    for (const c of cells) {
      c.slow += ((c.hov ? .1 : 1) - c.slow) * Math.min(1, dt * 4);   // near-stop under the pointer, easy to hit
      const v = settle ? [0, 0] : (c.t ? tcell(c, dt) : macro(c, dt));
      let ax = 0, ay = 0;
      if (v) { ax = (v[0] * c.slow - c.vx) * .9 + (c.hx - c.px) * c.kx; ay = (v[1] * c.slow - c.vy) * .9 + (c.hy - c.py) * c.ky; }
      const [x0, x1, y0, y1] = hBox(c), sft = c.R, k = SP * 1.8;
      const wall = (p, lo, hi) => lo > hi ? ((lo + hi) / 2 - p) * .5 :
        (p < lo + sft ? k * ((lo + sft - p) / sft) ** 2 : 0) - (p > hi - sft ? k * ((p - hi + sft) / sft) ** 2 : 0);
      ax += wall(c.px, x0, x1); ay += wall(c.py, y0, y1);
      for (const t of targets) if (t !== c.tg && t.a > .3) {   // soft separation from targets it is not engaging
        const dx = c.px - t.x, dy = c.py - t.y, d = Math.hypot(dx, dy) || 1, m = c.R * 1.3 + tRad(t, Math.atan2(dy, dx)) + 14;
        if (d < m) { const f = k * 1.2 * (1 - d / m); ax += dx / d * f; ay += dy / d * f; }
      }
      const o = c === TC ? MC : TC, dx = c.px - o.px, dy = c.py - o.py, d = Math.hypot(dx, dy) || 1, min = (c.R + o.R) * 1.3 + 50;
      if (d < min * 1.5) { const f = k * 5 * (1 - d / (min * 1.5)) ** 2; ax += dx / d * f; ay += dy / d * f; }
      c.ax = ax; c.ay = ay;
    }
    for (const c of cells) {
      if (settle) { c.px += c.ax * dt * 4; c.py += c.ay * dt * 4; c.vx = c.vy = 0; }
      else {
        c.vx += c.ax * dt; c.vy += c.ay * dt;
        const v = Math.hypot(c.vx, c.vy), m = SP * 2.5; if (v > m) { c.vx *= m / v; c.vy *= m / v; }
        c.px += c.vx * dt; c.py += c.vy * dt;
      }
      const [x0, x1, y0, y1] = hBox(c);
      c.px = x0 > x1 ? (x0 + x1) / 2 : clamp(c.px, x0, x1); c.py = y0 > y1 ? (y0 + y1) / 2 : clamp(c.py, y0, y1);
      // polarity (T cell), heading, synapse flattening
      const spd = Math.hypot(c.vx, c.vy);
      if (spd > 1 && c.st !== 'syn' && c.st !== 'eng') c.hd += angd(Math.atan2(c.vy, c.vx), c.hd) * Math.min(1, dt * 1.2);
      if (c.st === 'syn') c.hd += angd(c.sa, c.hd) * Math.min(1, dt * 2);
      c.pol += ((c.st === 'syn' ? .3 : clamp(spd / (SP * .45), 0, 1)) - c.pol) * Math.min(1, dt * .7);
      c.syn += ((c.st === 'syn' ? 1 : 0) - c.syn) * Math.min(1, dt * 1.4);
      c.lobe += ((c.st === 'eng' ? 1 : 0) - c.lobe) * Math.min(1, dt * (c.st === 'eng' ? 1.5 : .8));
      if (c.st !== 'syn') c.gran = Math.min(1, c.gran + dt / 9);
    }
    const [a, b] = cells, dx = b.px - a.px, dy = b.py - a.py, d = Math.hypot(dx, dy) || 1, min = (a.R + b.R) * 1.15 + 30;
    if (d < min) { const m = (min - d) / 2; a.px -= dx / d * m; a.py -= dy / d * m; b.px += dx / d * m; b.py += dy / d * m; }
  }
  function world(dt) {
    for (const t of targets) {
      t.rot += t.vr * dt;
      if (t.st === 'alive') {
        t.a = Math.min(1, t.a + dt / 6);   // fade in as it enters
        const s = (t.type === 'bact' ? .3 : .1) * SP, a = t.p[0] + 2 * Math.sin(.04 * T + t.p[1]) + Math.sin(.07 * T + t.p[2]);
        let ax = (Math.cos(a) * s - t.vx) * .5, ay = (Math.sin(a) * s - t.vy) * .5;
        const [x0, x1, y0, y1] = tBox(t), k = SP * .5;
        const wall = (p, lo, hi) => lo > hi ? ((lo + hi) / 2 - p) * .3 : (p < lo ? k * Math.min(2, (lo - p) / 60) : 0) - (p > hi ? k * Math.min(2, (p - hi) / 60) : 0);
        ax += wall(t.x, x0, x1); ay += wall(t.y, y0, y1);
        const push = (dx, dy, m, f) => {
          const d = Math.hypot(dx, dy) || 1; if (d >= m) return;
          ax += dx / d * k * (1 - d / m) * f; ay += dy / d * k * (1 - d / m) * f;
          const e = (m - d) * Math.min(1, dt * 1.5) * .5; t.x += dx / d * e; t.y += dy / d * e;   // ease apart, no snapping
        };
        for (const o of targets) if (o !== t) {
          const a = Math.atan2(t.y - o.y, t.x - o.x);
          push(t.x - o.x, t.y - o.y, tRad(t, a + PI) + tRad(o, a) + 24, 3);
        }
        for (const c of cells) if (c.tg !== t) {   // never under a hero cell unless it is being engaged
          const a = Math.atan2(t.y - c.py, t.x - c.px);
          push(t.x - c.px, t.y - c.py, c.R * 1.3 + tRad(t, a + PI) + 14, 5);
        }
        t.vx += ax * dt; t.vy += ay * dt; t.x += t.vx * dt; t.y += t.vy * dt;
      } else if (t.st === 'held') { t.vx = t.vy = 0; }
      else if (t.st === 'dying') {   // apoptosis: shrink, bleb, fragment into apoptotic bodies
        t.age += dt;
        if (t.age > 9) {
          const n = t.type === 'cancer' ? 5 : 4;
          for (let i = 0; i < n; i++) {
            const a = i / n * TAU + rand() * .6, r = t.r * (.12 + rand() * .06);
            bodies.push({ body: true, x: t.x + Math.cos(a) * t.r * .35, y: t.y + Math.sin(a) * t.r * .35, r, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3,
              age: 0, col: t.type === 'cancer' ? CAN : VIR, q: ph() });
          }
          kill(t);
        }
      }
    }
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i]; b.age += dt;
      if (!b.held) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - dt * .3; b.vy *= 1 - dt * .3; }
      if (!b.held) for (const c of cells) if (c.tg !== b) {   // apoptotic bodies ease out from under the hero cells too
        const dx = b.x - c.px, dy = b.y - c.py, d = Math.hypot(dx, dy) || 1, m = c.R * 1.3 + b.r + 8;
        if (d < m) { const e = (m - d) * Math.min(1, dt * 1.2); b.x += dx / d * e; b.y += dy / d * e; }
      }
      if (b.age > 90 && !b.held) bodies.splice(i, 1);
    }
    for (let i = respawn.length - 1; i >= 0; i--) if (T >= respawn[i].at) {
      const w = wanted(), have = targets.filter(t => t.type === respawn[i].type).length;
      if (have < w[respawn[i].type]) spawn(respawn[i].type, true);
      respawn.splice(i, 1);
    }
    for (const c of cells) for (let i = c.phago.length - 1; i >= 0; i--) {
      const p = c.phago[i]; p.age += dt;
      if (p.age > 16) c.phago.splice(i, 1);
    }
  }

  // ---------- drawing ----------
  function drawTargets(fade) {
    ctx.globalCompositeOperation = 'source-over';
    for (const t of targets) {
      let s = 1, al = t.a * fade;
      if (t.st === 'dying') { s = 1 - .22 * sstep(0, 4, t.age); al *= 1 - .35 * sstep(5, 9, t.age); }
      const S = t.sp.width / dpr * s;
      ctx.save(); ctx.globalAlpha = al; ctx.translate(t.x, t.y); ctx.rotate(t.rot);
      ctx.drawImage(t.sp, -S / 2, -S / 2, S, S);
      if (t.st === 'dying') {   // membrane blebs
        const c = t.type === 'cancer' ? CAN : VIR, k = sstep(1.5, 4, t.age) * (1 - sstep(8, 9, t.age));
        for (let i = 0; i < 8; i++) {
          const a = t.q[i % 8] + i * .9, br = t.r * (.1 + .07 * Math.sin(t.age * 1.7 + i * 2.1)) * k, d = t.r * s * .98;
          if (br < .5) continue;
          ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, br, 0, TAU);
          ctx.fillStyle = rgba(c, .1); ctx.fill(); ctx.strokeStyle = rgba(c, .32); ctx.lineWidth = 1; ctx.stroke();
        }
      }
      ctx.restore();
    }
    for (const b of bodies) {
      if (b.held && b === MC.tg && MC.ek >= 1) continue;
      const a = Math.min(1, b.age / 1.5) * (1 - sstep(70, 90, b.age)) * fade;
      const p = shape(b.x, b.y, ang => b.r * (1 + .08 * Math.sin(2 * ang + b.q[0]) + .05 * Math.sin(3 * ang + b.q[1])), 28);
      ctx.globalAlpha = a; ctx.fillStyle = rgba(b.col, .12); ctx.fill(p); ctx.strokeStyle = rgba(b.col, .42); ctx.lineWidth = 1; ctx.stroke(p);
    }
    ctx.globalAlpha = 1;
  }
  function underlay(path, col) { ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = rgba(col, .94); ctx.fill(path); ctx.globalCompositeOperation = 'lighter'; }

  function drawT(c) {
    const R = c.R * c.s, x = c.x, y = c.y, q = c.ph, t = T, h = c.h;
    const body = shape(x, y, a => {
      let r = R * (1 + wob(q, t, a, .45));
      const d = angd(a, c.hd), db = angd(a, c.hd + PI);
      r += R * c.pol * (.22 * gauss(d, .85) + .025 * Math.sin(9 * a + 2.2 * t) * gauss(d, .6));   // lamellipodium, ruffled front
      r += R * c.pol * .46 * gauss(db, .26);                                                      // uropod
      r -= R * c.pol * .1 * (gauss(angd(a, c.hd + PI / 2), .5) + gauss(angd(a, c.hd - PI / 2), .5));
      if (c.syn > .01) { const ds = angd(a, c.sa); if (Math.abs(ds) < 1.4) { const lim = R * (1 - .08 * c.syn) / Math.cos(ds); r += (Math.min(r, lim) - r) * c.syn; } }
      return r;
    });
    ctx.globalAlpha = c.f;
    underlay(body, [12, 9, 3]);
    glow(body, GLOW, R, .009 * (1 + .6 * h), .012 * (1 + .5 * h), 18);
    let g = ctx.createRadialGradient(x - R * .4, y - R * .45, R * .05, x, y, R * 1.15);   // glossy gold body, lit from top-left
    g.addColorStop(0, rgba(G1, .7)); g.addColorStop(.55, rgba(G2, .45)); g.addColorStop(1, rgba(G3, .6));
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    // large round nucleus, thin rim of cytoplasm; sits slightly toward the front when migrating
    const nx = x + Math.cos(c.hd) * R * .08 * c.pol, ny = y + Math.sin(c.hd) * R * .08 * c.pol, nr = R * .7;
    // the reporter is cytoplasmic, so the nucleus reads as a darker, softly edged disc
    ctx.globalCompositeOperation = 'source-over';
    g = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
    g.addColorStop(0, 'rgba(10,8,3,.5)'); g.addColorStop(.86, 'rgba(10,8,3,.44)'); g.addColorStop(1, 'rgba(10,8,3,0)');
    ctx.fillStyle = g; ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
    ctx.globalCompositeOperation = 'lighter';
    g = ctx.createRadialGradient(nx - nr * .25, ny - nr * .3, 0, nx, ny, nr);
    g.addColorStop(0, rgba(DAPI, .1 + .03 * h)); g.addColorStop(.8, rgba(DAPI, .06)); g.addColorStop(1, rgba(DAPI, 0));
    ctx.fillStyle = g; ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
    // cytotoxic granules: cluster near the MTOC, polarize to the synapse, then release
    const k = c.st === 'syn' ? T - c.t0 : 99, conv = c.st === 'syn' ? sstep(.6, 3.6, k) : 0;
    const sx0 = x + Math.cos(c.sa) * R * .8, sy0 = y + Math.sin(c.sa) * R * .8;
    const rest = c.hd + PI;
    for (let i = 0; i < 5; i++) {
      const a = rest + (i - 2) * .16 + .05 * Math.sin(t * .6 + i), dd = R * (.78 + .05 * Math.sin(i * 2.3 + t * .4)), rx = x + Math.cos(a) * dd, ry = y + Math.sin(a) * dd;
      const tx = sx0 + Math.cos(c.sa + PI / 2) * (i - 2) * R * .07, ty = sy0 + Math.sin(c.sa + PI / 2) * (i - 2) * R * .07;
      const gx = rx + (tx - rx) * conv, gy = ry + (ty - ry) * conv;
      const al = c.st === 'syn' ? 1 - sstep(4.3, 4.9, k) : c.gran;
      if (al > .02) { softDot(gx, gy, 3.2, GSHEEN, .5 * al); softDot(gx, gy, 1.2, [255, 250, 235], .9 * al); }
    }
    if (c.st === 'syn' && k > 4.1 && k < 6) {   // brief, soft release into the synaptic cleft
      const e = (k - 4.1) / 1.9, rr = R * (.25 + .5 * e);
      softDot(sx0 + Math.cos(c.sa) * R * .15, sy0 + Math.sin(c.sa) * R * .15, rr, GSHEEN, .32 * Math.sin(PI * Math.min(1, e * 1.4)));
    }
    // specular sheen
    ctx.save(); ctx.translate(x - R * .3, y - R * .42); ctx.rotate(-.55); ctx.scale(1, .5);
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * .55);
    g.addColorStop(0, rgba(GSHEEN, .2)); g.addColorStop(.5, rgba(GSHEEN, .07)); g.addColorStop(1, rgba(GSHEEN, 0));
    ctx.fillStyle = g; ctx.fillRect(-R * .6, -R * .6, R * 1.2, R * 1.2); ctx.restore();
    ctx.restore();
    rim(body, x, y, GLOW, Math.max(1, R * .016) * (1 + .4 * h), -2.4 + .2 * Math.sin(t * .1), .45, .95);
    // bright glossy edge highlight, top-left
    if (ctx.createConicGradient) {
      const s = ctx.createConicGradient(-2.75, x, y);
      s.addColorStop(0, rgba(GSHEEN, 0)); s.addColorStop(.08, rgba(GSHEEN, .55)); s.addColorStop(.17, rgba(GSHEEN, 0)); s.addColorStop(1, rgba(GSHEEN, 0));
      ctx.lineWidth = Math.max(1, R * .02); ctx.strokeStyle = s; ctx.stroke(body);
    }
    ctx.globalAlpha = 1;
  }
  function drawM(c) {
    const R = c.R * c.s, x = c.x, y = c.y, q = c.ph, t = T, h = c.h;
    const moving = clamp(Math.hypot(c.vx, c.vy) / (SP * .4), 0, 1);
    let lob = null;
    if (c.lobe > .01) {
      const k = c.ek, dl = .66 - .52 * sstep(.4, .9, k), reach = c.tg ? clamp((Math.hypot(c.tg.x - c.px, c.tg.y - c.py) + c.tg.r * .9 - c.R) / c.R, 0, .9) : 0;
      lob = { dl, amp: Math.min(.62, Math.max(reach, .15)) * c.lobe * sstep(0, .35, k) * (1 - sstep(.9, 1, k) * .6), cup: sstep(.45, .9, k) * c.lobe };
    }
    const body = shape(x, y, a => {
      let r = R * (1 + wob(q, t * .8, a, 1) + .018 * Math.sin(11 * a + q[4] + .9 * t) + .011 * Math.sin(17 * a - 1.3 * t + q[5]));   // ruffles
      for (const p of c.pods) {   // slow probing pseudopodia
        const amp = .2 * Math.max(0, Math.sin(.11 * t + p.ph)) ** 2;
        r += R * amp * gauss(angd(a, p.a + .3 * Math.sin(.05 * t + p.ph)), p.w * 2.2);
      }
      r += R * .14 * moving * gauss(angd(a, c.hd), .55);
      if (lob) {   // two arms wrap the particle, then close into a phagocytic cup
        r += R * lob.amp * (gauss(angd(a, c.pa - lob.dl), .3) + gauss(angd(a, c.pa + lob.dl), .3));
        r += R * lob.amp * .6 * lob.cup * gauss(angd(a, c.pa), .45);
      }
      return r;
    }, 150);
    ctx.globalAlpha = c.f;
    underlay(body, [7, 24, 16]);
    glow(body, GFP, R, .007 * (1 + .7 * h), .013 * (1 + .5 * h), 18);
    let g = ctx.createRadialGradient(x, y, 0, x, y, R * 1.1);
    g.addColorStop(0, rgba(GFP, .07)); g.addColorStop(.6, rgba(GFP, .085 + .02 * h)); g.addColorStop(1, rgba(GFP, .16));
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    // phagosomes: the cargo fades as it is digested
    for (const p of c.phago) {
      const e = p.age / 16, pr = p.r * (1 - .55 * e), px = x + p.rx * c.s, py = y + p.ry * c.s;
      ctx.beginPath(); ctx.arc(px, py, pr * c.s, 0, TAU);
      ctx.fillStyle = rgba(p.col, p.a0 * (1 - e) * .5); ctx.fill();
      ctx.strokeStyle = rgba(GFP, .35 * (1 - e * .7)); ctx.lineWidth = 1; ctx.stroke();
    }
    if (c.st === 'eng' && c.tg) {   // the particle being taken up stays visible inside the closing cup
      const p = c.tg; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = c.f * .85;
      if (p.body) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fillStyle = rgba(p.col, .14); ctx.fill(); ctx.strokeStyle = rgba(p.col, .45); ctx.lineWidth = 1; ctx.stroke(); }
      else { const S = p.sp.width / dpr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.drawImage(p.sp, -S / 2, -S / 2, S, S); ctx.restore(); }
      ctx.globalAlpha = c.f; ctx.globalCompositeOperation = 'lighter';
    }
    // off-centre, kidney-shaped nucleus
    const na = q[6] + .4 * Math.sin(.03 * t), nx = x + Math.cos(na) * R * .3, ny = y + Math.sin(na) * R * .3, nr = R * .36, notch = na + PI;
    const nuc = shape(nx, ny, a => {
      const d = angd(a, notch);
      return nr * (1 + .22 * Math.cos(2 * angd(a, notch + PI / 2))) * (1 - .34 * gauss(d, .55));
    }, 64);
    g = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 1.4);
    g.addColorStop(0, rgba(DAPI, .3 + .06 * h)); g.addColorStop(.7, rgba(DAPI, .2)); g.addColorStop(1, rgba(DAPI, .1));
    ctx.fillStyle = g; ctx.fill(nuc); ctx.strokeStyle = rgba(DAPI, .16); ctx.lineWidth = 1; ctx.stroke(nuc);
    ctx.restore();
    rim(body, x, y, GFP, Math.max(1, R * .009) * (1 + .4 * h), .06 * t + q[1], .5, .85);
    ctx.globalAlpha = 1;
  }
  function drawField() {
    for (const p of parts) {
      const drift = T * p.v, w = .02 * Math.sin(.3 * T + p.ph);
      const x = ((p.x + Math.cos(p.ang) * drift + w) % 1 + 1) % 1, y = ((p.y + Math.sin(p.ang) * drift + w * .7) % 1 + 1) % 1;
      const px = x * (W + 2 * p.r) - p.r - sx * 26 * p.d, py = y * (H + 2 * p.r) - p.r - sy * 26 * p.d;
      ctx.globalAlpha = p.a; ctx.drawImage(soft(p.c), px - p.r, py - p.r, p.r * 2, p.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function update() {
    cells.forEach(c => {
      c.x = c.px; c.y = c.py;
      let s = 1 + .05 * c.h, fade = 1;
      if (go) {
        const z = go.z;
        if (c === go.c) { const f = Math.hypot(W, H) * .62 / c.R; s *= Math.exp(Math.log(f) * z); c.x += (W / 2 - c.x) * z * .6; c.y += (H / 2 - c.y) * z * .6; }
        else fade = 1 - Math.min(1, z * 2.2);
      }
      c.s = s; c.f = fade;
    });
  }
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const fadeBg = go ? 1 - Math.min(1, go.z * 1.8) : 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fadeBg; drawField(); ctx.globalAlpha = 1;
    drawTargets(fadeBg);
    ctx.globalCompositeOperation = 'lighter';
    const order = go ? cells.filter(c => c !== go.c).concat(go.c) : cells;
    for (const c of order) (c.t ? drawT : drawM)(c);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = .025; ctx.fillStyle = grain; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // dither: hides banding
    const z0 = go && go.light ? .4 : .55;   // a bright target fades in a little earlier and longer
    if (go && go.bg && go.z > z0) {
      const k = Math.min(1, (go.z - z0) / (1 - z0));
      ctx.fillStyle = rgba(go.bg, k * k * (3 - 2 * k)); ctx.fillRect(0, 0, W, H);
    }
  }

  let lastDraw = 0;
  function frame(now) {
    raf = reduce || document.hidden ? 0 : requestAnimationFrame(frame);
    const gap = coarse || small() ? 1000 / 30 : 1000 / 60;   // phones and touch screens: 30 fps
    if (gap > 20 && now - lastDraw < gap - 4) return;
    const ms = now - lastDraw; lastDraw = now;
    if (!go && ms < 1000) adapt(Math.min(ms, 250), gap);   // long gaps (tab switches) are not slowness
    let dt = Math.min(.1, ms / 1000 || 0);
    sx += (mx - sx) * Math.min(1, dt * 2.5); sy += (my - sy) * Math.min(1, dt * 2.5);
    for (const c of cells) { c.hov = c.hovL || c.hovP; c.h += ((c.hov ? 1 : 0) - c.h) * Math.min(1, dt * 7); }
    if (go) go.z = ease(Math.min(1, (now - go.t0) / 720));
    else while (dt > 0) { const s = Math.min(dt, 1 / 30); T += s; heroPhysics(s, false); world(s); dt -= s; }
    update(); render();
  }
  function still() { for (const c of cells) { c.hov = c.hovL || c.hovP; c.h = c.hov ? 1 : 0; } update(); render(); }
  function start() {
    cancelAnimationFrame(raf); raf = 0;
    if (reduce) still(); else if (!document.hidden) { lastDraw = performance.now(); raf = requestAnimationFrame(frame); }
  }

  // ---------- links: the legend, and the cells themselves ----------
  const hex = h => h && /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
  const prefetch = c => { if (c.pf || !('pf' in c.el.dataset)) return; c.pf = true; fetch(c.el.href, { credentials: 'same-origin' }).catch(() => { c.pf = false; }); };
  function open(c) {   // zoom from the cell's current position, then navigate (the crossfade takes over)
    if (go) return;
    if (reduce) { location.href = c.el.href; return; }
    let bg = c.bg, light = false;
    if (c.bgLight) {   // match the theme the target will pick (its localStorage 'theme', else the system setting)
      let m = null; try { m = localStorage.getItem('theme'); } catch (_) {}
      light = m === 'light' || (m !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches);
      if (light) bg = c.bgLight;
    }
    go = { c, z: 0, t0: performance.now(), bg, light };
    document.body.classList.add('go');
    setTimeout(() => { location.href = c.el.href; }, 700);
  }
  const hit = (x, y) => {
    let best = null, bd = 1e9;
    for (const c of cells) { const d = Math.hypot(x - c.px, y - c.py) / c.R; if (d < 1.2 && d < bd) { bd = d; best = c; } }
    return best;
  };
  cells.forEach(c => {
    c.bg = hex(c.el.dataset.bg);
    c.bgLight = hex(c.el.dataset.bgLight);
    const on = v => () => { c.hovL = v; if (v) prefetch(c); if (reduce) still(); };
    c.el.addEventListener('pointerenter', on(true)); c.el.addEventListener('pointerleave', on(false));
    c.el.addEventListener('touchstart', () => prefetch(c), { passive: true });
    c.el.addEventListener('focus', () => { prefetch(c); if (c.el.matches(':focus-visible')) on(true)(); });
    c.el.addEventListener('blur', on(false));
    c.el.addEventListener('click', e => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce) return;
      e.preventDefault(); open(c);
    });
  });
  addEventListener('pointerdown', e => { const c = !e.target.closest('a') && hit(e.clientX, e.clientY); if (c) prefetch(c); }, { passive: true });
  addEventListener('click', e => { if (e.target.closest('a') || e.button) return; const c = hit(e.clientX, e.clientY); if (c) open(c); });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1;
    const c = e.target.closest('a') ? null : hit(e.clientX, e.clientY);   // cells slow under the pointer
    for (const k of cells) { if ((k === c) !== !!k.hovP) { k.hovP = k === c; if (k.hovP) prefetch(k); } }
    document.body.style.cursor = c ? 'pointer' : '';
    if (reduce) still();
  }, { passive: true });
  addEventListener('pageshow', e => { // back/forward cache: undo the zoom
    if (e.persisted) { go = null; document.body.classList.remove('go'); cells.forEach(c => c.hovL = c.hovP = false); start(); }
  });
  document.addEventListener('visibilitychange', start);   // no work while the tab is hidden
  new ResizeObserver(() => { layout(); if (reduce) still(); }).observe(cv);
  mq.addEventListener('change', () => { reduce = mq.matches; if (reduce) { placed = false; targets.length = bodies.length = 0; layout(); } start(); });
  layout(); start();
})();
