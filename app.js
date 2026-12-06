(() => {
  'use strict';
  document.querySelectorAll('.row').forEach(r => {
    if (r.dataset.tint) r.style.setProperty('--tint', r.dataset.tint);
    let warm = false;
    const prefetch = () => { if (warm) return; warm = true; fetch(r.href, { credentials: 'same-origin' }).catch(() => { warm = false; }); };
    ['pointerenter', 'focus', 'touchstart'].forEach(e => r.addEventListener(e, prefetch, { passive: true }));
  });
})();
