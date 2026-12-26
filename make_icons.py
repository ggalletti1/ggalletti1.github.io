#!/usr/bin/env python3
"""Render the MyHome app icons and the share card from ONE geometry source, house() below:
the Stacked Roofs glyph, three glossy house silhouettes (Ultra Red at the back, Quicksilver in the middle,
Cybercab gold in front) with specular top edges and soft drop shadows, on a near-black background,
plus the 32px-CSS row icons copied from the sibling sites' published app icons.

Outputs (this repo):
  favicon.ico (16/32/48) and assets/icon-32.png, icon-192.png, icon-512.png: rounded near-black square, transparent corners;
  assets/apple-touch-icon.png (180) and icon-maskable-512.png: full-bleed near-black (iOS/Android round it; maskable glyph in the safe zone);
  assets/og.png (1200x630): same layout as the sibling share cards (graphic centred on top, 'MyHome' below on #050506);
  assets/<id>.png: 96x96 (3x) row icons, copied from each site's `icon` in sites.json (local path or http(s) URL, no ?v=, never a maskable file).

Also writes site.webmanifest with content-hash ?v= on each icon src.

Pillow + numpy, 4x supersampling, atomic writes. Usage: make_icons.py [REPO]
"""
import hashlib, json, math, os, sys
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = sys.argv[1] if len(sys.argv) > 1 else HERE
FONT = '/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf'
SS = 4
ICON_R = 0.2237
MASKABLE_SCALE = 0.78
# Palette, exactly as in the sibling make_icons.py files (top -> bottom)
GOLD = ((243, 223, 162), (184, 145, 63))      # Cybercab gold
SILVER = ((220, 223, 227), (158, 162, 168))   # Quicksilver
RED = ((255, 59, 74), (200, 16, 46))          # Ultra Red
BG_TOP, BG_BOT = np.array([28, 28, 30], float), np.array([5, 5, 6], float)
def sites():
    with open(os.path.join(HERE, 'sites.json'), encoding='utf-8') as f: return json.load(f)['sites']


def rrect_mask(N, box, r, blur=0):
    m = Image.new('L', (N, N), 0)
    ImageDraw.Draw(m).rounded_rectangle(box, radius=r, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


# ---------- Stacked Roofs geometry (coordinates in fractions of the tile) ----------
class Canvas:
    def __init__(self, n, scale=1.0):
        self.n = n; self.N = N = n * SS; self.s = scale
        self.out = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    def X(self, f): return self.N / 2 + (f - 0.5) * self.s * self.N
    def Y(self, f): return self.N / 2 + (f - 0.5) * self.s * self.N
    def L(self, f): return f * self.s * self.N
    def P(self, pts): return [(self.X(x), self.Y(y)) for x, y in pts]


def _norm(v):
    l = math.hypot(*v); return (v[0] / l, v[1] / l)


def rounded_polygon(pts, radii, arc_steps=24):
    """Polygon with per-vertex corner radii; returns a point list with tangent circular arcs."""
    n = len(pts); out = []
    for i in range(n):
        p = pts[i]; a = pts[i - 1]; b = pts[(i + 1) % n]
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        if r <= 0: out.append(p); continue
        u = _norm((a[0] - p[0], a[1] - p[1])); v = _norm((b[0] - p[0], b[1] - p[1]))
        cosang = max(-1, min(1, u[0] * v[0] + u[1] * v[1])); ang = math.acos(cosang)
        if ang < 1e-3 or abs(ang - math.pi) < 1e-3: out.append(p); continue
        t = r / math.tan(ang / 2)
        t = min(t, 0.5 * math.hypot(a[0] - p[0], a[1] - p[1]), 0.5 * math.hypot(b[0] - p[0], b[1] - p[1]))
        rr = t * math.tan(ang / 2)
        p1 = (p[0] + u[0] * t, p[1] + u[1] * t); p2 = (p[0] + v[0] * t, p[1] + v[1] * t)
        bis = _norm((u[0] + v[0], u[1] + v[1])); d = rr / math.sin(ang / 2)
        c = (p[0] + bis[0] * d, p[1] + bis[1] * d)
        a1 = math.atan2(p1[1] - c[1], p1[0] - c[0]); a2 = math.atan2(p2[1] - c[1], p2[0] - c[0])
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        for k in range(arc_steps + 1):
            th = a1 + da * k / arc_steps
            out.append((c[0] + rr * math.cos(th), c[1] + rr * math.sin(th)))
    return out


def poly_mask(cv, pts, radii):
    m = Image.new('L', (cv.N, cv.N), 0)
    ImageDraw.Draw(m).polygon(cv.P(rounded_polygon(pts, radii)), fill=255)
    return m


def intersect(a, b):
    return Image.fromarray(np.uint8(np.array(a, float) * np.array(b, float) / 255))


def shift(mask, dx, dy):
    return mask.transform(mask.size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy), resample=Image.BILINEAR)


def material(cv, mask, cols, box, glossy=True, rim=0.0, shade_bottom=0.0):
    """Glossy fill: vertical gradient cols[0] -> cols[1] over box (fractions), top sheen (0.22),
    optional specular top rim and optional bottom shading."""
    N = cv.N; x0, y0, x1, y1 = cv.X(box[0]), cv.Y(box[1]), cv.X(box[2]), cv.Y(box[3])
    yy = np.mgrid[0:N, 0:N][0].astype(float)
    t = np.clip((yy - y0) / max(1, y1 - y0), 0, 1)[..., None]
    a, b = (np.array(c, float) for c in cols)
    rgb = a * (1 - t) + b * t
    if glossy:
        sheen = np.clip(1 - (yy - y0) / ((y1 - y0) * 0.55), 0, 1)[..., None] * 0.22
        rgb = rgb * (1 - sheen) + 255 * sheen
    if shade_bottom:
        sb = np.clip((yy - (y0 + (y1 - y0) * 0.6)) / ((y1 - y0) * 0.4), 0, 1)[..., None] * shade_bottom
        rgb = rgb * (1 - sb)
    if rim:
        w = max(1.0, cv.L(0.006))
        inner = shift(mask, 0, w)
        edge = np.clip(np.array(mask, float) - np.array(inner, float), 0, 255) / 255
        edge = np.array(Image.fromarray(np.uint8(edge * 255)).filter(ImageFilter.GaussianBlur(w * 0.35)), float) / 255
        k = (edge * rim)[..., None]
        rgb = rgb * (1 - k) + 255 * k
    img = Image.fromarray(np.uint8(np.clip(rgb, 0, 255))).convert('RGBA'); img.putalpha(mask)
    return img


def shadow(cv, mask, dy, blur, alpha, dx=0.0, color=(0, 0, 0), clip=None):
    sh = shift(mask, cv.L(dx), cv.L(dy)).filter(ImageFilter.GaussianBlur(cv.L(blur)))
    if clip is not None: sh = intersect(sh, clip)
    a = sh.point(lambda v: int(v * alpha))
    return Image.merge('RGBA', [Image.new('L', (cv.N, cv.N), c) for c in color] + [a])


def put(cv, layer): cv.out = Image.alpha_composite(cv.out, layer)


def house_silhouette(cv, peak_y, eave_y, eave_x, bot, inset, r_peak, r_eave, r_bot, r_in=0.010, lip=0.026):
    """One house outline: peak, two rounded eaves, short eave undersides, walls, rounded base corners."""
    pts = [(0.5, peak_y), (1 - eave_x, eave_y), (1 - inset, eave_y + lip), (1 - inset, bot),
           (inset, bot), (inset, eave_y + lip), (eave_x, eave_y)]
    radii = [r_peak, r_eave, r_in, r_bot, r_bot, r_in, r_eave]
    return poly_mask(cv, pts, radii)


def house(n, scale=1.0):
    """n x n transparent RGBA with the Stacked Roofs glyph centred: Ultra Red back house,
    Quicksilver middle house, Cybercab gold front house."""
    cv = Canvas(n, scale)
    layers = [  # back -> front
        (RED, dict(peak_y=0.165, eave_y=0.405, eave_x=0.125, bot=0.700, inset=0.215)),
        (SILVER, dict(peak_y=0.245, eave_y=0.485, eave_x=0.150, bot=0.765, inset=0.235)),
        (GOLD, dict(peak_y=0.325, eave_y=0.565, eave_x=0.175, bot=0.830, inset=0.255)),
    ]
    for i, (cols, g) in enumerate(layers):
        m = house_silhouette(cv, r_peak=0.036, r_eave=0.026, r_bot=0.045, **g)
        put(cv, shadow(cv, m, 0.016 if i == 0 else -0.004, 0.028 if i == 0 else 0.022, 0.55 if i == 0 else 0.50))
        box = (g['eave_x'], g['peak_y'], 1 - g['eave_x'], g['bot'])
        put(cv, material(cv, m, cols, box, rim=0.32, shade_bottom=0.05))
    return cv.out.resize((n, n), Image.LANCZOS)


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
        'description': 'Homepage',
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
