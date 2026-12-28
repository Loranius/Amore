"""Зала басейну «Лазурний» у Прип'яті: сьогодні (`now`) і поки в ній плавали (`then`).

    python tools/zone_assets/lazurnyi.py <тека> build now|then
    python tools/zone_assets/lazurnyi.py <тека> bake <розмір> <зразків> now|then
    python tools/zone_assets/lazurnyi.py <тека> pack <тека гри>

Обрис будівлі, сусідні будинки й дороги — з OpenStreetMap; усередині — за фото
1996 року й сучасними. Осі — метри: x уздовж ванни, від мілкого краю до вишки,
y від глухої стіни до скляної (вона дивиться на південний захід), z угору; нуль —
кут мілкого краю зі скляною стіною, підлога бортика.
"""
import json
import math
import sys
from pathlib import Path

import bpy  # noqa: F401  — з ним приходить mathutils
import numpy as np
from PIL import Image
from mathutils.geometry import tessellate_polygon
from scipy import ndimage as nd
from shapely.geometry import Polygon, box as rect

sys.path.insert(0, str(Path(__file__).parent))
from blocks import block  # noqa: E402
from indoors import Loose, arrays, bar, lathe, pillow, shone  # noqa: E402
from kit import SIZES, Frame, Kit, pack as chart  # noqa: E402
from packing import Packer  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'; NEW = EPOCH == 'then'
PLACES = json.loads((HERE / '../../src/features/zone/locations/lazurnyi/places.json').read_text()); GROUND = PLACES['ground']
SIZES.update(tile=2.4, oldtile=2.4, deck=2.4, ceiling=3, rubble=4, oil=2, lime=4, white=1, slab=4, x=1)
W, D = PLACES['hall'][2], -PLACES['hall'][1]; TOP, SLOPE = PLACES['roof']; PX0, PY0, PX1, PY1 = PLACES['pool']; BAY = W / PLACES['bays']; COL = PLACES['column']; SILL, BEAM = PLACES['window']; TIERS = PLACES['tiers']; EDGE, LOFT = PLACES['balcony']
FLOOR = np.array(PLACES['floor'], float); SUN = np.array(PLACES['sun'], float); SUN /= np.linalg.norm(SUN)
NORTH, EAST, SOUTH, WEST = Frame((0, 0), (1, 0)), Frame((W, 0), (0, -1)), Frame((W, -D), (-1, 0)), Frame((0, -D), (0, 1))
WORLD = NORTH
# Рамка торця: де на ній y плану. Лице — у залу, d — у стіну.
END = ((WEST, lambda y: y + D), (EAST, lambda y: -y))
SPACE = 1.15  # між підвісною стелею й перекриттям: сьогодні видно ферми
BLUE = (.70, .84, .90) if NEW else (.80, .94, 1.06); FRAME = (.60, .62, .60) if NEW else (.30, .19, .13); STEEL = (.66, .68, .70); RUST = (.26, .15, .10)
R = np.random.default_rng(41 if NEW else 40)
roof = lambda y: TOP + SLOPE * y
high = lambda y: roof(y) + (0 if NEW else SPACE)
depth = lambda x: np.interp(x, FLOOR[:, 0], FLOOR[:, 1])
LANES = [PY0 + (PY1 - PY0) * (i + .5) / PLACES['lanes'] for i in range(PLACES['lanes'])]


# ── Плитка ────────────────────────────────────────────────
def pieces(g, least): return [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > least]


def tiled(k, origin, along, up, shape, mat, tint=1.0):
    """Плаский многокутник (у метрах уздовж `along` і `up`), порізаний на аркуші фактури. Кожен аркуш зсунуто на цілу
    кількість плиток, тож шви сходяться, а плями не повторюються вздовж тридцяти метрів. Лице — до along × up."""
    s = SIZES[mat]; o, a, b = (np.array(v, float) for v in (origin, along, up)); n = np.cross(a, b); x0, y0, x1, y1 = shape.bounds; r = R; step = 8
    for i in range(math.floor(x0 / s), math.ceil(x1 / s)):
        for j in range(math.floor(y0 / s), math.ceil(y1 / s)):
            shift = r.integers(0, step, 2) / step
            for g in pieces(shape.intersection(rect(i * s, j * s, (i + 1) * s, (j + 1) * s)), 1e-4):
                rings = [np.array(q.coords)[:-1] for q in (g.exterior, *g.interiors)]
                if not g.exterior.is_ccw: rings[0] = rings[0][::-1]
                put = lambda q: k.face([o + a * u + b * v for u, v in q], mat, tint, uv=[(u / s + shift[0], v / s + shift[1]) for u, v in q], normal=n)
                if len(rings) == 1 and g.convex_hull.area - g.area < 1e-6: put(rings[0]); continue
                flat = np.concatenate(rings)
                for t in tessellate_polygon([[(*q, 0) for q in ring] for ring in rings]):
                    q = flat[list(t)]; (ux, uy), (vx, vy) = q[1] - q[0], q[2] - q[0]; put(q if ux * vy > uy * vx else q[::-1])


def on(k, f, shape, mat, tint=1.0, d=0.0): tiled(k, f(0, d, 0), f.a, (0, 0, 1), shape, mat, tint)


def slab(k, f, a0, a1, low, top, mat, tint=1.0, d=0.0):
    """Кусок стіни зі скошеним верхом: `low` і `top` — функції від a або числа."""
    lo, hi = (v if callable(v) else (lambda _, v=v: v) for v in (low, top)); k.face([f(a0, d, lo(a0)), f(a1, d, lo(a1)), f(a1, d, hi(a1)), f(a0, d, hi(a0))], mat, tint)


# ── Стіни ─────────────────────────────────────────────────
def mullions(k, f, a0, a1, top, seed):
    """Рама: чотири чи три стулки завширшки, три яруси заввишки. Скла сьогодні нема, у 1996-му воно ще стоїть."""
    r = np.random.default_rng(seed); n = round((a1 - a0) / 1.34); t = np.array(FRAME); w = .075 if NEW else .055; cut = lambda z, a: min(z, top(a) - .02)
    for i in range(n + 1): a = a0 + (a1 - a0) * i / n; c = min(max(a, a0 + w / 2), a1 - w / 2); k.box(f, c - w / 2, c + w / 2, .12, .20, SILL, top(c), 'paint', t * r.uniform(.8, 1.1), skip='tb')
    for z in (SILL + .03, *TIERS): k.box(f, a0, a1, .11, .19, z - w / 2, z + w / 2, 'paint', t * r.uniform(.8, 1.1), skip='lr')
    k.face([f(a0, .12, top(a0) - .08), f(a1, .12, top(a1) - .08), f(a1, .12, top(a1)), f(a0, .12, top(a0))], 'paint', t)
    if NEW: return
    for _ in range(max(1, n - 1)):  # уцілілі смуги рам: прогнуті й відірвані
        a = r.uniform(a0 + .2, a1 - .2); z = r.uniform(2.6, 5.5); k.tube([f(a, .16, z), f(a + r.uniform(-.25, .25), .05, z - r.uniform(.6, 1.5))], .014, 'paint', 3, RUST, False)


def glazing(k):
    eave = TOP - BEAM; wall = 'white' if NEW else 'oil'
    for i in range(PLACES['bays']):
        a0, a1 = i * BAY + COL / 2, (i + 1) * BAY - COL / 2; mullions(k, NORTH, a0, a1, lambda a: eave, 100 + i)
        k.face([NORTH(a0, 0, eave), NORTH(a0, .36, eave), NORTH(a1, .36, eave), NORTH(a1, 0, eave)][::-1], wall, BLUE)
    for i in range(PLACES['bays'] + 1): a = min(max(i * BAY, .15), W - .15); k.box(NORTH, a - COL / 2, a + COL / 2, -.30, .38, 0, eave, wall, BLUE, skip='tb')
    k.box(NORTH, 0, W, -.12, .38, eave, high(0), wall, BLUE, skip='tklr'); k.box(NORTH, 0, W, 0, .36, 0, SILL, 'white' if NEW else 'lime', .9, skip='blr')
    # Батареї сховано за щитами: колись — зеленувате скло в рамках, тепер — самі рейки.
    k.box(NORTH, .2, W - .2, -.52, -.02, SILL - .06, SILL, 'paint', (.80, .84, .82) if NEW else (.30, .22, .16), skip='k')
    if NEW:
        n = 36
        for i in range(n): a0 = .3 + (W - .6) * i / n; a1 = .3 + (W - .6) * (i + 1) / n; k.quad(NORTH, a0 + .03, a1 - .03, .10, SILL - .1, -.46, 'paint', np.array((.48, .68, .62)) * R.uniform(.92, 1.06)); k.box(NORTH, a0 - .03, a0 + .03, -.50, -.44, 0, SILL - .06, 'paint', (.86, .88, .86), skip='kb')
        k.quad(NORTH, .2, W - .2, 0, .1, -.48, 'paint', (.74, .77, .75))
    else:
        for i in range(int((W - .6) / .125)):
            a = .35 + i * .125
            if R.random() < .13: continue
            lean = R.normal(0, .02) if R.random() < .8 else R.normal(0, .16); z0 = .06; t = np.array(((.34, .24, .18), (.44, .33, .25), (.27, .20, .16), (.50, .46, .42))[R.integers(4)]) * R.uniform(.7, 1.1); k.face([NORTH(a, -.47, z0), NORTH(a + .052, -.47, z0), NORTH(a + .052 + lean, -.47 - abs(lean) * .6, SILL - .06), NORTH(a + lean, -.47 - abs(lean) * .6, SILL - .06)], 'paint', t)
        for z in (.12, .52, .84): k.box(NORTH, .2, W - .2, -.45, -.42, z - .02, z + .02, 'paint', (.25, .17, .12), skip='klr')
        for z in (.30, .66): k.tube([NORTH(.2, -.22, z), NORTH(W - .2, -.22, z)], .035, 'paint', 6, (.30, .17, .11), False)


def ends(k):
    """Торці: ліворуч від вікон кахель і годинник, верх скошений за стелею."""
    wall = 'white' if NEW else 'lime'; spans = sorted((tuple(s) for s in PLACES['ends'])); last = spans[0][0]; tint = (.84, .90, .92) if NEW else (.92, .97, 1.0)
    for f, to in END:
        ceil = lambda a, f=f: roof(f(a, 0, 0)[1]); full = lambda a, f=f: high(f(a, 0, 0)[1]); a = lambda *ys: sorted(to(y) for y in ys)
        b0, b1 = a(-D, last - .25); on(k, f, rect(b0, 0, b1, 2.85), 'tile', (.98, 1.0, 1.0)); slab(k, f, b0, b1, 2.85, full, wall, tint)
        for y0, y1 in spans:
            u0, u1 = a(y0, y1); top = lambda q: ceil(q) - BEAM; k.box(f, u0, u1, 0, .36, 0, SILL, wall, tint, skip='blr'); mullions(k, f, u0, u1, top, int(u0 * 100) + 7); slab(k, f, u0, u1, top, full, wall, tint)
            for q, flip in ((u0, 1), (u1, -1)): p = [f(q, 0, SILL), f(q, .36, SILL), f(q, .36, top(q)), f(q, 0, top(q))]; k.face(p[::-1] if flip > 0 else p, wall, tint)
            k.face([f(u0, .36, top(u0)), f(u1, .36, top(u1)), f(u1, 0, top(u1)), f(u0, 0, top(u0))], wall, tint)
        for y in (last, (spans[0][1] + spans[1][0]) / 2): u0, u1 = a(y - .24, y + .24); k.box(f, u0, u1, -.24, .36, 0, 9.6, 'white' if NEW else 'oil', BLUE, skip='tb')
        u0, u1 = a(spans[1][1], 0); slab(k, f, u0, u1, 0, full, wall, tint)
        # Нижній пояс під вікнами: кахель кольору м'яти, у 1996-му ще цілий.
        u0, u1 = a(last, -.3); k.box(f, u0, u1, -.05, 0, 0, SILL, 'tile', (.72, .94, .88) if NEW else (.74, .84, .78), skip='kb')


def doorway(k, f, b0, b1, y0, y1, e):
    """Двері в роздягальні: колись зачинені й білі, тепер — темрява за прорізом."""
    if NEW: k.box(f, b0 + .04, b1 - .04, e - .1, e - .05, y0, y1 - .04, 'paint', (.86, .90, .90), skip='kb'); k.box(f, b1 - .2, b1 - .1, e - .15, e - .1, 1.0 + y0, 1.03 + y0, 'paint', STEEL); k.box(f, b0 + .28, b1 - .28, e - .11, e - .1, y0 + 1.5, y0 + 1.72, 'paint', (.30, .56, .66), skip='kb')
    else: k.quad(f, b0, b1, y0, y1, e, 'paint', (.045, .04, .036)); k.quad(f, b0, b0 + (b1 - b0) * R.uniform(.2, .6), y0, y0 + R.uniform(.1, .5), e - .02, 'lime', .35)


def gallery(k):
    """Глуха стіна: унизу коридор під балконом, угорі галерея з поруччям."""
    lower = 'tile' if NEW else 'oldtile'; wall = 'white' if NEW else 'lime'; low = [(W - x - .47, W - x + .47, 0, 2.08) for x in (5.4, 10.2, 19.6, 24.4, 28.6)]; up = [(W - x - .5, W - x + .5, LOFT, LOFT + 1.9) for x in (3.6, 12.4, 21.0, 27.2)]
    shape = rect(0, 0, W, LOFT - .3)
    for a0, a1, z0, z1 in low: shape = shape.difference(rect(a0, z0, a1, z1))
    on(k, SOUTH, shape, lower, (.86, 1.0, .96) if NEW else 1.0)
    for q, holes in ((None, low), (LOFT, up)):
        s = Kit(1); s.rng = R; s.wall(SOUTH, 0, W, (LOFT if q else 0), high(-D) if q else LOFT - .3, 'x', holes, depth=.34, reveal=wall, tint=.8, pane=lambda *v: doorway(k, *v)); k.faces += [g for g in s.faces if g[0] != 'x']
        if q: k.wall(SOUTH, 0, W, LOFT, high(-D), wall, holes, depth=0, tint=(.80, .88, .90) if NEW else (.90, .86, .78))
    # Плита балкона: зверху плитка, знизу фарба, що лущиться; спереду — ребро.
    t = (.90, .93, .92) if NEW else (.92, 1.0, 1.02); k.poly([(0, -D, LOFT), (W, -D, LOFT), (W, EDGE, LOFT), (0, EDGE, LOFT)], wall, tint=.7)
    under = 'white' if NEW else 'oil'
    for i in range(12): x0, x1 = W * i / 12, W * (i + 1) / 12; k.face([(x0, EDGE, LOFT - .3), (x1, EDGE, LOFT - .3), (x1, -D, LOFT - .3), (x0, -D, LOFT - .3)], under, np.array(t) * (1 if NEW else R.uniform(.62, 1.0)))
    k.quad(Frame((W, EDGE), (-1, 0)), 0, W, LOFT - .42, LOFT + .12, 0, wall, np.array(t) * .96); k.poly([(0, EDGE - .22, LOFT + .12), (W, EDGE - .22, LOFT + .12), (W, EDGE, LOFT + .12), (0, EDGE, LOFT + .12)], wall, tint=t)
    k.box(Frame((0, EDGE - .22), (1, 0)), 0, W, 0, .22, LOFT - .42, LOFT - .3, wall, np.array(t) * .9, skip='tklr')
    for i in range(1, PLACES['bays']): x = i * BAY; k.box(WORLD, x - .07, x + .07, EDGE + .02, EDGE + .16, 0, LOFT - .42, 'paint', (.80, .85, .86) if NEW else (.34, .17, .10), skip='tb')
    tint = (.86, .89, .9) if NEW else (.40, .30, .24)
    for i in range(int(W / 1.42) + 1): x = min(i * 1.42, W - .02); k.tube([(x, EDGE - .08, LOFT + .1), (x, EDGE - .08, LOFT + 1.05)], .018, 'paint', 4, tint, False)
    for z in (.38, .7, 1.05): k.tube([(0, EDGE - .08, LOFT + z), (W, EDGE - .08, LOFT + z)], .022 if z > 1 else .014, 'paint', 5, tint, False)


# ── Стеля ─────────────────────────────────────────────────
def ceiling(k):
    down = lambda x0, x1, y0, y1, z, mat, tint: k.face([(x0, y1, z(y1)), (x1, y1, z(y1)), (x1, y0, z(y0)), (x0, y0, z(y0))], mat, tint)
    if NEW:
        for i in range(6):
            for j in range(4): down(W * i / 6, W * (i + 1) / 6, -D * (j + 1) / 4, -D * j / 4, roof, 'ceiling', 1.0)
        # Прожектори на колонах: з фото 1996-го.
        for i in range(PLACES['bays'] + 1):
            x = min(max(i * BAY, .3), W - .3); q = Loose((x, -.62, 5.75), 0, math.radians(-24)); k.box(q, -.26, .26, -.16, .16, -.17, .17, 'paint', (.80, .82, .80)); k.quad(q, -.22, .22, -.13, .13, -.165, 'paint', (.98, .95, .86), .22); k.tube([(x, -.3, 5.95), (x, -.55, 5.85)], .02, 'paint', 4, STEEL, False)
        return
    # Ребристі плити перекриття, ферми впоперек зали, прогони вздовж, а знизу — ґратка, на якій трималась стеля.
    for i in range(12):
        x0, x1 = W * i / 12, W * (i + 1) / 12; t = R.uniform(.62, .86); [down(x0, x1, -D * (j + 1) / 3, -D * j / 3, high, 'slab', np.array((1, .97, .92)) * t) for j in range(3)]
        for x in (x0 + .06, x1 - .06): k.face([(x - .06, 0, high(0) - .16), (x + .06, 0, high(0) - .16), (x + .06, -D, high(-D) - .16), (x - .06, -D, high(-D) - .16)], 'slab', t * .8); [k.face([(x + s * .06, 0, high(0)), (x + s * .06, 0, high(0) - .16), (x + s * .06, -D, high(-D) - .16), (x + s * .06, -D, high(-D))][::-s], 'slab', t * .7) for s in (-1, 1)]
    tone = lambda: np.array((RUST, (.32, .20, .13), (.38, .31, .26), (.20, .13, .10))[R.integers(4)]) * R.uniform(.8, 1.2)
    for i in range(13):
        x = W * i / 12; x = min(max(x, .12), W - .12); main = i % 2 == 0; r = .055 if main else .03; n = 14; up, low = (lambda y: high(y) - .2), (lambda y: roof(y) + .14)
        for z in (up, low): k.tube([(x, 0, z(0)), (x, -D, z(-D))], r, 'paint', 4, tone(), False)
        for j in range(n): y0, y1 = -D * j / n, -D * (j + 1) / n; m = (y0 + y1) / 2; k.tube([(x, y0, up(y0)), (x, m, low(m)), (x, y1, up(y1))], r * .7, 'paint', 3, tone(), False)
    for j in range(9): y = -D * (j + .5) / 9; k.tube([(0, y, roof(y) + .2), (W, y, roof(y) + .2)], .035, 'paint', 4, tone(), False)
    for j in range(1, 16): y = -D * j / 16; sag = R.uniform(-.04, .03); k.tube([(0, y, roof(y)), (W * R.uniform(.3, .7), y + R.uniform(-.1, .1), roof(y) + sag), (W, y, roof(y))], .013, 'paint', 3, tone(), False)
    for i in range(1, 28): x = W * i / 28; k.tube([(x, 0, roof(0) - .01), (x + R.uniform(-.1, .1), -D, roof(-D) - .01)], .012, 'paint', 3, tone(), False)
    # Плитка стелі: кілька острівців ще тримається, решта висить клаптями.
    for _ in range(26):
        i, j = R.integers(0, 28), R.integers(0, 15); x0, y0 = W * i / 28, -D * (j + 1) / 16; x1, y1 = x0 + W / 28, y0 + D / 16; down(x0 + .02, x1 - .02, y0 + .02, y1 - .02, lambda y: roof(y) + .02, 'ceiling', np.array((.80, .74, .64)) * R.uniform(.6, .9))
    for _ in range(34):
        x, y = R.uniform(.8, W - .8), -R.uniform(.4, 1) ** 1.2 * (D - 1) * R.uniform(.05, 1); rag(k, x, -abs(y), roof(-abs(y)))


def rag(k, x, y, z):
    """Клапоть утеплювача, що звисає зі сталевої ґратки."""
    a = R.uniform(0, 6.28); u = np.array((math.cos(a), math.sin(a), 0)); v = np.array((-u[1], u[0], 0)); L = R.uniform(.35, 1.25); w = R.uniform(.12, .32); n = 5; t = np.array((.62, .54, .42)) * R.uniform(.55, 1.05); mid = [np.array((x, y, z - L * i / n)) + v * R.normal(0, .05) * (i > 0) + u * R.normal(0, .04) * (i > 0) for i in range(n + 1)]; wide = [w * (1 - .55 * i / n) * R.uniform(.7, 1.2) for i in range(n + 1)]
    for i in range(n):
        for s in (1, -1):
            b0, b1 = v * s * .035, v * s * .035 * R.uniform(.4, 1.6); q = [mid[i + 1] - u * wide[i + 1], mid[i + 1] + b1, mid[i] + b0, mid[i] - u * wide[i]], [mid[i + 1] + b1, mid[i + 1] + u * wide[i + 1], mid[i] + u * wide[i], mid[i] + b0]
            for g in q: k.face(g if s < 0 else g[::-1], 'lime', t * R.uniform(.85, 1.1))


# ── Ванна й бортик ────────────────────────────────────────
def basin(k):
    pool = rect(PX0, PY0, PX1, PY1); lip = rect(PX0 - .34, PY0 - .34, PX1 + .34, PY1 + .34); deck = rect(0, -D, W, 0).difference(lip); t = .98 if NEW else 1.0
    tiled(k, (0, 0, 0), (1, 0, 0), (0, 1, 0), deck, 'deck', t); tiled(k, (0, 0, .035), (1, 0, 0), (0, 1, 0), lip.difference(pool), 'tile', (1.0, 1.02, 1.03))
    for f, L in ((Frame((PX0 - .34, PY0 - .34), (1, 0)), PX1 - PX0 + .68), (Frame((PX1 + .34, PY1 + .34), (-1, 0)), PX1 - PX0 + .68), (Frame((PX0 - .34, PY1 + .34), (0, -1)), PY1 - PY0 + .68), (Frame((PX1 + .34, PY0 - .34), (0, 1)), PY1 - PY0 + .68)): k.quad(f, 0, L, -.002, .035, 0, 'tile', .8)
    # Стінки: у цілому часі під водою їх домальовує сама вода, тож досить смуги над нею.
    cut = -.75; bottom = [(x, z) for x, z in FLOOR]
    for f, flip in ((Frame((PX0, PY1), (1, 0)), 0), (Frame((PX1, PY0), (-1, 0)), 1)):
        ring = [((PX1 - x) if flip else (x - PX0), cut if NEW else z) for x, z in bottom]; ring = ring[::-1] if flip else ring; on(k, f, Polygon([*ring, (PX1 - PX0, .035), (0, .035)]), 'tile', t); k.box(f, 0, PX1 - PX0, -.012, 0, -.20, -.12, 'paint', (.34, .55, .66) if NEW else (.30, .36, .40), skip='klr')
    for f, x in ((Frame((PX0, PY0), (0, 1)), PX0), (Frame((PX1, PY1), (0, -1)), PX1)): on(k, f, rect(0, cut if NEW else depth(x), PY1 - PY0, .035), 'tile', t)
    f = Frame((PX1, PY1), (0, -1)); black = (.05, .055, .06) if NEW else (.10, .10, .10)
    for y in LANES:
        a = PY1 - y; k.box(f, a - .14, a + .14, -.008, 0, cut if NEW else depth(PX1) + .02, .034, 'paint', black, skip='kbt')
        # Стартові тумби.
        b = Frame((PX1 + .06, y + .27), (0, -1)); k.box(b, 0, .54, 0, .52, .03, .42, 'tile', t, skip='b'); k.quad(b, .16, .38, .06, .40, -.004, 'paint', black)
    if not NEW:
        for (x0, z0), (x1, z1) in zip(bottom, bottom[1:]):
            L = math.hypot(x1 - x0, z1 - z0); a = np.array((x1 - x0, 0, z1 - z0)) / L; tiled(k, (x0, PY0, z0), a, (0, 1, 0), rect(0, 0, L, PY1 - PY0), 'tile', .92); up = np.array((-a[2], 0, a[0])) * .006
            for y in LANES: p = np.array((x0, y, z0)) + up; k.face([p - (0, .12, 0), p + a * L - (0, .12, 0), p + a * L + (0, .12, 0), p + (0, .12, 0)], 'paint', black)
        litter(k)
    for x, y, s in ((8.6, PY1, 1), (28.6, PY1, 1), (8.6, PY0, -1), (28.6, PY0, -1)): ladder(k, x, y, s)


def ladder(k, x, y, s):
    t = (.82, .85, .87) if NEW else (.42, .34, .28); lean = 0 if NEW else R.uniform(-.06, .06)
    for u in (-.25, .25): k.tube([(x + u, y + s * .42, .03), (x + u + lean, y + s * .42, .62), (x + u + lean, y + s * .30, .80), (x + u + lean, y + s * .06, .80), (x + u + lean, y - s * .10, .62), (x + u, y - s * .10, -1.35)], .021, 'paint', 7, t, False)
    if not NEW: [k.tube([(x - .25, y - s * .10, z), (x + .25, y - s * .10, z)], .017, 'paint', 5, t, False) for z in (-.4, -.7, -1.0, -1.3)]


def blob(x, y, rx, ry, n=15, rough=.22):
    """Рваний край намету бруду."""
    p = R.uniform(1 - rough, 1 + rough, n); p = (p + np.roll(p, 1)) / 2; a = R.uniform(0, 6.28)
    return [(x + math.cos(t + a) * rx * q, y + math.sin(t + a) * ry * q) for t, q in zip(np.linspace(0, math.tau, n + 1)[:-1], p)]


def litter(k):
    """Що нападало за роки: порох на дні, біта плитка вздовж стін, дошки, листя."""
    inside = rect(PX0 + .02, PY0 + .02, PX1 - .02, PY1 - .02)
    def cover(shape, lift, tint):
        for (x0, _), (x1, _) in zip(FLOOR, FLOOR[1:]):
            for q in pieces(shape.intersection(rect(x0, PY0, x1, PY1)), .05): k.poly([(x, y, float(depth(x)) + lift) for x, y in list(q.exterior.coords)[:-1]], 'rubble', tint=tint)
    cover(Polygon(blob(10.6, -7.9, 3.6, 3.4, 22)).buffer(0).intersection(inside), .02, 2.0); cover(Polygon(blob(26.6, -8.2, 4.2, 4.0, 24, .2)).buffer(0).intersection(inside), .03, 1.9); cover(Polygon(blob(17.6, -4.4, 2.4, 1.2, 14)).buffer(0).intersection(inside), .016, 1.6)
    flat = lambda pts, tint: k.poly([(x, y, .006) for x, y in pts], 'rubble', tint=tint)
    clip = lambda pts, zone: [flat(list(q.exterior.coords)[:-1], R.uniform(1.5, 1.95)) for q in pieces(Polygon(pts).buffer(0).intersection(zone), .02)]
    for x in np.arange(.6, W, 1.7): clip(blob(x, -.62, 1.25, .42, 13, .3), rect(0, -1.45, W, -.02)); clip(blob(x, -D + .35, 1.2, .55, 13, .35), rect(0, -D, W, -17.2))
    for x, y, a, b in ((1.0, -7.5, .8, 2.6), (4.9, -10.6, .8, 1.6), (33.2, -4, .7, 2.2), (33.4, -17.0, .9, 1.4)): clip(blob(x, y, a, b), rect(0, -D, W, 0).difference(rect(PX0 - .36, PY0 - .36, PX1 + .36, PY1 + .36)))
    TILE, WOOD, BRICK = ((.74, .74, .70), (.62, .60, .54), (.80, .82, .80)), ((.36, .26, .18), (.46, .37, .27), (.26, .19, .14)), ((.52, .48, .42), (.42, .38, .33))
    def shard(x, y, z, s, tones): q = Loose((x, y, z), R.uniform(0, 6.3), R.normal(0, .16), R.normal(0, .16)); w = s * R.uniform(.5, 1); k.box(q, -s, s, -w, w, 0, .012, 'paint', np.array(tones[R.integers(len(tones))]) * R.uniform(.7, 1.05), skip='b')
    for _ in range(210): x, y = R.uniform(.2, W - .2), -D + abs(R.normal(0, .55)) + .06; shard(x, y, .004, R.uniform(.03, .075), TILE) if y < -17.4 else None
    for _ in range(90): x, y = R.uniform(.3, W - .3), -R.uniform(.55, .8); shard(x, y, .006, R.uniform(.03, .06), TILE)
    for _ in range(250): x, y = R.uniform(PX0 + .3, PX1 - .3), R.uniform(PY0 + .2, PY1 - .2); shard(x, y, float(depth(x)) + .03, R.uniform(.04, .10), TILE if R.random() < .7 else BRICK)
    for _ in range(46): x, y = R.uniform(PX0 + .8, PX1 - .5), R.uniform(PY0 + .4, PY1 - .4); s = R.uniform(.08, .26); k.rock((x, y, float(depth(x)) + s * .28), (s, s * .8, s * .6), 'slab', R.uniform(.55, .85))
    for _ in range(26):
        x, y = R.uniform(PX0 + 1.4, PX1 - 1.4), R.uniform(PY0 + 1, PY1 - 1); L = R.uniform(.5, 1.7); a = R.uniform(0, 6.28); c = math.cos(a) * L / 2; z0, z1 = float(depth(x - c)), float(depth(x + c)); q = Loose((x, y, (z0 + z1) / 2 + .05), a, 0, -math.atan2(z1 - z0, 2 * c if abs(c) > .1 else 9) * (1 if abs(c) > .1 else 0)); k.box(q, -L / 2, L / 2, -.055, .055, 0, .025, 'paint', np.array(WOOD[R.integers(3)]) * R.uniform(.7, 1.1), skip='b')
    # Листя: вітер заносить його крізь вікна.
    for _ in range(620):
        zone = R.random(); x, y = (R.uniform(.3, W - .3), -.55 - abs(R.normal(0, .45))) if zone < .6 else (R.uniform(PX0 + .3, PX1 - .3), R.uniform(PY0 + .3, PY1 - .3)) if zone < .85 else (R.uniform(.3, 5.4), R.uniform(-9, -.8)); inpool = PX0 < x < PX1 and PY0 < y < PY1; z = float(depth(x)) + .045 if inpool else (.045 if PX0 - .34 < x < PX1 + .34 and y < PY1 + .34 else .012); q = Loose((x, y, z), R.uniform(0, 6.3), R.normal(0, .25), R.normal(0, .25)); s = R.uniform(.03, .055); k.face([q(-s, 0, 0), q(0, -s * .6, .004), q(s, 0, 0), q(0, s * .6, .006)], 'paint', np.array(((.62, .46, .14), (.52, .34, .12), (.40, .25, .11), (.66, .56, .20))[R.integers(4)]) * R.uniform(.7, 1.1))
    # Лава на дні й перекинутий синій стілець.
    bench(k, Loose((22.6, -10.9, float(depth(22.6)) + .03), .9, 0, .06), (.40, .32, .24)); chair(k, Loose((27.6, -5.2, -3.62), 2.2, math.radians(88)), (.16, .34, .46)); bench(k, Loose((.75, -10.2, 0), math.pi / 2 + .12), (.42, .36, .28))
    f = lambda s: np.array([(x, y, float(depth(x)) + .04) for x, y in s]); way = [(12 + 5.5 * t + math.sin(t * 9) * .3, -6 - 4 * t + math.sin(t * 13) * .5) for t in np.linspace(0, 1, 26)]; k.tube(list(f(way)), .016, 'paint', 4, (.05, .05, .05), False)


def bench(k, q, t):
    for d in (-.13, 0, .13): k.box(q, -.75, .75, d - .055, d + .055, .40, .43, 'paint', t)
    for a in (-.58, .58): k.box(q, a - .025, a + .025, -.17, .17, .36, .40, 'paint', np.array(t) * .6); [k.box(q, a - .025, a + .025, d - .02, d + .02, 0, .36, 'paint', np.array(t) * .6, skip='tb') for d in (-.15, .15)]


def chair(k, q, t):
    """Пластиковий стілець; лице сидіння — до від'ємних d."""
    k.box(q, -.21, .21, -.20, .20, .42, .46, 'paint', t); bar(k, q, [(.17, .52), (.24, .80), (.27, .80), (.20, .52)], -.21, .21, 'paint', np.array(t) * 1.05)
    for a in (-.19, .19): k.tube([q(a, -.18, 0), q(a, -.17, .42)], .012, 'paint', 4, STEEL, False); k.tube([q(a, .22, 0), q(a, .18, .42), q(a, .22, .62)], .012, 'paint', 4, STEEL, False)


# ── Вишка ─────────────────────────────────────────────────
def tower(k):
    """Бетонна вишка на одній похилій опорі: майданчики 3 і 1 м, збоку — крута драбина."""
    m = 'white' if NEW else 'oil'; t = np.array((.82, .92, .97) if NEW else (1.12, 1.24, 1.30)); T = PLACES['tower']
    def deck_(b, thin, thick):
        x0, y0, x1, y1, z = b; f = Frame((x0, y0), (1, 0)); L, w = x1 - x0, y1 - y0; P = lambda a, d, h: f(a, d, z + h)
        k.face([P(0, 0, 0), P(L, 0, 0), P(L, w, 0), P(0, w, 0)], m, t * 1.02); k.face([P(0, w, -thin), P(L, w, -thick), P(L, 0, -thick), P(0, 0, -thin)], m, t * .92)
        k.face([P(0, 0, -thin), P(L, 0, -thick), P(L, 0, 0), P(0, 0, 0)], m, t); k.face([P(L, w, -thick), P(0, w, -thin), P(0, w, 0), P(L, w, 0)], m, t); k.face([P(0, w, -thin), P(0, 0, -thin), P(0, 0, 0), P(0, w, 0)], m, t); k.face([P(L, 0, -thick), P(L, w, -thick), P(L, w, 0), P(L, 0, 0)], m, t)
    def arm(p, q, w0, w1, h0, h1):
        """Похила опора від низу `p` до верху `q`: ширина вздовж y, товщина вздовж x."""
        (x0, y0, z0), (x1, y1, z1) = p, q; A = [(x0 - h0, y0 - w0, z0), (x0 + h0, y0 - w0, z0), (x0 + h0, y0 + w0, z0), (x0 - h0, y0 + w0, z0)]; B = [(x1 - h1, y1 - w1, z1), (x1 + h1, y1 - w1, z1), (x1 + h1, y1 + w1, z1), (x1 - h1, y1 + w1, z1)]
        for i in range(4): j = (i + 1) % 4; k.face([A[i], A[j], B[j], B[i]], m, t * (.96 if i % 2 else 1.0))
    hi, lo = T['high'], T['low']; deck_(hi, .13, .30); deck_(lo, .10, .22); my, ly = (hi[1] + hi[3]) / 2, (lo[1] + lo[3]) / 2
    arm((32.55, my - .1, 0), (30.95, my, hi[4] - .2), .42, .52, .34, .26); arm((32.35, ly + .15, 0), (31.7, ly, lo[4] - .16), .38, .42, .30, .24); k.box(WORLD, 31.95, 33.0, ly - .3, my + .5, 0, .16, m, t * .9, skip='b')
    # Драбина до верхнього майданчика й поруччя.
    s = (.84, .87, .88) if NEW else (.45, .33, .26); x = 33.25; y0, y1 = hi[3] + 1.75, hi[3] - .1; n = 11
    for u in (x - .28, x + .28): k.tube([(u, y0, .02), (u, y1, hi[4])], .03, 'paint', 5, s, False); k.tube([(u, y0 - .1, .95), (u, y1, hi[4] + .95), (u, y1 - .5, hi[4] + .95)], .02, 'paint', 5, s, False); [k.tube([(u, y0 + (y1 - y0) * q, hi[4] * q), (u, y0 + (y1 - y0) * q - .04, hi[4] * q + .93)], .015, 'paint', 4, s, False) for q in (.08, .5, .97)]
    for i in range(1, n): q = i / n; k.box(WORLD, x - .28, x + .28, y0 + (y1 - y0) * q - .09, y0 + (y1 - y0) * q + .09, hi[4] * q - .02, hi[4] * q, 'paint', s)
    k.box(WORLD, 32.95, 33.55, hi[1] + .1, hi[3], hi[4] - .06, hi[4], 'paint', s)
    for y in (hi[1] + .05, hi[3] - .05):
        for z in (.5, .95): k.tube([(31.2, y, hi[4] + z), (32.9, y, hi[4] + z)], .018, 'paint', 5, s, False)
        for q in (31.2, 32.05, 32.9): k.tube([(q, y, hi[4]), (q, y, hi[4] + .95)], .018, 'paint', 5, s, False)


# ── Речі зали ─────────────────────────────────────────────
def clock(k):
    _, y, z = PLACES['clock']; f = WEST; a = y + D; r = .72; t = (.90, .90, .86) if NEW else (.70, .67, .58); dark = (.06, .06, .065) if NEW else (.14, .11, .09); turn = Loose(f(a, 0, z), math.pi / 2)
    p = pillow(-r, r, -r, r, .2, 3); q = [f(a + u, -.09, z + v) for u, v in p][::-1]; k.face(q, 'paint', t)
    for (u, v), (g, h) in zip(p, p[1:] + p[:1]): k.face([f(a + u, -.09, z + v), f(a + g, -.09, z + h), f(a + g, 0, z + h), f(a + u, 0, z + v)], 'paint', dark)
    def hand(angle, r0, r1, w, d, tint): c, s = math.sin(angle), math.cos(angle); k.face([f(a + c * u + s * v, d, z + s * u - c * v) for u, v in ((r0, -w), (r0, w), (r1, w), (r1, -w))], 'paint', tint)
    for i in range(12): hand(i / 12 * math.tau, .50 if i % 3 else .44, .60, .016 if i % 3 else .028, -.094, dark)
    # Десята рівно: ранковий сеанс.
    hand(10 / 12 * math.tau, -.08, .33, .026, -.098, dark); hand(0, -.10, .50, .018, -.101, dark)


def furniture(k):
    if not NEW: return
    blue = (.16, .40, .86)
    for y in (*np.arange(-8.6, -5.4, .56), *np.arange(-3.9, -.9, .56)): chair(k, Loose((.62, y, 0), math.pi / 2 + R.normal(0, .03)), np.array(blue) * R.uniform(.9, 1.1))
    bench(k, Loose((.6, -4.75, 0), math.pi / 2), (.30, .46, .74)); [bench(k, Loose((x, -18.6, 0), math.pi), (.72, .56, .36)) for x in (8, 22)]
    lathe(k, Frame((17.8, -6.3), (1, 0)), 0, 0, PLACES['water'] - .05, [(.001, 0), (.10, .03), (.145, .12), (.10, .24), (.001, .28)], 'paint', (.95, .93, .86), 14)  # м'яч із фото
    for x in (3, 9, 15, 21, 27, 32): q = Frame((x, -17.6), (1, 0)); lathe(k, q, 0, 0, LOFT - .42, [(.001, 0), (.13, .02), (.16, .08), (.12, .12)], 'paint', (1.0, .96, .86), 12, .35)


# ── За вікнами ────────────────────────────────────────────
NEAR = [(18, 26, (1, 0), 22.5, 9, 15, 1), (33, 44, (1, 0), 21.5, 9, 16, 1), (-69, 13, (1, 0), 45, 9, 13, 2), (-10, 26, (0, 1), 45, 9, 13, 2), (-18, 71, (0, 1), 60, 9, 13, 3), (-11, 8.6, (0, 1), 17, 1, 12.6, 0), (20, 102, (1, 0), 34, 9, 18, 2), (110, 92, (1, 0), 62, 9, 18, 3), (101, 45, (0, -1), 50, 1, 39, 0), (116, 233, (0, -1), 94, 5, 13, 0), (-65, -28, (0, 1), 13.5, 1, 22, 0), (171, 14, (0, -1), 96, 5, 13, 0)]
ROADS = [((66, 8.5), (1.6, 12.5), 5.5), ((1.6, 12.5), (-7, 6), 5.5), ((-7, 6), (-69, 8), 5.5), ((1.6, 12.5), (4.3, 156), 5.5), ((65, -110), (69, 240), 9), ((-8, -40), (-8, 6), 2.5)]


def taken(x, y, m=2.0):
    for x0, y0, (ax, ay), L, _, deep, _ in NEAR:
        a, d = (x - x0) * ax + (y - y0) * ay, -(x - x0) * ay + (y - y0) * ax
        if -m < a < L + m and -m - 1.5 < d < deep + m: return True
    for p, q, w in ROADS:
        p, q = np.array(p, float), np.array(q, float); v = q - p; t = np.clip(((x, y) - p) @ v / (v @ v), 0, 1)
        if math.dist((x, y), p + v * t) < w / 2 + .8: return True
    return -16 < x < W + 3 and -40 < y < 2.2


def outside():
    k = Kit(6); [block(k, GROUND, x, y, a, L, fl, deep, n) for x, y, a, L, fl, deep, n in NEAR]; out = arrays(k.faces); np.savez(OUT / 'laz-far.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print('далина', sum(len(d['idx']) for d in out.values()))
    cells = json.loads((OUT / 'leaves.json').read_text()); names = list(cells)
    for epoch in ('now', 'then'):
        r = np.random.default_rng(15); rows = []; quiet = epoch == 'now'
        def put(kind, x, y, h): rows.append((names.index(kind), x, y, GROUND, h, r.uniform(0, 3.1), *(r.uniform(.84, 1.08, 3)), .92, r.uniform(.62, .95)))
        for x, y, kind, h in ((3.5, 4.4, 'birch', 9.5), (9.0, 5.2, 'maple', 7.6), (13.2, 3.9, 'birch', 11.0), (19.0, 4.8, 'poplar', 12.4), (24.6, 4.2, 'maple', 8.2), (29.8, 5.4, 'birch', 10.4), (36.6, 3.4, 'maple', 8.8), (38.5, -4.0, 'birch', 9.6), (39.5, -8.6, 'maple', 7.2), (-4.4, -2.6, 'birch', 10.6), (-6.0, -7.8, 'maple', 7.8)):
            if quiet: put(kind, x, y, h)
            elif kind != 'maple': put(kind, x, y + (1.0 if y > 0 else 0), h * .5)
        n = 0
        while n < (210 if quiet else 84):
            x, y = r.uniform(-75, 105), r.uniform(-60, 120)
            if not taken(x, y): n += 1; put(('birch', 'poplar', 'maple', 'pine', 'bush')[r.choice(5, p=(.32, .22, .22, .10, .14))], x, y, r.uniform(8, 15) if quiet else r.uniform(4, 9))
        for _ in range(420): t = r.uniform(-math.pi * .32, math.pi * 1.32); q = r.uniform(170, 300); put(('pine', 'birch', 'poplar')[r.choice(3, p=(.6, .25, .15))], 17 + math.cos(t) * q, math.sin(t) * q, r.uniform(13, 21))
        for _ in range(150):
            x, y = r.uniform(-8, 46), r.uniform(1.2, 24) if r.random() < .75 else r.uniform(-12, 1)
            if not taken(x, y, .4): put('bush' if quiet else ('bush', 'flowers')[r.integers(2)], x, y, r.uniform(1.2, 2.8) if quiet else r.uniform(.7, 1.3))
        np.save(OUT / f'laz-plants-{epoch}.npy', np.array(rows, float))
    # Земля двору: дороги, тіні будинків. Карта — 300 м, середина в (17, 60).
    n = 512; yy, xx = np.mgrid[0:n, 0:n]; X = (xx + .5) / n * 300 - 150 + 17; Y = 150 - (yy + .5) / n * 300 + 60; road = np.zeros((n, n), bool)
    for p, q, w in ROADS: p, q = np.array(p, float), np.array(q, float); v = q - p; t = np.clip(((X - p[0]) * v[0] + (Y - p[1]) * v[1]) / (v @ v), 0, 1); road |= np.hypot(X - p[0] - v[0] * t, Y - p[1] - v[1] * t) < w / 2
    Image.fromarray((nd.gaussian_filter(road.astype(float), .7) * 255).astype('uint8')).convert('RGB').save(OUT / 'laz-yard.webp', quality=80, method=6)
    sun = np.ones((n, n)); sh = SUN[:2] / SUN[2]
    for x0, y0, (ax, ay), L, fl, deep, _ in NEAR:
        for t in np.linspace(0, 1, 26): h = (fl * 2.9 + .9) * t; U, V = X + sh[0] * h - x0, Y + sh[1] * h - y0; a, d = U * ax + V * ay, -U * ay + V * ax; sun[(a > 0) & (a < L) & (d > 0) & (d < deep)] = .04
    a = np.stack([np.full((n, n), .82), nd.gaussian_filter(sun, 1.0) * SUN[2], np.full((n, n), .16)], 2); Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')).save(OUT / 'laz-yard-light.webp', quality=82, method=6)


# ── Знахідка й сліди ──────────────────────────────────────
def props():
    """Банка блакитної глини на рушнику, пензлик, огірок — і сліди глини від коридору до вишки."""
    k = Kit(5); x, y, z = PLACES['mask']; clay, deep, gold, cream = (.20, .74, .86), (.08, .46, .62), (.95, .72, .30), (.95, .92, .84); t0 = math.radians(-14); f = Loose((x, y, z), t0); L = {}
    bar(k, f, pillow(-.20, .20, .002, .032, .012), -.30, .30, 'paint', (.94, .92, .88)); bar(k, f, pillow(-.185, .19, .032, .060, .012), -.28, .27, 'paint', (.90, .88, .84)); [k.box(f, a, a + .022, -.1865, .191, .0595, .0615, 'paint', (.20, .52, .68), skip='b') for a in (-.24, -.20, .19, .23)]
    s = .062; lathe(k, f, -.03, .01, s, [(.001, .001), (.098, .001), (.108, .012), (.108, .108), (.100, .120)], 'paint', deep, 28, .14); lathe(k, f, -.03, .01, s + .12, [(.100, 0), (.092, .0), (.090, -.012)], 'paint', cream, 28, .12)
    # Глина в банці: завиток, який лишив пензлик.
    lathe(k, f, -.03, .01, s + .106, [(.091, 0), (.074, .010), (.060, .004), (.044, .017), (.030, .010), (.016, .028), (.001, .036)], 'paint', clay, 28, .62); L['jar'] = (*f(-.03, .01 - .1086, s + .062), t0)
    lid = Loose(f(.135, -.035, s + .058), t0 + .3, math.radians(-68)); lathe(k, lid, 0, 0, -.012, [(.001, 0), (.112, 0), (.112, .022), (.104, .026), (.001, .027)], 'paint', gold, 28, .16)
    b0, b1 = np.array(f(-.17, -.12, s + .012)), np.array(f(-.235, .10, s + .022)); k.tube([b0, b0 + (b1 - b0) * .62], .008, 'paint', 8, cream, glow=.1); k.tube([b0 + (b1 - b0) * .62, b0 + (b1 - b0) * .74], .012, 'paint', 8, gold, glow=.18); k.tube([b0 + (b1 - b0) * .74, b1], [.013, .019], 'paint', 10, clay, glow=.5)
    for a, d in ((.06, -.135), (.125, -.150)): q = Loose(f(a, d, s), R.uniform(0, 6)); lathe(k, q, 0, 0, 0, [(.032, 0), (.032, .007)], 'paint', (.10, .42, .10), 16, .25); lathe(k, q, 0, 0, .007, [(.032, 0), (.028, .0004)], 'paint', (.22, .62, .18), 16, .35); lathe(k, q, 0, 0, .0074, [(.028, 0), (.001, .0004)], 'paint', (.70, .92, .48), 16, .5)
    # Головна знахідка мусить читатись із чотирьох метрів, тож уся вона в півтора раза більша за справжню.
    BIG, c = 1.5, np.array((x, y, z)); k.faces = [(m, c + (np.asarray(p) - c) * BIG, *rest) for m, p, *rest in k.faces]; L['jar'] = (*(c + (np.array(L['jar'][:3]) - c) * BIG), t0)
    # Блакитні краплі глини й відбитки лап: хтось ніс банку, а хтось супроводжував.
    way = np.array([(15.3, -18.1), (15.5, -17.0), (15.35, -15.5), (18, -14.5), (30.9, -14.25), (31.7, -13.6), (31.75, -11.2)]); step = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]; r = np.random.default_rng(3)
    for i, s in enumerate(np.arange(.2, step[-1], .46)):
        x, y = np.interp(s, step, way[:, 0]), np.interp(s, step, way[:, 1]); nx, ny = (np.interp(s + .1, step, way[:, 0]) - x, np.interp(s + .1, step, way[:, 1]) - y); a = math.atan2(ny, nx)
        if any(math.dist((x, y), p) < .25 for p in PLACES['points'].values()): continue
        if i % 3 == 0:
            q = Loose((x + r.uniform(-.1, .1), y + r.uniform(-.1, .1), .007), r.uniform(0, 6)); u = r.uniform(.035, .06); lathe(k, q, 0, 0, 0, [(u, 0), (u * .8, .008), (.001, .011)], 'paint', clay, 12, .5); q = Loose((x + r.uniform(-.2, .2), y + r.uniform(-.2, .2), .007), 0); lathe(k, q, 0, 0, 0, [(.016, 0), (.001, .006)], 'paint', clay, 8, .5); continue
        side = .075 * (1 if i % 2 else -1); q = Loose((x - math.sin(a) * side, y + math.cos(a) * side, .007), a); disc = lambda a, d, w, h: k.poly([q(a + math.cos(t) * w, d + math.sin(t) * h, 0) for t in np.linspace(0, math.tau, 9)[:-1]], 'paint', tint=clay, glow=.42); disc(-.018, 0, .024, .028); [disc(.022 + .012 * (1 - abs(d) / .034), d, .0115, .0095) for d in (-.033, -.011, .011, .033)]
    d = arrays(k.faces)['paint']; np.savez(OUT / 'laz-props.npz', **{f'props/mask/{q}': v for q, v in d.items()}); (OUT / 'laz-labels.json').write_text(json.dumps(L)); print('маска', len(d['idx']))


# ── Збірка, світло, пакунок ───────────────────────────────
LINEAR = lambda v: ((np.asarray(v, float) / 255) ** 2.2)
CITY, FLAT = HERE / '../../src/features/zone/locations/pripyat/assets', HERE / '../../src/features/zone/locations/kvartyra/assets'
FILE = {'tile': 'tile2', 'deck': 'deck2', 'ceiling': 'ceiling2'} if NEW else {'ceiling': 'ceiling2'}


def albedo(mat, tint):
    """Скільки світла вертає поверхня: середній колір фактури на тон."""
    if mat in ('white', 'paint'): c = np.ones(3)
    else: file = CITY / 'concrete.webp' if mat == 'slab' else FLAT / f'{mat}.webp' if mat in ('oil', 'lime') else OUT / 'tex-laz' / f'{FILE.get(mat, mat)}.webp'; c = LINEAR(np.asarray(Image.open(file).convert('RGB'), float).reshape(-1, 3).mean(0))
    return np.clip(c * tint[:, :3], .02, .85)


def build():
    k = Kit(9); glazing(k); ends(k); gallery(k); ceiling(k); basin(k); tower(k); clock(k); furniture(k)
    charts, dense = chart(k.faces, 2048, pad=1.5, limit=60); out = arrays(k.faces, charts); np.savez(OUT / f'laz-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', sum(len(d['idx']) for d in out.values()), {m: len(d['idx']) for m, d in out.items()}, 'текселів на метр', round(dense, 1))
    if not NEW: outside(); props()


def load(name): d = np.load(OUT / f'{name}.npz'); mats = {k[:-4] for k in d.files if k.endswith('/pos')}; return {m: {k[len(m) + 1:]: d[k] for k in d.files if k.startswith(m + '/')} for m in sorted(mats)}


def bake(size, samples):
    parts = load(f'laz-{EPOCH}'); [d.update(albedo=albedo(m, d['tint'])) for m, d in parts.items()]; far = load('laz-far'); P, I, b = [], [], 0
    for d in far.values(): P.append(d['pos']); I.append(d['idx'] + b); b += len(d['pos'])
    s = 400.0; quad = np.array([(0, 1, 2), (0, 2, 3)]); plane = np.array([(-s, -s, GROUND), (s, -s, GROUND), (s, s, GROUND), (-s, s, GROUND)]); windows = [(NORTH, 0, W, SILL, TOP - BEAM)]; [windows.append((f, *sorted((to(PLACES['ends'][0][0]), to(PLACES['ends'][1][1]))), SILL, TOP - BEAM - 1)) for f, to in END]
    blockers = dict(far=(np.concatenate(P), np.concatenate(I), (.34, .33, .30)), yard=(plane, quad, (.16, .16, .09)))
    if NEW: z = PLACES['water']; blockers['water'] = (np.array([(PX0, PY0, z), (PX1, PY0, z), (PX1, PY1, z), (PX0, PY1, z)]), quad, (.10, .42, .50))
    # Дах непрозорий: світло заходить лише вікнами.
    r = lambda y: high(y) + .3; blockers['roof'] = (np.array([(-.4, -D - 1.6, r(-D - 1.6)), (W + .4, -D - 1.6, r(-D - 1.6)), (W + .4, .4, r(.4)), (-.4, .4, r(.4))]), quad, (.3, .3, .3))
    fills = [(x, -17.6, 2.2, 26.0 if NEW else 5.0) for x in (5, 14, 23, 31)] + ([(17, -9.5, 5.6, 150.0)] if NEW else [(11, -7.6, 3.4, 45.0), (18, -7.6, 3.2, 60.0), (26, -7.6, 2.6, 90.0)])
    # Сьогодні ванну освітлює сама зала: білий кахель і небо крізь діри, яких у моделі нема.
    res = shone(list(parts.values()), blockers, windows, SUN, not NEW, samples, size, fills, reach=.12)
    np.save(OUT / f'laz-light-{EPOCH}.npy', np.stack(res, 2).astype('f4')); print('@@', EPOCH, [tuple(np.round((q[q > 0].min() if q.any() else 0, np.median(q[q > 0]) if q.any() else 0, q.max()), 3)) for q in res])


def finish(epoch):
    """Світло заходить з одного боку: без підняття тіней глуха половина зали лишилась би чорною — плівка бачить не так."""
    a = np.load(OUT / f'laz-light-{epoch}.npy'); r, g, b = (np.maximum(a[..., i], 0) for i in range(3))
    a = np.stack([.13 + 1.5 * r ** .43, 0 * r, 0 * r] if epoch == 'now' else [1.1 * r ** .5, g, 1.25 * b ** .6], 2)
    im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im = im.resize((2048, 2048), Image.BILINEAR) if im.width != 2048 else im; im.save(OUT / f'laz-light-{epoch}.webp', quality=82, method=6)


def pack(game):
    game = Path(game); game.mkdir(parents=True, exist_ok=True); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); cells = json.loads((OUT / 'leaves.json').read_text())
    one = lambda name, d, lm: pk.mesh(name, turn(d['pos']), turn(d['nor']), d['uv'] - np.floor(d['uv'].min(0)), lm, d['tint'], d['idx'])
    for epoch in ('now', 'then'): [one(f'{epoch}/{m}', d, d['lm']) for m, d in load(f'laz-{epoch}').items()]; finish(epoch); (game / f'light-{epoch}.webp').write_bytes((OUT / f'laz-light-{epoch}.webp').read_bytes())
    for m, d in load('laz-far').items(): one(f'far/{m}', d, d['lm'])
    d = load('laz-props')['props/mask']; one('props/mask', d, d['lm'])
    for n in ('yard', 'yard-light'): (game / f'{n}.webp').write_bytes((OUT / f'laz-{n}.webp').read_bytes())
    for f in (OUT / 'tex-laz').iterdir(): (game / f.name).write_bytes(f.read_bytes())
    plants = {e: [[int(q[0]), *(round(float(v), 2) for v in (q[1], q[3], -q[2], *q[4:]))] for q in np.load(OUT / f'laz-plants-{e}.npy')] for e in ('now', 'then')}; labels = {n: [round(float(v), 4) for v in (x, z, -y, yaw)] for n, (x, y, z, yaw) in json.loads((OUT / 'laz-labels.json').read_text()).items()}
    size = pk.write(game / 'laz.bin', dict(plants=plants, kinds=cells, labels=labels)); print('laz.bin', size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


if __name__ == '__main__':
    cmd = sys.argv[2]
    if cmd == 'build': build()
    elif cmd == 'bake': bake(int(sys.argv[3]), int(sys.argv[4]))
    else: pack(sys.argv[3])
