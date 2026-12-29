"""Двір із заходу від четвертого блока: сьогодні — під аркою, з саркофагом і жовтою опорою (`now`), і цілий блок (`then`).

    python tools/zone_assets/reaktor.py <тека> build now|then
    python tools/zone_assets/reaktor.py <тека> bake <розмір> <зразків> now|then
    python tools/zone_assets/reaktor.py <тека> pack <тека гри>

Осі — метри: x на схід, y на північ, z угору. Обриси блока, саркофага й арки — з OpenStreetMap, висоти цілого
блока — з моделі ml64 (CC BY), розміри арки — з довідників (CREDITS.md). Геометрія своя.
"""
import json
import math
import sys
from pathlib import Path

import bpy  # noqa: F401  — з ним приходить mathutils
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from indoors import Loose, arrays, lathe, shone  # noqa: E402
from kit import SIZES, Frame, Kit, pack as chart  # noqa: E402
from light import cards, foliage  # noqa: E402
from outdoors import Bed, scatter  # noqa: E402
from packing import Packer  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'; NEW = EPOCH == 'then'
LOCAL = HERE / '../../src/features/zone/locations'; PLACES = json.loads((LOCAL / 'reaktor/places.json').read_text())
SIZES.update(form=6, skin=8, face=6, faceold=6, floor=6, road=5, lawn=5, rust=3, metal=3, roof=6, white=1)
ARCH, WALL, BLOCK, SOUTH = PLACES['arch'], PLACES['wall'], PLACES['block'], PLACES['south']; WX = WALL['x']
SHEET = 2048; rad = math.radians; R = np.random.default_rng(31 if NEW else 30)
YELLOW, STEEL, DARK, GOLD = (.93, .66, .10), (.60, .63, .65), (.10, .10, .11), (.95, .74, .36)
west = lambda x, y1: Frame((x, y1), (0, -1))  # стіна, що дивиться на захід: a — на південь, d — углиб, на схід
north = lambda x1, y: Frame((x1, y), (-1, 0))  # стіна, що дивиться на північ
south = lambda x0, y: Frame((x0, y), (1, 0))
east = lambda x, y0: Frame((x, y0), (0, 1))
W0 = Frame((0, 0), (1, 0))


def flat(k, x0, y0, x1, y1, z, mat, tint=1.0, step=None, **kw):
    """Земля чи дах клітинками: сусідні місця в карті світла не розтягують одне одного."""
    step = step or max(x1 - x0, y1 - y0); n, m = max(1, math.ceil((x1 - x0) / step)), max(1, math.ceil((y1 - y0) / step)); X, Y = np.linspace(x0, x1, n + 1), np.linspace(y0, y1, m + 1)
    for i in range(n):
        for j in range(m): k.face([(X[i], Y[j], z), (X[i + 1], Y[j], z), (X[i + 1], Y[j + 1], z), (X[i], Y[j + 1], z)], mat, tint, **kw)


def beam(k, a, b, r, mat='paint', tint=STEEL, sides=4): k.tube([a, b], r, mat, sides, tint, False)


def truss(k, a, b, up, h, r, tint, step, both=None):
    """Плоска ферма: два пояси й розкоси. `both` — зсув другої такої самої: разом вийде балка."""
    a, b, up = (np.array(v, float) for v in (a, b, up)); n = max(1, round(np.linalg.norm(b - a) / step)); P = [a + (b - a) * i / n for i in range(n + 1)]
    for s in ((0, 0, 0), both) if both is not None else ((0, 0, 0),):
        s = np.array(s, float); beam(k, a + s, b + s, r, tint=tint); beam(k, a + s + up * h, b + s + up * h, r, tint=tint)
        for i in range(n): p, q = (P[i], P[i + 1] + up * h) if i % 2 else (P[i] + up * h, P[i + 1]); beam(k, p + s, q + s, r * .6, tint=tint, sides=3)
    if both is not None:
        for p in P: beam(k, p, p + both, r * .6, tint=tint, sides=3); beam(k, p + up * h, p + both + up * h, r * .6, tint=tint, sides=3)


# ── Саркофаг ──────────────────────────────────────────────
def ladder(k, y, z0, z1, tint, w=.9):
    """Ґратчаста сходова вежа, притулена до стіни."""
    x = WX - 1.5
    for a, b in ((x, y - w), (x, y + w), (x + 1.2, y - w), (x + 1.2, y + w)): beam(k, (a, b, z0), (a, b, z1), .07, tint=tint)
    for i, z in enumerate(np.arange(z0, z1 - 1, 2.6)):
        s = 1 if i % 2 else -1; beam(k, (x, y - w * s, z), (x, y + w * s, z + 2.6), .05, tint=tint, sides=3); beam(k, (x + 1.2, y + w * s, z), (x, y + w * s, z + 2.6), .04, tint=tint, sides=3); k.box(W0, x, x + 1.2, y - w, y + w, z + 2.54, z + 2.6, 'paint', np.array(tint) * .7)


def shelter(k):
    """Західна стіна-контрфорс, щити над нею, північний каскад — за фотографією й контуром з карти."""
    y0, y1, top = WALL['y0'], WALL['y1'], WALL['top']; f = west(WX, y1); L = y1 - y0
    for i in range(6):
        for z0, z1 in ((0, 12), (12, 24), (24, 36), (36, top)): k.quad(f, i * L / 6, (i + 1) * L / 6, z0, z1, 0, 'form', R.uniform(.80, 1.16) * np.array((1, 1, 1.03)))
    for a in np.arange(0, L + .1, 6): k.box(f, a - .28, a + .28, -.55, 0, 0, top, 'form', (.78, .80, .82), skip='kb')
    for a in np.arange(6, L - 1, 12):  # похилі підпори біля самого низу
        k.face([f(a - .4, -3.0, 0), f(a + .4, -3.0, 0), f(a + .4, -.55, 8.5), f(a - .4, -.55, 8.5)], 'form', 1.25)
        for s, q in ((-.4, 1), (.4, -1)): t = [f(a + s, -.55, 0), f(a + s, -3.0, 0), f(a + s, -.55, 8.5)]; k.face(t if q > 0 else t[::-1], 'form', .95)
    k.box(f, 0, L, -1.1, 6.2, top, top + 1.1, 'rust', (1.1, 1.0, .95), skip=''); k.rail(f, [(0, -.9, top + 1.1), (L, -.9, top + 1.1)], 1.2, 'paint', (.30, .24, .2), 6, 2, .05)
    for y, z1, tint in ((87, top + 3, DARK), (54.5, top + 4, DARK), (45, top + 9, (.82, .38, .12))): ladder(k, y, 0, z1, tint)
    for a, w, z, h, d in ((13, 4.4, 27, 2.4, 1.9), (30.5, 5, 17, 2, 1.7), (47, 4.4, 33, 2.6, 2.1), (37, 4.2, 39, 1.8, 1.7), (19.4, 3.4, 11, 1.6, 1.5), (61, 4.4, 23, 2.2, 1.9)): k.face([f(a - .2, -d - .2, z + h), f(a + w + .2, -d - .2, z + h), f(a + w + .2, 0, z + h + .8), f(a - .2, 0, z + h + .8)], 'rust', (1.1, 1.0, .95)); [k.face(t if q else t[::-1], 'rust', .7) for q, u in ((0, a - .2), (1, a + w + .2)) for t in ([f(u, -d - .2, z + h), f(u, 0, z + h), f(u, 0, z + h + .8)],)]; k.face([f(a - .2, 0, z + h), f(a + w + .2, 0, z + h), f(a + w + .2, -d - .2, z + h), f(a - .2, -d - .2, z + h)], 'rust', .5); k.box(f, a, a + w, -d, 0, z, z + h, 'form', 1.0, skip='kt')  # полиці з іржавими дахами
    # похилі щити другого ярусу
    for i in range(9):
        a0, a1 = 6 + i * 7, 6 + (i + 1) * 7 - .5; k.face([f(a0, 5.6, top + .5), f(a1, 5.6, top + .5), f(a1, 10.5, top + 11), f(a0, 10.5, top + 11)], 'metal' if i % 3 == 1 else 'form', (.86, .92, .98)); k.box(f, a1, a1 + .5, 5.2, 10, top + .5, top + 10.6, 'form', 1.15, skip='kb')
    k.box(f, 0, L, 10.5, 26, top + 11, top + 14.5, 'metal', (.66, .74, .80), top='roof', skip='k'); k.face([(56, y1, top), (36, y1, top), (36, y1, top + 11.2), (56, y1, top + 11.2)], 'form', .92); k.box(f, 20, 62, 26, 70, top + 11, top + 14, 'form', .9, top='roof', skip='kb')
    k.box(f, .5, 9, -.2, 8, top + .5, top + 10, 'form', (1.05, 1.08, 1.12), top='rust', skip='b')  # сірий короб на розі
    k.face([f(18, 40, top + 14), f(62, 40, top + 14), f(62, 62, top + 25), f(18, 62, top + 25)], 'metal', (.62, .72, .82))
    # каскад: чотири сходини на північ, над кожною — іржавий дах, у кожної — ребра
    lo, hi = 34, 104; yy = y1
    for j, (d, z) in enumerate(((11, 35), (12, 23), (13, 12))):
        n = north(hi, yy + d); k.wall(n, 0, hi - lo, 0, z, 'form', tint=(.92, .95, .98) if j % 2 else 1.02)
        k.quad(west(lo, yy + d), 0, d, 0, z, 0, 'form', .92); up = ((46, 35, 23)[j])
        for i in range(10): u0, u1 = lo + i * (hi - lo) / 10, lo + (i + 1) * (hi - lo) / 10; t = R.uniform(.75, 1.1); k.face([(u1, yy + d + .5, z), (u0, yy + d + .5, z), (u0, yy, z + 2.2), (u1, yy, z + 2.2)][::-1], 'rust' if R.random() < .6 else 'metal', np.array((t, t * .97, t * .93)))
        k.face([(lo, yy, z), (lo, yy, z + 2.2), (lo, yy + d + .5, z)], 'form', .8)
        for u in np.arange(lo + 1, hi, 7): k.face([(u - .35, yy + d + 3.4, 0), (u + .35, yy + d + 3.4, 0), (u + .35, yy + d, z * .8), (u - .35, yy + d, z * .8)][::-1], 'form', 1.2); [k.face(t if s > 0 else t[::-1], 'form', .9) for s in (-.35, .35) for t in ([(u + s, yy + d + 3.4, 0), (u + s, yy + d, z * .8), (u + s, yy + d, 0)],)]
        yy += d
    n = north(hi, y1); k.wall(n, 0, hi - WX, 34, top, 'form', tint=.95); k.quad(n, hi - lo, hi - WX, 0, 34, 0, 'form', .95); k.quad(west(hi - 40, y1), 0, 30, top, top + 14, 0, 'faceold', .9)


def stand(k):
    """Опора, що підперла західну стіну: дві жовті вежі, зв'язка між ними й ферми понад дахом."""
    for y in PLACES['towers']:
        x0, x1, y0, y1 = 16.5, 26.5, y - 3.2, y + 3.2; k.box(W0, x0 - 2, x1 + 1.6, y0 - 1.6, y1 + 1.6, 0, 1.1, 'floor', (1.05, 1.04, 1.0), skip='b'); hs = np.linspace(1.1, 57, 8)
        for a in (x0, x1):
            for b in (y0, y1): beam(k, (a, b, 1.1), (a, b, 57), .42, tint=YELLOW, sides=8); k.box(W0, a - .7, a + .7, b - .7, b + .7, 1.1, 1.3, 'paint', np.array(YELLOW) * .8, skip='b')
        for i, (p, q) in enumerate(zip(hs, hs[1:])):
            for b in (y0, y1): beam(k, (x0, b, q), (x1, b, q), .24, tint=YELLOW, sides=6); beam(k, (x0, b, p if i % 2 else q), (x1, b, q if i % 2 else p), .2, tint=YELLOW, sides=6)
            for a in (x0, x1): beam(k, (a, y0, q), (a, y1, q), .24, tint=YELLOW, sides=6); beam(k, (a, y0, q if i % 2 else p), (a, y1, p if i % 2 else q), .17, tint=YELLOW, sides=6)
            if i in (1, 3, 5): flat(k, x0, y0, x1, y1, q + .26, 'paint', (.42, .42, .40)); k.face([(x0, y1, q + .2), (x1, y1, q + .2), (x1, y0, q + .2), (x0, y0, q + .2)], 'paint', (.34, .34, .33)); k.rail(W0, [(x0, y1, q + .26), (x0, y0, q + .26), (x1, y0, q + .26)], 1.2, 'paint', YELLOW, 3.4, 2, .05)
        for b in (y0, y1): truss(k, (x0, b, 57), (58, b, 60), (0, 0, 1), 4.2, .3, YELLOW, 5)
        for a in (x0, 24, 34, 45, 58): beam(k, (a, y0, 57 + (a - x0) * .072), (a, y1, 57 + (a - x0) * .072), .2, tint=YELLOW); beam(k, (a, y0, 61.2 + (a - x0) * .072), (a, y1, 61.2 + (a - x0) * .072), .2, tint=YELLOW)
        k.tube([(x1 - .5, y1 + .9, 1.1), (x1 - .5, y1 + .9, 57)], .12, 'paint', 5, (.55, .55, .56), False)
    a, b = PLACES['towers']; truss(k, (21.5, a + 3.2, 44), (21.5, b - 3.2, 44), (0, 0, 1), 5, .28, YELLOW, 5, (4.5, 0, 0))


# ── Арка ──────────────────────────────────────────────────
def curve(n=26):
    """Переріз арки зсередини: y, z від південної п'яти до північної."""
    t = np.linspace(0, math.pi, n + 1); return [(ARCH['y'] - ARCH['half'] * math.copysign(abs(math.cos(a)) ** .86, math.cos(a)), ARCH['top'] * math.sin(a) ** .84) for a in t]


def vault(k):
    x0, x1 = ARCH['x0'], ARCH['x1']; C = curve(); run = np.r_[0, np.cumsum([math.dist(p, q) for p, q in zip(C, C[1:])])]; X = np.linspace(x0, x1, 5)
    for i, ((y, z), (v, w)) in enumerate(zip(C, C[1:])):
        for a, b in zip(X, X[1:]): t = R.uniform(.94, 1.04); k.face([(a, y, z), (a, v, w), (b, v, w), (b, y, z)], 'skin', t, uv=np.array([(a, run[i]), (a, run[i + 1]), (b, run[i + 1]), (b, run[i])]) / 8)
    for x in np.linspace(x0 + 6, x1 - 6, 13):  # ребра між листами
        for (y, z), (v, w) in zip(C, C[1:]): n = np.array((0, ARCH['y'] - (y + v) / 2, 30 - (z + w) / 2)); n /= np.linalg.norm(n); p, q = np.array((x, y, z)), np.array((x, v, w)); k.face([p - (.35, 0, 0) + n * .5, q - (.35, 0, 0) + n * .5, q + (.35, 0, 0) + n * .5, p + (.35, 0, 0) + n * .5], 'skin', .86); k.face([p - (.35, 0, 0), q - (.35, 0, 0), q - (.35, 0, 0) + n * .5, p - (.35, 0, 0) + n * .5], 'skin', .7); k.face([p + (.35, 0, 0), p + (.35, 0, 0) + n * .5, q + (.35, 0, 0) + n * .5, q + (.35, 0, 0)], 'skin', .7)
    # торці: західний — з воротами, східний — далеко за саркофагом
    gates = ((84, 98, 0, 14), (52, 57, 0, 5.5))
    for (y, z), (v, w) in zip(C, C[1:]):
        k.face([(x1, y, 0), (x1, v, 0), (x1, v, w), (x1, y, z)][::-1] if max(z, w) > .1 else [], 'skin', .9) if z > .01 or w > .01 else None
    ys = sorted({*(y for y, _ in C), *(q for g in gates for q in g[:2])}); H = lambda y: np.interp(y, [p[0] for p in C], [p[1] for p in C])
    for y, v in zip(ys, ys[1:]):
        g = next((q for q in gates if q[0] <= y and v <= q[1]), None); lo = g[3] if g else 0; pts = [(x0, v, lo), (x0, y, lo), (x0, y, H(y)), (x0, v, H(v))]; pts = [p for i, p in enumerate(pts) if math.dist(p, pts[i - 1]) > .01]; k.face(pts[::-1], 'skin', R.uniform(.92, 1.02))
    for y0, y1, _, z in gates:
        e = east(x0, y0); w = y1 - y0
        for i in range(round(z / .7)): u = i * z / round(z / .7); h = z / round(z / .7); k.face([(x0 - .5, y1, u), (x0 - .5, y0, u), (x0 - .5, y0, u + h), (x0 - .5, y1, u + h)][::-1], 'paint', np.array((.40, .47, .52)) * (1 if i % 2 else .82))
        for p, q in (((x0 - .5, y0, 0), (x0, y0, 0)), ((x0, y1, 0), (x0 - .5, y1, 0))): k.face([p, q, (*q[:2], z), (*p[:2], z)][::-1], 'paint', (.3, .3, .3))
        k.face([(x0 - .5, y0, z), (x0, y0, z), (x0, y1, z), (x0 - .5, y1, z)][::-1], 'paint', (.3, .3, .3)); k.box(W0, x0, x0 + .5, y0 - .6, y0, 0, z + .6, 'paint', YELLOW, skip='lb'); k.box(W0, x0, x0 + .5, y1, y1 + .6, 0, z + .6, 'paint', YELLOW, skip='lb'); k.box(W0, x0, x0 + .5, y0, y1, z, z + .6, 'paint', YELLOW, skip='lfk')
    for y in np.arange(-60, 125, 20.5): h = float(H(y)); k.box(W0, x0, x0 + .6, y - .4, y + .4, 16 if 80 < y < 100 else 0, h - .5, 'paint', (.66, .69, .71), skip='lb')
    k.box(W0, x0, x0 + 1.6, 10, 130, 22, 22.25, 'paint', (.5, .52, .53), skip='l'); k.rail(W0, [(x0 + 1.5, 16.5, 22.25), (x0 + 1.5, 130, 22.25)], 1.2, 'paint', YELLOW, 6, 2, .05)


def cranes(k):
    """Мостові крани під самим склепінням: рейки вздовж арки й два мости впоперек."""
    white = (.80, .81, .80)
    for y in (-11, 31, 73): z = 83; k.box(W0, ARCH['x0'], ARCH['x1'], y - .5, y + .5, z, z + 1.6, 'paint', white); [beam(k, (x, y, z + 1.6), (x, y, 91), .25, tint=white) for x in range(-36, 110, 18)]
    for x in (-8, 34):
        truss(k, (x, -13, 77.5), (x, 75, 77.5), (0, 0, 1), 4.6, .28, YELLOW, 5.5, (5, 0, 0)); y = 62 if x < 0 else 44; k.box(W0, x - .6, x + 5.6, y - 2.4, y + 2.4, 75.6, 77.6, 'paint', (.86, .60, .10)); beam(k, (x + 2.5, y, 58), (x + 2.5, y, 75.6), .07, tint=DARK); k.box(W0, x + 1.7, x + 3.3, y - .7, y + .7, 56, 58, 'paint', YELLOW)


# ── Старий машзал і підлога ───────────────────────────────
def deaerator(k):
    """Північна стіна деаераторної: спільна для двох часів, різна лише шкіра."""
    skin = 'face' if NEW else 'faceold'; f = north(36, SOUTH); x = lambda v: 36 - v; far = -63 if NEW else ARCH['x0']
    tone = 1.0 if NEW else .92; cuts = [x(9), x(-13), x(-35), x(far)]; cuts[-1] = max(cuts[-1], cuts[-2] + 1)
    for a, b in zip([0, *cuts], cuts):
        z1 = 43 if a == 0 else 39.5; holes = [(a + .8, b - .8, 7, 9.5), (a + .8, b - .8, 11, 13.2)] + ([((a + b) / 2 - 1.2, (a + b) / 2 + 1.2, 25, 27.5)] if a else []); holes = [h for h in holes if h[1] > h[0]]
        k.wall(f, a, b, 0, z1, skin, holes, .4, tint=np.array((1, 1, 1)) * tone, pane=lambda f, b0, b1, y0, y1, e: panes(k, f, b0, b1, y0, y1, e)); k.box(f, a, b, -.25, .4, z1, z1 + .9, 'paint', (.72, .72, .70) if NEW else (.36, .35, .33), skip='k')
    k.quad(west(9, SOUTH), 0, 6, 39.5, 43, 0, skin, tone) if not NEW else None
    # прибудова: низька, перед стіною
    l = north(21, 24); k.wall(l, 0, 21, 0, 17, skin, [(2, 19, 9, 11.4), (3, 6.4, 0, 3.6)], .4, tint=tone, pane=lambda f, b0, b1, y0, y1, e: panes(k, f, b0, b1, y0, y1, e) if y0 else door(k, f, b0, b1, y1, e)); k.quad(west(0, 24), 0, 7.5, 0, 17, 0, skin, tone * .96); k.quad(east(21, SOUTH), 0, 7.5, 0, 17, 0, skin, tone * .96); flat(k, 0, SOUTH, 21, 24, 17, 'roof'); k.box(l, -.2, 21.2, -.2, .3, 17, 17.7, 'paint', (.74, .74, .72) if NEW else (.38, .37, .35), skip=''); k.box(west(0, 24), -.2, 7.4, -.2, .3, 17, 17.7, 'paint', (.74, .74, .72) if NEW else (.38, .37, .35), skip='')


def panes(k, f, b0, b1, y0, y1, e, step=1.5):
    """Смуга вікон: скло блакитне й ціле — чи темне, місцями зашите листом."""
    r = k.rng; n = max(1, round((b1 - b0) / (step * 4)))
    for i in range(n):
        u0, u1 = b0 + (b1 - b0) * i / n, b0 + (b1 - b0) * (i + 1) / n; g = r.uniform(.85, 1.15)
        if NEW: k.quad(f, u0, u1, y0, y1, e, 'paint', np.array((.13, .20, .26)) * g)
        elif r.random() < .35: k.quad(f, u0, u1, y0, y1, e, 'metal', np.array((.62, .60, .58)) * g)
        else: k.quad(f, u0, u1, y0, y1, e, 'paint', np.array((.075, .085, .09)) * g)
    m = max(1, round((b1 - b0) / (step * 2))); tint = (.92, .92, .89) if NEW else (.34, .32, .30)
    for i in range(m + 1): u = b0 + (b1 - b0 - .12) * i / m; k.quad(f, u, u + .12, y0, y1, e - .06, 'paint', tint)
    k.quad(f, b0, b1, (y0 + y1) / 2 - .06, (y0 + y1) / 2 + .06, e - .07, 'paint', tint)


def door(k, f, b0, b1, y1, e):
    c = np.array((.36, .50, .48) if NEW else (.30, .30, .29)); k.quad(f, b0, b1, 0, y1, e, 'paint', c); m = (b0 + b1) / 2; k.quad(f, m - .04, m + .04, 0, y1, e - .02, 'paint', c * .5)
    for a in (b0 + .25, m + .2): k.quad(f, a, a + (b1 - b0) / 2 - .45, y1 * .55, y1 - .3, e - .02, 'paint', (.32, .42, .46) if NEW else (.08, .08, .08))


def ground(k):
    x0, y0, x1, y1 = ARCH['x0'] - .6, SOUTH, WX, 100
    flat(k, x0, y0, 34, y1, 0, 'floor', 1.0, 12); flat(k, x0, y1, 34, 154, 0, 'floor', .92, 27); flat(k, 34, 128, 112, 154, 0, 'floor', .9, 40)
    P = PLACES['points']; w = .09
    for a, b in (('gate', 'yard'), ('yard', 'wall'), ('wall', 'corner'), ('yard', 'south')):  # жовтий маршрут
        p, q = np.array(P[a], float), np.array(P[b], float); d = (q - p) / np.linalg.norm(q - p); n = np.array((-d[1], d[0]))
        for s in (-.8, .8): k.face([(*(p + n * (s + c) + d * e), .008) for c, e in ((-w, 0), (-w, np.linalg.norm(q - p)), (w, np.linalg.norm(q - p)), (w, 0))], 'paint', (.80, .60, .10))


def crate(k, x, y, yaw, L, tint, z=0.0):
    """Морський контейнер: гофра — справжніми ребрами."""
    f = Loose((x, y, z), yaw); w = 2.44; h = 2.6; c = np.array(tint, float); k.box(f, 0, L, 0, w, .12, h, 'paint', c, top='paint')
    for d, o in ((0, -1), (w, 1)):
        for a in np.arange(.35, L - .3, .56): e = d + o * .05; k.box(f, a, a + .28, min(d, e), max(d, e), .3, h - .2, 'paint', c * 1.12, skip='b')
    for a in (0, L - .12):
        for d in (-.06, w - .06): k.box(f, a, a + .12, d, d + .12, 0, h + .02, 'paint', c * .7)
    for d in (.4, 1.0, 1.44, 2.04): k.tube([f(L + .05, d, .2), f(L + .05, d, h - .1)], .025, 'paint', 5, (.7, .7, .68), False)


def mast(k, x, y, h=11):
    k.box(W0, x - .8, x + .8, y - .8, y + .8, 0, .7, 'floor', 1.05, skip='b'); beam(k, (x, y, .7), (x, y, h), .11, tint=YELLOW, sides=6); f = Loose((x, y, h), math.atan2(60 - y, 14 - x) - math.pi / 2, -.5)
    for a in (-.75, .15): k.box(f, a, a + .6, 0, .16, 0, .5, 'paint', (.2, .2, .2), skip='f'); k.quad(f, a, a + .6, 0, .5, 0, 'paint', (.2, .2, .2)); k.face([f(a + .04, .17, .04), f(a + .56, .17, .04), f(a + .56, .17, .46), f(a + .04, .17, .46)][::-1], 'paint', (1.9, 1.85, 1.7), .9)


def yard(k):
    """Робочий двір під аркою: контейнери, загорожі, щогли зі світлом, балони, кабель."""
    crate(k, -33, 70, 0.02, 12.2, (.18, .34, .52)); crate(k, -31, 66.6, -.01, 6.1, (.72, .72, .70)); crate(k, -33, 70.05, .02, 6.1, (.70, .34, .16), 2.62); crate(k, -14, 116, .3, 12.2, (.70, .70, .68)); crate(k, 2, 121, .1, 12.2, (.18, .34, .52))
    for x, y in PLACES['masts']: mast(k, x, y)
    for i in range(9):  # бетонні блоки біло-червоним краєм уздовж опори
        y = 47.8 + i * 2.55; f = Loose((18.2, y, 0), math.pi / 2 + R.normal(0, .02))
        if i in (3, 4, 5): continue
        for p, q in (((-.32, 0), (-.18, .5)), ((-.18, .5), (-.11, .9)), ((.11, .9), (.18, .5)), ((.18, .5), (.32, 0))): k.face([f(0, *p), f(2.4, *p), f(2.4, *q), f(0, *q)][::-1 if p[0] > 0 or q[0] > 0 else 1], 'floor', 1.12) if 0 else k.face([f(0, *q), f(0, *p), f(2.4, *p), f(2.4, *q)], 'floor', 1.12)
        k.face([f(0, -.11, .9), f(2.4, -.11, .9), f(2.4, .11, .9), f(0, .11, .9)], 'paint', (.85, .22, .16) if i % 2 else (.9, .9, .88))
        for a, s in ((0, 1), (2.4, -1)): t = [f(a, *v) for v in ((.32, 0), (-.32, 0), (-.18, .5), (-.11, .9), (.11, .9), (.18, .5))]; k.face(t if s > 0 else t[::-1], 'floor', 1.0)
    for x, y in ((16.5, 112), (18, 112.6), (17.1, 114)): r = .9; f = Loose((x, y, r), R.uniform(0, 3), math.pi / 2); lathe(k, f, 0, 0, -.5, [(.001, 0), (r, 0), (r, .06), (.45, .06), (.45, .94), (r, .94), (r, 1.0), (.001, 1.0)], 'paint', (.55, .40, .24), 16); lathe(k, f, 0, 0, -.42, [(.72, 0), (.72, .84)], 'paint', DARK, 16)
    for i in range(3): lathe(k, W0, -26.4 + i * .42, 65.4, 0, [(.001, 0), (.15, 0), (.15, 1.2), (.06, 1.36), (.05, 1.5), (.001, 1.5)], 'paint', ((.30, .42, .60), (.62, .62, .60), (.30, .42, .60))[i], 12)
    for d in (.35, .7): k.tube([(-40, SOUTH + 1.2, d + .3), (24, SOUTH + 8.9 if False else SOUTH + 1.2, d + .3)][:2] if False else [(-44, SOUTH + 1.4, d + .4), (-1.5, SOUTH + 1.4, d + .4), (-1.5, 25.4, d + .4), (22.5, 25.4, d + .4), (22.5, 32, d + .4)], .13, 'paint', 8, (.62, .64, .65), False)
    for x in range(-42, -2, 5): k.box(W0, x - .1, x + .1, SOUTH + 1.1, SOUTH + 1.7, 0, .62, 'paint', (.3, .3, .3), skip='b')
    x = WX - 2.6  # повітропровід і кабельна полиця вздовж західної стіни
    k.tube([(x, 27, 6.4), (x, 92, 6.4)], .62, 'paint', 12, (.70, .73, .75)); [k.ring(Loose((x, y, 6.4), 0, math.pi / 2), (0, 0), .62, .70, -.07, .07, 'paint', 12, (.52, .55, .57)) for y in range(30, 92, 5)]
    for y in range(33, 92, 9): k.box(W0, x - .5, WX, y - .08, y + .08, 5.5, 5.7, 'paint', YELLOW, skip='r'); k.tube([(x - .4, y, 0), (x - .4, y, 5.5)], .07, 'paint', 6, YELLOW, False)
    k.box(W0, WX - 1.2, WX - .55, 25, 95, 1.5, 1.56, 'paint', (.62, .64, .65)); [k.tube([(WX - 1.1 + i * .13, 25, 1.6), (WX - 1.1 + i * .13, 95, 1.6)], .045, 'paint', 5, c, False) for i, c in enumerate((DARK, DARK, (.62, .26, .12), DARK))]; [k.box(W0, WX - 1.2, WX - .1, y - .04, y + .04, 1.4, 1.5, 'paint', (.5, .52, .53)) for y in range(27, 95, 4)]  # нижче за малюнок на стіні: полиця перед ним різала б його навпіл
    for y, h in ((49.5, 1.9), (70.5, 2.1)): k.box(W0, 26.6, 27.4, y, y + 1.6, 0, h, 'paint', (.56, .60, .62), skip='b'); k.quad(west(26.6, y + 1.6), .1, 1.5, .15, h - .12, -.01, 'paint', (.62, .66, .68)); [k.quad(west(26.6, y + 1.6), .3 + i * .3, .45 + i * .3, h - .5, h - .38, -.02, 'paint', c, .7) for i, c in enumerate(((.3, .9, .4), (.95, .7, .2), (.3, .9, .4)))]
    # стійки з ланцюгом уздовж маршруту біля воріт
    for x in np.arange(-34, -21, 3.2): y = 94 - (x + 40) * .615 + 2.6; lathe(k, W0, x, y, 0, [(.18, 0), (.18, .05), (.035, .09), (.035, .95), (.05, .98), (.001, 1.02)], 'paint', (.86, .24, .16), 8); k.tube([(x, y, .9), (x + 1.6, y - .98, .66), (x + 3.2, y - 1.97, .9)], .014, 'paint', 4, (.9, .9, .88), False)


# ── Цілий блок ────────────────────────────────────────────
def mass(k, x0, y0, x1, y1, z0, z1, bands=(), top='roof', tint=1.0, sides='wns', edge=.8):
    """Об'єм із панелей зі смугами вікон на трьох видимих сторонах."""
    for s, f, L in (('w', west(x0, y1), y1 - y0), ('n', north(x1, y1), x1 - x0), ('s', south(x0, y0), x1 - x0), ('e', east(x1, y0), y1 - y0)):
        if s not in sides: continue
        cut = [(1.2, L - 1.2, a, b) for a, b in bands]; k.wall(f, 0, L, z0, z1, 'face', cut, .35, tint=tint, pane=lambda f, b0, b1, a, b, e: panes(k, f, b0, b1, a, b, e))
        k.box(f, -.15, L + .15, -.15, .25, z1, z1 + edge, 'paint', (.78, .78, .75), skip='')
    flat(k, x0, y0, x1, y1, z1 + .02, top, .9)


def block(k):
    A = BLOCK; k.quad(west(A['x'], A['y1']), 0, A['y1'] - A['y0'], 0, 3, -.12, 'paint', (.40, .40, .39))
    f = west(A['x'], A['y1']); L = A['y1'] - A['y0']; holes = [(1.5, L - 14, a, b) for a, b in ((13, 15), (25, 27), (37, 38.6), (43, 45.5))] + [(5, 8.4, 3, 11.5), (24, 28.6, 3, 7.4), (L - 12, L - 9, 14, 45)]; k.wall(f, 0, L, 3, A['top'], 'face', holes, .4, pane=lambda *q: panes(k, *q)); k.box(f, -.15, L + .15, -.2, .25, A['top'], A['top'] + 1, 'paint', (.78, .78, .75), skip='')
    for a0, a1, h, c in ((23.4, 29.2, 3, .5), (4, 9.4, 3, .5)): k.box(f, a0, a1, -2.2, 0, h, h + .3, 'paint', (.80, .80, .77), skip='k')
    for a in (.9, 18.4, 31, 43.6, L - .9): k.tube([f(a, -.16, .1), f(a, -.16, A['top'])], .11, 'paint', 6, (.62, .64, .62), False); [k.box(f, a - .17, a + .17, -.2, 0, z, z + .12, 'paint', (.5, .5, .49), skip='k') for z in range(4, 50, 6)]
    for z0, z1, t in ((3, 3.35, .62), (12.2, 12.5, .72), (24.2, 24.5, .72), (36.2, 36.5, .72)): k.box(f, 0, L, -.14, 0, z0, z1, 'paint', (t, t, t * .97), skip='k')
    a = L - 5.2
    for u in (a, a + .8): k.tube([f(u, -.45, 3), f(u, -.45, A['top'] + 1.6)], .05, 'paint', 5, (.72, .40, .16), False)
    for z in np.arange(3.4, A['top'] + 1, .9): k.tube([f(a, -.45, z), f(a + .8, -.45, z)], .025, 'paint', 3, (.72, .40, .16), False)
    for i in range(7): k.box(f, 33 + i * 1.5, 33.9 + i * 1.5, -.12, 0, 7.4, 9.4, 'paint', (.46, .48, .48), skip='k')  # ґрати вентиляції
    k.rail(W0, [(36.4, 27.2, A['top'] + 1), (36.4, 92.8, A['top'] + 1)], 1.1, 'paint', (.75, .75, .72), 5, 2, .05); k.rail(W0, [(42.4, 30.2, 58.3), (42.4, 83.8, 58.3)], 1.1, 'paint', (.75, .75, .72), 5, 2, .05)
    for a in (12.5, 41): k.box(f, a, a + 2.4, -.16, -.1, .1, 2.6, 'paint', (.34, .48, .46), skip='kb')
    flat(k, 36, 27, 105, 93, A['top'], 'roof'); n = north(105, A['y1']); k.wall(n, 0, 69, 0, A['top'], 'face', [(2, 67, a, b) for a, b in ((25, 27), (43, 45.5))], .4, pane=lambda *q: panes(k, *q)); k.box(n, -.15, 69.15, -.2, .25, A['top'], A['top'] + 1, 'paint', (.78, .78, .75), skip='')
    mass(k, 42, 30, 104, 84, A['top'], 57.5, ((53, 56),), tint=.96); mass(k, 45, 45, 105, 69, 57.5, 71.5, (), tint=.90); mass(k, 105, 45, 129, 69, 57.5, 75); mass(k, 105, 69, 129, 93, 50, 66.5); mass(k, 99, 21, 135, 45, 40, 71)
    mass(k, 45, 93, 81, 112, 0, 20, ((8, 10.4), (14, 16))); mass(k, 81, 93, 153, 142, 0, 24, ((8, 10.4),)); mass(k, 22, SOUTH - 3, 36, 27, 0, 54, (), sides='wn')  # сходова вежа
    s = north(36, 27)
    for z in range(5, 52, 6): k.quad(s, 5, 9, z, z + 2.2, -.02, 'paint', (.32, .43, .50)); k.quad(s, 6.95, 7.05, z, z + 2.2, -.04, 'paint', (.9, .9, .88))
    k.quad(west(-63, SOUTH), 0, 66.5, 0, 33.5, 0, 'face'); flat(k, -63, -50, 36, SOUTH, 39.6, 'roof', .8)


def chimney(k):
    x, y = PLACES['stack']; q = lambda r, i, z, n=8: (x + math.cos((i + .5) / n * math.tau) * r, y + math.sin((i + .5) / n * math.tau) * r, z); red, white = (.80, .16, .12), (.95, .94, .90)
    z = 75
    for t, c in ((85, red), (102, white), (106, red), (112, white), (118, red), (129, white), (135, red), (142, white), (150.5, red)): lathe(k, W0, x, y, z, [(4.5, 0), (4.5, t - z)], 'paint', c, 16); z = t
    k.poly([q(4.4, i, 150.4, 16) for i in range(16)], 'paint', tint=DARK); hs = [75, 89.5, 104, 115, 126, 137, 148]; rr = [12.5, 9.2, 6.4, 6.3, 6.3, 6.3, 6.3]
    for (a, r0), (b, r1) in zip(zip(hs, rr), list(zip(hs, rr))[1:]):
        for i in range(8): beam(k, q(r0, i, a), q(r1, i, b), .2, tint=(.86, .86, .83)); beam(k, q(r0, i, a), q(r1, i + 1, b), .11, tint=(.80, .80, .78), sides=3); beam(k, q(r0, i + 1, a), q(r1, i, b), .11, tint=(.80, .80, .78), sides=3)
    for h in hs[2:]:
        for i in range(8): p = [q(4.5, i, h), q(7.4, i, h), q(7.4, i + 1, h), q(4.5, i + 1, h)]; k.face(p, 'paint', (.6, .6, .58)); k.face([(a, b, h - .5) for a, b, _ in p][::-1], 'paint', (.45, .45, .44)); k.face([(*p[1][:2], h - .5), (*p[2][:2], h - .5), p[2], p[1]], 'paint', (.66, .66, .64)); beam(k, (*p[1][:2], h + 1.3), (*p[2][:2], h + 1.3), .06, tint=(.8, .8, .78), sides=3)


ROADS = ((-120, 80, 4, 98), (-19, 24, -9, 80), (4, 24, 22, 112), (22, 24, 36, 47), (22, 70, 36, 112))


def lawns(k):
    """Двір клітинками: асфальт, газони між бордюрами."""
    X = sorted({-120, -46, *(v for r in ROADS for v in r[::2])}); Y = sorted({SOUTH, 154, *(v for r in ROADS for v in r[1::2])}); hard = lambda x, y: any(a < x < c and b < y < d for a, b, c, d in ROADS)
    for x0, x1 in zip(X, X[1:]):
        for y0, y1 in zip(Y, Y[1:]):
            h = hard((x0 + x1) / 2, (y0 + y1) / 2); flat(k, x0, y0, x1, y1, 0 if h else .06, 'road' if h else 'lawn', (.80, .94, 1.08) if h else (1.0, 1.0, .95), 14 if x0 >= -46 else 40)
            if h: continue
            for s, a, b, f in (('w', y0, y1, west(x0, y1)), ('e', y0, y1, east(x1, y0)), ('n', x0, x1, north(x1, y1)), ('s', x0, x1, south(x0, y0))):
                m = (a + b) / 2; o = dict(w=(x0 - .1, m), e=(x1 + .1, m), n=(m, y1 + .1), s=(m, y0 - .1))[s]
                if hard(*o): k.box(f, 0, b - a, -.1, .1, 0, .15, 'paint', (.80, .79, .75), skip='b')
    for a in ((36, 112, 160, 154), (-120, 154, 160, 420), (-420, -300, -120, 420)): flat(k, *a, .03, 'lawn', (.95, 1.0, .85), 150)
    flat(k, -120, -300, 160, SOUTH, .02, 'lawn', (.95, 1.0, .85), 200)


def lamp(k, x, y, yaw):
    f = Loose((x, y, 0), yaw); lathe(k, f, 0, 0, 0, [(.16, 0), (.16, .9), (.08, 1.0), (.06, 8)], 'paint', (.82, .82, .79), 8); k.tube([f(0, 0, 7.9), f(.3, 0, 8.5), f(1.5, 0, 8.8)], .045, 'paint', 6, (.82, .82, .79)); k.box(f, 1.3, 2.1, -.17, .17, 8.7, 8.88, 'paint', (.7, .7, .68)); k.face([f(1.35, .13, 8.69), f(2.05, .13, 8.69), f(2.05, -.13, 8.69), f(1.35, -.13, 8.69)], 'paint', (1, .98, .9), .5)


LAMPS = ((-20.4, 50, 0), (-20.4, 68, 0), (-7.6, 34, math.pi), (2.6, 100, 0), (-30, 100, -math.pi / 2), (-52, 100, -math.pi / 2), (2.6, 36, 0))


def garden(k):
    for q in LAMPS: lamp(k, *q)
    for x, y, yaw in ((-20.6, 58, math.pi / 2), (2.4, 58, math.pi / 2), (2.4, 52, math.pi / 2)):  # лави
        f = Loose((x, y, 0), yaw); [k.box(f, a, a + .08, 0, .45, 0, .42, 'paint', (.62, .62, .60)) for a in (.2, 1.6)]; [k.box(f, 0, 1.9, d, d + .09, .42, .46, 'paint', (.72, .48, .24)) for d in (0, .12, .24, .36)]; [k.box(f, 0, 1.9, .46, .5, z, z + .1, 'paint', (.72, .48, .24)) for z in (.6, .76)]
    x0, y0, x1, y1 = BED = (25.5, 49.5, 33, 67.5)
    for f, L in ((west(x0, y1), y1 - y0), (east(x1, y0), y1 - y0), (north(x1, y1), x1 - x0), (south(x0, y0), x1 - x0)): k.box(f, -.12, L + .12, 0, .12, 0, .34, 'paint', (.86, .85, .80), skip='b')
    flat(k, x0, y0, x1, y1, .26, 'paint', (.20, .14, .09))
    f = Loose((-10.0, 35.4, 0), rad(-14)); k.box(f, -.42, .42, -.3, .3, 0, 1.75, 'paint', (.80, .20, .22)); k.box(f, -.36, .36, .3, .32, .95, 1.6, 'paint', (.94, .92, .86)); k.box(f, -.30, .30, .32, .33, 1.35, 1.52, 'paint', (.24, .46, .56)); [lathe(k, f, a, .33, 1.08, [(.001, 0), (.05, .0), (.05, .10), (.02, .13), (.001, .14)], 'paint', c, 10, .2) for a, c in ((-.2, (.95, .74, .36)), (0, (.60, .80, .50)), (.2, (.92, .55, .66)))]


def plants():
    """Липнева зелень: тополі рядом, берези далі, троянди під стіною. З воріт дах блока й труба лишаються видними."""
    cells = json.loads((OUT / 'leaves.json').read_text()); kinds = list(cells); bed = Bed(kinds, R); hard = lambda x, y, m=1.2: any(a - m < x < c + m and b - m < y < d + m for a, b, c, d in ROADS)
    for y in np.arange(28, 76, 7.5): bed.put('poplar', -26 + R.normal(0, .3), y, R.uniform(13, 16)); bed.free(-26, y, 3)
    for x, y in ((-3, 30), (-3.4, 45), (-2.6, 62)): bed.put('maple', x, y, R.uniform(6.5, 8)); bed.free(x, y, 3)
    for x, y in ((-36, 62), (-40, 48), (-34, 34), (-43, 70)): bed.put('birch', x, y, R.uniform(9, 12)); bed.free(x, y, 3)
    for x in np.arange(-110, 30, 8): bed.put(kinds[kinds.index('poplar')] if R.random() < .5 else 'birch', x + R.normal(0, 1.5), 121 + R.normal(0, 3), R.uniform(11, 17))
    for x, y in scatter(R, 60, (-150, -20, -60, 200), lambda x, y: not hard(x, y, 4) and x < -62 - (0 if y > 20 else 12) and bed.free(x, y, 3)): bed.put(['poplar', 'birch', 'maple', 'birch'][R.integers(4)], x, y, R.uniform(8, 17))
    for x in (-19.8, -8.2):
        for y in np.arange(27, 78, 1.5): bed.put('hedge', x, y, R.uniform(.62, .72), yaw=math.pi / 2)
    for y in np.arange(50.3, 67, .62):
        for x in np.arange(26.3, 32.8, .85): bed.put('roses' if (y // 3) % 2 else 'tulips', x + R.normal(0, .12), y + R.normal(0, .12), R.uniform(.5, .72), .24)
    for x, y in scatter(R, 900, (-46, 24, 36, 125), lambda x, y: not hard(x, y, .15) and not (25 < x < 34 and 49 < y < 68)): bed.put(['grass', 'grass', 'flowers', 'weeds'][R.integers(4)], x, y, R.uniform(.2, .42), .05)
    np.save(OUT / 'rea-plants.npy', np.array(bed.out)); return cells, kinds


# ── Знахідка, пробовідбірник, стенд ───────────────────────
def props():
    """Парфум «Четвертий енергоблок»: скляний блок, корок — труба в червоно-білу смужку. Поруч — усе, що стоїть в обох часах."""
    k = Kit(5); x, y = PLACES['table']; h = PLACES['top']; P = PLACES['points']['wall']; g = Loose((x, y, 0), math.atan2(P[1] - y, P[0] - x) - math.pi / 2)  # d — до гравця
    k.box(g, -.75, .75, -.36, .36, h - .035, h, 'paint', (.74, .76, .77)); [k.tube([g(a, d, 0), g(a, d, h - .035)], .022, 'paint', 8, (.50, .52, .54)) for a in (-.68, .68) for d in (-.3, .3)]; k.box(g, -.66, .66, -.28, .28, .22, .245, 'paint', (.58, .60, .61))
    k.box(g, .34, .66, -.2, .16, h, h + .2, 'paint', (.90, .62, .10)); k.box(g, .37, .63, .16, .165, h + .03, h + .17, 'paint', (.16, .18, .19)); k.box(g, .40, .56, .165, .168, h + .09, h + .15, 'paint', (.42, .85, .45), glow=.5); k.tube([g(.6, -.02, h + .2), g(.6, -.02, h + .3)], .012, 'paint', 6, DARK)  # лічильник проб
    for i, a in enumerate((-.62, -.52, -.42)): lathe(k, g, a, .1 - .06 * i, h, [(.001, 0), (.034, 0), (.034, .10), (.018, .13), (.018, .15), (.001, .15)], 'paint', ((.92, .86, .70), (.78, .88, .80), (.90, .74, .74))[i], 12)
    base = k.faces; k.faces = []; f = lambda a, d, z: g(a - .03, d + .02, h + z); glass, deep, white, red = (.98, .36, .20), (.80, .22, .16), (.96, .95, .92), (.88, .13, .12)
    k.box(f, -.20, .20, -.105, .105, 0, .022, 'paint', GOLD, glow=.2); k.box(f, -.185, .185, -.09, .09, .022, .19, 'paint', glass, glow=.5); k.box(f, -.165, .185, -.075, .075, .19, .215, 'paint', deep, glow=.45); k.box(f, -.10, .145, -.062, .062, .215, .275, 'paint', glass, glow=.55)
    for z in (.045, .152, .168): k.box(f, -.187, .187, -.092, .092, z, z + .006, 'paint', GOLD, glow=.2)
    for a in np.arange(-.09, .14, .03): k.box(f, a, a + .012, .062, .0635, .232, .262, 'paint', GOLD, glow=.3)
    c = (.075, 0); s = .275; lathe(k, f, *c, s, [(.052, 0), (.052, .014), (.034, .018), (.030, .03)], 'paint', GOLD, 20, .3); z = s + .03
    for i in range(7): lathe(k, f, *c, z, [(.026, 0), (.026, .036)], 'paint', red if i % 2 == 0 else white, 18, .35); z += .036
    lathe(k, f, *c, z, [(.026, 0), (.031, .003), (.031, .012), (.022, .012), (.020, .004), (.001, .004)], 'paint', GOLD, 18, .3)
    for r, zz in ((.036, s + .10), (.036, s + .19)): lathe(k, f, *c, zz, [(.026, 0), (r, .001), (r, .006), (.026, .007)], 'paint', GOLD, 8, .3)
    for i in range(6): t = (i + .5) / 6 * math.tau; k.tube([f(c[0] + math.cos(t) * .046, c[1] + math.sin(t) * .046, s + .014), f(c[0] + math.cos(t) * .034, c[1] + math.sin(t) * .034, s + .10), f(c[0] + math.cos(t) * .034, c[1] + math.sin(t) * .034, s + .19)], .0022, 'paint', 4, GOLD)
    jar = k.faces; k.faces = base
    x, y = PLACES['sampler']; Q = PLACES['points']['yard']; m = Loose((x, y, 0), math.atan2(Q[1] - y, Q[0] - x) - math.pi / 2)  # пробовідбірник повітря: насос, стійка, лійка з фільтром
    for t in (.5, 2.6, 4.7): k.tube([m(0, 0, .75), m(math.cos(t) * .55, math.sin(t) * .55, .02)], .02, 'paint', 6, (.5, .52, .54))
    k.tube([m(0, 0, .7), m(0, 0, 1.85)], .025, 'paint', 8, (.62, .64, .65)); k.box(m, -.24, .24, -.16, .16, .72, 1.02, 'paint', (.90, .62, .10)); k.box(m, -.18, .18, .16, .168, .78, .96, 'paint', (.16, .18, .19)); lathe(k, m, 0, 0, 1.85, [(.03, 0), (.16, .10), (.17, .12), (.17, .16), (.155, .16), (.15, .13), (.001, .13)], 'paint', (.86, .87, .86), 18); k.tube([m(.2, 0, 1.0), m(.38, 0, 1.25), m(.3, 0, 1.7), m(.03, 0, 1.88)], .016, 'paint', 6, DARK); k.box(m, -.26, .26, .17, .185, 1.08, 1.78, 'paint', (.50, .36, .22))
    x, y = PLACES['board']; Q = PLACES['points']['south']; b = Loose((x, y, 0), math.atan2(Q[1] - y, Q[0] - x) - math.pi / 2)
    for a in (-.6, .6): k.tube([b(a, 0, 0), b(a, 0, 2.15)], .03, 'paint', 8, (.62, .64, .65)); k.box(b, a - .05, a + .05, -.35, .35, 0, .05, 'paint', (.5, .52, .54))
    k.box(b, -.66, .66, -.02, .02, .95, 2.05, 'paint', (.86, .88, .88)); k.box(b, -.66, .66, .02, .03, 1.93, 2.05, 'paint', YELLOW)
    for n, faces in (('things', k.faces), ('perfume', jar)): d = arrays(faces); assert list(d) == ['paint']; np.savez(OUT / f'rea-{n}.npz', **d['paint'])
    yaw = lambda F: float(math.atan2((F(0, 1, 0) - F(0, 0, 0))[0], -(F(0, 1, 0) - F(0, 0, 0))[1])); tip = lambda F, *p: [float(v) for v in F(*p)]
    (OUT / 'rea-labels.json').write_text(json.dumps(dict(jar=[*tip(f, 0, .0925, .1), yaw(g)], card=[*tip(m, 0, .19, 1.43), yaw(m)], sheet=[*tip(b, 0, .024, 1.44), yaw(b)])))


# ── Збірка, світло, пакунок ───────────────────────────────
LINEAR = lambda v: ((np.asarray(v, float) / 255) ** 2.2)
BORROWED = dict(rust='pripyat/assets/rust.webp', metal='pripyat/assets/metal.webp', roof='pripyat/assets/roof.webp', lawn='pripyat/assets/lawn.webp', road='lis/assets/road2.webp')


def albedo(mat, tint):
    if mat in ('white', 'paint'): c = np.ones(3)
    else: c = LINEAR(np.asarray(Image.open(LOCAL / BORROWED[mat] if mat in BORROWED else OUT / 'tex-rea' / f'{mat}.webp').convert('RGB'), float).reshape(-1, 3).mean(0))
    return np.clip(c * tint[:, :3], .02, .85)


def weight(p):
    """Скільки уваги карті світла: під ногами — повна, склепінню за сто метрів — крихта."""
    c = p.mean(0); d = min(math.dist(c[:2], q) for q in PLACES['points'].values()); d = math.hypot(d, max(0, c[2] - 3) * .8); size = max(np.ptp(p, axis=0)); return float(np.clip(9 / max(d - size * .3, 6), .05, 1)) * (1 if size < 60 else .5)


def build():
    k = Kit(9)
    if NEW: lawns(k); deaerator(k); block(k); chimney(k); garden(k); plants()
    else: ground(k); deaerator(k); shelter(k); stand(k); vault(k); cranes(k); yard(k)
    charts, dense = chart([(m, p * weight(p), *rest) for m, p, *rest in k.faces], SHEET, pad=1.0, limit=40); out = arrays(k.faces, charts)
    np.savez(OUT / f'rea-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', sum(len(d['idx']) for d in out.values()), {m: len(d['idx']) for m, d in out.items()}, 'текселів на метр поруч', round(dense, 1), 'uv до', max(np.ptp(d['uv'], axis=0).max() for d in out.values()).round(1)); props()


def load(name): d = np.load(OUT / f'{name}.npz'); mats = {k[:-4] for k in d.files if k.endswith('/pos')}; return {m: {k[len(m) + 1:]: d[k] for k in d.files if k.startswith(m + '/')} for m in sorted(mats)}


# Прожектори під склепінням і щогли у дворі: x, y, z, ват.
FLOODS = [(-30, 120, 40, 2), (-28, 62, 66, 3), (10, 100, 72, 5), (10, 34, 70, 4), (60, 60, 86, 12), (60, 135, 46, 6), (90, 0, 80, 6), (-20, -30, 74, 4), (9.4, 69.4, 10.4, 5), (-20.6, 98.8, 10.4, 4), (6.4, 43, 10.4, 4.5), (4.6, 86, 10.4, 4.5), (-28.4, 47.6, 10.4, 4), (14, 110, 9, 3.5), (21.5, 59, 38, 3), (21.5, 40, 30, 1.4), (21.5, 78, 30, 1.4)]


def bake(size, samples):
    parts = load(f'rea-{EPOCH}'); [d.update(albedo=albedo(m, d['tint'])) for m, d in parts.items()]; sun = np.array(PLACES['sun'], float); sun /= np.linalg.norm(sun)
    if NEW:
        cells = json.loads((OUT / 'leaves.json').read_text()); kinds = list(cells); near = [q for q in np.load(OUT / 'rea-plants.npy') if q[1] > -70]; res = shone(list(parts.values()), {}, [], sun, False, samples, size, (), 4, .35, more=lambda: foliage(near, kinds, cells, LOW, OUT / 'leaves.webp'))
    else: res = shone(list(parts.values()), {}, [], np.array((0, 0, 1.0)), True, samples, size, [(x, y, z, w * 4000) for x, y, z, w in FLOODS], 6, .5)
    np.save(OUT / f'rea-light-{EPOCH}.npy', np.stack(res, 2).astype('f4')); print('@@', EPOCH, [tuple(np.round((np.quantile(q[q > 0], .05), np.median(q[q > 0]), np.quantile(q[q > 0], .98)), 3)) if q.any() else 0 for q in res])


LOW = ('grass', 'weeds', 'dry', 'flowers', 'roses', 'tulips')


FULL = 4.4  # скільки світла прожекторів вважаємо повним


def finish(epoch):
    a = np.maximum(np.load(OUT / f'rea-light-{epoch}.npy'), 0); r, g, b = (a[..., i] for i in range(3))
    a = np.stack([.03 + .97 * (r / FULL) ** .92, 0 * r, 0 * r], 2) if epoch == 'now' else np.stack([r, g, 2 * b], 2)
    im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im = im.resize((SHEET, SHEET), Image.BILINEAR) if im.width != SHEET else im; im.save(OUT / f'rea-light-{epoch}.webp', quality=82, method=6)


def sunlit(plants, kinds, cells):
    """Небо й сонце для кожної рослини — променем до сонця повз блок і чужі стовбури."""
    P, I, b = [], [], 0
    for d in load('rea-then').values(): P.append(d['pos']); I.append(d['idx'] + b); b += len(d['pos'])
    tree = BVHTree.FromPolygons([Vector(p) for p in np.concatenate(P)], np.concatenate(I).tolist()); s = Vector(PLACES['sun']).normalized(); trunks = [(q[1], q[2], q[4]) for q in plants if kinds[int(q[0])] not in LOW and kinds[int(q[0])] != 'hedge']; out = []
    for q in plants:
        x, y, z, h = q[1:5]; hit = tree.ray_cast(Vector((x, y, z + h * .7 + .3)), s)[0]; low = kinds[int(q[0])] in LOW; shade = 1.0
        if low:
            for u, v, t in trunks:
                w = np.array((u - x, v - y)); L = w @ np.array(s[:2]) / (s[0] ** 2 + s[1] ** 2)
                if 0 < L and L * s[2] < t and np.linalg.norm(w - np.array(s[:2]) * L) < t * .14: shade = .35
        out.append((.85, (0 if hit else 1) * shade))
    return np.array(out)


def pack(game):
    game = Path(game); game.mkdir(parents=True, exist_ok=True); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    one = lambda name, d: pk.mesh(name, turn(d['pos']), turn(d['nor']), d['uv'] - np.floor(d['uv'].min(0)), d['lm'], d['tint'], d['idx'])
    for epoch in ('now', 'then'):
        [one(f'{epoch}/{m}', d) for m, d in load(f'rea-{epoch}').items()]
        if (OUT / f'rea-light-{epoch}.npy').exists(): finish(epoch); (game / f'light-{epoch}.webp').write_bytes((OUT / f'rea-light-{epoch}.webp').read_bytes())
    for n in ('things', 'perfume'): one(f'props/{n}', dict(np.load(OUT / f'rea-{n}.npz')))
    for f in (OUT / 'tex-rea').iterdir(): (game / f.name).write_bytes(f.read_bytes())
    cells = json.loads((OUT / 'leaves.json').read_text()); kinds = list(cells); a = np.load(OUT / 'rea-plants.npy'); green = [[int(q[0]), *(round(float(v), 2) for v in (q[1], q[3], -q[2], *q[4:]))] for q in np.c_[a, sunlit(a, kinds, cells)]]
    labels = {n: [round(float(v), 4) for v in (x, z, -y, yaw)] for n, (x, y, z, yaw) in json.loads((OUT / 'rea-labels.json').read_text()).items()}
    size = pk.write(game / 'rea.bin', dict(labels=labels, plants=dict(then=green), kinds=cells)); print('rea.bin', size >> 10, 'KB', 'рослин', len(green), 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


if __name__ == '__main__':
    cmd = sys.argv[2]
    if cmd == 'build': build()
    elif cmd == 'bake': bake(int(sys.argv[3]), int(sys.argv[4]))
    else: pack(sys.argv[3])
