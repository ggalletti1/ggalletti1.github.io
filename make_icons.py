#!/usr/bin/env python3
"""Render the MyHome app icons and the share card from ONE geometry source, house() below:
a simple, glossy house glyph in blue (distinct from MyTesla gold and MyReferrals green) on a near-black
background, plus the 32px-CSS row icons copied from the sibling sites' published app icons.

Outputs (this repo):
  favicon.ico (16/32/48) and assets/icon-32.png, icon-192.png, icon-512.png: rounded near-black square, transparent corners;
  assets/apple-touch-icon.png (180) and icon-maskable-512.png: full-bleed near-black (iOS/Android round it; maskable house in the safe zone);
  assets/og.png (1200x630): same layout as the sibling share cards (graphic centred on top, 'MyHome' below on #050506);
  assets/<id>.png: 96x96 (3x) row icons, copied from each site's `icon` in sites.json (local path or http(s) URL, no ?v=, never a maskable file).

Also writes site.webmanifest with content-hash ?v= on each icon src.

Pillow + numpy, 4x supersampling, atomic writes. Usage: make_icons.py [REPO]
"""
import hashlib, json, os, sys
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = sys.argv[1] if len(sys.argv) > 1 else HERE
FONT = '/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf'
SS = 4
ICON_R = 0.2237
MASKABLE_SCALE = 0.78
# House geometry, in fractions of the square (one source for every output):
# body left/right/top/bottom, roof peak y, eave inset, eave y, door left/right/top, body and door radii
BODY = (0.235, 0.765, 0.455, 0.805)
ROOF_PEAK_Y = 0.195
EAVE_INSET, EAVE_Y = 0.145, 0.495
DOOR = (0.435, 0.565, 0.575)
BODY_R, DOOR_R = 0.055, 0.035
# Blue, distinct from sibling gold and green
C_LIGHT, C_DARK = '#8FB8FF', '#1E5AD4'
BG_TOP, BG_BOT = np.array([28, 28, 30], float), np.array([5, 5, 6], float)
def sites():
    with open(os.path.join(HERE, 'sites.json'), encoding='utf-8') as f: return json.load(f)['sites']

def and_list(names):
    if not names: return 'MyHome.'
    if len(names) == 1: return names[0] + '.'
    if len(names) == 2: return f'{names[0]} and {names[1]}.'
    return f"{', '.join(names[:-1])} and {names[-1]}."


def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def rrect_mask(N, box, r, blur=0):
    m = Image.new('L', (N, N), 0)
    ImageDraw.Draw(m).rounded_rectangle(box, radius=r, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def house_mask(N, scale=1.0):
    """THE geometry source: n-scaled house stencil, centred."""
    m = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(m)
    cx = cy = N / 2.0
    def X(f): return cx + (f - 0.5) * scale * N
    def Y(f): return cy + (f - 0.5) * scale * N
    br, dr = BODY_R * N * scale, DOOR_R * N * scale
    # body
    d.rounded_rectangle([X(BODY[0]), Y(BODY[2]), X(BODY[1]), Y(BODY[3])], radius=br, fill=255)
    # roof (triangle + disc at the peak so the point is gently rounded)
    d.polygon([(X(0.5), Y(ROOF_PEAK_Y)), (X(EAVE_INSET), Y(EAVE_Y)), (X(1 - EAVE_INSET), Y(EAVE_Y))], fill=255)
    # door is a cut-out, like the SF Symbol house.fill
    door = Image.new('L', (N, N), 0)
    ImageDraw.Draw(door).rounded_rectangle(
        [X(DOOR[0]), Y(DOOR[2]), X(DOOR[1]), Y(BODY[3]) + 1], radius=dr, fill=255)
    m = Image.fromarray(np.uint8(np.clip(np.array(m, float) - np.array(door, float), 0, 255)))
    return m.filter(ImageFilter.GaussianBlur(max(1, SS * 0.55)))


def house(n, scale=1.0):
    """n x n transparent RGBA with the glossy blue house centred."""
    N = n * SS
    mask = house_mask(N, scale)
    yy, xx = np.mgrid[0:N, 0:N].astype(float)
    t = np.clip((xx + yy) / (2 * N), 0, 1)[..., None]
    rgb = hexrgb(C_LIGHT) * (1 - t) + hexrgb(C_DARK) * t
    sheen = np.clip(1 - yy / (N * 0.55), 0, 1)[..., None] * 0.20
    rgb = rgb * (1 - sheen) + 255 * sheen
    img = Image.fromarray(np.uint8(np.clip(rgb, 0, 255))).convert('RGBA')
    img.putalpha(mask)
    return img.resize((n, n), Image.LANCZOS)


def background(n, rounded):
    N = n * SS
    yy = np.linspace(0, 1, N)[:, None, None]
    rgb = BG_TOP * (1 - yy) + BG_BOT * yy
    img = Image.fromarray(np.uint8(np.repeat(rgb, N, axis=1))).convert('RGBA')
    if rounded:
        img.putalpha(rrect_mask(N, [0, 0, N - 1, N - 1], ICON_R * N))
    return img.resize((n, n), Image.LANCZOS)


def icon(n, rounded=True, scale=1.0):
    return Image.alpha_composite(background(n, rounded), house(n, scale))


def save(img, rel, **kw):
    path = os.path.join(REPO, rel)
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    tmp = path + '.tmp'
    img.save(tmp, format=kw.pop('format', 'PNG'), **kw)
    os.replace(tmp, path)


def ver(rel):
    data = open(os.path.join(REPO, rel), 'rb').read()
    return hashlib.sha256(data).hexdigest()[:10]


def font(size, weight):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([32, weight])
    except Exception:
        pass
    return f


def og():
    W, H, BG = 1200, 630, (5, 5, 6)
    img = Image.new('RGBA', (W, H), BG + (255,))
    S = 320
    img.alpha_composite(house(S), ((W - S) // 2, 45))
    d = ImageDraw.Draw(img)
    a, b = font(76, 200), font(76, 600)
    wa, wb = d.textlength('My', font=a), d.textlength('Home', font=b)
    x = (W - wa - wb) / 2
    y = 345
    d.text((x, y), 'My', font=a, fill=(244, 245, 247))
    d.text((x + wa, y), 'Home', font=b, fill=(255, 255, 255))
    save(img.convert('RGB'), 'assets/og.png', optimize=True)


def copy_row_icon(site, size=96):
    """Copy or fetch a site's published app icon into assets/<id>.png at `size` (3x of the 32px row).
    `site["icon"]` is a local path or http(s) URL. Query strings are stripped. Maskable files are refused."""
    import urllib.request
    src = site['icon'].split('?', 1)[0]
    if 'maskable' in src.lower(): raise SystemExit(f"{site['id']}: never use a maskable icon for a MyHome row")
    dest = f"assets/{site['id']}.png"
    if src.startswith('https://') or src.startswith('http://'):
        req = urllib.request.Request(src, headers={'User-Agent': 'MyHome-build/1'})
        with urllib.request.urlopen(req, timeout=20) as r: data = r.read()
        tmp = os.path.join(REPO, dest + '.dl')
        os.makedirs(os.path.dirname(os.path.join(REPO, dest)), exist_ok=True)
        open(tmp, 'wb').write(data)
        try: row_icon(tmp, dest, size)
        finally:
            if os.path.exists(tmp): os.remove(tmp)
    else:
        if not os.path.isfile(src): raise SystemExit(f"{site['id']}: icon not found: {src}")
        row_icon(src, dest, size)

def row_icon(src, dest, size=96):
    im = Image.open(src).convert('RGB').resize((size, size), Image.LANCZOS)
    save(im, dest, optimize=True)


def manifest():
    icons = [
        {'src': f'assets/icon-192.png?v={ver("assets/icon-192.png")}', 'sizes': '192x192', 'type': 'image/png'},
        {'src': f'assets/icon-512.png?v={ver("assets/icon-512.png")}', 'sizes': '512x512', 'type': 'image/png'},
        {'src': f'assets/icon-maskable-512.png?v={ver("assets/icon-maskable-512.png")}',
         'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ]
    data = {
        'id': '/', 'name': 'MyHome', 'short_name': 'MyHome',
        'description': and_list([s['name'] for s in sites()]),
        'start_url': '/', 'scope': '/', 'display': 'standalone',
        'background_color': '#050506', 'theme_color': '#050506',
        'icons': icons,
    }
    path = os.path.join(REPO, 'site.webmanifest')
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2)
        f.write('\n')
    os.replace(tmp, path)


def main():
    os.makedirs(os.path.join(REPO, 'assets'), exist_ok=True)
    save(icon(256), 'favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)])
    save(icon(32), 'assets/icon-32.png', optimize=True)
    save(icon(192), 'assets/icon-192.png', optimize=True)
    save(icon(512), 'assets/icon-512.png', optimize=True)
    save(icon(180, rounded=False).convert('RGB'), 'assets/apple-touch-icon.png', optimize=True)
    save(icon(512, rounded=False, scale=MASKABLE_SCALE).convert('RGB'), 'assets/icon-maskable-512.png', optimize=True)
    og()
    for site in sites():
        copy_row_icon(site)
    manifest()
    hashes = {rel: ver(rel) for rel in (
        'favicon.ico', 'assets/icon-32.png', 'assets/icon-192.png', 'assets/icon-512.png',
        'assets/apple-touch-icon.png', 'assets/icon-maskable-512.png', 'assets/og.png',
        'site.webmanifest', *[f"assets/{s['id']}.png" for s in sites()])}
    print(json.dumps({'icons': 'rendered', 'hashes': hashes}, indent=2))


if __name__ == '__main__':
    main()
