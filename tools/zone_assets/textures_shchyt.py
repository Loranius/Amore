"""Фактури щита керування: атлас приладів, мнемотабло каналів, круг сельсинів, підлога, фарба панелей.

    python tools/zone_assets/textures_shchyt.py <тека виходу>

Кожна картинка — у двох часах: `…2` ціла (за фото третього щита, близнюка четвертого), без двійки — сьогоднішня
(за фото четвертого). Прилади в обох стоять на тих самих місцях атласу `GEAR`, тож у видошукачі щит не «стрибає».
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).parent))
import fabric  # noqa: E402
from fabric import N, flat, grain, mix, noise, plates, smooth  # noqa: E402

A = 2048  # сторона атласу; малюємо вдвічі більшим
# Назва: (x, y, ширина, висота) у пікселях атласу. Метри кожного приладу — у `shchyt.py`.
GEAR = dict(
    mimic0=(0, 0, 340, 640), mimic1=(344, 0, 340, 640), mimic2=(688, 0, 340, 640), mimic3=(1032, 0, 340, 640), slim0=(1376, 0, 176, 640), slim1=(1556, 0, 176, 640), small=(1736, 0, 308, 420), lamps=(1736, 424, 308, 100), strip=(1736, 528, 308, 112),
    alarm0=(0, 648, 300, 300), alarm1=(304, 648, 300, 300), alarm2=(608, 648, 300, 300), scales0=(912, 648, 460, 300), scales1=(1376, 648, 460, 300), dial=(1840, 648, 200, 200),
    rec0=(0, 956, 164, 368), rec1=(168, 956, 164, 368), rec2=(336, 956, 164, 368), twin0=(504, 956, 300, 300), twin1=(808, 956, 300, 300), tv=(1112, 956, 368, 368), clock=(1484, 956, 368, 368), pad=(1856, 956, 188, 368),
    keys0=(0, 1332, 680, 420), keys1=(684, 1332, 680, 420), field=(1368, 1332, 676, 420), hole0=(0, 1760, 300, 284), hole1=(304, 1760, 164, 284), hole2=(472, 1760, 460, 284),
)


class Pen:
    """Прямокутник атласу: координати — частки, лінії — пікселі атласу."""

    def __init__(self, d, box, seed): (self.x, self.y, self.w, self.h), self.d, self.r = [v * 2 for v in box], d, np.random.default_rng(seed)

    def p(self, u, v): return self.x + u * self.w, self.y + v * self.h

    def rect(self, u0, v0, u1, v1, c): self.d.rectangle([*self.p(u0, v0), *self.p(u1, v1)], fill=tone(c))

    def line(self, pts, c, w=3): self.d.line([self.p(*q) for q in pts], fill=tone(c), width=int(w * 2), joint='curve')

    def disc(self, u, v, r, c): x, y = self.p(u, v); r *= self.w; self.d.ellipse([x - r, y - r, x + r, y + r], fill=tone(c))


tone = lambda c: tuple(int(max(0, min(255, v))) for v in c)
vary = lambda r, c, s=.08: np.array(c) * r.uniform(1 - s, 1 + s)


def mimic(p, new, cols, rows, seed):
    """Світлове табло мнемосхеми: шибки в рамі, по них — труби, засувки, насоси."""
    r = np.random.default_rng(seed); frame = (58, 60, 56) if new else (96, 82, 66); p.rect(0, 0, 1, 1, frame); m = .035; gap = .012; W, H = (1 - 2 * m) / cols, (1 - 2 * m * p.w / p.h) / rows; top = m * p.w / p.h; gone = []
    for i in range(cols):
        for j in range(rows):
            u0, v0 = m + i * W + gap, top + j * H + gap * p.w / p.h; u1, v1 = m + (i + 1) * W - gap, top + (j + 1) * H - gap * p.w / p.h
            if not new and p.r.random() < .16: p.rect(u0, v0, u1, v1, (24, 22, 19)); gone.append((u0, v0, u1, v1)); [p.line([(u0, v0 + (v1 - v0) * q), (u1, v0 + (v1 - v0) * q)], (58, 48, 38), 1.5) for q in (.25, .5, .75)]; continue
            p.rect(u0, v0, u1, v1, vary(p.r, (74, 86, 76) if new else (150, 158, 138), .05 if new else .12))
    hues = [(210, 214, 190), (214, 96, 70), (120, 190, 120), (214, 190, 96), (120, 170, 200)] if new else [(112, 116, 100), (134, 98, 80), (104, 122, 100), (140, 128, 92), (104, 118, 122)]
    for _ in range(cols * 2 + 1):
        u, v = r.uniform(.12, .88), r.uniform(.06, .62); c = hues[r.integers(len(hues))]; pts = [(u, v)]
        for _ in range(r.integers(3, 6)): u, v = (np.clip(r.uniform(.1, .9), .1, .9), v) if len(pts) % 2 else (u, min(.95, v + r.uniform(.1, .26))); pts.append((u, v))
        p.line(pts, c, 2.4)
        for q in pts[1:]:
            k = r.integers(3); s = .035
            if k == 0: p.disc(*q, s, c); p.disc(*q, s * .55, (52, 60, 54) if new else (92, 92, 80))
            elif k == 1: x, y = p.p(*q); s = s * p.w; p.d.polygon([(x - s, y - s * .7), (x + s, y + s * .7), (x + s, y - s * .7), (x - s, y + s * .7)], fill=tone(c))
            else: p.rect(q[0] - s, q[1] - s * .5, q[0] + s, q[1] + s * .5, c)
    for g in gone: p.rect(*g, (24, 22, 19)); p.line([(g[0], g[3]), (g[2], (g[1] + g[3]) / 2)], (74, 58, 42), 2)


def alarm(p, new, seed, cols=4, rows=6):
    """Табло сигналів: рядки підписаних шибок, кілька світяться."""
    r = np.random.default_rng(seed); p.rect(0, 0, 1, 1, (70, 72, 66) if new else (88, 76, 60)); tilt = p.r.random()
    for i in range(cols):
        for j in range(rows):
            q = r.random(); lit = (242, 238, 220) if q < .8 else (246, 214, 96) if q < .93 else (236, 120, 92)
            c = lit if new else ((206, 176, 62) if p.r.random() < .55 + .25 * (tilt - .5) else (188, 182, 156)) if p.r.random() < .8 else (34, 30, 25); c = vary(p.r, c, .04 if new else .14); u0, v0, u1, v1 = (i + .06) / cols, (j + .1) / rows, (i + .94) / cols, (j + .9) / rows; p.rect(u0, v0, u1, v1, c)
            if c[0] > 60: [p.line([(u0 + (u1 - u0) * .12, v0 + (v1 - v0) * y), (u0 + (u1 - u0) * r.uniform(.5, .9), v0 + (v1 - v0) * y)], c * .5, 1.4) for y in (.34, .66)]


def recorder(p, new, seed):
    """Самописець: чорний корпус, стрічка зі слідом пера, шкала вгорі."""
    r = np.random.default_rng(seed); p.rect(0, 0, 1, 1, (34, 36, 38) if new else (48, 42, 36)); p.rect(.1, .05, .9, .2, (222, 218, 200) if new else (150, 142, 118)); [p.line([(u, .08), (u, .13 if i % 2 else .17)], (40, 40, 40), 1.4) for i, u in enumerate(np.linspace(.16, .84, 11))]; u = r.uniform(.3, .7); p.line([(u, .06), (u, .19)], (214, 60, 40), 2.4)
    if not new and p.r.random() < .6: p.rect(.1, .26, .9, .82, (20, 18, 16)); p.line([(.14, .8), (.5, .4), (.8, .7)], (84, 66, 46), 2)
    else: p.rect(.1, .26, .9, .82, (72, 116, 132) if new else (92, 100, 92)); p.rect(.18, .30, .82, .78, (216, 220, 204) if new else (140, 136, 112)); y = np.linspace(.31, .77, 26); p.line(list(zip(.5 + .18 * np.sin(y * 21 + seed) * r.uniform(.4, 1) + r.normal(0, .015, 26), y)), (44, 74, 150) if new else (92, 88, 84), 2)
    p.rect(.3, .88, .7, .94, (150, 150, 144) if new else (90, 80, 66))


def dial(p, u, v, s, new, value, needle=(30, 30, 30)):
    """Квадратний прилад зі шкалою-дугою; `s` — половина сторони в частках ширини."""
    k = p.w / p.h; p.rect(u - s, v - s * k, u + s, v + s * k, (38, 40, 40) if new else (54, 46, 38)); face = (232, 230, 216) if new else (150, 144, 122); p.rect(u - s * .86, v - s * .86 * k, u + s * .86, v + s * .5 * k, face); P = lambda a, q: (u + math.sin(a) * s * q, v + (.38 - math.cos(a) * q) * s * k)
    p.line([P(a, 1.02) for a in np.linspace(-.85, .85, 12)], (60, 60, 60), 1.6); [p.line([P(a, .92), P(a, 1.06)], (40, 40, 40), 1.4) for a in np.linspace(-.85, .85, 9)]; a = -.8 + 1.6 * value; p.line([P(a, .1), P(a, .98)], needle, 2)


def twin(p, new, seed): r = np.random.default_rng(seed); p.rect(0, 0, 1, 1, (104, 106, 98) if new else (118, 108, 90)); [dial(p, u, v, .225, new, r.random()) if new or p.r.random() > .3 else p.rect(u - .22, v - .22, u + .22, v + .22, (22, 20, 17)) for u in (.25, .75) for v in (.25, .75)]


def scales(p, new, seed):
    """Вузькі шкали пульта рядами, під ними — жовті й зелені кнопки-лампи."""
    r = np.random.default_rng(seed); p.rect(0, 0, 1, 1, (96, 101, 98) if new else (128, 122, 106))
    for i in range(7):
        u0, u1 = (i + .1) / 7, (i + .9) / 7
        for j in range(3):
            v0 = .05 + j * .235; v1 = v0 + .2
            if not new and p.r.random() < .3: p.rect(u0, v0, u1, v1, (22, 20, 17)); continue
            p.rect(u0, v0, u1, v1, (40, 42, 42) if new else (52, 46, 38)); p.rect(u0 + .012, v0 + .02, u1 - .012, v1 - .02, (236, 234, 220) if new else (152, 146, 122)); [p.line([(u0 + .03, y), (u0 + .055, y)], (50, 50, 50), 1.2) for y in np.linspace(v0 + .035, v1 - .035, 6)]; y = r.uniform(v0 + .04, v1 - .04); p.line([(u0 + .02, y), (u1 - .02, y)], (206, 62, 44) if new else (96, 72, 58), 2.4)
        for v0, c in ((.78, (232, 206, 74)), (.89, (120, 178, 96))): c = c if r.random() < .75 else (226, 226, 214); p.rect(u0 + .008, v0, u1 - .008, v0 + .085, vary(p.r, c if new else (np.array(c) * .45 + 50), .1)) if new or p.r.random() > .25 else p.rect(u0 + .008, v0, u1 - .008, v0 + .085, (26, 23, 20))


def keys(p, new, seed):
    """Плата під ключі: підписи, гнізда, лампи. Самі ручки — тілами, на вузлах `KEYS`."""
    r = np.random.default_rng(seed); c = (70, 82, 94) if new else (112, 110, 100); p.rect(0, 0, 1, 1, c); p.line([(.01, .01), (.99, .01), (.99, .99), (.01, .99), (.01, .01)], np.array(c) * .7, 2)
    for i in range(8):
        for j in range(4):
            u, v = (i + .5) / 8, (j + .72) / 4; p.disc(u, v, .026, (30, 32, 34) if new else (40, 35, 30)); p.rect(u - .036, v - .135, u + .036, v - .085, (224, 222, 208) if new else (150, 142, 120)); p.disc(u - .02, v - .155, .008, [(236, 90, 60), (120, 220, 120), (240, 220, 130)][r.integers(3)] if new else (66, 56, 46)); p.disc(u + .02, v - .155, .008, [(120, 220, 120), (90, 96, 92)][r.integers(2)] if new else (66, 56, 46))


def field(p, new):
    """Набірне поле каналів на столі: шестикутна пляма кнопок."""
    c = (74, 84, 94) if new else (118, 116, 106); p.rect(0, 0, 1, 1, c); hues = [(236, 232, 196), (214, 206, 120), (150, 190, 120), (226, 226, 220)]; r = np.random.default_rng(9); k = p.w / p.h
    for i in range(30):
        for j in range(19):
            u, v = (i + .5 + .5 * (j % 2)) / 31, (j + .8) / 20.4
            if abs(u - .5) * 1.05 + abs(v - .5) * .5 > .56: continue
            if new or p.r.random() > .16: p.disc(u, v, .0135, vary(p.r, hues[r.integers(4)] if new else (168, 160, 138), .06 if new else .2)); p.disc(u, v, .006, (120, 118, 100) if new else (92, 84, 70))
            else: p.disc(u, v, .0135, (26, 23, 20))


def tv(p, new):
    p.rect(0, 0, 1, 1, (44, 46, 46) if new else (66, 58, 48)); q = [(.1, .16), (.16, .1), (.84, .1), (.9, .16), (.9, .84), (.84, .9), (.16, .9), (.1, .84)]; p.d.polygon([p.p(*v) for v in q], fill=(52, 96, 126) if new else (18, 17, 16))
    if new: p.line([(.5, .2), (.5, .8)], (150, 200, 216), 2); p.line([(.2, .5), (.8, .5)], (150, 200, 216), 2); [p.line([(.5 + math.cos(a) * s, .5 + math.sin(a) * s) for a in np.linspace(0, math.tau, 30)], (150, 200, 216), 2) for s in (.12, .24)]
    else: p.line([(.2, .84), (.46, .5), (.4, .2)], (70, 60, 48), 2)


def clock(p, new):
    """Десята з чвертю хвилин: ніякої відомої години, просто ранкова зміна."""
    p.disc(.5, .5, .5, (150, 152, 148) if new else (92, 74, 56)); p.disc(.5, .5, .45, (240, 238, 226) if new else (164, 154, 128)); P = lambda t, q: (.5 + math.sin(t * math.tau) * q, .5 - math.cos(t * math.tau) * q); ink = (30, 32, 34) if new else (60, 50, 40)
    [p.line([P(i / 12, .33 if i % 3 else .30), P(i / 12, .41)], ink, 4 if i % 3 else 8) for i in range(12)]; p.line([P(10.25 / 12, -.05), P(10.25 / 12, .22)], ink, 9); p.line([P(.25, -.06), P(.25, .34)], ink, 6); p.disc(.5, .5, .03, ink)


def pad(p, new):
    p.rect(0, 0, 1, 1, (222, 218, 204) if new else (142, 134, 112)); [p.rect(.1 + i * .28, .08 + j * .11, .3 + i * .28, .16 + j * .11, (70, 72, 74) if new else (54, 48, 40)) for i in range(3) for j in range(8)]


def hole(p, seed):
    """Порожнє гніздо: темрява, дроти, вухо кріплення."""
    p.rect(0, 0, 1, 1, (104, 92, 74)); p.rect(.04, .04, .96, .96, (17, 15, 13)); r = np.random.default_rng(seed)
    for _ in range(7): u = r.uniform(.1, .9); v = np.linspace(.05, r.uniform(.5, .94), 9); p.line(list(zip(u + np.cumsum(r.normal(0, .035, 9)), v)), [(96, 60, 38), (70, 74, 62), (110, 98, 72), (52, 46, 42)][r.integers(4)], 2.2)


def gear(new):
    im = Image.new('RGB', (A * 2, A * 2), (104, 104, 96) if new else (120, 112, 96)); d = ImageDraw.Draw(im); at = {n: Pen(d, b, 100 + i) for i, (n, b) in enumerate(GEAR.items())}
    for i in range(4): mimic(at[f'mimic{i}'], new, (3, 3, 2, 3)[i], (5, 4, 4, 5)[i], 30 + i)
    for i in range(2): mimic(at[f'slim{i}'], new, 1, 4, 40 + i); scales(at[f'scales{i}'], new, 50 + i); twin(at[f'twin{i}'], new, 60 + i); keys(at[f'keys{i}'], new, 70 + i)
    for i in range(3): alarm(at[f'alarm{i}'], new, 80 + i); recorder(at[f'rec{i}'], new, 90 + i)
    mimic(at['small'], new, 3, 3, 46); alarm(at['lamps'], new, 86, 8, 2); alarm(at['strip'], new, 87, 6, 2); at['dial'].rect(0, 0, 1, 1, (38, 40, 40)); dial(at['dial'], .5, .5, .47, new, .4); tv(at['tv'], new); clock(at['clock'], new); pad(at['pad'], new); field(at['field'], new); [hole(at[f'hole{i}'], 95 + i) for i in range(3)]
    return np.asarray(im.resize((A, A), Image.LANCZOS), float)


def dirty(c, n, dust, drip, seed=0):
    """Сорок років зверху: порох латками й бурі патьоки вниз."""
    big = lambda a: np.asarray(Image.fromarray(a.astype('f')).resize((n, n), Image.BICUBIC)); a = big(noise(1.7) + .4 * noise(.9)); run = big(nd.gaussian_filter1d(noise(1.3, 1, .12), 5, axis=0)); c = mix(c, (140, 128, 104), dust * smooth(a, -.4, 1.7)); c = mix(c, (96, 62, 36), drip * smooth(run, .9, 2.3)); return c + np.random.default_rng(seed).normal(size=(n, n, 1)) * 4


# ── Круги: канали реактора й сельсини ─────────────────────
def board(new, cells, draw):
    n = 2048; im = Image.new('RGB', (n, n), (150, 146, 118) if new else (132, 124, 102)); d = ImageDraw.Draw(im); r = np.random.default_rng(5); s = n / cells
    for i in range(cells):
        for j in range(cells):
            u, v = i + .5 - cells / 2, j + .5 - cells / 2
            if math.hypot(u, v) < cells / 2 - .4: draw(d, r, i, j, (i + .5) * s, (j + .5) * s, s)
    return np.asarray(im.resize((1024, 1024), Image.LANCZOS), float)


def channel(new):
    """Мнемотабло: канал — квадратик; стрижні — кольорові, з кроком чотири навскоси."""
    def draw(d, r, i, j, x, y, s):
        rod = (i + j) % 4 == 0 and (i - j) % 4 == 0; c = [(222, 74, 58), (238, 206, 84), (96, 150, 214)][(i // 2 + j // 4) % 3] if rod else (120, 176, 108) if (i * 7 + j * 5) % 11 else (232, 230, 196)
        if not new: c = (22, 20, 17) if r.random() < (.34 if rod else .10) else np.array(c) * .30 + (92, 86, 68) + r.normal(0, 9)
        h = s * (.40 if rod else .33); d.rectangle([x - h, y - h, x + h, y + h], fill=tone(np.array(c) * .62)); h *= .72; d.rectangle([x - h, y - h, x + h, y + h], fill=tone(c))
    return board(new, 48, draw)


def selsyn(new):
    """Положення стрижнів: круглі білі шкали зі стрілкою."""
    def draw(d, r, i, j, x, y, s):
        h = s * .44; ring = (46, 48, 48) if new else (70, 60, 48); d.ellipse([x - h, y - h, x + h, y + h], fill=ring); a = r.uniform(-.7, .7) + math.pi * .75
        if not new and r.random() < .42: h *= .84; d.ellipse([x - h, y - h, x + h, y + h], fill=(18, 16, 14)); return
        h *= .84; face = (236, 234, 220) if new else tone(np.array((158, 150, 126)) * r.uniform(.8, 1.1)); d.ellipse([x - h, y - h, x + h, y + h], fill=face); [d.line([x + math.cos(t) * h * .74, y + math.sin(t) * h * .74, x + math.cos(t) * h * .94, y + math.sin(t) * h * .94], fill=(60, 60, 58), width=4) for t in np.linspace(.6, 5.6, 11)]; d.line([x - math.cos(a) * h * .3, y - math.sin(a) * h * .3, x + math.cos(a) * h * .8, y + math.sin(a) * h * .8], fill=(200, 56, 40) if new else (92, 60, 44), width=9)
    return board(new, 17, draw)


# ── Підлога ───────────────────────────────────────────────
def marble(new):
    """Битий мармур, 3 м: великі світлі уламки в темному розчині."""
    r = np.random.default_rng(17); p = [r.random(2) * N]
    while len(p) < 74:  # найкращий кандидат: уламки схожі за розміром, але не ґраткою
        q = r.random((14, 2)) * N; d = np.abs(q[:, None] - np.array(p)[None]); d = np.minimum(d, N - d); p.append(q[np.argmax(np.hypot(d[..., 0], d[..., 1]).min(1))])
    p = np.array(p); T = np.concatenate([p + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)]); yy, xx = np.mgrid[0:N, 0:N]; q = np.stack([xx, yy], -1).reshape(-1, 2) + np.stack([noise(2.6) * 3, noise(2.6) * 3], -1).reshape(-1, 2); d, i = cKDTree(T).query(q, k=2); a, b = T[i[:, 0]], T[i[:, 1]]; e = np.abs(((a + b) / 2 - q) * (b - a)).sum(1) * 0 + np.abs((((a + b) / 2 - q) * (b - a)).sum(1)) / np.linalg.norm(b - a, axis=1); e = e.reshape(N, N); ident = (i[:, 0] % len(p)).reshape(N, N)
    tint = np.array([(222, 217, 206), (206, 199, 186), (228, 222, 208), (196, 192, 184), (214, 204, 184)])[r.integers(0, 5, len(p))] * r.uniform(.94, 1.04, (len(p), 1)); c = tint[ident]; vein = np.abs(noise(2.1)) < .05; c = mix(c, (170, 162, 150), .5 * nd.gaussian_filter(vein.astype(float), 1.1)); c = c + noise(1.4)[..., None] * 3
    grit = flat((118, 108, 94)) + noise(.5)[..., None] * 16; c = mix(c, (0, 0, 0), 0 * e); line = smooth(e, 3.2, 6.0); return grit * (1 - line[..., None]) + c * line[..., None]


def bare():
    """Сьогодні, 4 м: стяжка, порох, сліди плитки, вапняні плями."""
    c = flat((160, 148, 122)) + noise(1.7)[..., None] * 10 + noise(.8)[..., None] * 6; yy, xx = np.mgrid[0:N, 0:N]; w = noise(2.4) * 2; d = np.minimum(np.abs((xx + w) % 128 - 64), np.abs((yy + w) % 128 - 64)); c = mix(c, (92, 82, 64), .34 * np.exp(-(d / 1.8) ** 2) * smooth(noise(1.8), -.7, .9)); c = mix(c, (176, 166, 140), .55 * smooth(noise(1.9) + .3 * noise(.8), .5, 1.8)); c = mix(c, (78, 66, 50), .6 * smooth(noise(2.0), .7, 2.0)); c = mix(c, (206, 198, 176), .5 * smooth(noise(1.1), 1.7, 2.5)); return mix(c, (60, 52, 40), .5 * plates(26, 2.2, 7))


def steel():
    """Фарба панелей сьогодні, 2 м: сіра, вигоріла, з іржавими патьоками й відлущеннями."""
    c = flat((166, 160, 144)) + noise(1.8)[..., None] * 6 + noise(.8)[..., None] * 3; c = mix(c, (118, 108, 88), .5 * smooth(noise(2.0, 1, .3), .2, 1.7)); run = nd.gaussian_filter1d(noise(1.3, 1, .10), 7, axis=0, mode='wrap'); c = mix(c, (134, 80, 44), .8 * smooth(run, .55, 1.9)); peel = smooth(noise(1.6), 1.3, 1.55); c = mix(c, (92, 66, 46), .9 * peel); return mix(c, (190, 184, 164), .5 * smooth(np.roll(peel, 3, 0) - peel, .1, .8))


if __name__ == '__main__':
    OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
    def put(c, name, q): Image.fromarray(np.clip(c, 0, 255).astype('uint8')).save(OUT / f'{name}.webp', quality=q, method=6)
    put(gear(True), 'gear2', 82); put(dirty(gear(False), A, .5, .5), 'gear', 74); put(channel(True), 'channels2', 84); put(dirty(channel(False), 1024, .5, .45), 'channels', 76); put(selsyn(True), 'selsyn2', 82); put(dirty(selsyn(False), 1024, .4, .4), 'selsyn', 76)
    fabric.save(marble(True), OUT / 'marble.webp', 1024, 80); fabric.save(grain(bare(), 4), OUT / 'bare.webp', 1024, 74); fabric.save(grain(steel(), 3), OUT / 'steel.webp', 1024, 72)
    print({p.name: p.stat().st_size >> 10 for p in OUT.iterdir()})
