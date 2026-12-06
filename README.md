# ggalletti1.github.io

The root page: one frosted-glass tile per site, on a dark, slowly shifting colour field. Not indexed by search engines.

## Add a site

Add one `<a class="tile">` line inside `<main class="sites">` in `index.html`, copying an existing one:

- `href`: the site's path, e.g. `/mynewsite/`
- `data-tint`: the tile's colour, e.g. `#7aa7ff`
- `data-bg`: the site's page background (the tap grows into this colour); add `data-bg-light` if the site also has a light theme chosen by its `localStorage` key `theme`
- `.name` and `.line`: the site name and a few calm words

The grid reflows by itself (one column on phones, two or more on wider screens), and each of the first four tiles gets a soft blob of its `data-tint` behind it. `grain.png` is a faint noise layer that keeps those blobs from banding. Changing the inline CSS means regenerating its `sha256` hash in the Content-Security-Policy; adding a tile does not.

For the crossfade, the new site needs `<style>@view-transition{navigation:auto}</style>` right after its own CSP in `<head>`.

Keep `.well-known/`, `callback/` and `.nojekyll` (Tesla needs them). No service worker.
