(() => {
  'use strict';
  const tiles = [...document.querySelectorAll('.tile')];
  const field = document.querySelector('.field');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let going = false;

  // tints: each tile and one soft background blob per site
  tiles.forEach((t, i) => {
    if (t.dataset.tint) t.style.setProperty('--tint', t.dataset.tint);
    if (i < 4) { const b = document.createElement('i'); if (t.dataset.tint) b.style.setProperty('--tint', t.dataset.tint); field.append(b); }
  });
  if (tiles.length < 3) field.append(document.createElement('i'));   // a neutral blue for depth
  const pause = () => document.documentElement.classList.toggle('paused', document.hidden);
  document.addEventListener('visibilitychange', pause); pause();

  // the colour the target page will open with (light/dark sites follow their saved theme, then the system)
  function endColor(t) {
    if (!t.dataset.bgLight) return t.dataset.bg;
    let m = null; try { m = localStorage.getItem('theme'); } catch (_) {}
    const light = m === 'light' || (m !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches);
    return light ? t.dataset.bgLight : t.dataset.bg;
  }

  tiles.forEach(t => {
    let warm = false;
    const prefetch = () => { if (warm) return; warm = true; fetch(t.href, { credentials: 'same-origin' }).catch(() => { warm = false; }); };
    ['pointerenter', 'focus', 'touchstart'].forEach(e => t.addEventListener(e, prefetch, { passive: true }));
    t.addEventListener('click', e => {
      if (going || still.matches || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); going = true;
      const r = t.getBoundingClientRect(), g = document.createElement('div'), end = endColor(t);
      g.className = 'grow'; document.body.append(g); document.body.classList.add('go');
      const tint = getComputedStyle(t).getPropertyValue('--tint').trim();
      const a = g.animate([
        { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: '28px', backgroundColor: tint, opacity: .35 },
        { left: '0px', top: '0px', width: innerWidth + 'px', height: innerHeight + 'px', borderRadius: '0px', backgroundColor: end, opacity: 1 }
      ], { duration: 620, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
      a.onfinish = () => { location.href = t.href; };
    });
  });
  addEventListener('pageshow', e => {   // back/forward cache: undo the grow
    if (!e.persisted) return;
    going = false; document.body.classList.remove('go'); document.querySelectorAll('.grow').forEach(g => g.remove());
  });
})();
