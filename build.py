#!/usr/bin/env python3
"""Build the MyHome root page from sites.json.

Reads sites.json and home.css, copies each site's published app icon into
assets/<id>.png, renders the Stacked Roofs favicon / apple-touch / og / manifest,
writes index.html (rows sorted A-Z by name, CSP hashes, ?v= pins on icons and
the manifest), and runs the checks, including the push worker test (node test_sw.cjs).
sw.js (push-only MyTesla alerts), app.js and data/push-config.json are hand-kept files.

Usage: python3 build.py
       python3 build.py /workspace/ggalletti1.github.io
Does not commit or push. Does not touch .well-known/, callback/, or .nojekyll.
"""
from __future__ import annotations
import sys; sys.dont_write_bytecode = True
import hashlib, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = sys.argv[1] if len(sys.argv) > 1 else HERE

VIEW_TRANSITION = '@view-transition{navigation:auto}'
RESERVED = {'.well-known', 'callback', '.nojekyll', 'data', 'assets'}
DESC = 'Homepage'  # link-preview, meta and manifest description


def load_css():
    css = open(os.path.join(HERE, 'home.css'), encoding='utf-8').read()
    if not css.endswith('\n'):
        css += '\n'
    if css.startswith('\n'):
        css = css[1:]
    return css


def style_text(css):
    # Text content of the second <style> block, including the newlines around it.
    return '\n' + css


def load_sites():
    with open(os.path.join(HERE, 'sites.json'), encoding='utf-8') as f:
        data = json.load(f)
    sites = data['sites']
    if not sites:
        raise SystemExit('sites.json: empty sites list')
    ids, paths = set(), set()
    for s in sites:
        for k in ('id', 'name', 'path', 'line', 'icon'):
            if not s.get(k):
                raise SystemExit(f'sites.json: a site is missing {k}')
        if s['id'] in ids:
            raise SystemExit(f'sites.json: duplicate id {s["id"]}')
        if s['path'] in paths:
            raise SystemExit(f'sites.json: duplicate path {s["path"]}')
        if s['id'] in RESERVED or s['path'].strip('/') in RESERVED:
            raise SystemExit(f'sites.json: {s["id"]} collides with a reserved root path')
        if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', s['id']):
            raise SystemExit(f'sites.json: id must be a lowercase slug: {s["id"]}')
        if not s['path'].startswith('/') or not s['path'].endswith('/'):
            raise SystemExit(f'sites.json: path must be /name/: {s["path"]}')
        ids.add(s['id'])
        paths.add(s['path'])
    return sorted(sites, key=lambda s: s['name'].casefold())


def sha_css(s):
    import base64
    return 'sha256-' + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()


def ver(rel):
    return hashlib.sha256(open(os.path.join(REPO, rel), 'rb').read()).hexdigest()[:10]


def esc(s):
    return (s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;'))


def row_html(s):
    v = ver(f'assets/{s["id"]}.png')
    return (
        f'<a class="row" href="{esc(s["path"])}">'
        f'<img class="icon" src="assets/{esc(s["id"])}.png?v={v}" width="32" height="32" alt="">'
        f'<span><span class="name">{esc(s["name"])}</span>'
        f'<span class="line">{esc(s["line"])}</span></span>'
        f'<span class="chev" aria-hidden="true"></span></a>'
    )


def write_index(sites):
    css = load_css()
    desc = DESC
    csp = (
        "default-src 'none'; script-src 'self'; "
        f"style-src '{sha_css(VIEW_TRANSITION)}' '{sha_css(style_text(css))}'; "
        "img-src 'self'; manifest-src 'self'; connect-src 'self'; worker-src 'self'; "
        "base-uri 'none'; form-action 'none'"
    )
    rows = '\n'.join(row_html(s) for s in sites)
    html = (
        '<!doctype html>\n'
        '<html lang="en">\n'
        '<head>\n'
        '<meta charset="utf-8">\n'
        f'<meta http-equiv="Content-Security-Policy" content="{csp}">\n'
        f'<style>{VIEW_TRANSITION}</style>\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<meta name="robots" content="noindex, nofollow">\n'
        '<meta name="referrer" content="strict-origin-when-cross-origin">\n'
        '<meta name="color-scheme" content="light dark">\n'
        '<meta name="theme-color" content="#f5f5f7" media="(prefers-color-scheme: light)">\n'
        '<meta name="theme-color" content="#050506" media="(prefers-color-scheme: dark)">\n'
        f'<meta name="description" content="{esc(desc)}">\n'
        '<title>MyHome</title>\n'
        '<meta name="application-name" content="MyHome">\n'
        '<meta name="apple-mobile-web-app-title" content="MyHome">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<meta name="mobile-web-app-capable" content="yes">\n'
        f'<link rel="icon" href="favicon.ico?v={ver("favicon.ico")}" sizes="16x16 32x32 48x48">\n'
        f'<link rel="icon" href="assets/icon-32.png?v={ver("assets/icon-32.png")}" type="image/png" sizes="32x32">\n'
        f'<link rel="apple-touch-icon" href="assets/apple-touch-icon.png?v={ver("assets/apple-touch-icon.png")}" sizes="180x180">\n'
        f'<link rel="manifest" href="site.webmanifest?v={ver("site.webmanifest")}">\n'
        '<meta property="og:type" content="website">\n'
        '<meta property="og:site_name" content="MyHome">\n'
        '<meta property="og:title" content="MyHome">\n'
        f'<meta property="og:description" content="{esc(desc)}">\n'
        '<meta property="og:url" content="https://ggalletti1.github.io/">\n'
        f'<meta property="og:image" content="https://ggalletti1.github.io/assets/og.png?v={ver("assets/og.png")}">\n'
        '<meta property="og:image:width" content="1200">\n'
        '<meta property="og:image:height" content="630">\n'
        '<meta property="og:image:alt" content="MyHome: three stacked houses in Ultra Red, Quicksilver, and Cybercab gold on a dark background">\n'
        '<meta name="twitter:card" content="summary_large_image">\n'
        '<meta name="twitter:title" content="MyHome">\n'
        f'<meta name="twitter:description" content="{esc(desc)}">\n'
        f'<meta name="twitter:image" content="https://ggalletti1.github.io/assets/og.png?v={ver("assets/og.png")}">\n'
        f'<style>{style_text(css)}</style>\n'
        '</head>\n'
        '<body>\n'
        '<main class="wrap">\n'
        '<h1>MyHome</h1>\n'
        '<div class="sites">\n'
        f'{rows}\n'
        '</div>\n'
        '<section class="push" id="push" hidden>\n'
        '<div class="sites"><button class="act" id="push-on" type="button" hidden>Turn On MyTesla Notifications</button>'
        '<button class="act" id="push-copy" type="button" hidden>Copy Pairing Code</button></div>\n'
        '<p class="note" id="push-msg" role="status" aria-live="polite" hidden></p>\n'
        '<textarea class="code" id="push-code" rows="4" readonly hidden aria-label="Pairing code" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>\n'
        '</section>\n'
        '</main>\n'
        '<script src="app.js"></script>\n'
        '</body>\n'
        '</html>\n'
    )
    path = os.path.join(REPO, 'index.html')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)
    return path


def check(sites):
    from PIL import Image
    html = open(os.path.join(REPO, 'index.html'), encoding='utf-8').read()
    man = json.load(open(os.path.join(REPO, 'site.webmanifest'), encoding='utf-8'))
    css = load_css()
    desc = DESC
    fails = []

    def ok(cond, msg):
        if not cond:
            fails.append(msg)

    ok('noindex' in html, 'index.html must stay noindex')
    ok(f'content="{desc}"' in html, f'og/meta description must be {desc!r}')
    ok(man.get('description') == desc, f'manifest description must be {desc!r}')
    ok("script-src 'self'" in html and 'src="app.js"' in html, 'app.js must stay a file with no ?v=')
    ok('app.js?' not in html, 'app.js must not be pinned with ?v=')
    sw = open(os.path.join(REPO, 'sw.js'), encoding='utf-8').read()
    js = open(os.path.join(REPO, 'app.js'), encoding='utf-8').read()
    ok('serviceWorker' not in html, 'no inline service-worker code in index.html')
    ok("register('/sw.js', { scope: '/', updateViaCache: 'none' })" in js, 'app.js must register /sw.js at scope /')
    ok(not re.search(r"addEventListener\(\s*['\"]fetch|caches\.|importScripts|unregister", sw), 'sw.js must stay push-only (no fetch, cache, imports or unregister)')
    ok("const APP = '/mytesla/'" in sw, "sw.js must open /mytesla/")
    key = json.load(open(os.path.join(REPO, 'data/push-config.json')))['applicationServerKey']
    ok(len(key) == 65 and key[0] == 4 and all(0 <= b < 256 for b in key), 'data/push-config.json must hold the 65-byte VAPID public point')
    ok("worker-src 'self'" in html, "CSP must allow worker-src 'self'")
    ok(all(f'id="{i}"' in html for i in ('push', 'push-on', 'push-copy', 'push-msg', 'push-code')), 'pairing markup missing')
    ok(sha_css(VIEW_TRANSITION) in html and sha_css(style_text(css)) in html, 'CSP must pin both style hashes')
    ok("'unsafe-inline'" not in html, "CSP must not allow unsafe-inline")
    ok("connect-src 'self'" in html, "CSP must keep connect-src 'self' (prefetch)")
    for s in sites:
        v = ver(f'assets/{s["id"]}.png')
        ok(f'href="{s["path"]}"' in html, f'{s["id"]}: row href missing')
        ok(f'<span class="name">{s["name"]}</span>' in html, f'{s["id"]}: name missing')
        ok(f'<span class="line">{s["line"]}</span>' in html, f'{s["id"]}: line missing')
        ok(f'src="assets/{s["id"]}.png?v={v}"' in html, f'{s["id"]}: row icon must be pinned with ?v={v}')
        icon = os.path.join(REPO, 'assets', f'{s["id"]}.png')
        ok(os.path.isfile(icon), f'{s["id"]}: assets/{s["id"]}.png missing')
        if os.path.isfile(icon):
            im = Image.open(icon)
            ok(im.size == (96, 96), f'{s["id"]}: row icon is {im.size}, want 96x96')
        ok('maskable' not in s['icon'].lower(), f'{s["id"]}: icon source must not be maskable')
        ok('?' not in s['icon'], f'{s["id"]}: icon source in sites.json must not carry a ?v= token')
    ok(os.path.isfile(os.path.join(REPO, '.nojekyll')), '.nojekyll missing')
    ok(os.path.isdir(os.path.join(REPO, 'callback')), 'callback/ missing')
    ok(os.path.isdir(os.path.join(REPO, '.well-known')), '.well-known/ missing')
    hrefs = re.findall(r'<a class="row" href="([^"]+)"', html)
    ok(hrefs == [s['path'] for s in sites], f'row order {hrefs} is not A-Z by name')
    t = subprocess.run(['node', os.path.join(HERE, 'test_sw.cjs'), REPO], capture_output=True, text=True)
    ok(t.returncode == 0, 'test_sw.cjs failed: ' + (t.stderr or t.stdout).strip()[-400:])
    if fails:
        raise SystemExit('build checks failed:\n  ' + '\n  '.join(fails))
    print(json.dumps({
        'built': 'index.html',
        'sites': [s['id'] for s in sites],
        'description': desc,
        'csp': [sha_css(VIEW_TRANSITION), sha_css(style_text(css))],
        'sw_test': 'passed',
        'hashes': {rel: ver(rel) for rel in (
            'index.html', 'app.js', 'sw.js', 'site.webmanifest', 'favicon.ico',
            'assets/og.png', 'assets/apple-touch-icon.png',
            *[f'assets/{s["id"]}.png' for s in sites])},
    }, indent=2))


def main():
    import make_icons
    sites = load_sites()
    make_icons.HERE = HERE
    make_icons.REPO = REPO
    make_icons.main()
    write_index(sites)
    check(sites)


if __name__ == '__main__':
    main()
