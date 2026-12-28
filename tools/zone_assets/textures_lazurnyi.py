"""Текстури басейну: кахель, підлога бортика, стельова плитка, бруд на дні.

    python tools/zone_assets/textures_lazurnyi.py <тека виходу>

Сьогоднішні пари до цілих — та сама розкладка плитки, тож у видошукачі шви
лишаються на місці. Олійну фарбу й побілку позичено в квартири, бетон — у міста.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, str(Path(__file__).parent))
import fabric  # noqa: E402
from fabric import N, flat, grain, mix, noise, plates, smooth  # noqa: E402

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
yy, xx = np.mgrid[0:N, 0:N]


def bond(w, h, shift=0.0):
    """Плитка w × h пікселів: номер кожної й відстань до шва. `shift` — зсув сусіднього ряду."""
    row = yy // h; x = (xx + (row % 2) * shift * w) % N; i, j = (x // w).astype(int), row.astype(int); u, v = x % w, yy % h
    return i + j * 97, np.minimum(np.minimum(u, w - 1 - u), np.minimum(v, h - 1 - v)).astype(float), u / w, v / h


def per(ident, seed, low, high): r = np.random.default_rng(seed).uniform(low, high, 97 * 80); return r[ident % len(r)]


def glazed(ident, d, u, v, color, seed, wobble=.03, line=1.6):
    """Глазур: кожна плитка трохи свого тону, край ловить світло."""
    c = flat(color) * per(ident, seed, 1 - wobble, 1 + wobble)[..., None]; c = c * (1 + .035 * (per(ident, seed + 1, -1, 1) * (u - .5) + per(ident, seed + 2, -1, 1) * (v - .5)))[..., None]
    c = mix(c, (255, 255, 255), .3 * np.exp(-((d - line - 2) / 1.6) ** 2) * (v < .5)); return c


def grout(c, d, color, line=1.6): return mix(c, color, np.clip(line + .8 - d, 0, 1))


def lost(ident, seed, share, spread=2.4):
    """Котрих плиток уже нема: падають вони гронами, а не поодинці."""
    field = noise(spread); sums = np.bincount(ident.ravel(), field.ravel()); count = np.maximum(np.bincount(ident.ravel()), 1); mean = (sums / count)[ident] + .25 * per(ident, seed, -1, 1); return mean > np.quantile(mean, 1 - share)


def cement(tone): c = flat(tone) + noise(1.6)[..., None] * 11 + noise(.7)[..., None] * 5; return mix(c, np.array(tone) * .62, .55 * smooth(noise(1.9), .3, 1.6))


def shade(mask, dx=2, dy=3, soft=1.6): return nd.gaussian_filter(np.roll(mask.astype(float), (dy, dx), (0, 1)), soft, mode='wrap')


# ── Білий кахель, 2,4 м: 16 × 16 плиток по 15 см ──────────
ident, d, u, v = bond(64, 64)
c = grout(glazed(ident, d, u, v, (226, 230, 226), 11), d, (150, 158, 156)); fabric.save(c, OUT / 'tile2.webp', 512, 86)
c = glazed(ident, d, u, v, (196, 197, 186), 11, .07); c = mix(c, (150, 138, 108), .5 * smooth(noise(2.3, .8, .35), .1, 1.7)); c = mix(c, (110, 96, 72), .45 * smooth(noise(1.8, 1.4, .3), 1.0, 2.2)); c = c * (1 - .16 * (per(ident, 5, 0, 1) > .86)[..., None] * smooth(noise(1.0), -.6, .8)[..., None])
crack = plates(46, 2.2, 5) * (per(ident, 21, 0, 1) > .8); c = mix(c, (88, 80, 66), .7 * crack); c = grout(c, d, (72, 64, 52), 1.9); gone = lost(ident, 7, .055); c = mix(c, (60, 54, 46), .7 * shade(~gone) * gone); c = np.where(gone[..., None], cement((128, 118, 102)) * (1 - .4 * shade(~gone))[..., None], c)
fabric.save(grain(c, 3), OUT / 'tile.webp', 1024, 74)

# ── Кахель коридору, 2,4 м: бурий від вологи, гронами обвалений ──
c = glazed(ident, d, u, v, (178, 170, 144), 31, .10); wet = smooth(noise(2.4, 1, .4) + .3 * noise(1.1), -.2, 1.5); c = mix(c, (112, 88, 56), .72 * wet); c = mix(c, (52, 56, 36), .7 * smooth(noise(2.0, 1, .5), .8, 1.9)); bloom = smooth(noise(1.2), .6, 1.8) * (per(ident, 41, 0, 1) > .55); c = mix(c, (92, 74, 48), .6 * bloom)
c = grout(c, d, (48, 40, 30), 2.2); gone = lost(ident, 17, .15, 2.7); c = np.where(gone[..., None], cement((88, 78, 64)) * (1 - .45 * shade(~gone))[..., None], c); fabric.save(grain(c, 4), OUT / 'oldtile.webp', 1024, 72)

# ── Бортик, 2,4 м: плитка 30 × 15 см у перев'язку ─────────
ident, d, u, v = bond(128, 64, .5)
c = grout(glazed(ident, d, u, v, (214, 219, 216), 51, .035), d, (150, 158, 158)); fabric.save(c, OUT / 'deck2.webp', 512, 84)
c = glazed(ident, d, u, v, (138, 146, 150), 51, .10); c = mix(c, (118, 108, 92), .62 * smooth(noise(2.2) + .3 * noise(1), -.3, 1.5)); c = grout(c, d, (58, 54, 48), 2.2); gone = lost(ident, 27, .05); c = np.where(gone[..., None], cement((116, 106, 92)) * (1 - .4 * shade(~gone))[..., None], c)
dust = smooth(noise(1.9) + .3 * noise(.9), .7, 1.7); c = mix(c, (112, 98, 78), .6 * dust); fabric.save(grain(c, 4), OUT / 'deck.webp', 1024, 74)

# ── Стеля, 3 м: сірі акустичні плити 60 см ────────────────
q = N // 5; ident = (xx // q) + (yy // q) * 97; e = np.minimum(np.minimum(xx % q, q - 1 - xx % q), np.minimum(yy % q, q - 1 - yy % q)); c = flat((188, 190, 188)) * per(ident, 61, .94, 1.03)[..., None] + noise(1.1)[..., None] * 2; hole = ((xx % 17 - 8) ** 2 + (yy % 17 - 8) ** 2 < 7) & (e > 9); c = mix(c, (138, 141, 140), .55 * hole); c = mix(c, (104, 108, 108), np.clip(2.6 - e, 0, 1))
fabric.save(c, OUT / 'ceiling2.webp', 512, 80)

# ── Дно й кути, 4 м: порох, бита плитка, листя ────────────
r = np.random.default_rng(71); c = flat((104, 94, 78)) + noise(1.7)[..., None] * 11 + noise(.8)[..., None] * 7; c = mix(c, (70, 62, 50), .6 * smooth(noise(2.1), .1, 1.6)); c = mix(c, (146, 134, 114), .45 * smooth(noise(1.8), .6, 1.8)); im = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); draw = ImageDraw.Draw(im)
TONES = [((196, 194, 182), 5, 1.0), ((168, 162, 146), 9, .9), ((206, 206, 198), 13, .95), ((150, 104, 42), 6, .55), ((124, 80, 36), 6, .5), ((172, 132, 56), 5, .5), ((86, 76, 62), 6, .8), ((120, 158, 160), 6, .8)]
for _ in range(2600):
    tone, size, wide = TONES[r.choice(len(TONES), p=(.22, .14, .05, .16, .14, .09, .15, .05))]; x, y = r.uniform(0, N, 2); s = size * r.uniform(.3, 1); a = r.uniform(0, 6.28); k = 4 if wide > .8 else 7; ring = [(math.cos(t) * s * m, math.sin(t) * s * m * wide) for t, m in zip(np.linspace(0, 6.28, k + 1)[:-1], r.uniform(.7, 1.1, k))]; ring = [(p * math.cos(a) - w * math.sin(a), p * math.sin(a) + w * math.cos(a)) for p, w in ring]; t = tuple(int(g) for g in np.array(tone) * r.uniform(.7, 1.05))
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            if -20 < x + ox < N + 20 and -20 < y + oy < N + 20: draw.polygon([(x + ox + p + 1.6, y + oy + w + 2.2) for p, w in ring], fill=(38, 33, 27)); draw.polygon([(x + ox + p, y + oy + w) for p, w in ring], fill=t)
fabric.save(grain(np.asarray(im, float), 5), OUT / 'rubble.webp', 1024, 70)
print({p.name: p.stat().st_size >> 10 for p in OUT.iterdir()})
