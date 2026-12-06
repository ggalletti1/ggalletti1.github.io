# ggalletti1.github.io

The root page: a short, untitled list of sites, following the system light or dark setting. Not indexed by search engines.

## Add a site

Add one `<a class="row">` line inside `<main class="sites">` in `index.html`, copying an existing one:

- `href`: the site's path, e.g. `/mynewsite/`
- `data-tint`: the monogram colour, e.g. `#7aa7ff`
- `.mono`: a single letter (hidden from assistive tech; the row's name is the accessible label)
- `.name` and `.line`: the site name and a few calm words

Changing the inline CSS means regenerating its `sha256` hash in the Content-Security-Policy; adding a row does not.

For the crossfade, the new site needs `<style>@view-transition{navigation:auto}</style>` right after its own CSP in `<head>`.

Keep `.well-known/`, `callback/` and `.nojekyll` (Tesla needs them). No service worker.
