# MyHome

The root page at https://ggalletti1.github.io/: a short list of sites named MyHome, following the system light or dark setting. Not indexed by search engines.

## Add a site

Agent runbook (not for Giovanni). One new site on this list = one `sites.json` entry + one command, after the site itself is a published Pages repo. Do not edit MyTesla or ~/tesla. Do not touch `.well-known/`, `callback/`, or `.nojekyll`. No service worker. Keep noindex and the strict CSP (hashed inline styles only; no `'unsafe-inline'`).

A new site needs all of:

- Its own repo, published at `https://ggalletti1.github.io/<id>/` (GitHub Pages, `/docs` or root, with a `.nojekyll` if needed).
- `noindex` (and the rest of the robots meta this family uses).
- Branch protection on `main` if it will take ordinary pushes the way this repo does.
- A MyHome row (the steps below).
- Driver's priority FYI *before* any root `index.html` content change (list, copy, or row set). Webmaster sends it; a helper working for Webmaster tells Webmaster instead.

Steps:

1. Confirm the site is live at `/<id>/` and has a published app icon (apple-touch or 180px; never a maskable file). Record a stable path or URL in `sites.json` — no `?v=` token on that source.
2. Append one object to `sites.json` `sites` (order = row order). Required: `id` (lowercase slug, not `.well-known` or `callback`), `name`, `path` (`/<id>/`), `line` (one-line description), `icon` (local path of the sibling published icon, or its https URL). `og:description` and the manifest description are generated as "A and B." / "A, B and C."
3. One command (copies the row icon into `assets/<id>.png` at 96×96, refreshes house icons and the manifest, writes `index.html` with CSP hashes, runs checks):

       cd /workspace/ggalletti1.github.io && python3 build.py

4. Secret-scan the diff, commit, push `main`. After Pages catches up, `curl` `/`, `/mytesla/`, `/myreferrals/`, `/callback/`, and the `.pem` and confirm 200.

Styles live in `home.css` and are inlined at build. Changing CSS is a rebuild so the CSP hashes update. `build.py` pins icons, `og.png` and the manifest with `?v=<sha256[:10]>`. `app.js` stays a file (`script-src 'self'`) with no `?v=`; leave that as it is. CSP keeps `connect-src 'self'` for the hover prefetch. For the crossfade, the new site itself needs `<style>@view-transition{navigation:auto}</style>` right after its own CSP in `<head>`.

## Icons and the share card

`make_icons.py` (called by `build.py`) draws the MyHome logo (a blue house) and the 1200×630 preview from one geometry source, writes `favicon.ico`, `assets/icon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `icon-maskable-512.png`, `og.png` and `site.webmanifest`, and refreshes each 96×96 row icon from that site's `icon` in `sites.json`.

Keep `.well-known/`, `callback/` and `.nojekyll` (Tesla needs them). No service worker.
