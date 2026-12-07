# MyHome

The root page at https://ggalletti1.github.io/: a short list of sites named MyHome, following the system light or dark setting. Not indexed by search engines.

## Add a site

Add one `<a class="row">` line inside `<div class="sites">` in `index.html`, copying an existing one:

- `href`: the site's path, e.g. `/mynewsite/`
- A 96×96 PNG of the site's app icon in `assets/` (a 3× version of the 32px row icon). Copy it from the site's published icon, then point the row's `<img class="icon">` at it, with `width="32"`, `height="32"` and empty `alt` (the row's name is the accessible label)
- `.name` and `.line`: the site name and a few calm words

Changing the inline CSS means regenerating its `sha256` hash in the Content-Security-Policy; adding a row does not, so long as the new icon lives in this repo (`img-src 'self'`).

For the crossfade, the new site needs `<style>@view-transition{navigation:auto}</style>` right after its own CSP in `<head>`.

## Icons and the share card

`make_icons.py` draws the MyHome logo (a blue house) and the 1200×630 preview from one geometry source, writes `favicon.ico`, `assets/icon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `icon-maskable-512.png`, `og.png` and `site.webmanifest`, and refreshes the 96×96 row icons from the sibling sites' published files. Run it when the logo or those sources change, then update the `?v=` hashes in `index.html`.

Keep `.well-known/`, `callback/` and `.nojekyll` (Tesla needs them). No service worker.
