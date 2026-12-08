#!/usr/bin/env python3
"""
Draws the repeating background tiles in src/assets/backgrounds/.

Every tile is seamless: a motif that crosses an edge is drawn again on the opposite side. Three kinds:

* pattern-*.png  white shapes on transparency. The app uses them as a mask and paints them in the pattern
                 colour, so one file works on any background colour, light or dark.
* color-*.png    coloured shapes on transparency, drawn as they are over the theme's background colour.
* tile-*.png     opaque tiles with their own background colour.

Run from the frontend folder:  python3 scripts/generate-backgrounds.py   (needs Pillow)
Your own PNGs can go in the same folder; add them to src/app/core/models/theme/backgrounds.ts.
"""
import math
import os
import random

from PIL import Image, ImageDraw

SS = 4  # supersampling: draw four times larger, then shrink for smooth edges
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'backgrounds')
WHITE = (255, 255, 255, 255)
HOLE = (0, 0, 0, 0)


def canvas(w, h, bg=(0, 0, 0, 0)):
    return Image.new('RGBA', (w * SS, h * SS), bg)


def save(img, name, w, h):
    img.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
    print('wrote', name)


def paste_wrapped(tile, motif, cx, cy):
    """Composites the motif centred on (cx, cy) in tile pixels, wrapping across every edge."""
    W, H = tile.size
    mw, mh = motif.size
    x, y = int(cx * SS - mw / 2), int(cy * SS - mh / 2)
    for dx in (-W, 0, W):
        for dy in (-H, 0, H):
            px, py = x + dx, y + dy
            if px + mw < 0 or py + mh < 0 or px > W or py > H:
                continue
            layer = Image.new('RGBA', tile.size, (0, 0, 0, 0))
            layer.paste(motif, (px, py), motif)
            tile.alpha_composite(layer)


def motif_canvas(size):
    img = Image.new('RGBA', (size * SS, size * SS), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def s(v):
    return v * SS


def ellipse(d, cx, cy, rx, ry, fill, outline=None, width=0):
    d.ellipse([s(cx - rx), s(cy - ry), s(cx + rx), s(cy + ry)], fill=fill, outline=outline, width=int(s(width)) if width else 0)


def rotated_ellipse(img, cx, cy, rx, ry, angle, fill, outline=None, width=0):
    """An ellipse turned by `angle` degrees, drawn on its own layer so a hole colour still cuts through."""
    size = int(max(rx, ry) * 2 + width * 2 + 4)
    layer, ld = motif_canvas(size)
    c = size / 2
    ellipse(ld, c, c, rx, ry, fill, outline, width)
    layer = layer.rotate(angle, resample=Image.BICUBIC)
    box = (int(s(cx) - layer.size[0] / 2), int(s(cy) - layer.size[1] / 2))
    if fill == HOLE:
        # Cut: clear every pixel the rotated shape covers.
        mask = layer.split()[3].point(lambda a: 255 if a > 0 else 0)
        hole = Image.new('RGBA', layer.size, HOLE)
        img.paste(hole, box, mask)
    else:
        img.alpha_composite(layer, box)


# ---------------------------------------------------------------------------------------------- motifs

def bone(size, fill, outline=None, line=0):
    img, d = motif_canvas(size)
    c = size / 2
    L, r, t = size * 0.34, size * 0.11, size * 0.085
    for ex in (c - L, c + L):
        for ey in (c - r * 0.85, c + r * 0.85):
            ellipse(d, ex, ey, r, r, fill, outline, line)
    d.rectangle([s(c - L), s(c - t), s(c + L), s(c + t)], fill=fill)
    if outline:
        d.line([s(c - L + r * 0.6), s(c - t), s(c + L - r * 0.6), s(c - t)], fill=outline, width=int(s(line)))
        d.line([s(c - L + r * 0.6), s(c + t), s(c + L - r * 0.6), s(c + t)], fill=outline, width=int(s(line)))
        # Fill the knuckles again so the outline only shows outside.
        for ex in (c - L, c + L):
            for ey in (c - r * 0.85, c + r * 0.85):
                ellipse(d, ex, ey, r - line, r - line, fill)
        d.rectangle([s(c - L), s(c - t + line), s(c + L), s(c + t - line)], fill=fill)
    return img


def paw(size, fill, pad_fill=None):
    img, d = motif_canvas(size)
    c = size / 2
    ellipse(d, c, c + size * 0.12, size * 0.22, size * 0.18, fill)
    ellipse(d, c - size * 0.12, c + size * 0.2, size * 0.13, size * 0.1, fill)
    ellipse(d, c + size * 0.12, c + size * 0.2, size * 0.13, size * 0.1, fill)
    for angle, dist, rx, ry in ((-58, 0.3, 0.085, 0.11), (-20, 0.33, 0.09, 0.12), (20, 0.33, 0.09, 0.12), (58, 0.3, 0.085, 0.11)):
        a = math.radians(angle - 90)
        tx, ty = c + math.cos(a) * size * dist, c + size * 0.08 + math.sin(a) * size * dist
        rotated_ellipse(img, tx, ty, size * rx, size * ry, -angle, fill)
    if pad_fill:
        ellipse(d, c, c + size * 0.13, size * 0.12, size * 0.08, pad_fill)
    return img


def bowl(size, fill, rim=None, emblem=None, food=None):
    img, d = motif_canvas(size)
    c = size / 2
    top, bottom = c - size * 0.02, c + size * 0.26
    if food:
        for i, fx in enumerate((-0.22, -0.11, 0, 0.11, 0.22, -0.16, -0.05, 0.06, 0.17)):
            fy = -0.06 if i < 5 else -0.12
            ellipse(d, c + size * fx, top + size * fy, size * 0.065, size * 0.05, food)
    d.polygon([(s(c - size * 0.38), s(top)), (s(c + size * 0.38), s(top)),
               (s(c + size * 0.28), s(bottom)), (s(c - size * 0.28), s(bottom))], fill=fill)
    d.rounded_rectangle([s(c - size * 0.42), s(top - size * 0.06), s(c + size * 0.42), s(top + size * 0.04)],
                        radius=s(size * 0.05), fill=rim or fill)
    if emblem:
        mini = bone(int(size * 0.36), emblem)
        img.alpha_composite(mini, (int(s(c) - mini.size[0] / 2), int(s(top + size * 0.13) - mini.size[1] / 2)))
    elif rim is None:
        # Mono: a bone-shaped cut-out on the bowl.
        cut(img, bone(int(size * 0.36), WHITE), c, top + size * 0.13)
        d.rectangle([s(c - size * 0.42), s(top + size * 0.03), s(c + size * 0.42), s(top + size * 0.045)], fill=HOLE)
    return img


def cut(img, shape, cx, cy):
    mask = shape.split()[3]
    box = (int(s(cx) - shape.size[0] / 2), int(s(cy) - shape.size[1] / 2))
    img.paste(Image.new('RGBA', shape.size, HOLE), box, mask)


def ball(size, fill, seam):
    img, d = motif_canvas(size)
    c, r = size / 2, size * 0.3
    ellipse(d, c, c, r, r, fill)
    w = max(1.5, size * 0.035)
    d.arc([s(c - r * 1.9), s(c - r * 0.9), s(c - r * 0.1), s(c + r * 0.9)], -50, 50, fill=seam, width=int(s(w)))
    d.arc([s(c + r * 0.1), s(c - r * 0.9), s(c + r * 1.9), s(c + r * 0.9)], 130, 230, fill=seam, width=int(s(w)))
    return img


def rope(size, fill, stripe, knot=None):
    img, d = motif_canvas(size)
    c = size / 2
    L, t = size * 0.3, size * 0.07
    d.rounded_rectangle([s(c - L), s(c - t), s(c + L), s(c + t)], radius=s(t), fill=fill)
    for i in range(-4, 5):
        x = c + i * size * 0.06
        d.line([s(x - t * 0.6), s(c + t), s(x + t * 0.6), s(c - t)], fill=stripe, width=int(s(max(1.2, size * 0.022))))
    for ex in (c - L, c + L):
        ellipse(d, ex, c, size * 0.1, size * 0.1, knot or fill)
        for k in (-1, 0, 1):
            sx = -1 if ex < c else 1
            d.line([s(ex + sx * size * 0.08), s(c + k * size * 0.04), s(ex + sx * size * 0.17), s(c + k * size * 0.07)],
                   fill=knot or fill, width=int(s(max(1.5, size * 0.03))))
    return img


def ring(size, fill, inner=HOLE):
    img, d = motif_canvas(size)
    c = size / 2
    ellipse(d, c, c, size * 0.32, size * 0.32, fill)
    ellipse(d, c, c, size * 0.15, size * 0.15, inner)
    if inner != HOLE:
        ellipse(d, c, c, size * 0.1, size * 0.1, HOLE)
    return img


def frisbee(size, fill, ring_colour):
    img, d = motif_canvas(size)
    c = size / 2
    ellipse(d, c, c, size * 0.36, size * 0.22, fill)
    d.ellipse([s(c - size * 0.24), s(c - size * 0.14), s(c + size * 0.24), s(c + size * 0.14)], outline=ring_colour, width=int(s(max(1.5, size * 0.035))))
    return img


def dog_face(size, variant, colours=None):
    """A round, simple dog face. variant 0: floppy ears, 1: folded ears, 2: floppy ears and a tongue."""
    img, d = motif_canvas(size)
    c = size / 2
    mono = colours is None
    col = colours or {}
    head = col.get('head', WHITE)
    ear = col.get('ear', WHITE)
    muzzle = col.get('muzzle', head)
    dark = col.get('dark', HOLE)
    hr = size * 0.27
    hy = c + size * 0.04

    ellipse(d, c, hy, hr, hr * 0.92, head)
    if variant in (0, 2):
        for side in (-1, 1):
            rotated_ellipse(img, c + side * hr * 0.95, hy - hr * 0.05, hr * 0.3, hr * 0.62, -side * 18, ear)
    if variant == 1:
        # Folded ears: flaps from the top of the head, tipping outwards. A thin gap keeps them apart in mono.
        for side in (-1, 1):
            flap = [(s(c + side * hr * 0.2), s(hy - hr * 0.98)), (s(c + side * hr * 0.92), s(hy - hr * 0.62)),
                    (s(c + side * hr * 1.12), s(hy + hr * 0.12)), (s(c + side * hr * 0.62), s(hy - hr * 0.2))]
            if mono:
                d.line(flap + [flap[0]], fill=HOLE, width=int(s(size * 0.05)), joint='curve')
            d.polygon(flap, fill=ear)
    if not mono:
        ellipse(d, c, hy + hr * 0.38, hr * 0.5, hr * 0.38, muzzle)
        if 'patch' in col:
            ellipse(d, c + hr * 0.38, hy - hr * 0.2, hr * 0.26, hr * 0.3, col['patch'])
        if 'cheek' in col:
            ellipse(d, c - hr * 0.6, hy + hr * 0.3, hr * 0.14, hr * 0.09, col['cheek'])
            ellipse(d, c + hr * 0.6, hy + hr * 0.3, hr * 0.14, hr * 0.09, col['cheek'])

    eye = hr * 0.12
    for ex in (c - hr * 0.38, c + hr * 0.38):
        ellipse(d, ex, hy - hr * 0.12, eye, eye * 1.1, dark)
        if not mono:
            ellipse(d, ex + eye * 0.35, hy - hr * 0.12 - eye * 0.4, eye * 0.35, eye * 0.35, (255, 255, 255, 255))
    ellipse(d, c, hy + hr * 0.2, hr * 0.17, hr * 0.12, dark)
    w = int(s(max(1.4, size * 0.028)))
    d.arc([s(c - hr * 0.3), s(hy + hr * 0.18), s(c), s(hy + hr * 0.5)], 20, 160, fill=dark, width=w)
    d.arc([s(c), s(hy + hr * 0.18), s(c + hr * 0.3), s(hy + hr * 0.5)], 20, 160, fill=dark, width=w)
    if 'tongue' in col or (mono and variant == 2):
        if mono:
            ellipse(d, c, hy + hr * 0.62, hr * 0.17, hr * 0.19, HOLE)
        ellipse(d, c, hy + hr * 0.62, hr * 0.11, hr * 0.13, col.get('tongue', WHITE))
    return img


def sparkle(size, fill):
    img, d = motif_canvas(size)
    c = size / 2
    r, k = size * 0.45, size * 0.08
    d.polygon([(s(c), s(c - r)), (s(c + k), s(c - k)), (s(c + r), s(c)), (s(c + k), s(c + k)),
               (s(c), s(c + r)), (s(c - k), s(c + k)), (s(c - r), s(c)), (s(c - k), s(c - k))], fill=fill)
    return img


# ------------------------------------------------------------------------------------------- scatterers

def scatter(name, w, h, makers, cols, rows, seed, bg=(0, 0, 0, 0), jitter=0.28, rotate=40):
    """One motif per cell of a cols×rows grid, nudged and turned at random; odd rows shift half a cell."""
    rnd = random.Random(seed)
    tile = canvas(w, h, bg)
    cw, ch = w / cols, h / rows
    i = 0
    for row in range(rows):
        for col in range(cols):
            maker = makers[i % len(makers)]
            i += 1
            cx = (col + 0.5 + (0.5 if row % 2 else 0)) * cw + rnd.uniform(-jitter, jitter) * cw
            cy = (row + 0.5) * ch + rnd.uniform(-jitter, jitter) * ch
            motif = maker(rnd)
            if rotate:
                motif = motif.rotate(rnd.uniform(-rotate, rotate), resample=Image.BICUBIC, expand=True)
            paste_wrapped(tile, motif, cx % w, cy % h)
    save(tile, name, w, h)


# --------------------------------------------------------------------------------------------- patterns

def dots():
    w = h = 160
    tile = canvas(w, h)
    d = ImageDraw.Draw(tile)
    step = 20
    for row in range(h // step):
        for col in range(w // step):
            x = col * step + (step / 2 if row % 2 else 0) + step / 4
            y = row * step + step / 2
            ellipse(d, x, y, 2.6, 2.6, WHITE)
    save(tile, 'pattern-dots.png', w, h)


def grid():
    w = h = 160
    tile = canvas(w, h)
    d = ImageDraw.Draw(tile)
    for i in range(0, w, 20):
        a = (255, 255, 255, 255) if i == 0 else (255, 255, 255, 120)
        width = 2 if i == 0 else 1
        d.rectangle([s(i), 0, s(i + width) - 1, s(h)], fill=a)
        d.rectangle([0, s(i), s(w), s(i + width) - 1], fill=a)
    save(tile, 'pattern-grid.png', w, h)


def diagonal():
    w = h = 96
    tile = canvas(w, h)
    d = ImageDraw.Draw(tile)
    period = 24
    for k in range(-w, 2 * w, period):
        d.polygon([(s(k), 0), (s(k + 6), 0), (s(k + 6 - h), s(h)), (s(k - h), s(h))], fill=WHITE)
    save(tile, 'pattern-diagonal.png', w, h)


def hexagons():
    cols, rows, r = 5, 6, 22
    sx = math.sqrt(3) * r
    w, h = round(cols * sx), int(rows * 1.5 * r)
    tile = canvas(w, h)
    d = ImageDraw.Draw(tile)
    sx = w / cols
    for row in range(-1, rows + 1):
        for col in range(-1, cols + 1):
            cx = col * sx + (sx / 2 if row % 2 else 0)
            cy = row * 1.5 * r
            pts = [(s(cx + r * 0.92 * math.cos(math.radians(60 * i + 30))), s(cy + r * 0.92 * math.sin(math.radians(60 * i + 30)))) for i in range(6)]
            d.polygon(pts, outline=WHITE, width=int(s(1.6)))
    save(tile, 'pattern-hexagons.png', w, h)


def waves():
    w, h = 160, 64
    tile = canvas(w, h)
    d = ImageDraw.Draw(tile)
    for base in (16, 48):
        pts = [(s(x / 2), s(base + 7 * math.sin(2 * math.pi * (x / 2) / 80))) for x in range(0, w * 2 + 1)]
        d.line(pts, fill=WHITE, width=int(s(2.2)), joint='curve')
    save(tile, 'pattern-waves.png', w, h)


def triangles():
    w, h = 120, 104
    tile = canvas(w, h)
    d = ImageDraw.Draw(tile)
    side, th = 40, 52
    for row in range(-1, 3):
        for col in range(-1, 4):
            x = col * side + (side / 2 if row % 2 else 0)
            y = row * th
            d.polygon([(s(x + 8), s(y + th - 10)), (s(x + side / 2), s(y + 10)), (s(x + side - 8), s(y + th - 10))], outline=WHITE, width=int(s(1.8)))
    save(tile, 'pattern-triangles.png', w, h)


def circuit():
    w = h = 200
    rnd = random.Random(7)
    tile = canvas(w, h)
    g = 20
    for _ in range(26):
        layer = canvas(w, h)
        d = ImageDraw.Draw(layer)
        x, y = rnd.randrange(0, w, g), rnd.randrange(0, h, g)
        pts = [(x, y)]
        for _ in range(rnd.randint(2, 4)):
            dx, dy = rnd.choice([(1, 0), (0, 1), (1, 1), (-1, 1)])
            n = rnd.randint(1, 3)
            x, y = x + dx * g * n, y + dy * g * n
            pts.append((x, y))
        for ox in (-w, 0, w):
            for oy in (-h, 0, h):
                p = [(s(px + ox), s(py + oy)) for px, py in pts]
                d.line(p, fill=WHITE, width=int(s(1.8)), joint='curve')
                for px, py in (pts[0], pts[-1]):
                    ellipse(d, px + ox, py + oy, 4, 4, WHITE)
                    ellipse(d, px + ox, py + oy, 1.8, 1.8, HOLE)
        tile.alpha_composite(layer)
    save(tile, 'pattern-circuit.png', w, h)


def sparkles():
    scatter('pattern-sparkles.png', 180, 180,
            [lambda r: sparkle(int(r.uniform(14, 26)), WHITE),
             lambda r: (lambda img, d: (ellipse(d, 4, 4, 2, 2, WHITE), img)[1])(*motif_canvas(8))],
            4, 4, seed=11, rotate=0, jitter=0.35)


# ------------------------------------------------------------------------------------- dog patterns (mono)

def mono_dogs():
    scatter('pattern-bones.png', 220, 220, [lambda r: bone(46, WHITE)], 3, 3, seed=1, rotate=70)
    scatter('pattern-paws.png', 220, 220, [lambda r: paw(40, WHITE)], 3, 3, seed=2, rotate=35)
    scatter('pattern-bowls.png', 240, 240, [lambda r: bowl(56, WHITE)], 3, 3, seed=3, rotate=12)
    scatter('pattern-toys.png', 240, 240,
            [lambda r: cut_ball(), lambda r: rope(54, WHITE, HOLE), lambda r: ring(40, WHITE), lambda r: frisbee(48, WHITE, HOLE)],
            3, 3, seed=4, rotate=40)
    scatter('pattern-dog-faces.png', 240, 240, [lambda r: dog_face(64, 0), lambda r: dog_face(64, 1), lambda r: dog_face(64, 2)],
            3, 3, seed=5, rotate=15)
    scatter('pattern-dog-mix.png', 260, 260,
            [lambda r: dog_face(58, 0), lambda r: bone(40, WHITE), lambda r: paw(34, WHITE), lambda r: bowl(46, WHITE),
             lambda r: dog_face(58, 1), lambda r: cut_ball(), lambda r: paw(34, WHITE), lambda r: bone(40, WHITE), lambda r: dog_face(58, 2),
             lambda r: ring(34, WHITE), lambda r: paw(30, WHITE), lambda r: bone(36, WHITE), lambda r: rope(46, WHITE, HOLE),
             lambda r: paw(30, WHITE), lambda r: bone(36, WHITE), lambda r: dog_face(54, 0)],
            4, 4, seed=6, rotate=30)


def cut_ball():
    return ball(40, WHITE, HOLE)


# ----------------------------------------------------------------------------------- coloured, transparent

BALL_COLOURS = [((79, 179, 255, 255), (30, 110, 190, 255)), ((255, 122, 168, 255), (200, 60, 110, 255)),
                ((255, 209, 102, 255), (200, 150, 40, 255)), ((123, 211, 137, 255), (60, 150, 80, 255))]

FACES = [
    {'head': (226, 177, 120, 255), 'ear': (150, 98, 55, 255), 'muzzle': (250, 232, 205, 255), 'dark': (51, 38, 30, 255), 'tongue': (240, 120, 140, 255), 'cheek': (245, 160, 160, 200)},
    {'head': (250, 248, 244, 255), 'ear': (60, 56, 54, 255), 'muzzle': (255, 255, 255, 255), 'dark': (35, 32, 30, 255), 'patch': (60, 56, 54, 255), 'cheek': (245, 170, 170, 200)},
    {'head': (196, 120, 60, 255), 'ear': (160, 90, 40, 255), 'muzzle': (252, 240, 220, 255), 'dark': (45, 30, 22, 255), 'tongue': (240, 120, 140, 255)},
    {'head': (170, 180, 195, 255), 'ear': (90, 100, 115, 255), 'muzzle': (245, 247, 250, 255), 'dark': (30, 35, 45, 255), 'cheek': (245, 170, 180, 200)},
    {'head': (235, 205, 160, 255), 'ear': (60, 45, 35, 255), 'muzzle': (60, 45, 35, 255), 'dark': (30, 22, 18, 255), 'tongue': (240, 120, 140, 255)},
]


def coloured_ball(r):
    fill, seam = r.choice(BALL_COLOURS)
    return ball(40, fill, (255, 255, 255, 230))


def coloured_toys(r, choice=None):
    k = choice if choice is not None else r.randrange(4)
    fill, dark = BALL_COLOURS[r.randrange(4)]
    if k == 0:
        return ball(40, fill, (255, 255, 255, 230))
    if k == 1:
        return rope(54, (230, 90, 110, 255), (255, 255, 255, 220), (90, 160, 230, 255))
    if k == 2:
        return ring(40, fill, dark)
    return frisbee(48, fill, dark)


def coloured_face(r, i=None):
    return dog_face(64, r.randrange(3), FACES[i if i is not None else r.randrange(len(FACES))])


def coloured():
    cream, cream_line = (246, 232, 204, 255), (196, 160, 105, 255)
    scatter('color-bones.png', 220, 220, [lambda r: bone(46, cream, cream_line, 1.6)], 3, 3, seed=21, rotate=70)
    scatter('color-toys.png', 240, 240, [lambda r: coloured_toys(r)], 3, 3, seed=22, rotate=40)
    scatter('color-dog-faces.png', 240, 240, [lambda r: coloured_face(r)], 3, 3, seed=23, rotate=12)
    paw_cols = [(244, 143, 177, 230), (129, 199, 245, 230), (255, 204, 128, 230), (165, 214, 167, 230), (206, 147, 216, 230)]
    scatter('color-paws.png', 220, 220, [lambda r: paw(38, paw_cols[r.randrange(len(paw_cols))])], 3, 3, seed=24, rotate=35)
    conf = [(244, 114, 182, 255), (96, 165, 250, 255), (250, 204, 21, 255), (52, 211, 153, 255), (167, 139, 250, 255)]

    def piece(r):
        img, d = motif_canvas(16)
        c = r.choice(conf)
        if r.random() < 0.5:
            d.rounded_rectangle([s(4), s(6), s(12), s(10)], radius=s(1.2), fill=c)
        else:
            ellipse(d, 8, 8, 3, 3, c)
        return img
    scatter('color-confetti.png', 160, 160, [piece], 6, 6, seed=25, rotate=90, jitter=0.4)


# ---------------------------------------------------------------------------------------- opaque tiles

def opaque():
    # Dalmatian: irregular black spots on warm white.
    w = h = 260
    rnd = random.Random(31)
    tile = canvas(w, h, (251, 250, 246, 255))
    for row in range(4):
        for col in range(4):
            spot, _ = motif_canvas(70)
            for _ in range(rnd.randint(2, 4)):
                rotated_ellipse(spot, 35 + rnd.uniform(-6, 6), 35 + rnd.uniform(-6, 6), rnd.uniform(6, 13), rnd.uniform(5, 10),
                                rnd.uniform(0, 180), (28, 27, 30, 255))
            cx = (col + 0.5 + (0.5 if row % 2 else 0)) * w / 4 + rnd.uniform(-14, 14)
            cy = (row + 0.5) * h / 4 + rnd.uniform(-14, 14)
            paste_wrapped(tile, spot, cx % w, cy % h)
    save(tile, 'tile-dalmatian.png', w, h)

    scatter('tile-paws-cream.png', 220, 220, [lambda r: paw(38, (214, 176, 128, 255))], 3, 3, seed=32, rotate=35, bg=(253, 244, 227, 255))
    scatter('tile-faces-mint.png', 240, 240, [lambda r: coloured_face(r)], 3, 3, seed=33, rotate=12, bg=(220, 245, 233, 255))
    scatter('tile-bowls-sky.png', 240, 240,
            [lambda r: bowl(56, (255, 255, 255, 255), (232, 90, 120, 255), (232, 90, 120, 255), (170, 110, 70, 255)),
             lambda r: bowl(56, (255, 214, 102, 255), (90, 150, 230, 255), (255, 255, 255, 255), (170, 110, 70, 255))],
            3, 3, seed=34, rotate=10, bg=(219, 236, 252, 255))
    scatter('tile-bones-peach.png', 220, 220, [lambda r: bone(46, (255, 255, 255, 255), (232, 160, 130, 255), 1.6)], 3, 3,
            seed=35, rotate=70, bg=(255, 226, 213, 255))
    scatter('tile-paws-night.png', 220, 220,
            [lambda r: paw(36, (148, 163, 214, 190)), lambda r: sparkle(16, (226, 232, 255, 240)), lambda r: paw(30, (148, 163, 214, 150))],
            3, 3, seed=36, rotate=35, bg=(22, 27, 51, 255))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    dots(); grid(); diagonal(); hexagons(); waves(); triangles(); circuit(); sparkles()
    mono_dogs()
    coloured()
    opaque()
