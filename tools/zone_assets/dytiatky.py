"""КПП «Дитятки» за планом OpenStreetMap: в'їзд до зони й дорога, на якій його ще нема.

    python tools/zone_assets/dytiatky.py <тека> build now|then            ґрунт, рослини, будівлі, речі
    python tools/zone_assets/dytiatky.py <тека> bake ground|near <зразків> now|then
    python tools/zone_assets/dytiatky.py <тека> pack <тека гри>

`now` — пункт у жовтні: навіс, інфоцентр, будка, шлагбаум; `then` — та сама дорога
влітку, поки пункту не було: хати, соняхи, автобусна зупинка з мозаїкою.
Нуль — 30.1219° сх. д., 51.1181° пн. ш.; x на схід, y на північ, z угору, метри.
"""
import json
import math
import sys
from functools import partial
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).parent))
from kit import SIZES, WORLD, Frame, Kit  # noqa: E402
from outdoors import Bed, Place, Things, along, gather, lattice, scatter, wires  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'
PLACES = json.loads((HERE / '../../src/features/zone/locations/dytiatky/places.json').read_text()); PLAN = json.loads((HERE / 'dytiatky_plan.json').read_text())
LOW = ('straw', 'straw2', 'wheat', 'meadow', 'daisies', 'sunflower', 'sunrow', 'mallow')
CELL = json.loads((OUT / 'leaves-dyt.json').read_text()); KINDS = list(CELL)
PLACE = Place('dyt', OUT, PLACES, CELL, OUT / 'leaves-dyt.webp', LOW); GX, GY, GS = PLACE.gx, PLACE.gy, PLACE.gs
SIZES.update(clean=2, wood=2, straw=5, concrete=4)
ROAD = LineString(PLAN['road']).intersection(box(-420, -420, 420, 420)); SIDE = unary_union([LineString(q) for q in PLAN['side']]); PATHS = unary_union([LineString(q) for q in PLAN['paths']])
POINTS = PLACES['points']; WAYS = unary_union([LineString([POINTS[a], (x, y)]) for a, x, y in PLACES['views']] + [Point(p) for p in POINTS.values()])
FOREST = unary_union([Polygon(q).buffer(0) for q in PLAN['forest']]); POWER = unary_union([LineString(q) for q in PLAN['power']]); HOUSES = unary_union([Polygon(q['ring']) for q in PLAN['buildings']])
POLES = [(9.6, -92), (9.8, -49), tuple(PLACES['pole']), tuple(PLACES['sheet']), (-8.6, 86), (-8.2, 132)]
APRON = unary_union([Polygon([(-12, -18), (21, -18), (21, 31), (8, 31), (4, 62), (-10, 62), (-10.6, 38), (-12, 30)]), box(-13.4, -43, -2, -21), Polygon([(-14, -72), (-3, -58), (3, -58), (12, -73)])])
HAYS = ((31, 23, 1.7), (43, 8, 2.0), (52, 27, 1.8), (-44, -18, 1.9), (-52, 2, 1.7)); HATAS = ((-19.5, 11.5, math.pi / 2, 9, 5.6, 0), (-21.5, 50.5, math.pi / 2, 9.5, 5.8, 1), (43.6, -31.9, 0, 10, 6, 2), (-60, 23.6, math.pi / 2, 9, 5.6, 1))
R = np.random.default_rng(51 if EPOCH == 'now' else 52)
scatter = partial(scatter, R)
# Тони множаться на майже біле тло текстури, тому це просто кольори в лінійному світлі.
GREY, DARK, FLAME, WHITE, RED, YELLOW, BLACK = (.105, .108, .115), (.045, .047, .05), (.86, .3, .02), (.92, .92, .9), (.55, .03, .025), (.92, .56, .02), (.02, .02, .022)
BLUE, LIME, SLATE, CREAM = (.05, .2, .46), (1.95, 1.93, 1.86), (.72, .74, .76), (.86, .74, .5)


# ── Рослини ───────────────────────────────────────────────
def alley():
    """Липи вздовж дороги ті самі в обох часах: лише пора інша."""
    r = np.random.default_rng(8)
    for s in np.arange(6, ROAD.length - 6, 8.6):
        p, q = ROAD.interpolate(s), ROAD.interpolate(s + 1); d = (q.x - p.x, q.y - p.y)
        for side in (-1, 1):
            w = side * (8.8 + r.uniform(-.5, .5)); x, y, h = p.x - d[1] * w, p.y + d[0] * w + r.uniform(-1.2, 1.2), r.uniform(8.5, 11.5)
            if (y > 66 or y < -78) and Point(x, y).distance(SIDE) > 5 and min(math.dist((x, y), q) for q in POLES) > 2.6: yield x, y, h, r.uniform(0, 3.1)


def autumn():
    bed = Bed(KINDS, R); hard = unary_union([ROAD.buffer(4.4), SIDE.buffer(3.6), PATHS.buffer(1.4), APRON.buffer(1.2), HOUSES.buffer(2.2), WAYS.buffer(1.8), POWER.buffer(7), Point(-19.4, 28.4).buffer(3), box(-24, -43, -12, -23)])
    for x, y, h, a in alley(): bed.free(x, y, 1.6); bed.put('lindengold', x, y, h * 1.06, yaw=a)
    for x, y, h in ((15.6, -1.6, 8.6), (24.4, -30.6, 7.4), (28.6, -33, 9), (20.8, -33.6, 6.6)): bed.free(x, y, 1.6); bed.put('spruce', x, y, h)
    for x, y, h in ((36.9, 62.2, 13), (-29, 3, 9), (-33, 17, 11), (-37, 30, 10), (27, 12, 9), (30, 36, 11), (24, 44, 9)): bed.free(x, y, 1.6); bed.put('lindengold', x, y, h)
    def ok(x, y, gap): return not contains_xy(hard, x, y) and bed.free(x, y, gap)
    def wood(count, bounds, mix, gap, test):
        for x, y in scatter(count, bounds, lambda x, y: test(x, y) and ok(x, y, gap)): k = list(mix)[R.choice(len(mix), p=list(mix.values()))]; bed.put(k, x, y, dict(poplargold=17, birchgold=12, lindengold=10.5, spruce=10)[k] * R.uniform(.75, 1.15))
    inside = lambda x, y: contains_xy(FOREST, x, y); mix = dict(birchgold=.42, lindengold=.32, spruce=.16, poplargold=.1)
    wood(330, (-260, -260, 260, -70), mix, 2.4, inside); wood(210, (-260, 60, 260, 300), mix, 2.6, inside)
    wood(60, (-120, -60, 130, 190), mix, 3.0, lambda x, y: Point(x, y).distance(WAYS) > 34)
    for i in range(300):
        t = R.uniform(0, math.tau); D = R.uniform(170, 280); x, y = GX + math.cos(t) * D, GY + math.sin(t) * D
        if not contains_xy(hard, x, y): k = ['poplargold', 'birchgold', 'lindengold', 'spruce'][R.choice(4, p=[.2, .36, .32, .12])]; bed.put(k, x, y, dict(poplargold=19, birchgold=14, lindengold=12, spruce=13)[k] * R.uniform(.85, 1.2))
    for x, y in scatter(46, (-60, -90, 70, 110), lambda x, y: ok(x, y, .8)): bed.put('brush', x, y, R.uniform(.9, 2.2))
    nope = unary_union([ROAD.buffer(3.7), SIDE.buffer(3), PATHS.buffer(.8), APRON.buffer(-.25), HOUSES.buffer(.3)])
    grass(bed, 2700, 46, ('straw', 'straw2'), (.5, .5), (.24, .56), nope)
    # Тріщини асфальту, край бордюру, підніжжя парканів: трава першою займає те, на що ніхто не ступає.
    for x, y in scatter(150, APRON.bounds, lambda x, y: contains_xy(APRON, x, y) and not contains_xy(APRON.buffer(-1.1), x, y) and Point(x, y).distance(ROAD) > 4): bed.put('straw', x, y, R.uniform(.12, .3))
    for a in np.linspace(0, math.tau, 7)[:-1]: bed.put('meadow', 11.7 + math.cos(a) * .32, -3.7 + math.sin(a) * .32, R.uniform(.4, .6), z=.34)
    return bed.out


def grass(bed, count, reach, kinds, share, size, nope):
    x0, y0, x1, y1 = WAYS.bounds
    def test(x, y): d = Point(x, y).distance(WAYS); return d < reach and R.random() < 1.08 - (d / reach) ** 1.2 and not contains_xy(nope, x, y)
    for x, y in scatter(count, (x0 - reach, y0 - reach, x1 + reach, y1 + reach), test): bed.put(kinds[R.choice(len(kinds), p=share)], x, y, R.uniform(*size))


FIELD = Polygon([(12.4, 20), (30, 20), (30, 5), (74, 5), (74, 92), (12.8, 92)]); CORN = Polygon([(-72, -62), (-20, -56), (-20, -8), (-72, -8)])


def summer():
    bed = Bed(KINDS, R); huts = unary_union([Point(x, y).buffer(max(w, d) * .62) for x, y, _, w, d, _ in HATAS]); hays = unary_union([Point(x, y).buffer(r + .6) for x, y, r in HAYS])
    hard = unary_union([ROAD.buffer(4.6), SIDE.buffer(3.4), WAYS.buffer(1.7), huts, hays, POWER.buffer(6), box(-22, -43, -3, -10), Point(PLACES['kit'][:2]).buffer(2), Point(PLACES['stand']).buffer(2), Point(18.6, 1.6).buffer(2.4), Point(PLACES['sign']).buffer(1.5)])
    for x, y, h, a in alley(): bed.free(x, y, 1.6); bed.put('linden', x, y, h, yaw=a)
    for x, y, h in ((-13.6, 26, 4.6), (-18, 30.4, 5.2), (-24.4, 27, 4.8), (-13.8, 34, 4.4), (-27.5, 36, 5), (-29, 14, 5.2), (-29.6, 6, 4.8), (-14.6, 63.6, 5), (-21, 67, 4.8), (21, -11, 4.8), (27.6, -17, 5.2), (30, -8, 4.6), (22.6, -20.4, 5)): bed.free(x, y, 1.4); bed.put('apple', x, y, h)
    for x, y, h in ((-13.2, 3.4, 2.7), (-13.6, 59.5, 2.6), (24.6, -2.6, 3.1), (-24.8, 0, 3)): bed.free(x, y, 1); bed.put('lilac', x, y, h)
    for i in range(9): bed.free(-41 - i * .4, 8 + i * 7.4, 1.6); bed.put('poplargreen', -41 - i * .4, 8 + i * 7.4, R.uniform(16, 20))
    def ok(x, y, gap): return not contains_xy(hard, x, y) and bed.free(x, y, gap)
    inside = lambda x, y: contains_xy(FOREST, x, y)
    for count, bounds in ((300, (-260, -260, 260, -84)), (190, (-260, 96, 260, 300))):
        for x, y in scatter(count, bounds, lambda x, y: inside(x, y) and ok(x, y, 2.6)): k = ['linden', 'spruce', 'poplargreen'][R.choice(3, p=[.66, .24, .1])]; bed.put(k, x, y, dict(linden=12, spruce=11, poplargreen=17)[k] * R.uniform(.75, 1.15))
    for i in range(280):
        t = R.uniform(0, math.tau); D = R.uniform(180, 285); x, y = GX + math.cos(t) * D, GY + math.sin(t) * D
        if not contains_xy(hard, x, y): k = ['linden', 'spruce', 'poplargreen'][R.choice(3, p=[.6, .2, .2])]; bed.put(k, x, y, dict(linden=13, spruce=13, poplargreen=19)[k] * R.uniform(.85, 1.2))
    # Соняхи рядами, усі голови в один бік; ближчі до дороги — кожен сам, далі картка на вісім.
    for row, x0 in enumerate(np.arange(12.8, 74, 1.15)):
        for y0 in np.arange(6, 92, 2.6 if x0 > 15 else .8):
            x, y = x0 + R.normal(0, .12), y0 + R.uniform(-.4, .4)
            if not contains_xy(FIELD, x, y) or contains_xy(hard, x, y) or (x0 > 34 and R.random() < (x0 - 34) / 46): continue
            if x0 > 15: bed.put('sunrow', x, y, R.uniform(1.75, 2.15), yaw=math.pi / 2 + R.normal(0, .12))
            else: bed.put('sunflower', x, y, R.uniform(1.7, 2.3))
    for x, y in scatter(760, CORN.bounds, lambda x, y: contains_xy(CORN, x, y) and not contains_xy(hard, x, y) and R.random() < 1.2 - abs(x + 20) / 56): bed.put('wheat', x, y, R.uniform(.8, 1.05))
    for x, y in [(-13.4, y) for y in (6, 7.3, 8.6, 14.4, 15.8, 17)] + [(-15.4, y) for y in (45.6, 46.9, 48, 53.2, 54.6, 55.8)] + [(-12.6, 40.4), (-12.6, 42.8), (13, -2.2), (19.9, 3.3)]: bed.put('mallow', x + R.normal(0, .15), y, R.uniform(1.5, 2.1))
    nope = unary_union([ROAD.buffer(3.8), SIDE.buffer(2.6), huts.buffer(-1.4), box(-19.5, -38, -3.6, -28), FIELD, CORN, hays.buffer(-.4)])
    grass(bed, 2500, 44, ('meadow', 'daisies'), (.72, .28), (.26, .56), nope)
    for s in np.arange(0, ROAD.length, .75):  # узбіччя
        q = ROAD.interpolate(s)
        if q.distance(WAYS) > 60: continue
        for side in (-1, 1): bed.put('meadow' if R.random() < .7 else 'daisies', q.x + side * (4.2 + R.uniform(0, 1.6)), q.y + R.uniform(-.4, .4), R.uniform(.22, .46)) if not (side < 0 and -30 < q.y < -8) else None
    return bed.out


# ── Будівлі ───────────────────────────────────────────────
def glazed(frame=WHITE, room=(.03, .036, .042), split=2, glow=0.0, curtain=None):
    """Вікно: кімната, рама, стулки."""
    def draw(f, b0, b1, y0, y1, e):
        f_ = lambda a0, a1, z0, z1, d, c, g=0.0: Kit.quad(K, f, a0, a1, z0, z1, d, 'paint', c, g)
        t = R.uniform(.7, 1.3); f_(b0, b1, y0, y1, e, np.array(room) * t, glow * R.uniform(.6, 1)); w = .055
        # Небо в шибці: верхня половина світліша за нижню.
        f_(b0, b1, y0 + (y1 - y0) * .55, y1, e - .01, np.array(room) * t + (.05, .06, .07) if not glow else np.array(room) * 1.15, glow * .8)
        if curtain is not None:
            for a0, a1 in ((b0, b0 + (b1 - b0) * .26), (b1 - (b1 - b0) * .26, b1)): f_(a0, a1, y0, y1, e - .02, curtain, .1)
        for i in range(split + 1): x = b0 + (b1 - b0 - w) * i / split; f_(x, x + w, y0, y1, e - .05, frame)
        for z in (y0, y1 - w): f_(b0, b1, z, z + w, e - .05, frame)
    return draw


def sides(x0, y0, x1, y1):
    """Рамки чотирьох стін і їхні довжини."""
    return dict(s=(Frame((x0, y0), (1, 0)), x1 - x0), e=(Frame((x1, y0), (0, 1)), y1 - y0), n=(Frame((x1, y1), (-1, 0)), x1 - x0), w=(Frame((x0, y1), (0, -1)), y1 - y0))


def ribs(k, f, L, z0, z1, mat, tint, step=.42, holes=()):
    """Горизонтальний профіль обшивки: тонкі тіні стиків."""
    for z in np.arange(z0 + step, z1 - .05, step):
        spans = [(0, L)]
        for a0, a1, h0, h1 in [h[:4] for h in holes]:
            if h0 - .02 < z < h1 + .02: spans = [q for s, e in spans for q in ((s, min(e, a0)), (max(s, a1), e)) if q[1] - q[0] > .05]
        for s, e in spans: k.quad(f, s, e, z, z + .035, -.006, mat, np.array(tint) * .55)


def gable(k, f, a0, a1, d0, d1, z, rise, over, mat, tint, end, end_tint, thick=.12, eave=None, seam=0.0):
    """Двосхилий дах: гребінь уздовж a. `end` — чим зашито причілок."""
    m = (d0 + d1) / 2; s = rise / (m - d0); e = over if eave is None else eave; A0, A1 = a0 - over, a1 + over
    for d, sg in ((d0 - e, 1), (d1 + e, -1)):
        zb = z - e * s; q = [f(A0, d, zb), f(A1, d, zb), f(A1, m, z + rise), f(A0, m, z + rise)]; up = np.array([0, 0, thick])
        k.face([p + up for p in (q if sg > 0 else q[::-1])], mat, tint); k.face(q[::-1] if sg > 0 else q, 'wood', (.55, .4, .28)); k.face([q[0], q[1], q[1] + up, q[0] + up] if sg > 0 else [q[1], q[0], q[0] + up, q[1] + up], mat, np.array(tint) * .7)
        for a, g in ((A0, -1), (A1, 1)): p, r = f(a, d, zb), f(a, m, z + rise); v = [p, r, r + up, p + up]; k.face(v if g * sg < 0 else v[::-1], mat, np.array(tint) * .8)
        if seam:
            for a in np.arange(A0 + seam, A1, seam):
                v = [f(a, d, zb + thick), f(a + .04, d, zb + thick), f(a + .04, m, z + rise + thick), f(a, m, z + rise + thick)]; v = [p + [0, 0, .025] for p in v]; k.face(v if sg > 0 else v[::-1], mat, np.array(tint) * .62)
    for a, flip in ((a0, 0), (a1, 1)): t = [f(a, d1, z), f(a, d0, z), f(a, m, z + rise)]; k.face(t[::-1] if flip else t, end, end_tint)


K = None  # поточний набір: вікна малюються в нього


def infocentre(k):
    """Інфоцентр: два поверхи темної обшивки, помаранчеві пояси, сходи надвір."""
    x0, y0, x1, y1 = -20.9, 8.1, -12.4, 18.9; H = 6.9; pane = glazed((.3, .31, .33))
    with k.thing((x0 + x1) / 2, (y0 + y1) / 2):
        holes = dict(e=[(5.7, 6.75, 3.55, 5.6), (7.4, 9.9, 4.2, 5.55), (1.2, 4.2, 4.2, 5.55), (1.0, 3.0, 1.0, 2.5), (8.2, 10.0, 1.0, 2.5), (5.6, 6.7, .1, 2.3)], s=[(1.2, 3.4, 4.2, 5.55), (5.2, 7.4, 1.0, 2.5)], n=[(2, 4.4, 4.2, 5.5)], w=[(2, 4.4, 4.2, 5.5), (6, 8.4, 1, 2.5)])
        for s, (f, L) in sides(x0, y0, x1, y1).items():
            k.wall(f, 0, L, 0, H, 'clean', holes[s], .16, tint=GREY, pane=pane); ribs(k, f, L, .3, H, 'clean', GREY, .46, holes[s])
            for z0, z1 in ((2.95, 3.4), (6.25, 6.72)): k.box(f, -.05, L + .05, -.07, 0, z0, z1, 'clean', FLAME, skip='k')
            k.box(f, -.06, L + .06, -.1, 0, H - .16, H + .1, 'clean', DARK, skip='k')
        k.poly([(x0 - .1, y0 - .1, H + .08), (x1 + .1, y0 - .1, H + .08), (x1 + .1, y1 + .1, H + .08), (x0 - .1, y1 + .1, H + .08)], 'concrete', tint=(.5, .5, .5))
        f = sides(x0, y0, x1, y1)['e'][0]; steel = (.4, .41, .43)
        # Сходи вздовж стіни до дверей другого поверху.
        for i in range(17): a, z = .2 + i * .3, (i + 1) * .194; k.box(f, a, a + .3, -1.15, -.1, z - .035, z, 'clean', steel, skip='k')
        for d in (-1.18, -.08): q = [f(.05, d, 0), f(5.4, d, 3.3), f(5.4, d, 3.04), f(.45, d, 0)]; k.face(q, 'clean', DARK); k.face(q[::-1], 'clean', DARK)
        k.box(f, 5.3, 8.0, -1.2, -.05, 3.2, 3.32, 'clean', steel); [k.tube([f(a, -1.12, 0), f(a, -1.12, 3.2)], .05, 'clean', 6, DARK) for a in (5.4, 7.9)]
        k.rail(f, [(.2, -1.14, .1), (5.3, -1.14, 3.32), (7.95, -1.14, 3.32), (7.95, -.1, 3.32)], 1.05, 'clean', (.5, .51, .53), 1.3, 3, .022)
        k.box(sides(x0, y0, x1, y1)['s'][0], 5.0, 8.2, -.16, -.08, 5.0, 5.9, 'clean', WHITE)


def control(k):
    """Контрольно-дозиметричний пункт: довгий низький корпус із великими вікнами."""
    x0, y0, x1, y1 = -29.6, 43.7, -10.9, 57.3; H = 3.9; pane = glazed((.7, .7, .68), split=3)
    with k.thing((x0 + x1) / 2, (y0 + y1) / 2):
        holes = dict(s=[(a, a + 2.6, .95, 2.75) for a in (1.0, 4.4, 7.8)] + [(12.3, 13.7, .05, 2.45), (15.0, 17.6, .95, 2.75)], e=[(1.2, 3.8, .95, 2.75), (5.2, 6.7, .05, 2.45), (8.2, 10.8, .95, 2.75)], n=[], w=[(3, 5.6, .95, 2.75)])
        for s, (f, L) in sides(x0, y0, x1, y1).items():
            k.wall(f, 0, L, 0, H, 'clean', holes[s], .16, tint=GREY, pane=pane); ribs(k, f, L, .3, H, 'clean', GREY, .46, holes[s]); k.box(f, -.06, L + .06, -.08, 0, 3.1, 3.7, 'clean', FLAME, skip='k'); k.box(f, -.05, L + .05, -.06, 0, 0, .4, 'clean', FLAME, skip='k')
        gable(k, Frame((x0, y0), (1, 0)), 0, x1 - x0, 0, y1 - y0, H, 1.9, .5, 'clean', (.3, .31, .32), 'clean', GREY, seam=1.1)
        f = sides(x0, y0, x1, y1)['e'][0]; k.box(f, 4.7, 7.2, -1.5, 0, 2.62, 2.74, 'clean', DARK); k.box(f, 4.9, 7.0, -1.3, 0, 0, .1, 'concrete', (.9, .9, .88)); [k.tube([f(a, -1.4, 0), f(a, -1.4, 2.62)], .04, 'clean', 6, DARK) for a in (4.85, 7.05)]


def portal(k, x, y, yaw):
    """Рамка дозиметричного контролю: стаєш, прикладаєш долоні, чекаєш зеленого."""
    f = Frame((x, y), (math.cos(yaw), math.sin(yaw))); c = (.5, .53, .5)
    with k.thing(x, y):
        k.box(f, -.62, .62, -.42, .42, 0, .09, 'clean', DARK); [k.box(f, a, a + .16, -.3, .3, .09, 2.12, 'clean', c) for a in (-.62, .46)]; k.box(f, -.62, .62, -.3, .3, 2.12, 2.34, 'clean', (.72, .42, .02))
        for s in (-1, 1): k.box(f, s * .4 - .07, s * .4 + .07, -.12, .12, 1.02, 1.32, 'paint', BLACK); k.quad(f, s * .54 - .05, s * .54 + .05, 1.55, 1.75, -.306, 'paint', (.05, .5, .12), .2)
        k.quad(f, -.34, .34, 2.17, 2.3, -.306, 'paint', (.06, .6, .16), .25)


def booth(k):
    """Будка: причілок дивиться на дорогу, білий трикутник, вікно чергового на розі."""
    x0, y0, x1, y1 = 7.9, 3.2, 17.9, 9.8; H = 2.95; brown = (.2, .075, .04); pane = glazed(split=2)
    with k.thing(12.4, 6.5):
        holes = dict(s=[(.15, 1.35, .95, 2.35), (1.5, 2.7, .95, 2.35), (4.6, 6.2, .95, 2.3)], w=[(1.6, 3.0, .95, 2.35), (4.6, 5.55, .06, 2.15), (5.75, 6.5, .95, 2.35)], e=[(2, 3.6, 1, 2.3)], n=[(3, 4.6, 1, 2.3)])
        for s, (f, L) in sides(x0, y0, x1, y1).items(): k.wall(f, 0, L, .85, H, 'clean', [h for h in holes[s] if h[2] > .5], .14, tint=(.46, .46, .45), pane=pane); k.wall(f, 0, L, 0, .85, 'concrete', (), .1, tint=(.75, .76, .78)); k.box(f, -.03, L + .03, -.04, 0, .82, .9, 'clean', (.4, .1, .07), skip='k')
        f = sides(x0, y0, x1, y1)['w'][0]; k.box(f, 4.55, 5.5, -.03, 0, .05, 2.15, 'clean', brown, skip='k'); k.box(f, 3.9, 6.5, -.75, 0, 2.42, 2.5, 'clean', (.6, .6, .58))
        # Широкий дах нависає над тротуаром.
        g = Frame((x0, y0), (0, 1)); gable(k, Frame((6.6, 2.0), (0, 1)), 0, y1 - 2.0 + .4, -10.6, 0, H, 2.7, .25, 'clean', brown, 'wood', (1.5, .7, .4), seam=.55)
        s = Frame((6.6, 2.0), (1, 0)); m = 5.3; k.face([s(m - 2.9, -.02, H + .5), s(m + 2.9, -.02, H + .5), s(m, -.02, H + 2.4)], 'clean', (.95, .95, .93)); k.box(s, -.2, 10.8, -.05, 1.2, H - .12, H, 'wood', (.6, .4, .28))
        k.box(Frame((x0, y0), (1, 0)), .1, 2.8, -.62, -.02, 2.42, 2.48, 'clean', (.75, .75, .73)); k.box(Frame((x0, y0), (1, 0)), 2.0, 2.65, -.3, 0, 1.55, 1.95, 'clean', (.8, .8, .78))


def canopy(k):
    """Навіс через дорогу: сірі панелі внакладку, вигнуті, як днище човна."""
    X0, X1, n = -11.6, 8.8, 15; Y0, Y1, m = 3.6, 18.8, 9; w = (X1 - X0) / n
    with k.thing(-1, 11):
        def z(x, t): u = (x - X0) / (X1 - X0) * 2 - 1; return 5.75 + 1.5 * t * t + .5 * u * u
        def y(x, t): u = (x - X0) / (X1 - X0) * 2 - 1; return (Y0 + Y1) / 2 + (Y1 - Y0) / 2 * t * (1 - .1 * u * u)
        for i in range(n):
            a, b = X0 + i * w + .07, X0 + (i + 1) * w + .02; tone = np.array((.46, .445, .43)) * R.uniform(.88, 1.1)
            for j in range(m):
                t0, t1 = j / m * 2 - 1, (j + 1) / m * 2 - 1; q = [(a, y(a, t0), z(a, t0)), (b, y(b, t0), z(b, t0) + .24), (b, y(b, t1), z(b, t1) + .24), (a, y(a, t1), z(a, t1))]
                k.face([np.array(p) + [0, 0, .07] for p in q], 'clean', tone); k.face(q[::-1], 'clean', tone * .8)
            for t, s in ((-1, 1), (1, -1)): q = [np.array((a, y(a, t), z(a, t))), np.array((b, y(b, t), z(b, t) + .24))]; e = [q[0], q[1], q[1] + [0, 0, .07], q[0] + [0, 0, .07]]; k.face(e[::s], 'clean', tone * 1.15)
            e = [np.array((b, y(b, t), z(b, t) + .24)) for t in np.linspace(-1, 1, m + 1)]; [k.face([p, q, q + [0, 0, .07], p + [0, 0, .07]], 'clean', tone * .6) for p, q in zip(e, e[1:])]
        for yy, zb, lean in ((7, 5.75, -2.4), (17.2, 6.4, 1.3)):
            k.tube([(-9.6, yy, zb), (7.4, yy, zb)], .14, 'clean', 8, (.16, .165, .175))
            for x in (-9.2, 7.2 if yy > 9 else 6.9): k.tube([(x, yy, 0), (x, yy, zb + .25)], .17, 'clean', 12, (.2, .205, .215)); k.ring(Frame((x, yy), (1, 0)), (0, 0), 0, .32, 0, .05, 'clean', 12, DARK)
            for x in np.arange(-8.6, 7, 2.6): k.tube([(x, yy, zb), (x + 1.3, yy + lean, zb + .4)], .05, 'clean', 5, DARK, False)


def fences(k):
    """Червоні труби, білі прути навхрест, шлагбаум і стовпчики."""
    def section(p, q, h, mesh, gap):
        p, q = np.array(p, float), np.array(q, float); L = math.dist(p, q); f = Frame(p, q - p)
        with k.thing(*(p + q) / 2):
            k.tube([f(0, 0, 0), f(0, 0, h), f(L, 0, h), f(L, 0, 0)], .026, 'clean', 6, RED); k.tube([f(0, 0, .12), f(L, 0, .12)], .02, 'clean', 5, RED, False)
            H = h - .12; n = max(2, round(L / gap)); s = L / n
            if mesh:  # ромби
                for i in range(-round(H / s), n + round(H / s) + 1):
                    for sg in (1, -1):
                        a0, a1 = i * s, i * s + sg * H; z0, z1 = .12, h
                        if min(a0, a1) >= L or max(a0, a1) <= 0: continue
                        lo, hi = 0.0, 1.0
                        for e in (0, L):
                            t = (e - a0) / (a1 - a0)
                            if 0 < t < 1:
                                if (a0 < 0 and e == 0) or (a0 > L and e == L): lo = max(lo, t)
                                else: hi = min(hi, t)
                        k.tube([f(a0 + (a1 - a0) * lo, .02 * sg, z0 + H * lo), f(a0 + (a1 - a0) * hi, .02 * sg, z0 + H * hi)], .009, 'clean', 3, WHITE, False)
            else:
                for i in range(n): k.tube([f(i * s, 0, .12 if i % 2 else h), f((i + 1) * s, 0, h if i % 2 else .12)], .012, 'clean', 4, WHITE, False)
            [k.box(f, a - .05, a + .05, -.3, .3, 0, .03, 'clean', RED) for a in (0, L)]
    section((-6.6, -2.2), (-3.4, -2.0), 1.0, False, .55); section((-3.2, -2.0), (0, -1.8), 1.0, False, .55); section((0.2, -1.8), (3.4, -1.6), 1.0, False, .55)
    section((6.2, 27), (6.2, 30.2), 1.0, False, .55); section((-7.6, 24.6), (-7.6, 27.8), 1.0, False, .55)
    P = PLACES['pole']; run = [(P[0] + .3, P[1]), (13.2, -5.5), (17, -5.5), (20.6, -5.5), (20.6, -1.6), (20.6, 2.6)]
    for p, q in zip(run, run[1:]): section(p, q, 1.62, True, .3)
    for p, q in zip([(-12, 7.4), (-15.6, 5.8), (-21, 5.4)], [(-15.6, 5.8), (-21, 5.4), (-27, 5.2)]): section(p, q, 1.62, True, .32)
    # Шлагбаум опущено.
    with k.thing(4.25, 1.6):
        f = Frame((4.25, 1.6), (-1, 0)); k.box(f, -.2, .2, -.2, .2, 0, 1.12, 'clean', FLAME); k.box(f, -.21, .21, -.21, .21, .86, .92, 'paint', BLACK); k.box(f, -.5, .24, -.31, -.22, .9, 1.06, 'clean', DARK)
        for i in range(16): k.box(f, .24 + i * .55, .24 + (i + 1) * .55, -.3, -.24, .93, 1.04, 'clean', RED if i % 2 == 0 else WHITE)
    with k.thing(-5.0, 1.8): k.tube([(-5.0, 1.86, 0), (-5.0, 1.86, .9)], .05, 'clean', 6, WHITE)
    # Білий бетонний паркан за інфоцентром.
    for p, q in (((-47, -14), (-47, 74)), ((62, -14), (62, 74)), ((21, 74), (62, 74))):
        n = round(math.dist(p, q) / 3); f = Frame(p, (q[0] - p[0], q[1] - p[1]))
        for i in range(n): k.box(f, i * 3, i * 3 + 2.9, 0, .08, .06, 2.0, 'concrete', (1.3, 1.3, 1.26), skip='b'); k.box(f, i * 3 - .12, i * 3 + .06, -.06, .14, 0, 2.15, 'concrete', (1.0, 1.0, .97), skip='b')


def roadside(k):
    """Дрібне коло шлагбаума: світлофор зі знаком, сходи для огляду фургонів, вазон, стенд, стіл."""
    x, y = -4.7, -5.2
    with k.thing(x, y):
        k.tube([(x, y, 0), (x, y, 3.0)], .05, 'clean', 8, WHITE); k.box(Frame((x, y), (1, 0)), -.24, .24, -.2, .12, 2.72, 3.5, 'clean', BLACK)
        for z, c, g in ((3.28, (1.5, .08, .04), .9), (2.95, (.02, .09, .04), 0)): a = np.arange(14) / 14 * math.tau; k.face([(x + math.cos(t) * .12, y - .21, z + math.sin(t) * .12) for t in a], 'paint', c, g, normal=(0, -1, 0)); [k.face([(x + math.cos(t) * .13, y - .2, z + math.sin(t) * .13), (x + math.cos(t) * .13, y - .4, z + math.sin(t) * .13), (x + math.cos(u) * .13, y - .4, z + math.sin(u) * .13), (x + math.cos(u) * .13, y - .2, z + math.sin(u) * .13)], 'clean', BLACK) for t, u in zip(np.linspace(0, math.pi, 7), np.linspace(0, math.pi, 7)[1:])]
    x, y = -8.0, -9.4; f = Frame((x, y), (0, 1)); steel = (.3, .31, .33)
    with k.thing(x, y):
        for i in range(4): k.box(f, i * .42, i * .42 + .4, 0, 1.5, .28 * (i + 1) - .04, .28 * (i + 1), 'clean', steel); [k.tube([f(i * .42 + .2, d, 0), f(i * .42 + .2, d, .28 * (i + 1))], .025, 'clean', 5, steel, False) for d in (.05, 1.45)]
        k.box(f, 1.68, 3.6, 0, 1.5, 1.08, 1.12, 'clean', steel); [k.tube([f(a, d, 0), f(a, d, 2.15)], .028, 'clean', 5, steel) for a in (1.7, 3.55) for d in (.03, 1.47)]
        for d in (.03, 1.47): [k.tube([f(1.7, d, z), f(3.55, d, z)], .022, 'clean', 5, steel, False) for z in (1.62, 2.15)]; k.tube([f(0, d, .9), f(1.7, d, 2.15)], .022, 'clean', 5, steel, False)
    x, y = 11.7, -3.7
    with k.thing(x, y): k.ring(Frame((x, y), (1, 0)), (0, 0), .5, .62, 0, .36, 'clean', 16, RED); k.ring(Frame((x, y), (1, 0)), (0, 0), 0, .5, .2, .3, 'concrete', 12, (.2, .15, .1))
    x, y = PLACES['stand']; f = Frame((x, y), toward(PLACES['stand'], 'stand'))
    with k.thing(x, y): [k.tube([f(a, .05, 0), f(a, .05, 2.3)], .035, 'clean', 6, (.6, .62, .64)) for a in (-.98, .98)]; k.box(f, -1.0, 1.0, .004, .05, .86, 2.2, 'clean', (.6, .62, .64)); k.box(f, -1.1, 1.1, -.2, .2, 2.26, 2.3, 'clean', BLUE)
    x, y, z = PLACES['kit']; f = Frame((x, y), toward(PLACES['kit'], 'canopy'))
    with k.thing(x, y):
        k.box(f, -.95, .95, -.42, .42, z - .05, z, 'clean', (.5, .52, .54)); k.box(f, -.92, .92, -.38, .38, .22, .25, 'clean', (.36, .37, .39)); [k.box(f, a - .03, a + .03, d - .03, d + .03, 0, z - .05, 'clean', (.3, .31, .33)) for a in (-.9, .9) for d in (-.37, .37)]
    for q, c in (((-6.6, 22.4), FLAME), ((-6.2, 19.2), FLAME)):
        with k.thing(*q): k.tube([(*q, 0), (*q, .72)], [.17, .03], 'clean', 10, c); k.box(Frame(q, (1, 0)), -.2, .2, -.2, .2, 0, .04, 'clean', BLACK)


def toward(at, point):
    """Напрям «уздовж» для рамки, чий лицевий бік дивиться на точку."""
    d = np.array(POINTS[point]) - np.array(at[:2]); d /= np.linalg.norm(d); return (-d[1], d[0])


def shelter(k):
    """Теперішня зупинка: довгий легкий дах над лавами."""
    x0, y0, x1, y1 = -19.6, -39.6, -13.6, -25.9; f = Frame((x1, y0), (0, 1)); L = y1 - y0; W = x1 - x0
    with k.thing((x0 + x1) / 2, (y0 + y1) / 2):
        q = [f(-.4, -.6, 3.15), f(L + .4, -.6, 3.15), f(L + .4, W, 2.7), f(-.4, W, 2.7)]; k.face([p + [0, 0, .1] for p in q], 'clean', (.1, .18, .3)); k.face(q[::-1], 'clean', (.7, .72, .74)); k.box(f, -.4, L + .4, -.66, -.6, 3.0, 3.28, 'clean', BLUE)
        for a in (.2, L / 3, L * 2 / 3, L - .2): [k.tube([f(a, d, 0), f(a, d, h)], .05, 'clean', 8, (.5, .52, .54)) for d, h in ((0, 3.12), (W - .6, 2.72))]
        k.wall(Frame((x0 + .6, y0), (0, 1)), .2, L - .2, .5, 2.4, 'clean', (), tint=(.55, .6, .62)); k.box(Frame((x0 + .6, y0), (0, 1)), .2, L - .2, .01, .03, .5, 2.4, 'clean', (.4, .44, .46))
        for a in (1.2, 5.4, 9.6): k.box(f, a, a + 3, 3.9, 4.35, .44, .5, 'wood', (.8, .6, .42)); [k.box(f, b, b + .06, 3.95, 4.3, 0, .44, 'clean', DARK) for b in (a + .3, a + 2.6)]


def sheds(k):
    """Решта споруд за планом: білі господарчі коробки й довгий ангар."""
    for q in PLAN['buildings']:
        ring = np.array(q['ring']); c = ring.mean(0)
        if q['name'] or (-20 < c[0] < -12 and c[1] < -20): continue
        e = ring[1] - ring[0]; L, W = np.linalg.norm(e), np.linalg.norm(ring[2] - ring[1]); f = Frame(ring[0], e)
        if f(0, 1, 0)[0] * 0 + (f(L / 2, W / 2, 0)[:2] - c) @ (f(L / 2, W / 2, 0)[:2] - c) > 1: f = Frame(ring[1], -e)
        H = 5 if L * W > 500 else 2.9
        with k.thing(*c): k.box(f, 0, L, 0, W, 0, H, 'concrete', (1.45, 1.44, 1.38), skip='b'); gable(k, f, 0, L, 0, W, H, W * .2, .35, 'clean', (.32, .06, .04) if L * W < 500 else (.34, .35, .36), 'concrete', (1.4, 1.4, 1.35), seam=1.2); n = max(1, int(L / 4)); [k.box(f, (i + .5) * L / n - .6, (i + .5) * L / n + .6, -.02, 0, 1.0, 2.2, 'paint', (.04, .05, .06), skip='k') for i in range(n)]


def antennas(k):
    """Щогла за інфоцентром: стовп, майданчик, дві штирові антени."""
    x, y = -19.4, 28.4
    with k.thing(x, y):
        t = (.32, .33, .35); k.tube([(x, y, 0), (x, y, 25)], [.46, .3], 'clean', 12, t); f = Frame((x, y), (1, 0)); k.box(f, -1.6, 1.6, -1.6, 1.6, 22.8, 22.95, 'clean', DARK); k.rail(f, [(-1.6, -1.6, 22.95), (1.6, -1.6, 22.95), (1.6, 1.6, 22.95), (-1.6, 1.6, 22.95), (-1.6, -1.6, 22.95)], 1.1, 'clean', t, 1.6, 2, .03)
        for a in range(6): c, s = math.cos(a * 1.047), math.sin(a * 1.047); g = Frame((x + c * 1.8, y + s * 1.8), (-s, c)); k.box(g, -.16, .16, -.09, .09, 22.6, 24.7, 'clean', (.8, .8, .78))
        for dx, h, r in ((-.5, 43, .11), (.55, 39, .09)): k.tube([(x + dx, y, 24), (x + dx, y, h)], [r, r * .4], 'clean', 6, t); [k.tube([(x + dx - w, y, z), (x + dx + w, y, z)], .02, 'clean', 4, t, False) for z, w in ((h - 2, .5), (h - 4, .7), (h - 7, .6))]
        for i in range(5): z = 3 + i * 4.5; k.tube([(x + .5, y - .1, z), (x + .5, y - .1, z + 4.5)], .02, 'clean', 4, t, False); k.tube([(x + .5, y + .2, z), (x + .5, y + .2, z + 4.5)], .02, 'clean', 4, t, False)
    with k.thing(78.4, 105): k.tube([(78.4, 105, 0), (78.4, 105, 44)], [.5, .16], 'clean', 8, (.6, .3, .26))


def lines(k, new):
    """Стовпи вздовж дороги й лінія на 110 кВ: у обох часах на тих самих місцях."""
    held = []
    for i, (x, y) in enumerate(POLES):
        a, b = POLES[max(0, i - 1)], POLES[min(len(POLES) - 1, i + 1)]; f = Frame((x, y), (-(b[1] - a[1]), b[0] - a[0])); g = (1.05, 1.03, 1.0) if new else (.98, .97, .93)
        k.box(f, -.13, .13, -.13, .13, 0, 8.6, 'concrete', g, skip='b'); k.box(f, -.75, .75, -.05, .05, 8.1, 8.2, 'clean', DARK if not new else (.3, .3, .3)); held.append([f(d, 0, 8.36) for d in (-.65, 0, .65)]); [k.tube([f(d, 0, 8.18), f(d, 0, 8.36)], .035, 'paint', 5, (.8, .8, .76)) for d in (-.65, 0, .65)]
        if i == 2 and not new: k.box(f, -.14, .14, -.14, .14, 0, 1.5, 'paint', (.9, .9, .87), skip='bt'); k.box(f, -.145, .145, -.145, .145, .9, 1.35, 'paint', RED, skip='bt')
    for a, b in zip(held, held[1:]): wires(k, a, b, 1.1)
    line = PLAN['power'][0]; ends = []; spots = [(-39.4, -196), (-36.5, -43.7), (-34, 68), (-32, 179.2), (-30, 330)]
    for x, y in spots: ends.append(lattice(k, x, y, .02, new)) if k.root is None else None
    for a, b in zip(ends, ends[1:]): wires(k, a, b, 4.4)
    if not new:  # дроти від щогли й інфоцентру до стовпа, як на знімку
        top = [f_ for f_ in held[2]]; k_ = [(-12.4, 10, 6.6), (-12.4, 14, 6.5), (-19.2, 28.2, 9)]
        for p, q in zip(top, k_): wires(k, [p], [q], 1.4)


def carriageway(k):
    """Дорога поза картою землі й розмітка на ній."""
    new = EPOCH == 'then'
    for q, w in zip(along(ROAD, 0, ROAD.length - 1, 12), along(ROAD, 12, ROAD.length - 1, 12)):
        if max(abs(q.o[0] - GX), abs(q.o[1] - GY)) > GS * .455: k.face([q(0, -3.5, .02), w(0, -3.5, .02), w(0, 3.5, .02), q(0, 3.5, .02)], 'paint', (.1, .1, .105) if new else (.24, .24, .232))
    s0 = ROAD.project(Point(0, -120)); white = (.85, .85, .82) if new else (.62, .62, .59)
    for q in along(ROAD, s0, s0 + 260, 7.5):
        y = q.o[1]
        if new or y > 34 or y < -20: k.poly([q(a, d, .013) for a, d in ((0, -.06), (2.6, -.06), (2.6, .06), (0, .06))], 'paint', tint=white)
    if new: return
    for d in (-3.3, 3.3): [k.poly([q(a, e, .013) for a, e in ((0, d - .06), (6, d - .06), (6, d + .06), (0, d + .06))], 'paint', tint=np.array(white) * R.uniform(.7, 1)) for q in along(ROAD, s0 + 60, s0 + 200, 6)]
    k.poly([(-3.2, -20, .013), (-.1, -20, .013), (-.1, 0, .013), (-.22, 0, .013), (-.22, -19.9, .013), (-3.2, -19.9, .013)][::1], 'paint', tint=np.array(white) * .85); k.poly([(.1, -3.6, .013), (3.2, -3.6, .013), (3.2, -3.2, .013), (.1, -3.2, .013)], 'paint', tint=white)


# ── Село ──────────────────────────────────────────────────
def hata(k, x, y, yaw, w, d, kind):
    """Хата: побілені стіни, синя підводка, віконниці, шиферний дах."""
    c, s = math.cos(yaw), math.sin(yaw); base = Frame((x, y), (c, s)); o = base(-w / 2, -d / 2, 0); f = Frame(o[:2], (c, s)); H = 2.55; blue = [BLUE, (.06, .3, .22), BLUE][kind]; roof = [SLATE, (.34, .07, .045), SLATE][kind]
    pane = glazed(blue, (.34, .24, .14), 2, .3, (.9, .87, .8))
    with k.thing(x, y):
        F = dict(s=(f, w), e=(f.turn(w, 0, True), d), n=(Frame(f(w, d, 0)[:2], (-c, -s)), w), w=(Frame(f(0, d, 0)[:2], (s, -c)), d)); win = lambda a: (a, a + .95, .95, 2.0)
        holes = dict(s=[win(1.0), win(3.0), win(w - 2.2)], e=[win(1.1), win(d - 2.05)], w=[win(1.1), win(d - 2.05)], n=[win(1.4), win(w - 2.4)])
        for q, (g, L) in F.items():
            k.wall(g, 0, L, .42, H, 'concrete', holes[q], .16, tint=LIME, pane=pane); k.box(g, -.06, L + .06, -.06, 0, 0, .42, 'concrete', np.array(blue) * 2, skip='kb')
            for a0, a1, z0, z1 in holes[q]:
                for b0, b1 in ((a0 - .5, a0 - .04), (a1 + .04, a1 + .5)): k.box(g, b0, b1, -.05, 0, z0, z1, 'clean', blue, skip='k'); k.box(g, b0 + .07, b1 - .07, -.06, -.05, z0 + .1, z1 - .1, 'clean', np.array(blue) * 1.7 + .03, skip='k')
                k.box(g, a0 - .1, a1 + .1, -.08, 0, z1, z1 + .13, 'clean', WHITE, skip='k'); k.box(g, a0 - .08, a1 + .08, -.12, 0, z0 - .07, z0, 'clean', WHITE, skip='k')
        a = w - 4.1; k.box(f, a, a + 1.0, -.03, 0, .1, 2.05, 'clean', blue, skip='k'); k.box(f, a - .35, a + 1.35, -1.0, 0, 0, .16, 'concrete', (1.2, 1.2, 1.15)); k.box(f, a - .4, a + 1.4, -1.1, 0, 2.2, 2.27, 'clean', roof); [k.box(f, b - .05, b + .05, -1.05, -.95, 0, 2.2, 'clean', WHITE) for b in (a - .3, a + 1.3)]
        gable(k, f, 0, w, 0, d, H, 2.35, .5, 'clean', roof, 'wood', (1.05, .8, .55), seam=.5); ch = f(w * .62, d * .42, 0); g = Frame(ch[:2], (c, s)); k.box(g, -.28, .28, -.28, .28, H + 1.2, H + 3.1, 'concrete', LIME, skip='b'); k.box(g, -.34, .34, -.34, .34, H + 3.0, H + 3.1, 'concrete', (.9, .5, .36))
        k.box(f, .6, 2.6, -.75, -.4, .4, .46, 'wood', (.95, .75, .52)); [k.box(f, b, b + .1, -.7, -.45, 0, .4, 'wood', (.8, .62, .44)) for b in (.8, 2.3)]


def pickets(k, p, q, tint, gate=()):
    """Штахетник: дошка за дошкою, з воротами."""
    f = Frame(p, (q[0] - p[0], q[1] - p[1])); L = math.dist(p, q)
    for a in np.arange(0, L, 2.4):
        e = min(L, a + 2.4); skip = any(g0 < a + 1.2 < g1 for g0, g1 in gate)
        with k.thing(*f((a + e) / 2, 0, 0)[:2]):
            k.box(f, a - .05, a + .05, 0, .1, 0, 1.2, 'wood', (.6, .47, .34), skip='b')
            if skip: continue
            for z in (.32, .86): k.box(f, a, e, .0, .04, z, z + .07, 'clean', np.array(tint) * .8, skip='kb')
            for b in np.arange(a + .08, e - .04, .17):
                t = np.array(tint) * R.uniform(.8, 1.15); h = 1.08 + R.uniform(-.02, .02); v = [f(b, -.015, .1), f(b + .1, -.015, .1), f(b + .1, -.015, h - .06), f(b + .05, -.015, h), f(b, -.015, h - .06)]; k.face(v, 'clean', t); k.face([p_ + f.d * .03 for p_ in v][::-1], 'clean', t * .7)


def bus(k):
    """ЛАЗ-695, львівський: заокруглений дах, вентиляційний «плавник» ззаду, червоний низ."""
    x, y = -5.5, -19; f = Frame((x, y), (0, -1)); L, W = 9.2, 1.25; red = (.62, .05, .03); prof = [(.36, 0), (1.55, 0), (1.62, .012), (2.36, .07), (2.72, .24), (2.92, .55), (2.98, W)]
    with k.thing(x, y):
        ends = lambda z: .0 if z < 1.6 else (z - 1.6) * .16
        for sg in (-1, 1):
            for (z0, i0), (z1, i1) in zip(prof, prof[1:]):
                c = red if z1 < 1.6 else CREAM; q = [f(-L / 2 + ends(z0), sg * (W - i0), z0), f(L / 2 - ends(z0) * .7, sg * (W - i0), z0), f(L / 2 - ends(z1) * .7, sg * (W - i1), z1), f(-L / 2 + ends(z1), sg * (W - i1), z1)]; k.face(q if sg < 0 else q[::-1], 'clean', c)
            out = lambda a0, a1, z0, z1, c, g=0.0, e=.012: k.face([f(a0, sg * (W + e - .02), z0), f(a1, sg * (W + e - .02), z0), f(a1, sg * (W + e - .09 * (z1 > 2)), z1), f(a0, sg * (W + e - .09 * (z1 > 2)), z1)][::-sg], 'paint', c, g)
            for i in range(6): a = -L / 2 + 1.35 + i * 1.12; out(a, a + 1.0, 1.7, 2.34, (.12, .13, .13), .1, .02)
            out(-L / 2, L / 2, 1.5, 1.58, WHITE, 0, .02)
            if sg < 0: [(out(a, a + .8, .42, 2.36, (.5, .5, .48), 0, .03), out(a + .08, a + .72, 1.2, 2.26, (.12, .13, .13), .1, .04)) for a in (L / 2 - 1.3, -L / 2 + .45)]
            for a in (-L / 2 + 1.9, L / 2 - 2.5): k.tube([f(a, sg * (W - .26), .46), f(a, sg * (W + .02), .46)], .46, 'paint', 14, (.03, .03, .032)); k.tube([f(a, sg * W, .46), f(a, sg * (W + .04), .46)], .25, 'clean', 10, (.6, .6, .58))
        for e, sg in ((L / 2, 1), (-L / 2, -1)):  # лоб і корма
            s = .7 if sg > 0 else 1
            for (z0, i0), (z1, i1) in zip(prof, prof[1:]):
                c = red if z1 < 1.6 else CREAM; q = [f(e - sg * ends(z0) * s, -(W - i0), z0), f(e - sg * ends(z0) * s, W - i0, z0), f(e - sg * ends(z1) * s, W - i1, z1), f(e - sg * ends(z1) * s, -(W - i1), z1)]; k.face(q if sg > 0 else q[::-1], 'clean', c)
            for d0, d1 in ((-1.08, -.05), (.05, 1.08)): q = [f(e + sg * .015 - sg * ends(1.66) * s, d0, 1.66), f(e + sg * .015 - sg * ends(1.66) * s, d1, 1.66), f(e + sg * .015 - sg * ends(2.44) * s, d1 * .95, 2.44), f(e + sg * .015 - sg * ends(2.44) * s, d0 * .95, 2.44)]; k.face(q if sg > 0 else q[::-1], 'paint', (.13, .15, .16), .1)
            for d in (-.92, .92): a = np.arange(12) / 12 * math.tau; k.face([f(e + sg * .02, d + math.cos(t) * .13, .95 + math.sin(t) * .13) for t in a][::sg], 'paint', (1.3, 1.2, .95) if sg > 0 else (.8, .05, .03), .35)
            if sg > 0: [k.box(f, e, e + .02, -.5, .5, z, z + .035, 'clean', (.75, .75, .72)) for z in (.82, .92, 1.02, 1.12)]
            k.box(f, *sorted((e, e + sg * .12)), -1.2, 1.2, .4, .6, 'clean', (.7, .7, .68))
        k.box(f, -L / 2 + .2, -L / 2 + 1.5, -.7, .7, 2.9, 3.14, 'clean', CREAM); k.quad(Frame(f(L / 2, 0, 0)[:2], (1, 0)), -.62, .62, 2.5, 2.72, -.02 + .7 * .9 * .16 * 0, 'paint', WHITE)
        k.box(f, -L / 2 + .1, L / 2 - .1, -W + .1, W - .1, .3, .42, 'paint', BLACK)


def stop(k):
    """Стара зупинка: бетонні стіни під мозаїку й важка плита даху."""
    x, y = PLACES['stop']; f = Frame((x, y), (0, 1)); c = (1.5, 1.47, 1.38)
    with k.thing(x, y):
        k.box(f, -3.3, 3.3, 0, .22, 0, 2.6, 'concrete', c, skip='b'); [k.box(f, a, a + .2, -2.4, 0, 0, 2.6, 'concrete', c, skip='b') for a in (-3.3, 3.1)]; q = [f(a, d, z) for a, d, z in ((-3.9, -3.0, 3.0), (3.9, -3.0, 3.0), (3.9, .5, 2.55), (-3.9, .5, 2.55))]
        k.face([p + [0, 0, .24] for p in q], 'concrete', (1.2, 1.2, 1.15)); k.face(q[::-1], 'concrete', c)
        for i in range(4): a, b = q[i], q[(i + 1) % 4]; k.face([a, b, b + [0, 0, .24], a + [0, 0, .24]], 'clean', BLUE)
        k.box(f, -2.6, 2.6, -.62, -.12, .42, .48, 'wood', (1.0, .78, .55)); [k.box(f, a, a + .2, -.58, -.16, 0, .42, 'concrete', c) for a in (-2.3, 0, 2.1)]


def village(k):
    for q in HATAS: hata(k, *q)
    pickets(k, (-11.4, 4), (-11.4, 38), BLUE, ((14.4, 16.8),)); pickets(k, (-11.9, 43.4), (-11.9, 62), (.1, .3, .2), ((7, 9.8),)); pickets(k, (22.4, -24), (52, -24), BLUE); bus(k); stop(k)
    # Колодязь із дашком.
    x, y = 18.6, 1.6; f = Frame((x, y), (1, 0)); w = (.85, .66, .46)
    with k.thing(x, y):
        for i in range(5): z = i * .18; [k.box(f, -.72, .72, d - .09, d + .09, z, z + .17, 'wood', np.array(w) * R.uniform(.85, 1.1)) for d in (-.58, .58)]; [k.box(f, a - .09, a + .09, -.72, .72, z + .02, z + .18, 'wood', np.array(w) * R.uniform(.85, 1.1)) for a in (-.58, .58)]
        k.poly([f(a, d, .6) for a, d in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))], 'paint', tint=(.02, .03, .035)); [k.box(f, a - .06, a + .06, -.06, .06, .8, 2.3, 'wood', w) for a in (-.72, .72)]; k.tube([f(-.8, 0, 1.5), f(.9, 0, 1.5)], .09, 'wood', 8, w); k.tube([f(.9, 0, 1.5), f(.9, .3, 1.5), f(1.1, .3, 1.5)], .018, 'clean', 5, DARK)
        gable(k, f, -.95, .95, -.8, .8, 2.2, .62, .1, 'clean', (.34, .07, .045), 'wood', w, thick=.05, seam=.3); k.tube([f(.2, 0, 1.45), f(.2, 0, 1.05)], .008, 'paint', 4, DARK, False); k.tube([f(.2, 0, .78), f(.2, 0, 1.05)], [.1, .14], 'clean', 10, (.55, .57, .6))
    for x, y, r in HAYS:
        with k.thing(x, y):
            g = [(r, 0), (r * 1.08, r * .5), (r * .95, r * 1.05), (r * .55, r * 1.6), (.03, r * 1.95)]
            for (r0, z0), (r1, z1) in zip(g, g[1:]):
                for i in range(12): p = lambda rr, j, z: (x + math.cos(j / 12 * math.tau) * rr, y + math.sin(j / 12 * math.tau) * rr, z); k.face([p(r0, i, z0), p(r0, i + 1, z0), p(r1, i + 1, z1), p(r1, i, z1)], 'straw', np.array((1.25, 1.15, .95)) * R.uniform(.88, 1.1))
            k.tube([(x, y, r * 1.8), (x + .05, y, r * 2.3)], .035, 'wood', 5, w)
    # Поміст для бідонів: там, де тепер стіл огляду.
    x, y, z = PLACES['kit']; f = Frame((x, y), toward(PLACES['kit'], 'canopy')); w = np.array((1.0, .78, .55))
    with k.thing(x, y):
        for i in range(6): k.box(f, -1.5 + i * .5, -1.02 + i * .5, -.5, .5, z - .06, z, 'wood', w * R.uniform(.85, 1.1))
        [k.box(f, a - .07, a + .07, d - .07, d + .07, 0, z - .06, 'wood', w * .8) for a in (-1.4, 1.35) for d in (-.42, .42)]; [k.box(f, -1.5, 1.48, d - .04, d + .04, z - .18, z - .06, 'wood', w * .75) for d in (-.42, .42)]
        for a, d in ((-1.15, .1), (-.78, -.18), (1.08, .12)):
            c = f(a, d, 0); prof = [(0, .16), (.34, .17), (.46, .11), (.5, .105), (.5, .125), (.56, .125), (.58, 0)]; k.tube([(c[0], c[1], z + q[0] + i * 1e-4) for i, q in enumerate(prof)], [max(q[1], .001) for q in prof], 'clean', 12, (.62, .64, .66)); k.tube([(c[0] - .13, c[1], z + .4), (c[0] - .2, c[1], z + .46), (c[0] - .13, c[1], z + .52)], .012, 'clean', 5, (.5, .52, .54), False)
    # Дошка оголошень і покажчик села.
    x, y = PLACES['stand']; f = Frame((x, y), toward(PLACES['stand'], 'stand'))
    with k.thing(x, y): [k.box(f, a - .05, a + .05, .02, .12, 0, 2.3, 'wood', w) for a in (-1.0, 1.0)]; k.box(f, -1.0, 1.0, .004, .04, .86, 2.2, 'clean', BLUE); gable(k, Frame(f(-1.05, -.2, 0)[:2], f.a), 0, 2.1, 0, .5, 2.28, .22, .06, 'clean', (.34, .07, .045), 'wood', w, thick=.03)
    x, y = PLACES['sign']; f = Frame((x, y), toward(PLACES['sign'], 'barrier'))
    with k.thing(x, y): [k.tube([f(a, .04, 0), f(a, .04, 2.2)], .035, 'clean', 6, WHITE) for a in (-.75, .75)]; k.box(f, -1.0, 1.0, .004, .03, 1.55, 2.2, 'clean', (.7, .7, .68))
    # Лелече гніздо на стовпі.
    x, y = PLACES['sheet']; r = np.random.default_rng(4)
    with k.thing(x, y):
        for i in range(90): a = r.uniform(0, 6.28); q = .62 + r.uniform(-.1, .1); z = 8.42 + r.uniform(0, .42); p = np.array([x + math.cos(a) * q, y + math.sin(a) * q, z]); d = np.array([-math.sin(a), math.cos(a), r.normal(0, .2)]) * r.uniform(.25, .5); k.tube([p - d, p + d], .014, 'wood', 3, np.array((.6, .45, .32)) * r.uniform(.7, 1.3), False)
        k.ring(Frame((x, y), (1, 0)), (0, 0), 0, .6, 8.4, 8.74, 'wood', 10, (.5, .38, .27)); white, wing = (.95, .95, .93), (.03, .03, .035); o = np.array([x, y, 8.74]); fw = np.array([.82, -.57, 0])
        for s in (-.07, .07): k.tube([o + [s * .57, s * .82, 0], o + [s * .57, s * .82, .42]], .013, 'paint', 4, (.7, .08, .03), False)
        k.tube([o - fw * .3 + [0, 0, .46], o - fw * .1 + [0, 0, .52], o + fw * .14 + [0, 0, .58], o + fw * .24 + [0, 0, .74], o + fw * .22 + [0, 0, .98]], [.05, .16, .14, .055, .05], 'paint', 8, white); k.tube([o - fw * .42 + [0, 0, .44], o - fw * .12 + [0, 0, .55]], [.02, .15], 'paint', 7, wing); h = o + fw * .24 + [0, 0, 1.02]; k.tube([h - fw * .06, h + fw * .06], [.06, .05], 'paint', 7, white); k.tube([h + fw * .05, h + fw * .36 - [0, 0, .06]], [.025, .004], 'paint', 5, (.75, .09, .03))


def objects():
    global K
    K = k = Things(9); new = EPOCH == 'then'; lines(k, new); carriageway(k)
    if new: village(k)
    else: infocentre(k); control(k); booth(k); canopy(k); fences(k); roadside(k); shelter(k); sheds(k); antennas(k); portal(k, -8.6, 47.6, math.pi / 2); portal(k, -8.6, 50.2, math.pi / 2)
    out = gather(k); np.savez(OUT / f'dyt-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', {m: len(d['idx']) for m, d in out.items()}, sum(len(d['idx']) for d in out.values()))


# ── Знахідка й сліди ──────────────────────────────────────
def props():
    """Набір слідчої: розкрита валізка, пудра з відбитком, пензлик, лупа — і сліди лап у пудрі."""
    k = Kit(5); x, y, z = PLACES['kit']; f = Frame((x, y), toward(PLACES['kit'], 'canopy')); wine, brass, plush = (.3, .035, .05), (.95, .55, .16), (.62, .3, .27)
    base = lambda a, d, h: f(a, d, z + h); W, D, H, T = .46, .2, .13, .018
    for a0, a1, d0, d1 in ((-W, W, -D - T, -D), (-W, W, D, D + T), (-W - T, -W, -D - T, D + T), (W, W + T, -D - T, D + T)): k.box(f, a0, a1, d0, d1, z, z + H, 'paint', wine, glow=.1)
    k.box(f, -W, W, -D, D, z, z + .05, 'paint', plush, glow=.12)
    # Кришка відкинута назад.
    up = np.array([0, 0, 1.0]); n = f.d * .34 + up * .94; n /= np.linalg.norm(n); back = np.cross(f.a, n); lid = lambda a, h, t: f(a, D + T, z + H) + n * h + back * -t
    for a0, a1, h0, h1 in ((-W - T, W + T, 0, .02), (-W - T, W + T, .44, .46), (-W - T, -W, 0, .46), (W, W + T, 0, .46)): q = [lid(a0, h0, -.06), lid(a1, h0, -.06), lid(a1, h1, -.06), lid(a0, h1, -.06)]; k.face(q, 'paint', wine, .1); [k.face([lid(*p, 0), lid(*r, 0), lid(*r, -.06), lid(*p, -.06)], 'paint', np.array(wine) * .8, .1) for p, r in (((a0, h0), (a1, h0)), ((a1, h1), (a0, h1)), ((a0, h1), (a0, h0)), ((a1, h0), (a1, h1)))]
    k.face([lid(W + T, 0, .004), lid(-W - T, 0, .004), lid(-W - T, .46, .004), lid(W + T, .46, .004)], 'paint', np.array(wine) * .7, .08)
    for a in (-.3, .3): k.box(f, a - .04, a + .04, -D - T - .012, -D - T, z + .07, z + .12, 'paint', brass, glow=.2)
    # Пудрениця: диск у латунній оправі, нахилений до того, хто дивиться.
    c = f(.02, -.02, z + .19); face = f.d * -.62 + up * .78; face /= np.linalg.norm(face); r1 = f.a; r2 = np.cross(face, r1); disc = lambda r, t, h: c + (r1 * math.cos(t) + r2 * math.sin(t)) * r + face * h; N = 28; A = np.arange(N) / N * math.tau
    for t, u in zip(A, np.roll(A, -1) + (np.arange(N) == N - 1) * math.tau):
        for (ra, ha), (rb, hb) in zip(((.165, -.05), (.172, -.01), (.17, .012), (.15, .016)), ((.172, -.01), (.17, .012), (.15, .016), (.146, .004))): k.face([disc(ra, t, ha), disc(ra, u, ha), disc(rb, u, hb), disc(rb, t, hb)], 'paint', brass, .22)
    pan = [disc(.147, t, .006) for t in A]; k.faces.append(('powder', np.array(pan), face, np.array([(.5 + math.cos(t) * .5, .5 + math.sin(t) * .5) for t in A]), np.array((1.0, 1.0, 1.0)), .32))
    # Напис на підкладці кришки.
    q = [lid(-W, .02, -.012), lid(W, .02, -.012), lid(W, .44, -.012), lid(-W, .44, -.012)]; m = np.cross(q[1] - q[0], q[2] - q[0]); k.faces.append(('label', np.array(q), m / np.linalg.norm(m), np.array([(0, 0), (1, 0), (1, 1), (0, 1)], float), np.array((1.0, 1.0, 1.0)), .1))
    # Пензлик: ручка, обойма, пухнаста голівка.
    p0, p1 = f(.4, .1, z + .07), f(.25, -.12, z + .3); d = (p1 - p0) / np.linalg.norm(p1 - p0); L = np.linalg.norm(p1 - p0); k.tube([p0, p0 + d * L * .5], [.016, .02], 'paint', 8, wine, glow=.1); k.tube([p0 + d * L * .5, p0 + d * L * .62], .024, 'paint', 10, brass, glow=.2); k.tube([p0 + d * L * .62, p0 + d * L * .8, p0 + d * L * 1.02, p0 + d * L * 1.12], [.024, .062, .058, .012], 'paint', 14, (.95, .55, .45), glow=.3)
    # Лупа, вона ж дзеркальце.
    g0 = f(-.4, .02, z + .07); g1 = f(-.27, .06, z + .27); d = (g1 - g0) / np.linalg.norm(g1 - g0); k.tube([g0, g1], .015, 'paint', 8, wine, glow=.1); c2 = g1 + d * .085; e1 = np.cross(d, face); e1 /= np.linalg.norm(e1); fn = np.cross(e1, d); fn = fn if fn @ face > 0 else -fn
    rim = [c2 + (d * math.cos(t) + e1 * math.sin(t)) * .085 for t in np.linspace(0, math.tau, 21)]; k.tube(rim, .011, 'paint', 6, brass, glow=.22, caps=False); k.face([c2 + (d * math.cos(t) + e1 * math.sin(t)) * .08 for t in np.arange(18) / 18 * math.tau], 'paint', (.75, .85, .95), .25, normal=fn)
    # Сліди: чотири пальці й подушечка, рожева пудра на асфальті.
    r = np.random.default_rng(6); way = LineString([(-8.4, 39.4), (-3.2, 31), (2.2, 22), (5.0, 17.6), (6.9, 13.6)]); pink = (.95, .3, .24)
    for i, s in enumerate(np.arange(0, way.length, .46)):
        p, q = way.interpolate(s), way.interpolate(min(way.length, s + .3)); h = Frame((p.x, p.y), (q.x - p.x, q.y - p.y) if s < way.length - .3 else (1.9, -4)); side = (-.12, .12)[i % 2] + r.normal(0, .015); fade = r.uniform(.12, .26)
        for a, d, ra, rd in ((0, 0, .05, .062), (.075, -.062, .024, .02), (.1, -.022, .027, .02), (.1, .022, .027, .02), (.075, .062, .024, .02)): k.face([h(a + math.cos(t) * ra, side + d + math.sin(t) * rd, .022) for t in np.arange(9) / 9 * math.tau], 'paint', pink, fade, normal=(0, 0, 1))
    out = {}
    for name in ('paint', 'powder', 'label'):
        P, N_, U, T_, I = [], [], [], [], []
        for m, p, n_, uv, c, glow in k.faces:
            if m == name: b = len(P); P += list(p); N_ += [n_] * len(p); U += list(uv); T_ += [(*c, glow)] * len(p); I += [(b, b + j, b + j + 1) for j in range(1, len(p) - 1)]
        out.update({f'props/{name}/{q}': np.array(v, float) for q, v in dict(pos=P, nor=N_, uv=U, tint=T_).items()}); out[f'props/{name}/idx'] = np.array(I)
    np.savez(OUT / 'dyt-props.npz', **out); print('набір', {q: len(v) for q, v in out.items() if q.endswith('idx')})


# ── Ґрунт, світло, пакунок ────────────────────────────────
def build():
    a = np.array(autumn() if EPOCH == 'now' else summer()); np.save(OUT / f'dyt-plants-{EPOCH}.npy', a); r = np.random.default_rng(3)
    if EPOCH == 'now': hard = unary_union([ROAD.buffer(3.6, cap_style=2), SIDE.buffer(2.6, cap_style=2), PATHS.buffer(.8), APRON])
    else: hard = unary_union([ROAD.buffer(3.3, cap_style=2), LineString(PLAN['side'][4]).buffer(2.4), box(-7.6, -36, -2, -12)])
    f = PLACE.raster(hard); n = nd.gaussian_filter(r.normal(size=f.shape), 3); n /= n.std(); m = nd.gaussian_filter(f, .8) + .1 * n * nd.gaussian_filter(f, 2.4) * (EPOCH == 'now'); Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8')).convert('RGB').save(OUT / f'dyt-mask-{EPOCH}.webp', quality=84, method=6)
    print('рослин', len(a), dict(zip(KINDS, np.bincount(a[:, 0].astype(int), minlength=len(KINDS)).tolist()))); objects()
    if EPOCH == 'now': props()


def pack(game): d = np.load(OUT / 'dyt-props.npz'); PLACE.pack(game, {k: d[k] for k in d.files}, {})


cmd = sys.argv[2]
if cmd == 'build': build()
elif cmd == 'bake':
    PLACE.bake(sys.argv[3], int(sys.argv[4]), EPOCH)
    if sys.argv[3] == 'near': PLACE.mend(EPOCH)
else: pack(sys.argv[3])
