"""Коридор 217/2: сьогодні (`now`, за фотографією ДСП «Чорнобильська АЕС») і цілий (`then`).

    python tools/zone_assets/noha.py <тека> build now|then
    python tools/zone_assets/noha.py <тека> bake <розмір> <зразків> now|then
    python tools/zone_assets/noha.py <тека> pack <тека гри>

Осі — метри: x — від західної стіни до східної, y — з глухого краю на північ, z угору. Гравець іде з півночі на
південь, як ішли ті, хто її знайшов. Креслення у відкритому доступі нема: розміри знято з фото на око.
"""
import json
import math
import sys
from pathlib import Path

import bpy  # noqa: F401  — з ним приходить mathutils
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from indoors import Loose, arrays, bar, lathe, pillow, shone  # noqa: E402
from kit import SIZES, Frame, Kit, pack as chart  # noqa: E402
from packing import Packer  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'; NEW = EPOCH == 'then'
LOCAL = HERE / '../../src/features/zone/locations'; PLACES = json.loads((LOCAL / 'noha/places.json').read_text())
SIZES.update(soot=4, ash=3, metlakh=1.6, slab=4, steel=2, rust=2, wood=2, white=1, corium=1)
X0, Y0, X1, Y1 = PLACES['hall']; TOP = PLACES['height']; NX, NY = PLACES['nose']; COL = PLACES['column'] / 2; S0, S1 = PLACES['stairs']; FX, FY = PLACES['foot']['at']
WORLD = Frame((0, 0), (1, 0)); WEST, EAST, NORTH = Frame((X0, NY), (0, 1)), Frame((X1, Y1), (0, -1)), Frame((X0, Y1), (1, 0)); DEEP, NOSE, CHEEK = Frame((X1, Y0), (-1, 0)), Frame((NX, NY), (-1, 0)), Frame((NX, Y0), (0, 1))
OIL, LIME = (.40, .56, .52), (.88, .87, .81)
IRON, ZINC, BLACK = (.30, .17, .11), (.52, .54, .55), (.055, .05, .05)
R = np.random.default_rng(71 if NEW else 70); rad = math.radians
SHEET = 2048; TALL = 1560  # рядки карти світла: знизу — грані, зверху — ліплення


# ── Стіни ─────────────────────────────────────────────────
def grid(k, f, a0, a1, z0, z1, mat, tint=1.0, holes=(), step=.85, d=0.0):
    """Стіна клітинками: кіпоть лягає тоном вершин, тож граням потрібні вершини."""
    A = [a0, a1, *[v for h in holes for v in h[:2]]]; Z = [z0, z1, *[v for h in holes for v in h[2:4]]]
    def cut(v): v = sorted(set(v)); return [q for p, n in zip(v, v[1:]) for q in np.linspace(p, n, max(1, round((n - p) / step)) + 1)[:-1]] + [v[-1]]
    A, Z = cut(A), cut(Z)
    for a, b in zip(A, A[1:]):
        for y, z in zip(Z, Z[1:]):
            if not any(h[0] < (a + b) / 2 < h[1] and h[2] < (y + z) / 2 < h[3] for h in holes): k.face([f(a, d, y), f(b, d, y), f(b, d, z), f(a, d, z)], mat, tint)


def side(k, f, width, holes=()):
    """Одна стіна: сьогодні — кіпоть, тоді — олійна панель, лінія й побілка."""
    if not NEW: grid(k, f, 0, width, 0, TOP, 'soot', holes=holes); return
    low = [(*h[:2], h[2], min(h[3], 1.6)) for h in holes]; high = [(*h[:2], 1.6, h[3]) for h in holes if h[3] > 1.6]
    grid(k, f, 0, width, 0, 1.6, 'white', OIL, low, 4); grid(k, f, 0, width, 1.6, TOP, 'white', LIME, high, 4)
    edges = [0, *[v for h in holes for v in h[:2]], width]
    for a, b in zip(edges[::2], edges[1::2]): k.box(f, a, b, -.004, 0, 1.585, 1.615, 'white', (.20, .34, .32), skip='k'); k.box(f, a, b, -.02, 0, 0, .12, 'white', (.42, .24, .17), skip='kb')


def level(k, x0, x1, y0, y1, z, mat, up, tint=1.0, step=.85):
    n, m = (max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step))) if not NEW else (max(1, round((x1 - x0) / 3)), max(1, round((y1 - y0) / 4)))
    for i in range(n):
        for j in range(m): a, b, c, d = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, y0 + (y1 - y0) * j / m, y0 + (y1 - y0) * (j + 1) / m; q = [(a, c, z), (b, c, z), (b, d, z), (a, d, z)]; k.face(q if up else q[::-1], mat, tint)


def shell(k):
    floor, roof = ('metlakh', 'white') if NEW else ('ash', 'soot'); lid = (.86, .86, .82) if NEW else (.62, .60, .58)
    for box in ((X0, X1, NY, Y1), (NX, X1, Y0, NY)): level(k, *box, 0, floor, True); level(k, *box, TOP, roof, False, lid)
    side(k, WEST, Y1 - NY); side(k, NORTH, X1 - X0); side(k, DEEP, X1 - NX); side(k, NOSE, NX - X0); side(k, CHEEK, NY - Y0); side(k, EAST, Y1 - Y0, [(Y1 - S1, Y1 - S0, 0, 2.2)])
    # Сходи вниз, у 017/2: проріз, марш і темрява.
    f = Frame((X1, S1), (0, -1)); w = S1 - S0; m = 'white' if NEW else 'soot'; t = LIME if NEW else (.55, .52, .5); deep = 3.2; drop = 1.7
    k.face([f(0, 0, 2.2), f(0, 0, -drop), f(0, deep, -drop), f(0, deep, 2.2)], m, t); k.face([f(w, 0, -drop), f(w, 0, 2.2), f(w, deep, 2.2), f(w, deep, -drop)], m, t); k.face([f(0, deep, 2.2), f(w, deep, 2.2), f(w, 0, 2.2), f(0, 0, 2.2)], m, t); k.face([f(0, deep, -drop), f(w, deep, -drop), f(w, deep, 2.2), f(0, deep, 2.2)], 'white', (.30, .34, .32) if NEW else (.03, .028, .026))
    for i in range(9): d = .35 + i * .3; z = -i * .18; k.face([f(0, d - .3 - (.05 if i == 0 else 0), z), f(w, d - .3 - (.05 if i == 0 else 0), z), f(w, d, z), f(0, d, z)], 'slab', .9 if NEW else .6); k.face([f(0, d, z), f(w, d, z), f(w, d, z - .18), f(0, d, z - .18)][::-1], 'slab', .7 if NEW else .45)
    r = (.24, .38, .36) if NEW else IRON; k.tube([f(.08, .05, .95), f(.08, .5, .95), f(.08, 2.7, -.45)], .022, 'paint', 6, r); [k.tube([f(.08, d, z), f(.08, d, z + .95)], .016, 'paint', 5, r, False) for d, z in ((.08, 0), (1.25, -.72), (2.6, -1.40))]
    k.box(f, -.09, 0, -.025, 0, 0, 2.29, 'paint', r, skip='kb'); k.box(f, w, w + .09, -.025, 0, 0, 2.29, 'paint', r, skip='kb'); k.box(f, 0, w, -.025, 0, 2.2, 2.29, 'paint', r, skip='k')
    for x, y in PLACES['columns']:
        q = Frame((x - COL, y - COL), (1, 0))
        for f in (Frame((x - COL, y - COL), (1, 0)), Frame((x + COL, y - COL), (0, 1)), Frame((x + COL, y + COL), (-1, 0)), Frame((x - COL, y + COL), (0, -1))):
            if NEW: grid(k, f, 0, 2 * COL, 0, 1.6, 'white', OIL, step=4); grid(k, f, 0, 2 * COL, 1.6, TOP, 'white', LIME, step=4); k.box(f, 0, 2 * COL, -.004, 0, 1.585, 1.615, 'white', (.20, .34, .32), skip='k')
            else: grid(k, f, 0, 2 * COL, 0, TOP, 'soot', 1.1)
        k.box(q, 0, 2 * COL, -.0, 2 * COL, TOP - .4, TOP, 'slab' if not NEW else 'white', .8 if not NEW else LIME, skip='tfklr')
    # Ребра плити впоперек коридору.
    for y in (6.3, 10.2, 14.3, 18.4, 22.4): k.box(Frame((X0, y - .2), (1, 0)), 0, X1, 0, .4, TOP - .42, TOP, 'white' if NEW else 'soot', LIME if NEW else (.72, .7, .68), skip='tlr')


# ── Труби ─────────────────────────────────────────────────
def torn(k, path, r, length=1.5):
    """Ізольована труба вздовж ламаної. Сьогодні обшивку місцями здерто до іржі, краї — лахміттям."""
    P = [np.array(p, float) for p in path]
    for p, q in zip(P, P[1:]):
        L = np.linalg.norm(q - p); t = (q - p) / L; n = max(1, round(L / length)); cut = np.linspace(0, L, n + 1)
        if not NEW: k.tube([p, q], r * .66, 'rust', 9, .85, False)
        for a, b in zip(cut, cut[1:]):
            if NEW: k.tube([p + t * a, p + t * b], r, 'white', 14, (.84, .84, .80), False); k.tube([p + t * (b - .03), p + t * (b + .03)], r * 1.03, 'paint', 14, (.62, .64, .65)); continue
            if R.random() < .34: continue
            a0, b0 = a + R.uniform(0, .22), b - R.uniform(0, .22); k.tube([p + t * a0, p + t * b0], r * R.uniform(.96, 1.03), 'steel', 12, np.array((.80, .76, .70)) * R.uniform(.55, .95)); k.tube([p + t * (b0 - .05), p + t * (b0 + .01)], r * 1.05, 'paint', 12, IRON)
            for _ in range(R.integers(0, 3)):  # клапоть обшивки звисає
                s = p + t * R.uniform(a0, b0); w = R.uniform(.06, .16); h = R.uniform(.18, .5); u = t * w; low = np.array((R.normal(0, .06), R.normal(0, .06), -h)); q0 = s + (0, 0, -r * .9); z = [q0 - u, q0 + u, q0 + u * .7 + low, q0 - u * .3 + low * .8]; k.face(z, 'steel', .5); k.face([z[0], *z[:0:-1]], 'steel', .42)


def pipes(k):
    y0 = 5.4
    torn(k, [(.62, Y1, 3.30), (.62, y0, 3.30)], .32); torn(k, [(.62, y0, 3.30), (0, y0 - .01, 3.30)], .32, 3); torn(k, [(1.35, Y1, 3.62), (1.35, NY, 3.62)], .19, 2.1); k.tube([(1.82, Y1, 3.74), (1.82, NY, 3.74)], .07, 'white' if NEW else 'rust', 8, (.30, .46, .62) if NEW else .8, False); k.tube([(2.05, Y1, 3.74), (2.05, NY, 3.74)], .05, 'white' if NEW else 'rust', 8, (.70, .28, .20) if NEW else .6, False)
    for y in np.arange(7.4, Y1, 2.9):  # підвіски
        t = (.5, .52, .52) if NEW else IRON; k.box(Frame((0, y), (1, 0)), .15, 2.2, -.03, .03, 2.90, 2.96, 'paint', t); [k.tube([(x, y, 2.96), (x, y, TOP)], .014, 'paint', 5, t, False) for x in (.17, 1.08, 2.18)]
    for i, y in enumerate(PLACES['valves']):  # паророзподільні стояки із засувками
        t = (.80, .80, .76) if NEW else .8; m = 'white' if NEW else 'rust'; x = .55; k.tube([(x, y, 0), (x, y, 3.0)], .10, m, 10, t, False); lathe(k, WORLD, x, y, .86, [(.10, 0), (.17, .02), (.17, .06), (.13, .08), (.16, .22), (.13, .36), (.17, .38), (.17, .42), (.10, .44)], 'paint', (.26, .42, .40) if NEW else (.20, .12, .08), 14); k.tube([(x, y, 1.08), (x + .30, y, 1.08)], .045, 'paint', 8, (.26, .42, .40) if NEW else (.20, .12, .08)); k.tube([(x + .30, y, 1.08), (x + .52, y, 1.08)], .016, 'paint', 6, ZINC)
        if not NEW and i == 1: continue
        w = [(x + .50, y + math.cos(a) * .19, 1.08 + math.sin(a) * .19) for a in np.linspace(0, math.tau, 17)]; t = (.74, .16, .12) if NEW else (.24, .10, .07); k.tube(w, .017, 'paint', 6, t, False); [k.tube([w[j], w[j + 8]], .012, 'paint', 5, t, False) for j in (0, 3, 6)]
    # Кабельні лотки під стелею східної стіни.
    for z in (3.05, 3.45):
        t = (.48, .50, .50) if NEW else (.22, .14, .10); k.box(EAST, .1, Y1 - 5.0 if z < 3.2 else Y1 - NY, -.52, -.04, z, z + .015, 'paint', t); k.box(EAST, .1, Y1 - 5.0 if z < 3.2 else Y1 - NY, -.52, -.505, z, z + .06, 'paint', t)
        for i in range(5):
            d = -.45 + i * .085; r = R.uniform(.016, .032); end = (Y1 - 5.0 if z < 3.2 else Y1 - NY) - R.uniform(.0, .3); c = [(.12, .12, .13), (.30, .31, .33), (.12, .12, .13), (.40, .28, .16), (.16, .20, .26)][i]; pts = [EAST(a, d + (0 if NEW else R.normal(0, .02)), z + .02 + r + (0 if NEW else abs(R.normal(0, .02)))) for a in np.linspace(.1, end, 14)]; k.tube(pts, r, 'paint', 5, np.array(c) * (1 if NEW else .6), True)
    for y in np.arange(4.2, Y1, 2.2): k.box(Frame((X1 - .56, y), (1, 0)), 0, .56, -.02, .02, 3.0, 3.05, 'paint', (.48, .50, .50) if NEW else IRON); k.box(Frame((X1 - .56, y), (1, 0)), 0, .56, -.02, .02, 3.40, 3.45, 'paint', (.48, .50, .50) if NEW else IRON)
    # Рама з трьома трубами за ногою — головна прикмета на фото.
    t, zinc = ((.30, .45, .44), (.72, .74, .75)) if NEW else (IRON, ZINC); y = 1.55; f = Frame((5.62, y), (-1, 0)); [k.box(f, a, a + .075, -.04, .04, 0, 1.72, 'paint', t, skip='b') for a in (.0, .34, 1.62)]; k.box(f, -.05, 2.15, -.05, .05, 1.72, 1.83, 'paint', t); k.box(f, 0, 1.2 if not NEW else 1.70, -.03, .03, .80, .84, 'paint', t)
    for a in (.20, 1.76, 1.94): k.tube([f(a, .0, 0), f(a, 0, TOP)], .058, 'paint', 10, np.array(zinc) * R.uniform(.9, 1.06), False)
    k.tube([(4.5, .45, TOP), (4.5, .45, 2.6), (4.2, .45, 2.3), (NX, .45, 2.3)], .07, 'paint', 8, zinc if NEW else np.array(IRON) * .8, False)
    # Лице стіни праворуч: стояк, що завертає вздовж, і закладні пластини.
    f = NOSE; k.tube([f(.62, -.09, TOP), f(.62, -.09, 2.35), f(.68, -.09, 2.10), f(.86, -.09, 1.98), f(1.1, -.09, 1.94)], .045, 'paint', 8, zinc, False); k.tube([f(1.1, -.09, 1.94), f(NX, -.09, 1.90)], .062, 'white' if NEW else 'rust', 8, (.72, .74, .75) if NEW else .9, False); plate = (.62, .60, .54) if NEW else (.34, .19, .11)
    for a, z, w, h in ((.88, 2.10, .26, .32), (.90, 1.70, .24, .20), (2.2, 1.78, .22, .30)): k.box(f, a, a + w, -.014, 0, z, z + h, 'paint', plate, skip='k')
    for a in np.arange(1.35, 3.1, .42): k.box(f, a, a + .10, -.165, -.0, 1.86, 1.99, 'paint', plate, skip='k')
    # Сталевий кутник на розі: сьогодні внизу його відігнуто.
    e = (.66, .68, .68) if NEW else (.60, .60, .60); k.box(NOSE, -.008, .09, -.008, 0, 1.25, TOP, 'paint', e, skip='kb'); k.box(CHEEK, NY - .09, NY + .008, -.008, 0, 1.25 if not NEW else 0, TOP, 'paint', e, skip='k')
    if NEW: k.box(NOSE, -.008, .09, -.008, 0, 0, 1.25, 'paint', e, skip='kb')
    else: z = [NOSE(-.01, -.01, 1.27), NOSE(-.10, -.16, .82), NOSE(-.02, -.18, .80), NOSE(.09, -.01, 1.27)]; k.face(z, 'paint', e); k.face([z[0], *z[:0:-1]], 'paint', np.array(e) * .6)


# ── Маса ──────────────────────────────────────────────────
LATTICE = np.random.default_rng(12).normal(size=(48, 48, 48))


def rough(p, scale):
    """Гладкий шум за місцем: однаковий на стику двох ліплень."""
    q = np.asarray(p, float) / scale + 200; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); out = 0
    for c in np.ndindex(2, 2, 2): w = np.prod(np.where(np.array(c) == 1, t, 1 - t), -1); j = (i + np.array(c)) % 48; out = out + w * LATTICE[j[..., 0], j[..., 1], j[..., 2]]
    return out


def crust(P, amount):
    """Виштовхує поверхню вздовж нормалі: великі напливи, зморшки й дрібна кора."""
    n = slope(P); fold = np.abs(rough(P * (1, 1, 2.2), .34)); return P + n * (amount * (.075 * rough(P, .52) - .085 * np.clip(.34 - fold, 0, 1) + .024 * rough(P * (1, 1, 1.8), .13) + .010 * rough(P, .055)))[..., None]


def slope(P):
    """Нормалі сітки (рядки згори вниз, стовпчики проти годинникової)."""
    a = np.gradient(P, axis=1); b = np.gradient(P, axis=0)
    if np.allclose(P[:, 0], P[:, -1]): a[:, 0] = a[:, -1] = (P[:, 1] - P[:, -2]) / 2
    n = np.cross(b, a); return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


def clay(P, uv, rect, tint=1.0):
    """Сітку (m, n, 3) — у частину моделі зі своїм місцем у карті світла: `rect` — пікселі згори."""
    m, n = P.shape[:2]; x, y, w, h = rect; N = slope(P); j, i = np.meshgrid(np.arange(n), np.arange(m)); lm = np.stack([(x + 2 + (w - 4) * j / (n - 1)) / SHEET, 1 - (y + 2 + (h - 4) * i / (m - 1)) / SHEET], -1); a = (np.arange(m - 1)[:, None] * n + np.arange(n - 1)).ravel(); idx = np.concatenate([np.stack([a, a + n, a + n + 1], 1), np.stack([a, a + n + 1, a + 1], 1)])
    q = P.reshape(-1, 3); area = np.linalg.norm(np.cross(q[idx[:, 1]] - q[idx[:, 0]], q[idx[:, 2]] - q[idx[:, 0]]), axis=1); idx = idx[area > 1e-9]; dust = np.clip(N[..., 2], 0, 1) ** 3 * np.clip(rough(P, .3) * .5 + .45, 0, 1); t = np.ones((m, n, 3)) * tint * (.82 + .55 * dust[..., None]); return dict(pos=q, nor=N.reshape(-1, 3), uv=uv.reshape(-1, 2), tint=np.c_[t.reshape(-1, 3), np.zeros(m * n)], lm=lm.reshape(-1, 2), idx=idx)


def mound():
    """Сама нога: купол із випнутим валиком унизу, сплощений зі сходу, з напливом до рогу стіни."""
    rx, ry = PLACES['foot']['r']; h = PLACES['foot']['h']; t = np.linspace(0, math.tau, 121); s = np.linspace(0, 1, 47); T, S = np.meshgrid(t, s); phi = S * 1.86; wide = 1 + .10 * np.cos(T * 2 + .5) + .07 * np.cos(T * 3 + 1.9) + .04 * np.sin(T * 5)
    r = np.sin(np.minimum(phi, math.pi)) ** .92 * wide; r = r / 1.0; z = h * ((np.cos(phi) - math.cos(1.86)) / (1 - math.cos(1.86))) ** .86; neck = 1 - .16 * np.exp(-((S - .42) / .16) ** 2); P = np.stack([FX + np.cos(T) * rx * r * neck, FY + np.sin(T) * ry * r * neck, z], -1); P[..., 0] -= .28 * (z / h) ** 2; P[..., 1] -= .30 * (z / h) ** 1.5; P[:, -1] = P[:, 0]
    P = crust(P, .72); P[:, -1] = P[:, 0]; P[0] = P[0].mean(0); P[-1, :, 2] = -.05; P[..., 2] = np.maximum(P[..., 2], -.05); uv = np.stack([T / math.tau * 6, 3 - S * 2.0], -1); q = clay(P, uv, (0, 0, 1240, 480)); spot = np.exp(-(np.linalg.norm((q['pos'] - (FX + .12, FY + 1.0, .62)) * (1, .6, 1.25), axis=1) / .42) ** 2); hem = np.clip(1 - q['pos'][:, 2] / .16, 0, 1); q['tint'][:, :3] *= (1 + spot[:, None] * np.array((.95, .55, .25))) * (1 + hem[:, None] * np.array((.7, .72, .75))); return q  # руда пляма спереду й порох при підлозі


def lobe():
    """Другий натік: язик, що виповз уздовж стіни праворуч."""
    way = np.array(PLACES['tongue'], float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]; s = np.linspace(0, d[-1], 58); c = np.stack([np.interp(s, d, way[:, i]) for i in (0, 1)], 1); g = np.gradient(c, axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; side_ = np.stack([-g[:, 1], g[:, 0]], 1); u = s / d[-1]; end = np.sqrt(np.clip(1 - ((u - .5) / .5) ** 6, 0, 1)); w = (.62 + .16 * np.sin(u * 5 + 1)) * end; h = (.40 + .10 * np.sin(u * 7)) * end
    phi = np.linspace(-1.9, 1.9, 25); PH, _ = np.meshgrid(phi, s); P = np.empty((len(s), len(phi), 3)); P[..., :2] = c[:, None] + side_[:, None] * (np.sin(PH) * w[:, None])[..., None]; P[..., 2] = h[:, None] * np.clip((np.cos(PH) + .32) / 1.32, -.2, 1) ** 1; P = crust(P, .75); P[..., 2] = np.where(np.abs(PH) > 1.88, -.05, np.maximum(P[..., 2], -.05)); P = P.transpose(1, 0, 2)
    uv = np.stack([np.broadcast_to(s, (len(phi), len(s))) / 1.1, (2.0 - (phi + 1.9) / 3.8 * 1.3)[:, None] * np.ones(len(s))], -1); q = clay(P, uv, (1250, 0, 780, 270), .95); up = q['nor'][:, 2].mean() > 0
    if not up: q['nor'] = -q['nor']; q['idx'] = q['idx'][:, ::-1]
    return q


def stream():
    """Натік, що збіг рогом стіни зі стелі: ним маса й прийшла."""
    s = np.linspace(0, 1, 60); t = np.linspace(0, math.tau, 23); T, S = np.meshgrid(t, s); z = TOP + .05 - S * (TOP - .75); r = .115 + .04 * np.sin(S * 19) * (1 - S) + .16 * S ** 4 + .035 * np.sin(S * 7 + 1); c = np.stack([NX + .16 + .05 * np.sin(S * 6), NY - .05 + .04 * np.cos(S * 8) + .10 * S, z], -1); P = c + np.stack([np.cos(T) * r * 1.0, np.sin(T) * r * .85, 0 * T], -1); P = crust(P, .7); P[:, -1] = P[:, 0]
    uv = np.stack([T / math.tau * 1.0, 4 - S * 3.6], -1); return clay(P, uv, (1250, 280, 780, 200), .6)


def drips():
    """Краплі, що застигли під діркою в стелі."""
    out = []
    for i, (x, y, L) in enumerate(((4.05, 2.95, .95), (4.35, 3.2, .5), (3.85, 3.35, .32), (4.6, 2.8, .7))):
        s = np.linspace(0, 1, 18); t = np.linspace(0, math.tau, 12); T, S = np.meshgrid(t, s); r = .10 * (1 - S) ** .7 * (1 + .25 * np.sin(S * 14 + i)) + .012; r[-1] = 0; P = np.stack([x + np.cos(T) * r + .02 * np.sin(S * 5), y + np.sin(T) * r, TOP + .02 - S * L], -1); P = crust(P, .3); P[:, -1] = P[:, 0]; P[-1] = P[-1].mean(0); out.append(clay(P, np.stack([T / math.tau, 2 - S * L], -1), (4 + i * 150, 486, 140, 60), .8))
    return out


def join(parts):
    b = np.cumsum([0, *[len(p['pos']) for p in parts]]); return {q: np.concatenate([p[q] + (b[i] if q == 'idx' else 0) for i, p in enumerate(parts)]) for q in parts[0]}


def outward(d):
    """Лице трикутника має збігатися з нормаллю: рушій малює лише його."""
    P, I = d['pos'], d['idx']; n = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); return float(np.mean(np.einsum('ij,ij->i', n, d['nor'][I].mean(1)) > 0))


# ── Довкола маси ──────────────────────────────────────────
def debris(k):
    r = np.random.default_rng(31); top = PLACES['foot']['h']
    for _ in range(46): a, q = r.uniform(0, 6.28), abs(r.normal(0, .36)); s = r.uniform(.06, .20); k.rock((FX - .28 + math.cos(a) * q * 1.3, FY - .30 + math.sin(a) * q, top - q * .34 + s * .15), (s * 1.3, s, s * .8), 'slab', np.array([(.16, .14, .14), (.13, .12, .12), (.42, .28, .17), (.62, .58, .54)][r.choice(4, p=(.5, .28, .12, .10))]))
    for _ in range(170): a, q = r.uniform(0, 6.28), r.uniform(1.15, 2.7); x, y = FX - .5 + math.cos(a) * q * 1.35, FY + .3 + math.sin(a) * q; s = r.uniform(.015, .085) * (1.4 - q * .3); (.1 < x < X1 - .1 and (y > NY + .05 or x > NX + .1) and y > .1) and k.rock((x, y, s * .22), (s * 1.5, s * 1.1, s * .7), 'slab', np.array((1.5, 1.45, 1.38)) * r.uniform(.6, 1.15) if r.random() < .66 else (.2, .18, .17))
    for _ in range(150): x, y = r.choice([r.uniform(.1, .8), r.uniform(5.2, 5.9), r.uniform(.2, 5.8)], p=(.42, .42, .16)), r.uniform(5, Y1 - .2); s = r.uniform(.02, .11); k.rock((x, y, s * .25), (s * 1.6, s * 1.2, s), 'slab', r.uniform(.45, 1.05))
    f = Loose((4.7, 5.9, .02), rad(38)); k.tube([(5.5, 6.6 - 1.7, .03), (4.75, 5.15 - .45, .05), (4.2, 4.55, .13)][:0] or [(1.0, 5.3, .03), (1.7, 5.15, .05), (2.5, 4.75, .16)], .018, 'paint', 5, (.42, .40, .38)); k.box(Loose((3.1, 5.75, .01), rad(-24)), -.62, .62, -.05, .05, 0, .02, 'wood', (.95, .92, .88))
    for x, y, yaw, L, q in ((5.25, 13.0, 1.4, 2.3, .055), (.95, 11.2, 1.75, 1.9, .045), (5.4, 17.0, 1.66, 1.4, .06)): g = Loose((x, y, q), yaw); k.tube([g(-L / 2, 0, 0), g(L / 2, 0, 0)], q, 'rust', 8, r.uniform(.6, .95))
    k.box(Loose((5.35, 20.4, .02), 1.3, 0, .06), -.8, .8, -.10, .10, 0, .035, 'wood', (.7, .66, .6)); k.box(Loose((5.1, 20.9, .05), .9, 0, -.05), -.6, .6, -.08, .08, 0, .03, 'wood', (.6, .56, .5))
    for _ in range(15):  # жмут кабелів, що звис зі стелі біля рогу
        x, y = 4.95 + r.normal(0, .12), 1.95 + r.normal(0, .10); L = r.uniform(.7, 1.7); b = r.normal(0, .22, 2); k.tube([(x, y, TOP), (x + b[0] * .4, y + b[1] * .4, TOP - L * .5), (x + b[0], y + b[1], TOP - L)], r.uniform(.010, .022), 'paint', 4, BLACK, False)
    for _ in range(9): x = r.uniform(5.35, 5.8); y = r.uniform(5, 21); L = r.uniform(.3, 1.1); k.tube([(x, y, 3.05), (x - .06, y + r.normal(0, .15), 3.0 - L * .6), (x - .02, y + r.normal(0, .2), 3.0 - L)], .011, 'paint', 4, BLACK, False)
    for x, y, w, h in ((4.2, 3.05, .75, .5), (4.95, 1.95, .5, .42)): k.poly([(x - w, y - h, TOP - .004), (x + w, y - h * .8, TOP - .004), (x + w * .9, y + h, TOP - .004), (x - w * .8, y + h * .9, TOP - .004)], 'white', up=False, tint=(.02, .018, .017))


def stain(out):
    """Кіпоть і порох тоном вершин: що ближче до маси, то чорніші стіни й біліша підлога."""
    for mat in ('soot', 'ash', 'slab'):
        p = out[mat]['pos']; d = np.linalg.norm((p - (FX - .3, FY - .2, 1.6)) * (1, 1, .8), axis=1); near = np.exp(-(d / 3.0) ** 2); n = rough(p, .9)
        if mat == 'soot': k = (1.08 - .50 * near - .22 * np.clip(p[:, 2] / TOP, 0, 1) ** 2 + .10 * n)[:, None] * (1 + near[:, None] * np.array((.10, -.03, -.12)))
        elif mat == 'ash': g = np.linalg.norm(p[:, :2] - (FX - .4, FY + 1.5), axis=1); white = np.exp(-(g / 2.1) ** 2) * np.clip(.75 + .35 * n, .2, 1.2); k = (.92 + .10 * n)[:, None] * (1 + white[:, None] * np.array((1.35, 1.38, 1.42)))
        else: continue
        out[mat]['tint'][:, :3] *= np.clip(k, .2, 2.4)


# ── Цілий коридор ─────────────────────────────────────────
def palm(k):
    """Бокарнея в діжці. По-простому її так і звуть: слонова нога."""
    r = np.random.default_rng(15); x, y = FX, FY + .05; f = lambda a, d, z: np.array((x + a, y + d, z)); lathe(k, f, 0, 0, 0, [(.42, 0), (.46, .02), (.54, .52), (.56, .54), (.56, .60), (.50, .60), (.48, .54)], 'wood', (1.15, .92, .70), 22); [k.ring(f, (0, 0), 0, q, z, z + .035, 'paint', 22, (.42, .36, .26)) for q, z in ((.485, .10), (.532, .40))]; k.poly([f(math.cos(t) * .49, math.sin(t) * .49, .545) for t in np.linspace(0, math.tau, 19)[:-1]], 'paint', tint=(.17, .11, .07))
    bulb = [(.40, .0), (.43, .06), (.42, .15), (.37, .27), (.30, .38), (.22, .52), (.165, .70), (.14, .92)]; sides = 18
    for (r0, h0), (r1, h1) in zip(bulb, bulb[1:]):  # зморшки, як на справжній нозі
        q = lambda rr, h, i: f(math.cos(i / sides * math.tau) * rr * (1 + .035 * math.sin(i * 2.7 + h * 9)), math.sin(i / sides * math.tau) * rr * (1 + .035 * math.sin(i * 2.7 + h * 9)), .53 + h)
        for i in range(sides): k.face([q(r0, h0, i), q(r0, h0, i + 1), q(r1, h1, i + 1), q(r1, h1, i)], 'bark', np.array((2.0, 1.95, 1.9)) * r.uniform(.88, 1.1))
    heads = []
    for a, lean, h in ((.4, .34, 1.05), (2.5, .30, .82), (4.5, .36, .66)): e = f(math.cos(a) * lean, math.sin(a) * lean, 1.45 + h * .75); k.tube([f(0, 0, 1.38), f(math.cos(a) * lean * .55, math.sin(a) * lean * .55, 1.45 + h * .35), e], [.12, .075, .06], 'bark', 8, (1.9, 1.85, 1.8)); heads.append((e, h))
    for e, h in heads:
        for i in range(46):
            a = i * 2.39996; up = r.uniform(.25, 1.25) * (1 - i / 80); L = r.uniform(.75, 1.15); c, s = math.cos(a), math.sin(a); w = r.uniform(.014, .021); g = np.array((.20, .40, .12)) * r.uniform(.75, 1.35); pts = [e + np.array((c * q * L * .62, s * q * L * .62, up * q * L - 1.35 * (q * L) ** 2 * .82)) for q in (0, .28, .58, .82, 1)]; n = np.array((-s, c, 0))
            for j, (p, q) in enumerate(zip(pts, pts[1:])): wa, wb = w * (1, 1.05, .9, .6)[j], w * (1.05, .9, .6, .08)[j]; z = [p - n * wa, p + n * wa, q + n * wb, q - n * wb]; k.face(z, 'paint', g); k.face([z[0], *z[:0:-1]], 'paint', g * .72)


def tidy(k):
    palm(k); d = Frame((2.1, 3.55), (.8, .6))  # лійка, рядом із діжкою
    lathe(k, d, 0, 0, 0, [(.001, 0), (.13, 0), (.13, .20), (.10, .24), (.09, .24), (.09, .19)], 'paint', (.86, .66, .22), 18); k.tube([d(.11, 0, .07), d(.30, 0, .22), d(.36, 0, .28)], [.026, .017, .015], 'paint', 8, (.86, .66, .22)); lathe(k, lambda a, q, z: d(.36 + z * .7 + a * .6, q, .28 + z * .7 - a * .6), 0, 0, 0, [(.018, 0), (.045, .05), (.001, .055)], 'paint', (.86, .66, .22), 12); k.tube([d(-.12, 0, .06), d(-.23, 0, .13), d(-.20, 0, .27), d(-.05, 0, .33), d(.07, 0, .25)], .011, 'paint', 6, (.70, .50, .14))
    f = EAST; a = Y1 - 14.9; k.box(f, a, a + .62, -.18, 0, .95, 1.75, 'paint', (.78, .17, .13), skip='k'); k.box(f, a + .05, a + .57, -.186, -.18, 1.0, 1.7, 'paint', (.84, .22, .17), skip='k'); k.box(f, a + .16, a + .46, -.189, -.186, 1.42, 1.54, 'paint', (.94, .92, .86), skip='k'); k.tube([f(a + .5, -.20, 1.25), f(a + .5, -.215, 1.36)], .01, 'paint', 6, ZINC)
    q = Frame((5.95, 12.3), (0, 1)); k.box(Frame((5.42, 13.2), (0, -1)), 0, 1.5, 0, .42, .42, .46, 'wood', (1.25, 1.02, .78)); [k.box(Frame((5.42, 13.2), (0, -1)), u, u + .05, .03, .39, 0, .42, 'paint', (.24, .38, .36), skip='tb') for u in (.12, 1.33)]
    for y in LAMPS: k.box(Frame((2.45, y - .62), (0, 1)), 0, 1.24, -.95, -.65, TOP - .497, TOP - .43, 'paint', (.80, .82, .80)); k.poly([(3.12, y - .60, TOP - .5), (3.38, y - .60, TOP - .5), (3.38, y + .60, TOP - .5), (3.12, y + .60, TOP - .5)], 'paint', up=False, tint=(1, 1, .96), glow=.85); [k.tube([(3.25, y + u, TOP - .43), (3.25, y + u, TOP)], .008, 'paint', 4, (.5, .5, .5), False) for u in (-.45, .45)]


LAMPS = (4.4, 7.9, 12.2, 16.3, 20.6)
BULBS = [(4.25, 6.8, 2.95, 95), (2.3, 11.9, 3.0, 30), (3.4, 16.4, 3.0, 34), (3.3, 21.3, 3.1, 40), (5.35, .75, 2.6, 14), (.55, 6.2, 2.2, 14)]


def bulbs(k):
    """Лампи екскурсії: патрон на дроті, гола лампочка."""
    for x, y, z, _ in BULBS: k.tube([(x, y, TOP), (x + .02, y, z + .25), (x, y, z + .17)], .006, 'paint', 4, BLACK, False); lathe(k, WORLD, x, y, z + .06, [(.012, 0), (.026, .01), (.026, .08), (.008, .11)], 'paint', (.10, .10, .10), 8); lathe(k, WORLD, x, y, z - .07, [(.001, 0), (.030, .018), (.042, .055), (.034, .09), (.018, .13)], 'paint', (2.0, 1.9, 1.6), 10)


# ── Знахідка й сліди ──────────────────────────────────────
def props():
    """Крем «Слонова ніжка»: баночка — сама слоняча ніжка з рожевим педикюром; ящик під нею і крем'яні сліди лап."""
    k = Kit(5); x, y = PLACES['box']; h = PLACES['jar']; g = Loose((x, y, 0), rad(16)); w = .33; board = (1.05, .94, .80)
    for z in (0, .155, .31): [k.box(g, *b, z, z + .13, 'wood', np.array(board) * v) for b, v in (((-w, w, -w, -w + .02), 1), ((-w, w, w - .02, w), .9), ((-w, -w + .02, -w + .02, w - .02), .95), ((w - .02, w, -w + .02, w - .02), 1))]
    [k.box(g, a, a + .12, -w, w, h - .02, h, 'wood', np.array(board) * v) for a, v in ((-w, 1), (-.194, .92), (-.058, 1.04), (.078, .95), (.21, 1.0))]; k.box(g, -w + .02, w - .02, -w + .02, w - .02, .02, .03, 'wood', .4, skip='b')
    f = lambda a, d, z: g(-.12 - a, .02 + d, h + z); skin, rose, gold, cream = (.56, .53, .58), (.95, .20, .42), (.95, .74, .36), (1.0, .93, .88); r = np.random.default_rng(6); n = 30  # d — від баночки до гравця
    rings = [(.128, 0), (.142, .012), (.146, .035), (.138, .06), (.128, .085), (.131, .097), (.121, .12), (.124, .133), (.116, .158), (.119, .172), (.114, .20), (.118, .212)]
    q = lambda rr, z, i: f(-math.cos(i / n * math.tau) * rr * (1 + .014 * math.sin(i * 3.1 + z * 60)), math.sin(i / n * math.tau) * rr * (1 + .014 * math.sin(i * 3.1 + z * 60)), z)
    for (r0, z0), (r1, z1) in zip(rings, rings[1:]):
        for i in range(n): k.face([q(r0, z0, i), q(r0, z0, i + 1), q(r1, z1, i + 1), q(r1, z1, i)], 'paint', np.array(skin) * (.80 if r1 < r0 - .001 else 1.08), .05)
    F = lambda a, d, z: f(-a, d, z); lathe(k, lambda a, d, z: f(-a, d, z), 0, 0, .205, [(.123, 0), (.126, .004), (.126, .020), (.112, .022), (.110, .012)], 'paint', gold, 26, .25); lathe(k, F, 0, 0, .215, [(.112, 0), (.105, .018), (.078, .030), (.070, .030), (.060, .048), (.036, .058), (.030, .058), (.018, .078), (.001, .094)], 'paint', cream, 22, .35)
    for a in (-.62, 0, .62):  # три нігтики з рожевим лаком
        s = 1.12 if a == 0 else 1.0; c = lambda u, v, t: f(math.sin(a) * (.128 + t) + math.cos(a) * u, math.cos(a) * (.128 + t) - math.sin(a) * u, .036 + v); m = 12
        for (k0, t0), (k1, t1) in (((1, .004), (.86, .018)), ((.86, .018), (.5, .026)), ((.5, .026), (.0, .028))):
            P = lambda kk, t, i: c(math.cos(i / m * math.tau) * .036 * s * kk, math.sin(i / m * math.tau) * .030 * s * kk, t - .22 * (math.cos(i / m * math.tau) * .036 * s * kk) ** 2 * 18)
            for i in range(m): z = [P(k0, t0, i), P(k1, t1, i), P(k1, t1, i + 1), P(k0, t0, i + 1)]; z = z if k1 > 0 else [z[0], z[1], z[3]]; nn = np.cross(np.subtract(z[1], z[0]), np.subtract(z[2], z[0])); out = c(0, 0, .1) - c(0, 0, 0); k.face(z if nn @ out > 0 else z[::-1], 'paint', rose, .30)
    lathe(k, lambda a, d, z: g(.195 + a, .10 + d, h + .002 + z), 0, 0, 0, [(.001, 0), (.118, 0), (.124, .006), (.124, .026), (.112, .030), (.001, .034)], 'paint', gold, 26, .2)
    lathe(k, lambda a, d, z: g(.21 + a, .13 + d, h + .032 + z), 0, 0, 0, [(.040, 0), (.034, .008), (.012, .016), (.001, .022)], 'paint', cream, 12, .4)
    way = np.array([(3.95, 9.7), (4.85, 9.3), (5.25, 8.2), (5.0, 6.9), (4.75, 6.0), (4.85, 5.3)]); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]
    for i, s in enumerate(np.arange(.1, run[-1], .30)):
        u, v = np.interp(s, run, way[:, 0]), np.interp(s, run, way[:, 1]); a = math.atan2(np.interp(s + .1, run, way[:, 1]) - v, np.interp(s + .1, run, way[:, 0]) - u); sd = .07 * (1 if i % 2 else -1); q = Loose((u - math.sin(a) * sd, v + math.cos(a) * sd, .012), a); disc = lambda b, c, e, l: k.poly([q(b + math.cos(t) * e, c + math.sin(t) * l, 0) for t in np.linspace(0, math.tau, 10)[:-1]], 'paint', tint=cream, glow=.5); disc(-.018, 0, .025, .030); [disc(.024 + .012 * (1 - abs(c) / .034), c, .012, .010) for c in (-.034, -.0115, .0115, .034)]
    d = arrays(k.faces); np.savez(OUT / 'noh-props.npz', **{f'{m}/{n}': v for m, p in d.items() for n, v in p.items()}); (OUT / 'noh-labels.json').write_text(json.dumps(dict(jar=[*(float(v) for v in f(0, .1335, .148)), rad(16) + math.pi]))); print('баночка', {m: len(p['idx']) for m, p in d.items()})


# ── Збірка, світло, пакунок ───────────────────────────────
LINEAR = lambda v: ((np.asarray(v, float) / 255) ** 2.2)
BORROWED = dict(slab='pripyat/assets/concrete.webp', rust='pripyat/assets/rust.webp', steel='shchyt/assets/steel.webp', wood='lis/assets/wood.webp', bark='lis/assets/bark.webp')
SIZES.update(bark=.55)


def albedo(mat, tint):
    if mat in ('white', 'paint'): c = np.ones(3)
    else: c = LINEAR(np.asarray(Image.open(LOCAL / BORROWED[mat] if mat in BORROWED else OUT / 'tex-noh' / f'{mat}.webp').convert('RGB'), float).reshape(-1, 3).mean(0))
    return np.clip(c * tint[:, :3], .02, .85)


def build():
    k = Kit(9); shell(k); pipes(k); tidy(k) if NEW else (debris(k), bulbs(k))
    charts, dense = chart(k.faces, SHEET, pad=1.5, limit=90, tall=SHEET if NEW else TALL - 0); out = arrays(k.faces, charts)
    if not NEW: stain(out); out['corium'] = join([mound(), lobe(), stream(), *drips()]); print('лицем назовні', round(outward(out['corium']), 3))
    np.savez(OUT / f'noh-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', sum(len(d['idx']) for d in out.values()), {m: len(d['idx']) for m, d in out.items()}, 'текселів на метр', round(dense, 1))
    if not NEW: props()


def load(name): d = np.load(OUT / f'{name}.npz'); mats = {k[:-4] for k in d.files if k.endswith('/pos')}; return {m: {k[len(m) + 1:]: d[k] for k in d.files if k.startswith(m + '/')} for m in sorted(mats)}


def bake(size, samples):
    """Вікон нема: сьогодні — лампи екскурсії, найяскравіша перед масою; тоді — світильники вздовж стелі."""
    parts = load(f'noh-{EPOCH}'); [d.update(albedo=albedo(m, d['tint'])) for m, d in parts.items()]
    fills = [(3.25, y + u, TOP - .62, 26.0) for y in LAMPS for u in (-.35, .35)] + [(4.6, 1.9, 3.4, 16.0)] if NEW else [(x, y, z - .32, w) for x, y, z, w in BULBS]
    res = shone(list(parts.values()), {}, [], np.array((0, 0, 1.0)), True, samples, size, fills, reach=.08)
    np.save(OUT / f'noh-light-{EPOCH}.npy', np.stack(res, 2).astype('f4')); print('@@', EPOCH, [tuple(np.round((np.quantile(q[q > 0], .05), np.median(q[q > 0]), np.quantile(q[q > 0], .98)), 3)) if q.any() else 0 for q in res])


def finish(epoch):
    r = np.maximum(np.load(OUT / f'noh-light-{epoch}.npy')[..., 0], 0)
    if epoch == 'now': a = np.stack([.10 + 1.30 * r ** .58, 0 * r, 0 * r], 2)
    else: v = np.minimum(1.12 * r ** .72, 1); a = np.stack([v, .26 * v, 0 * v], 2)  # лампи денного світла: стільки неба й сонця, щоб разом вийшло біле
    im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im = im.resize((SHEET, SHEET), Image.BILINEAR) if im.width != SHEET else im; im.save(OUT / f'noh-light-{epoch}.webp', quality=82, method=6)


def pack(game):
    game = Path(game); game.mkdir(parents=True, exist_ok=True); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    one = lambda name, d, lm: pk.mesh(name, turn(d['pos']), turn(d['nor']), d['uv'] - np.floor(d['uv'].min(0)), lm, d['tint'], d['idx'])
    for epoch in ('now', 'then'):
        [one(f'{epoch}/{m}', d, d['lm']) for m, d in load(f'noh-{epoch}').items()]
        if (OUT / f'noh-light-{epoch}.npy').exists(): finish(epoch); (game / f'light-{epoch}.webp').write_bytes((OUT / f'noh-light-{epoch}.webp').read_bytes())
    for m, d in load('noh-props').items(): one(f'props/{"jar" if m == "paint" else "box"}', d, d['lm'])
    for f in (OUT / 'tex-noh').iterdir(): (game / f.name).write_bytes(f.read_bytes())
    labels = {n: [round(float(v), 4) for v in (x, z, -y, yaw)] for n, (x, y, z, yaw) in json.loads((OUT / 'noh-labels.json').read_text()).items()}
    size = pk.write(game / 'noh.bin', dict(labels=labels)); print('noh.bin', size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


if __name__ == '__main__':
    cmd = sys.argv[2]
    if cmd == 'build': build()
    elif cmd == 'bake': bake(int(sys.argv[3]), int(sys.argv[4]))
    else: pack(sys.argv[3])
