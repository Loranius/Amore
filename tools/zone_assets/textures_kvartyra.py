"""Текстури квартири: шпалери, олійна фарба, підлоги, стеля, меблева плита, килим.

    python tools/zone_assets/textures_kvartyra.py <тека виходу>

Кожна з пар — той самий матеріал у двох часах: `daisy`/`daisy2` — зелені шпалери
з ромашками, `oil` — бірюзова олійна фарба, що відстає пластівцями. Візерунки
власні, намальовані кодом.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, str(Path(__file__).parent))
import fabric  # noqa: E402
from fabric import N, R, flat, grain, mix, noise, plates, smooth  # noqa: E402

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
yy, xx = np.mgrid[0:N, 0:N]


def drawn(paint, soft=0.0, big=2):
    """Маска 0…1 з малюнка; `paint(d, k)` малює у плитку, збільшену в `k` разів."""
    im = Image.new('L', (N * big, N * big), 0); paint(ImageDraw.Draw(im), big); a = np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255
    return nd.gaussian_filter(a, soft, mode='wrap') if soft else a


def shade(mask, dx=2, dy=3, soft=1.6): return nd.gaussian_filter(np.roll(mask, (dy, dx), (0, 1)), soft, mode='wrap')


def wrapped(d, k, x, y, reach, put):
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            if -reach < x + ox < N + reach and -reach < y + oy < N + reach: put(d, (x + ox) * k, (y + oy) * k, k)


def flakes(count, low, high, seed):
    """Клаптики відсталої фарби: неправильні багатокутники. Повертає їх і тінь під ними."""
    r = np.random.default_rng(seed); items = [(r.uniform(0, N, 2), r.uniform(low, high) * r.uniform(.5, 1), r.uniform(0, 6.28), r.uniform(.35, .9), r.uniform(.6, 1.1, 7), r.uniform(.7, 1.1)) for _ in range(count)]
    def put_all(value):
        def paint(d, k):
            for (x, y), s, a, w, lobes, tone in items:
                ca, sa = math.cos(a), math.sin(a)
                def put(d, px, py, k): d.polygon([(px + (math.cos(t) * s * q * ca - math.sin(t) * s * w * q * sa) * k, py + (math.cos(t) * s * q * sa + math.sin(t) * s * w * q * ca) * k) for t, q in zip(np.linspace(0, 6.28, 8)[:-1], lobes)], fill=int(value(tone)))
                wrapped(d, k, x, y, s * 2, put)
        return paint
    return drawn(put_all(lambda t: 255)), drawn(put_all(lambda t: 220 * t))


# ── Зелені шпалери з ромашками, 2 м ───────────────────────
def daisies(size):
    r = np.random.default_rng(5); P, C = [], []
    step = N / 6
    for i in range(6):
        for j in range(6):
            if (i + j) % 2: continue
            P.append((step * (i + .5) + r.uniform(-9, 9), step * (j + .5) + r.uniform(-9, 9), r.uniform(0, 1), size * r.uniform(.85, 1.15)))
    def petals(d, k):
        for x, y, a, s in P:
            def put(d, px, py, k):
                for q in range(9):
                    t = a + q / 9 * 6.283; cx, cy = px + math.cos(t) * s * .62 * k, py + math.sin(t) * s * .62 * k; u, v = math.cos(t), math.sin(t)
                    d.polygon([(cx + (math.cos(b) * .40 * u - math.sin(b) * .17 * v) * s * k, cy + (math.cos(b) * .40 * v + math.sin(b) * .17 * u) * s * k) for b in np.linspace(0, 6.28, 12)], fill=255)
            wrapped(d, k, x, y, s * 2, put)
    def hearts(d, k):
        for x, y, a, s in P: wrapped(d, k, x, y, s, lambda d, px, py, k: d.ellipse([px - s * .2 * k, py - s * .2 * k, px + s * .2 * k, py + s * .2 * k], fill=255))
    return drawn(petals), drawn(hearts)


petal, heart = daisies(27)
dots = drawn(lambda d, k: [d.ellipse([(x - 2) * k, (y - 2) * k, (x + 2) * k, (y + 2) * k], fill=255) for x in np.arange(32, N, 64) for y in np.arange(32, N, 64)])
seam = lambda at, w: np.exp(-(np.minimum(np.abs(xx - at), N - np.abs(xx - at)) / w) ** 2)
c = flat((139, 187, 158)) + noise(1.0)[..., None] * 1.6; c = mix(c, (158, 201, 173), .5 * dots); c = mix(c, (228, 232, 214), .92 * petal); c = mix(c, (222, 176, 84), .95 * heart); c = mix(c, (110, 152, 126), .35 * (seam(256, 1.3) + seam(768, 1.3)))
fabric.save(c, OUT / 'daisy2.webp', 512, 84)
fade = smooth(noise(2.2), -.3, 1.5); c = flat((112, 156, 131)) + noise(1.9)[..., None] * 5; c = mix(c, (128, 164, 140), .4 * dots); c = mix(c, (156, 178, 160), .52 * petal * (1 - .6 * fade)); c = mix(c, (150, 150, 104), .5 * heart * (1 - fade))
c = mix(c, (92, 122, 100), .55 * smooth(noise(2.4, .6, 1.6), .5, 2)); damp = smooth(noise(2.6, 1, .5) + .3 * noise(1.4), .9, 1.6); c = mix(c, (112, 108, 78), .5 * damp); c = mix(c, (74, 70, 52), .55 * np.clip(damp * (1 - damp) * 4, 0, 1) * smooth(noise(1.2), -.5, 1))
torn = smooth(noise(2.1, 1, .7) + .28 * noise(1.0), 2.05, 2.12); edge = np.clip(nd.gaussian_filter(torn, 3, mode='wrap') * 2 - torn, 0, 1); c = mix(c, (52, 66, 56), .5 * shade(torn) * (1 - torn)); c = mix(c, (178, 170, 150), torn); c = mix(c, (214, 214, 198), .6 * edge * (1 - torn))
c = mix(c, (70, 88, 76), .7 * (seam(256, 1.5) + seam(768, 1.5)) * smooth(noise(2), -.8, .6))
fabric.save(grain(c, 3), OUT / 'daisy.webp', 1024, 78)

# ── Гола штукатурка вітальні, 3 м: шпалери давно зійшли ───
c = flat((122, 110, 96)) + noise(2.1)[..., None] * 11 + noise(1.1)[..., None] * 5; c = mix(c, (92, 82, 72), .6 * smooth(noise(2.3, 1, .35), .2, 1.8)); c = mix(c, (152, 141, 124), .55 * smooth(noise(2.0), .5, 1.7)); c = mix(c, (66, 60, 54), .7 * smooth(noise(1.7) + .4 * noise(1), 1.4, 2.3))
paper = smooth(noise(2.2, .8, .8) + .3 * noise(1.0), 1.55, 1.62); c = mix(c, (60, 54, 47), .5 * shade(paper) * (1 - paper)); c = mix(c, flat((158, 145, 118)) + noise(1.6)[..., None] * 9, paper); c = c * (1 - .28 * plates(26, 3.0, 14)[..., None] * smooth(noise(2), -.2, 1)[..., None])
fabric.save(grain(c, 5), OUT / 'mortar.webp', 1024, 74)

# ── Олійна фарба кухні, 2 м: відстає пластівцями ──────────
under = flat((186, 190, 180)) + noise(1.7)[..., None] * 9; under = mix(under, (146, 142, 124), .5 * smooth(noise(2.1), .2, 1.7)); paint_ = flat((146, 188, 180)) + noise(2)[..., None] * 5; paint_ = mix(paint_, (120, 160, 154), .5 * smooth(noise(2.2, .5, 1.5), .4, 1.8))
crack = plates(520, 5.5, 9); peel = smooth(noise(2.0) + .45 * noise(1.1) + .6 * (crack - .3), .95, 1.02); c = paint_ * (1 - peel[..., None]) + under * peel[..., None]; c = mix(c, (84, 112, 108), .55 * crack * (1 - peel)); c = mix(c, (72, 82, 78), .62 * shade(1 - peel, 3, 5, 2.2) * peel)
chip, tone = flakes(150, 12, 34, 8); live = chip * smooth(noise(2.2), .1, .5); c = mix(c, (66, 82, 80), .65 * shade(live, 5, 9, 3) * (1 - live)); c = c * (1 - live[..., None]) + (flat((206, 216, 206)) * (.72 + .3 * np.clip(tone, 0, 1))[..., None]) * live[..., None]
fabric.save(grain(c, 3), OUT / 'oil.webp', 1024, 76)

# ── Побілка на стелі, 4 м: шви плит, плями, пліснява ──────
c = flat((186, 182, 172)) + noise(2.0)[..., None] * 6; c = mix(c, (150, 138, 114), .55 * smooth(noise(2.5), .5, 1.9)); mould = smooth(noise(1.7) + .8 * noise(2.6), 1.15, 2.1); c = mix(c, (64, 66, 58), .8 * mould * smooth(noise(.8), -1, .8)); c = mix(c, (84, 78, 68), .8 * seam(512, 2.6)); fall = smooth(noise(1.9) + .3 * noise(.9), 1.85, 1.92); c = mix(c, (116, 108, 96), fall)
fabric.save(grain(c, 3), OUT / 'lime.webp', 1024, 74)


# ── Підлоги ───────────────────────────────────────────────
def debris(c, count, seed, tones, low=2, high=9):
    r = np.random.default_rng(seed); im = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.uniform(0, N, 2); s = r.uniform(low, high) * r.uniform(.4, 1); a = r.uniform(0, 6.28); w = r.uniform(.25, .9); t = np.array(tones[r.integers(len(tones))]) * r.uniform(.75, 1.1); lobes = r.uniform(.6, 1.1, 6); ca, sa = math.cos(a), math.sin(a)
        ring = [(math.cos(q) * s * m * ca - math.sin(q) * s * w * m * sa, math.cos(q) * s * m * sa + math.sin(q) * s * w * m * ca) for q, m in zip(np.linspace(0, 6.28, 7)[:-1], lobes)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -20 < x + ox < N + 20 and -20 < y + oy < N + 20: d.polygon([(x + ox + u + 1.5, y + oy + v + 2) for u, v in ring], fill=(34, 29, 26)); d.polygon([(x + ox + u, y + oy + v) for u, v in ring], fill=tuple(int(q) for q in np.clip(t, 0, 255)))
    return np.asarray(im, float)


# boards — 2 м: дошки 125 мм, коричнева фарба, пил і крихти побілки
plank = (yy // 64).astype(int); tone = R.uniform(.84, 1.1, 17)[plank]; gap = np.minimum(yy % 64, 63 - yy % 64); line = np.clip(1 - gap / 1.8, 0, 1)
c = (flat((104, 74, 56)) + noise(1.5, 1, .12)[..., None] * 8) * tone[..., None]; c = mix(c, (138, 118, 98), .6 * smooth(noise(2.1) + .3 * noise(1), -.1, 1.7)); c = mix(c, (122, 104, 82), smooth(noise(1.9, .3, 1), 1.3, 1.5)); c = mix(c, (30, 23, 20), .85 * line); c = debris(c, 900, 3, [(176, 168, 152), (142, 132, 118), (104, 92, 78), (120, 158, 136)])
fabric.save(grain(c, 5), OUT / 'boards.webp', 1024, 72)
# parquet — 1.6 м: щитовий паркет, дощечки квадратами по черзі вздовж і впоперек
im = Image.new('RGB', (N, N)); d = ImageDraw.Draw(im); r = np.random.default_rng(4)
q = N // 8
for i in range(8):
    for j in range(8):
        for s in range(5):
            t = np.array((176, 116, 66)) * r.uniform(.84, 1.1) * np.array((1, r.uniform(.96, 1.03), r.uniform(.92, 1.05))); a, b = s * q / 5, (s + 1) * q / 5 - 1; box = [i * q + a, j * q, i * q + b, (j + 1) * q - 1] if (i + j) % 2 else [i * q, j * q + a, (i + 1) * q - 1, j * q + b]; d.rectangle(box, fill=tuple(int(v) for v in t))
c = np.asarray(im, float); odd = (((xx // q) + (yy // q)) % 2 == 1); c = c * (1 + .045 * np.where(odd, noise(1.4, 1, .1), noise(1.4, .1, 1)))[..., None]
fabric.save(c, OUT / 'parquet.webp', 512, 82)
# redfloor — 2 м: темно-червона фарба під пластівцями бірюзової
c = flat((112, 58, 50)) + noise(1.8)[..., None] * 8; c = mix(c, (146, 96, 84), .55 * smooth(noise(2), 0, 1.7)); c = mix(c, (72, 48, 42), .5 * smooth(noise(2.4), .3, 1.7)); c = mix(c, (134, 122, 106), smooth(noise(1.9) + .3 * noise(1), 1.7, 1.8)); dust = smooth(noise(2.3), -.4, 1.4)
rich = debris(c, 2300, 6, [(186, 200, 190), (160, 182, 174), (132, 158, 152), (190, 184, 168), (116, 102, 88)], 3, 13); c = c * (1 - dust[..., None]) + rich * dust[..., None]
fabric.save(grain(c, 5), OUT / 'redfloor.webp', 1024, 72)
# check — 1.2 м: лінолеум у клітинку
c = np.where((((xx // 256) + (yy // 256)) % 2)[..., None] > 0, flat((198, 92, 70)), flat((226, 212, 184))) + noise(1.2)[..., None] * 3; c = mix(c, (150, 120, 96), .5 * np.clip(1 - np.minimum(np.minimum(xx % 256, 255 - xx % 256), np.minimum(yy % 256, 255 - yy % 256)) / 2.5, 0, 1))
fabric.save(c, OUT / 'check.webp', 256, 84)

# lino — підлога вітальні цілком, 3.68 × 4.9 м: зверху картинки — північ. Хвилі лінолеуму й смуга моху від вікна.
c = flat((176, 158, 150)) + noise(2.0)[..., None] * 7; c = mix(c, (196, 152, 146), .55 * smooth(noise(2.2), -.1, 1.4)); c = mix(c, (118, 104, 94), .65 * smooth(noise(2.3) + .3 * noise(1.2), .3, 1.6))
h = nd.gaussian_filter(noise(3.0, 2.0, .8), 16); h = h / h.std() + .22 * np.sin((yy + 40 * noise(2.6)) / 27) * smooth(noise(2.5), .2, 1.2); gx, gy = np.gradient(h)[::-1]; c = c * (1 + np.clip(gx * 5 - gy * 3.6, -.3, .22))[..., None]
c = debris(c, 700, 9, [(150, 140, 126), (112, 100, 88), (186, 178, 164), (92, 74, 58)], 2, 8)
u = (xx / N - .54 - .035 * np.sin(yy / 160) - .02 * noise(2.2)); w = .045 + .03 * smooth(noise(2.2, 1, .3), -1, 1.2) + .03 * (1 - yy / N); strip = smooth(-np.abs(u) / w + 1 + .35 * noise(1.2), .1, .45) * smooth(yy / N, .16, .24); c = mix(c, (52, 44, 36), .8 * shade(strip, 3, 3, 6)); moss = flat((92, 100, 44)) + noise(1.0)[..., None] * 17 + noise(.4)[..., None] * 9; moss = mix(moss, (58, 52, 34), .7 * smooth(noise(1.5), .3, 1.3)); c = c * (1 - strip[..., None]) + moss * strip[..., None]
edge = np.minimum(np.minimum(xx, N - 1 - xx), np.minimum(yy, N - 1 - yy)); c = mix(c, (74, 64, 55), .75 * np.exp(-edge / 34) * smooth(noise(1.7), -1.4, .8))
fabric.save(grain(c, 4), OUT / 'lino.webp', 1024, 76)

# ── Меблі, рами, тканини ──────────────────────────────────
# veneer — 1.2 м: полірована меблева плита «під горіх», волокно вгору
wave = noise(2.6, .16, 1) * 9 + xx / N * math.tau * 5; ringy = .5 + .5 * np.sin(wave); c = mix(flat((150, 78, 38)), (98, 44, 22), .7 * ringy); c = mix(c, (176, 98, 50), .4 * smooth(noise(1.6, .06, 1), .2, 1.6)); c = c * (1 + .06 * noise(.8, .05, 1))[..., None]
fabric.save(c, OUT / 'veneer.webp', 512, 80)
# enamel — 1 м: біла емаль на рамах, дверях і батареях: тріщить уздовж волокна й відпадає лусками
c = flat((222, 218, 206)) + noise(1.9)[..., None] * 4; c = mix(c, (190, 180, 154), .45 * smooth(noise(2.3, .6, 1.4), .2, 1.8)); crack = plates(300, 5, 7); peel = smooth(noise(2.1) + .22 * noise(1.1) + .5 * (crack - .3), 1.35, 1.42); wood = flat((150, 128, 102)) + noise(1.5, 1, .1)[..., None] * 9; c = mix(c, (150, 140, 120), .42 * crack * (1 - peel)); c = c * (1 - peel[..., None]) + wood * peel[..., None]; c = mix(c, (96, 84, 68), .5 * shade(1 - peel, 2, 3, 1.4) * peel)
fabric.save(grain(c, 3), OUT / 'enamel.webp', 512, 78)
# gold — 1 м: бежеві шпалери вітальні з вензелями
def scroll(d, k):
    for i in range(4):
        for j in range(4):
            x, y = (i + .5 * (j % 2)) * 256, j * 256 + 128
            def put(d, px, py, k):
                for s in (-1, 1):
                    for (a, b, r0) in ((26, -34, 30), (36, 24, 40), (18, 74, 24)): d.arc([px + (s * a - r0) * k, py + (b - r0) * k, px + (s * a + r0) * k, py + (b + r0) * k], 200 if s > 0 else 70, 470 if s > 0 else 340, fill=255, width=7 * k)
                d.ellipse([px - 11 * k, py - 96 * k, px + 11 * k, py - 58 * k], fill=255); d.ellipse([px - 7 * k, py - 20 * k, px + 7 * k, py + 40 * k], fill=255)
            wrapped(d, k, x, y, 130, put)
c = flat((222, 200, 160)) + noise(1.2)[..., None] * 2; c = c * (1 + .02 * np.sin(xx / N * math.tau * 32))[..., None]; c = mix(c, (196, 152, 92), .8 * drawn(scroll))
fabric.save(c, OUT / 'gold.webp', 512, 82)
# rug — килим цілком: темно-червоне поле, облямівка, медальйон. Орнамент власний, із ромбів.
W_, H_ = 768, 512; im = Image.new('RGB', (W_, H_), (112, 20, 26)); d = ImageDraw.Draw(im); CREAM, NAVY, WINE, GOLD = (222, 194, 146), (26, 32, 62), (142, 26, 30), (190, 132, 58)
for m, col in ((0, NAVY), (10, CREAM), (15, (92, 16, 24)), (62, CREAM), (67, NAVY), (77, WINE)): d.rectangle([m, m, W_ - 1 - m, H_ - 1 - m], fill=col)
def gem(x, y, s, cols, w=1.0):
    for q, col in zip(np.linspace(1, .2, len(cols)), cols): d.polygon([(x - s * q * w, y), (x, y - s * q), (x + s * q * w, y), (x, y + s * q)], fill=col)
for i in range(15): gem(39 + i * (W_ - 78) / 14, 39, 20, (CREAM, NAVY, GOLD)); gem(39 + i * (W_ - 78) / 14, H_ - 39, 20, (CREAM, NAVY, GOLD))
for j in range(1, 9): gem(39, 39 + j * (H_ - 78) / 9, 20, (CREAM, NAVY, GOLD)); gem(W_ - 39, 39 + j * (H_ - 78) / 9, 20, (CREAM, NAVY, GOLD))
for i in range(-9, 10):
    for j in range(-6, 7):
        x, y = W_ / 2 + i * 42 + (j % 2) * 21, H_ / 2 + j * 30
        if 96 < x < W_ - 96 and 96 < y < H_ - 96: gem(x, y, 8, (GOLD, WINE))
gem(W_ / 2, H_ / 2, 150, (CREAM, NAVY, NAVY, GOLD, WINE, WINE, CREAM, NAVY, GOLD), 1.5)
for s in (-1, 1): gem(W_ / 2 + s * 212, H_ / 2, 52, (CREAM, NAVY, GOLD, WINE)); gem(W_ / 2, H_ / 2 + s * 40, 22, (CREAM, WINE, GOLD), 1.5)
a = np.asarray(im, float); a = a * (1 + R.normal(size=(H_, W_, 1)) * .07) * (1 + .05 * np.sin(np.arange(H_) * math.pi / 1.5))[:, None, None]; Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(OUT / 'rug.webp', quality=80, method=6)
# cloth — 0.5 м: рогожка, білою; колір дає тон вершин
c = flat((206, 206, 206)); c = c * (1 + .10 * np.sin(xx / N * math.tau * 64) * np.sign(np.sin(yy / N * math.tau * 32)) + .09 * np.sin(yy / N * math.tau * 64) + .05 * noise(1.4))[..., None]
fabric.save(c, OUT / 'cloth.webp', 512, 74)
print({p.name: p.stat().st_size >> 10 for p in OUT.iterdir()})
