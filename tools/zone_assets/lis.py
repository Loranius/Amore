"""Рудий ліс: смуга між дорогою Чорнобиль — Прип'ять і колією, за планом OpenStreetMap.

    python tools/zone_assets/lis.py <тека> build now|then            ґрунт, рослини, стовбури, таблиці, колія
    python tools/zone_assets/lis.py <тека> bake ground|near <зразків> now|then
    python tools/zone_assets/lis.py <тека> pack <тека гри>

`now` — осіння галявина з табличками; `then` — сосновий бір на тому самому місці.
Нуль — 30.0770° сх. д., 51.3848° пн. ш.; x на схід, y на північ, z угору, метри.
Предметам світло печемо у вершини: у лісі їх сотні, і кожен дрібний.
"""
import json
import math
import sys
from contextlib import contextmanager
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).parent))
from kit import SIZES, Frame, Kit  # noqa: E402
from light import begin, cards, foliage, grey, mesh, sheet, shine  # noqa: E402
from packing import Packer  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'
PLACES = json.loads((HERE / '../../src/features/zone/locations/lis/places.json').read_text()); PLAN = json.loads((HERE / 'lis_plan.json').read_text())
SUN = np.array(PLACES['sun'], float); SUN /= np.linalg.norm(SUN); GX, GY, GS = (PLACES['ground'][k] for k in ('x', 'y', 'size'))
CELL = json.loads((OUT / 'leaves-lis.json').read_text()); KINDS = list(CELL); LOW = ('straw', 'straw2', 'sedge', 'fern', 'berry', 'heather', 'chanterelle', 'dock')
SIZES.update(gravel=2, wood=2, bark=1.2, birch=1)
AREA = box(-330, -330, 330, 330); ROAD = LineString(PLAN['road']).intersection(AREA); RAIL = LineString(PLAN['rail']).intersection(AREA)
if ROAD.geom_type != 'LineString': ROAD = max(ROAD.geoms, key=lambda g: g.length)
if RAIL.geom_type != 'LineString': RAIL = max(RAIL.geoms, key=lambda g: g.length)
if RAIL.coords[0][1] > RAIL.coords[-1][1]: RAIL = RAIL.reverse()
POINTS = PLACES['points']; WAYS = unary_union([LineString([POINTS[a], (x, y)]) for a, x, y in PLACES['views']] + [Point(p) for p in POINTS.values()])
FOREST = unary_union([Polygon(q).buffer(0) for q in PLAN['forest']]); POWER = unary_union([LineString(q) for q in PLAN['lines'] if len(q) > 1])
R = np.random.default_rng(41 if EPOCH == 'now' else 42)
HAND = .15  # радіус стовбура під відбитками
YELLOW, ORANGE, BLACK, RED = (.86, .5, .03), (.8, .27, .02), (.03, .028, .026), (.62, .05, .03)


def raster(shape, n=1024):
    im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    for g in getattr(shape, 'geoms', [shape]): d.polygon([((x - GX + GS / 2) / GS * n, (GY + GS / 2 - y) / GS * n) for x, y in g.exterior.coords], fill=255)
    return np.asarray(im, float) / 255


# ── Рослини ───────────────────────────────────────────────
class Bed:
    """Хто де росте; дерева тримають відстань одне від одного."""

    def __init__(self): self.out, self.spots, self.n = [], np.zeros((9000, 3)), 0

    def put(self, kind, x, y, h, z=0.0, tint=(1, 1, 1), yaw=None):
        self.out.append((KINDS.index(kind), x, y, z, h, R.uniform(0, math.pi) if yaw is None else yaw, *(np.array(tint) * R.uniform(.9, 1.08, 3) * R.uniform(.84, 1.1))))

    def free(self, x, y, gap):
        q = self.spots[:self.n]; ok = bool(np.all((q[:, 0] - x) ** 2 + (q[:, 1] - y) ** 2 > (q[:, 2] + gap) ** 2))
        if ok: self.spots[self.n] = x, y, gap; self.n += 1
        return ok


def scatter(count, bounds, test):
    """Точки навмання в прямокутнику, які пройшли перевірку."""
    x0, y0, x1, y1 = bounds; found = 0
    for _ in range(count * 30):
        if found >= count: return
        x, y = R.uniform(x0, x1), R.uniform(y0, y1)
        if test(x, y): found += 1; yield x, y


def lay(bed, count, reach, kinds, share, size, hollow=1.0, blocked=None):
    """Низьке: густо біля стежок, далі рідше."""
    x0, y0, x1, y1 = WAYS.bounds
    def test(x, y):
        d = Point(x, y).distance(WAYS); return d < reach and R.random() < 1.08 - (d / reach) ** 1.3 and not any(math.dist((x, y), p) < hollow for p in POINTS.values()) and not contains_xy(blocked, x, y)
    for x, y in scatter(count, (x0 - reach, y0 - reach, x1 + reach, y1 + reach), test): bed.put(kinds[R.choice(len(kinds), p=share)], x, y, R.uniform(*size))


def autumn():
    """Осінь: торішня трава, голі й золоті берези, темні молоді сосни, за дорогою — посадки."""
    bed = Bed(); road = ROAD.buffer(3.4); bank = RAIL.buffer(3.3); clear = unary_union([WAYS.buffer(1.9), ROAD.buffer(6.2), RAIL.buffer(5.2), LineString([POINTS['glade'], PLAN['arch']]).buffer(7)])
    signs = unary_union([Point(PLACES[k][:2]).buffer(2.4) for k in ('board', 'warning', 'post', 'cream')]); wires = POWER.buffer(9)
    for x, y, _ in PLACES['hands']: bed.free(x, y, .8); bed.put('birchgold' if R.random() < .55 else 'birchbare', x, y, R.uniform(10, 13))
    for kind, x, y, h in (('youngpine', -20.6, -16.2, 5.6), ('youngpine', -24.4, -13.8, 6.6), ('birchbare', -29, -30, 11), ('birchbare', -32, -26.5, 12), ('birchgold', -34, -33, 10.5), ('birchbare', -27.6, -34.5, 9.5), ('brush', -27, -26, 2.2)):
        if bed.free(x, y, 1.1): bed.put(kind, x, y, h)
    hard = unary_union([clear, signs, wires, road, bank]); strip = Polygon([(-44, -110), (-3, -110), (3, 150), (-38, 150)]); grove = Polygon([(-41, 40), (-8, 42), (-4, 104), (-39, 104)]); west = Polygon([(p[0] - 9, p[1]) for p in RAIL.coords] + [(-330, 330), (-330, -330)]).buffer(0)
    def ok(x, y, gap): return not contains_xy(hard, x, y) and bed.free(x, y, gap)
    tall = dict(birchbare=12, birchgold=11.5, poplargold=17, youngpine=6)
    def wood(count, bounds, mix, gap, test):
        for x, y in scatter(count, bounds, lambda x, y: test(x, y) and ok(x, y, gap)): k = list(mix)[R.choice(len(mix), p=list(mix.values()))]; bed.put(k, x, y, tall[k] * R.uniform(.68, 1.12))
    wood(95, grove.bounds, dict(birchbare=.4, birchgold=.42, youngpine=.18), 1.5, lambda x, y: contains_xy(grove, x, y))
    wood(26, strip.bounds, dict(birchbare=.4, birchgold=.2, youngpine=.4), 2.2, lambda x, y: contains_xy(strip, x, y) and not contains_xy(grove, x, y) and Point(x, y).distance(WAYS) > 6)
    # За колією — рідкі берези, як на знімку; далі ліс стає стіною.
    wood(90, (-85, -140, -48, 210), dict(birchbare=.52, birchgold=.3, youngpine=.12, poplargold=.06), 2.0, lambda x, y: contains_xy(west, x, y))
    wood(330, (-190, -190, -70, 260), dict(birchbare=.34, birchgold=.34, youngpine=.12, poplargold=.2), 2.2, lambda x, y: contains_xy(west, x, y))
    wood(300, (12, -190, 210, 330), dict(youngpine=.62, birchbare=.17, birchgold=.15, poplargold=.06), 1.7, lambda x, y: contains_xy(FOREST, x, y))
    wood(120, (12, -190, 210, 260), dict(youngpine=.3, birchbare=.4, birchgold=.2, poplargold=.1), 2.6, lambda x, y: True)
    for i in range(210):
        t = R.uniform(0, math.tau); D = R.uniform(190, 300); x, y = GX + math.cos(t) * D, GY + math.sin(t) * D
        if not contains_xy(hard, x, y): k = ['poplargold', 'birchbare', 'birchgold', 'youngpine'][R.choice(4, p=[.36, .24, .26, .14])]; bed.put(k, x, y, tall[k] * R.uniform(.9, 1.35))
    for x, y in scatter(230, (-95, -100, 45, 150), lambda x, y: not contains_xy(unary_union([WAYS.buffer(1.7), road, bank, signs]), x, y) and bed.free(x, y, .5)): bed.put(['brush', 'rowan'][int(R.random() < .3)], x, y, R.uniform(.9, 2.6))
    nope = unary_union([road.buffer(-.2), RAIL.buffer(2.7)])
    lay(bed, 4300, 34, ('straw', 'straw2', 'sedge'), (.47, .45, .08), (.34, .78), .7, nope); lay(bed, 330, 30, ('dock',), (1,), (.7, 1.5), 1.5, nope)
    for x, y in scatter(520, (-100, -120, 60, 170), lambda x, y: 30 < Point(x, y).distance(WAYS) < 62 and not contains_xy(nope, x, y)): bed.put('straw', x, y, R.uniform(.7, 1.1))
    for k in range(5): a = k * 1.3; bed.put('chanterelle', PLACES['cream'][0] + math.cos(a) * R.uniform(.55, 1.0), PLACES['cream'][1] + math.sin(a) * R.uniform(.55, 1.0), R.uniform(.2, .32))
    return bed.out, []


def pinewood():
    """Бір: стовбури на відстані кількох кроків, унизу чорниця, папороть, верес."""
    bed = Bed(); trunks = []; hard = unary_union([WAYS.buffer(1.8), ROAD.buffer(5.6), RAIL.buffer(6), Point(PLACES['cream'][:2]).buffer(2), Point(PLACES['board']).buffer(2.4), Point(PLACES['post']).buffer(2), Point(-23.4, 7.4).buffer(3.4), POWER.buffer(5)])
    def tree(x, y, gap):
        if contains_xy(hard, x, y) or not bed.free(x, y, gap): return False
        h = R.uniform(17, 21.5)
        if Point(x, y).distance(WAYS) < 40: trunks.append((x, y, h, R.uniform(.15, .25))); k = R.uniform(.46, .54); bed.put(['crown', 'crown2'][R.integers(2)], x, y, h * (1.02 - k), h * k, yaw=R.uniform(0, 3.1))
        else: bed.put('tallpine', x, y, h)
        return True
    for x, y, _ in PLACES['hands']: tree(x, y, 1.0); trunks[-1] = (*trunks[-1][:3], HAND * .95)  # ті самі долоні лежать і на березі, і на сосні
    x0, y0, x1, y1 = WAYS.bounds
    for x, y in scatter(330, (x0 - 34, y0 - 40, x1 + 34, y1 + 40), lambda x, y: Point(x, y).distance(WAYS) < 40 and tree(x, y, 1.45)): pass
    for x, y in scatter(640, (-190, -190, 170, 260), lambda x, y: Point(x, y).distance(WAYS) >= 40 and tree(x, y, 1.7)): pass
    for i in range(170):
        t = R.uniform(0, math.tau); D = R.uniform(190, 280); x, y = GX + math.cos(t) * D, GY + math.sin(t) * D
        if not contains_xy(hard, x, y): bed.put('tallpine', x, y, R.uniform(18, 24))
    nope = unary_union([ROAD.buffer(3.7), RAIL.buffer(3.0)])
    for x, y in scatter(46, (-75, -80, 32, 120), lambda x, y: not contains_xy(hard, x, y) and bed.free(x, y, .8)): bed.put('youngpine', x, y, R.uniform(1.2, 3.4), tint=(1.2, 1.25, 1.1))
    lay(bed, 1500, 32, ('berry', 'fern', 'heather', 'sedge'), (.5, .2, .16, .14), (.3, .62), .7, nope); lay(bed, 70, 14, ('chanterelle',), (1,), (.13, .24), .8, nope)
    for line, off in ((ROAD, 4.1), (RAIL, 3.7)):  # узбіччя: зелена трава, верес
        for s in np.arange(0, line.length, .8):
            q = line.interpolate(s)
            if q.distance(WAYS) > 46: continue
            e = line.interpolate(s + .5); d = np.array([e.x - q.x, e.y - q.y]); d /= np.linalg.norm(d) + 1e-9
            for side in (-1, 1): u = off + R.uniform(0, 1.5); bed.put('sedge' if R.random() < .82 else 'heather', q.x - d[1] * side * u, q.y + d[0] * side * u, R.uniform(.3, .55))
    return bed.out, trunks


# ── Предмети ──────────────────────────────────────────────
class Things(Kit):
    """Kit, який пам'ятає, чому належить грань. Річ із коренем межа двох часів не ріже: вона з'являється цілою."""

    def __init__(self, seed): super().__init__(seed); self.stands, self.root = [], None

    def face(self, *a, **kw):
        n = len(self.faces); super().face(*a, **kw)
        if len(self.faces) > n: self.stands.append((*self.root, 1) if self.root is not None else (0, 0, 0))

    @contextmanager
    def thing(self, x, y): self.root = (x, y); yield; self.root = None


class Trunks:
    """Стовбури гладкі: спільні вершини, нормалі назовні, кора обгортає коло ціле число разів."""

    def __init__(self): self.pos, self.nor, self.uv, self.idx, self.tint, self.stand = [], [], [], [], [], []

    def add(self, x, y, height, radius, lean=0.0, sides=9, step=1.1, wrap=1, tall=1.2, root=1.5, tint=1.0, top=.62, stands=True):
        n = max(3, int(height / step)); b = len(self.pos); a = R.uniform(0, 6.28); u0 = R.random()
        for i in range(n + 1):
            k = i / n; z = height * k ** 1.25; r = radius * (1 - (1 - top) * z / height) * (1 + (root - 1) * math.exp(-z * 3.2)); c = np.array([x + math.cos(a) * lean * z * z / height, y + math.sin(a) * lean * z * z / height])
            for j in range(sides + 1):
                self.stand.append((x, y, 1) if stands else (0, 0, 0)); t = j / sides * math.tau; w = r * (1 + .05 * math.sin(t * 3 + a)); self.pos.append((c[0] + math.cos(t) * w, c[1] + math.sin(t) * w, z)); self.nor.append((math.cos(t), math.sin(t), .05)); self.uv.append((u0 + j / sides * wrap, z / tall)); self.tint.append((*(np.ones(3) * tint * (.72 + .28 * min(1, z / .5))), 0))
        for i in range(n):
            for j in range(sides): p = b + i * (sides + 1) + j; q = p + sides + 1; self.idx += [(p, p + 1, q + 1), (p, q + 1, q)]

    def arrays(self): return dict(pos=np.array(self.pos), nor=np.array(self.nor), uv=np.array(self.uv), tint=np.array(self.tint), stand=np.array(self.stand, float), idx=np.array(self.idx).reshape(-1, 3))


def along(line, s0, s1, step):
    """Точка й напрямок уздовж ламаної."""
    for s in np.arange(s0, s1, step): p, q = line.interpolate(s), line.interpolate(s + .4); yield Frame((p.x, p.y), (q.x - p.x, q.y - p.y))


def railway(k, new):
    s = RAIL.project(Point(POINTS['rails'])); L = RAIL.length; f = [(q.o, q) for q in along(RAIL, 0, L - 1, 6)]
    gravel = (.92, .88, .84) if not new else (1.12, 1.1, 1.06)
    for (_, a), (_, b) in zip(f, f[1:]):
        for d0, z0, d1, z1 in ((-3.1, -.02, -1.75, .62), (-1.75, .62, 1.75, .62), (1.75, .62, 3.1, -.02)): k.face([a(0, d1, z1), a(0, d0, z0), b(0, d0, z0), b(0, d1, z1)], 'gravel', gravel)
        for side in (-.76, .76):
            iron = (.62, .4, .3) if not new else (.5, .42, .38); shine_ = (.62, .52, .46) if not new else (1.35, 1.38, 1.42)
            for d0, d1, z0, z1, tone in ((-.036, -.036, .74, .9, iron), (.036, .036, .9, .74, iron), (.036, -.036, .9, .9, shine_)): k.face([a(0, side + d1, z1), a(0, side + d0, z0), b(0, side + d0, z0), b(0, side + d1, z1)], 'metal', tone)
    for q in along(RAIL, max(0, s - 62), min(L - 1, s + 66), .62):
        if not new and R.random() < .04: continue
        t = (.62, .56, .5) if not new else (.6, .46, .36); w = R.normal(0, .03 if not new else 0); k.box(q, -.12, .12, -1.3 + w, 1.3 + w, .58, .74, 'wood', np.array(t) * R.uniform(.8, 1.15), skip='b')


def trefoil(k, at, right, up, size, color):
    """Трилисник: коло й три пелюстки на площині таблички."""
    at, right, up = (np.array(v, float) for v in (at, right, up)); n = np.cross(right, up); P = lambda r, a: at + (right * math.cos(a) + up * math.sin(a)) * r * size
    k.face([P(.17, i / 10 * math.tau) for i in range(10)], 'paint', color, normal=n)
    for c in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        a = np.linspace(c + math.pi / 3 - .52, c + math.pi / 3 + .52, 7)
        for u, v in zip(a, a[1:]): k.face([P(.27, u), P(1, u), P(1, v), P(.27, v)], 'paint', color, normal=n)


def rebar(k, a, b, tint, r=.013): k.tube([a, b], r, 'metal', 5, tint)


def triangle(k, foot, toward, height, size, tilt, paint, mark, rim):
    """Трикутна табличка на пруті; `tilt` — наскільки її за ці роки повело."""
    k.root = tuple(foot[:2]); n = np.array([*toward, 0.0]); n /= np.linalg.norm(n); right = np.cross([0, 0, 1.0], n); up = np.array([0, 0, 1.0]) * math.cos(tilt) + right * math.sin(tilt); right = np.cross(up, n); foot = np.array([*foot, 0.0]); top = foot + up * height
    rebar(k, foot, top + up * .05, paint, .014); low = top - up * size * .92
    corner = lambda s, d: [low - right * size * .54 * s + up * size * (.03 + .46 * (1 - s)) + n * d, low + right * size * .54 * s + up * size * (.03 + .46 * (1 - s)) + n * d, low + up * size * (.96 - .42 * (1 - s)) + n * d]
    k.face(corner(1, .02), 'metal', rim); k.face(corner(1, .012)[::-1], 'metal', np.array(paint) * .6); k.face(corner(.84, .024), 'metal', paint)
    trefoil(k, low + up * size * .36 + n * .028, right, up, size * .215, mark); k.root = None


def board(k, at, toward, width, low, high, paint, bar):
    """Стійки з арматури та тильний бік; напис малює гра."""
    n = np.array([*toward, 0.0]); n /= np.linalg.norm(n); f = Frame((at[0], at[1]), (-n[1], n[0]))
    for a in (-width / 2, width / 2): rebar(k, f(a, 0, 0), f(a, 0, high + .04), np.array(paint) * .9, .014)
    if bar: rebar(k, f(-width / 2, 0, bar), f(width / 2, 0, bar), np.array(paint) * .9, .012)
    k.box(f, -width / 2, width / 2, .004, .012, low, high, 'metal', np.array(paint) * .62)
    return f


def mast(k, x, y, yaw, new):
    """Бетонна опора на 110 кВ: конічний стовп і три траверси, як на знімку."""
    c, s = math.cos(yaw), math.sin(yaw); g = (1, .98, .94) if new else (.86, .85, .8); k.tube([(x, y, 0), (x, y, 22.5)], [.28, .17], 'concrete', 9, g)
    ends = []
    for z, w in ((14.2, 2.2), (17.2, 3.2), (20.2, 2.2)):
        k.tube([(x - c * w, y - s * w, z), (x + c * w, y + s * w, z)], .06, 'metal', 4, (.4, .4, .4)); k.tube([(x - c * w, y - s * w, z), (x, y, z + .9)], .03, 'metal', 4, (.4, .4, .4), False); k.tube([(x + c * w, y + s * w, z), (x, y, z + .9)], .03, 'metal', 4, (.4, .4, .4), False)
        for q in (-1, 1): e = (x + c * w * q, y + s * w * q, z); k.tube([e, (e[0], e[1], z - 1.3)], .07, 'paint', 5, (.3, .2, .14)); ends.append((e[0], e[1], z - 1.3))
    return ends


def lattice(k, x, y, yaw, new):
    """Ґратчаста опора: чотири пояси, розкоси, три пари траверс."""
    f = Frame((x, y), (math.cos(yaw), math.sin(yaw))); t = (.42, .42, .42) if new else (.34, .3, .28); w = lambda z: 1.7 - 1.25 * min(1, z / 17); hs = [0, 3.4, 6.6, 9.6, 12.4, 15, 17.4, 20, 23, 26]; C = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for a, b in zip(hs, hs[1:]):
        for i, (u, v) in enumerate(C):
            u2, v2 = C[(i + 1) % 4]; A, B = w(a), w(b); k.tube([f(u * A, v * A, a), f(u * B, v * B, b)], .06, 'metal', 4, t, False); k.tube([f(u * A, v * A, a), f(u2 * B, v2 * B, b)], .035, 'metal', 3, t, False); k.tube([f(u2 * A, v2 * A, a), f(u * B, v * B, b)], .035, 'metal', 3, t, False)
    ends = []
    for z, L in ((17.4, 3), (20.6, 4.2), (23.8, 3)):
        for q in (-1, 1):
            for v in (-.4, .4): k.tube([f(q * .4, v, z), f(q * L, 0, z)], .045, 'metal', 4, t, False); k.tube([f(q * .4, v, z + 1.3), f(q * L, 0, z)], .035, 'metal', 4, t, False)
            e = f(q * L, 0, z); k.tube([e, e - [0, 0, 1.4]], .07, 'paint', 5, (.3, .2, .14)); ends.append(tuple(e - [0, 0, 1.4]))
    return ends


def wires(k, a, b, sag=2.6):
    for p, q in zip(a, b):
        pts = [np.array(p) + (np.array(q) - np.array(p)) * i / 10 - np.array([0, 0, sag * 4 * i / 10 * (1 - i / 10)]) for i in range(11)]; k.tube(pts, .022, 'paint', 3, (.08, .08, .08), False)


def power(k, new):
    line = [q for q in PLAN['lines'] if len(q) == 4][0]; yaws = []; held = []
    for i, p in enumerate(line): a, b = line[max(0, i - 1)], line[min(3, i + 1)]; yaws.append(math.atan2(b[1] - a[1], b[0] - a[0]) + math.pi / 2)
    for i, p in enumerate(line): held.append((lattice if i == 0 else mast)(k, *p, yaws[i], new))
    for a, b in zip(held, held[1:]): wires(k, a, b)
    west = [q for q in PLAN['lines'] if len(q) == 2][0]; a = lattice(k, *west[0], math.atan2(west[1][1] - west[0][1], west[1][0] - west[0][0]) + math.pi / 2, new); wires(k, a, held[0], 6)


def arch(k):
    """Нова арка за півтора кілометра: ставимо її вп'ятеро ближче і вп'ятеро меншою — око різниці не бачить."""
    c = np.array(PLAN['arch']); s = .2; c = c * s + np.array(POINTS['glade']) * (1 - s); n = 26; P = [(math.cos(math.pi * i / n) * 128.5 * s, max(0, math.sin(math.pi * i / n)) ** .86 * 108 * s) for i in range(n + 1)]
    for (u0, z0), (u1, z1) in zip(P, P[1:]):
        for i in range(6): x0, x1 = c[0] + (i / 6 - .5) * 162 * s, c[0] + ((i + 1) / 6 - .5) * 162 * s; k.face([(x0, c[1] + u0, z0), (x0, c[1] + u1, z1), (x1, c[1] + u1, z1), (x1, c[1] + u0, z0)], 'paint', np.array((.75, .78, .8)) * (1 - .07 * (i % 2)))
        k.face([(c[0] - 81 * s, c[1] + u0, 0), (c[0] - 81 * s, c[1] + u0, z0), (c[0] - 81 * s, c[1] + u1, z1), (c[0] - 81 * s, c[1] + u1, 0)], 'paint', np.array((.55, .57, .6)) * (.8 + .4 * ((u0 // 4) % 2)))


def shelter(k, x, y):
    """Грибок для перепочинку: стовп, дощатий дах, стіл і лавки."""
    f = Frame((x, y), (.9, .42)); w = (.95, .74, .52); k.tube([(x, y, 0), (x, y, 2.7)], .1, 'wood', 8, w); n = 10; rim = [f(math.cos(i / n * math.tau) * 1.75, math.sin(i / n * math.tau) * 1.75, 2.12) for i in range(n)]; tip = f(0, 0, 2.95)
    for i in range(n): a, b = rim[i], rim[(i + 1) % n]; k.face([a, b, tip], 'metal', (.5, .09, .05) if i % 2 else (.44, .075, .045)); k.face([b, a, tip - [0, 0, .06]], 'wood', w)
    k.ring(f, (0, 0), 0, .62, .7, .75, 'wood', 12, w)
    for q in (-1, 1): k.box(f, -.75, .75, q * 1.12 - .16, q * 1.12 + .16, .4, .46, 'wood', w); [k.box(f, a - .06, a + .06, q * 1.12 - .12, q * 1.12 + .12, 0, .4, 'wood', np.array(w) * .8) for a in (-.55, .55)]


def road(k):
    """Дорога й узбіччя поза картою землі: далі їх малює вже сама сітка."""
    for q, w in zip(along(ROAD, 0, ROAD.length - 1, 12), along(ROAD, 12, ROAD.length - 1, 12)):
        if max(abs(q.o[0] - GX), abs(q.o[1] - GY)) > GS * .455: k.face([q(0, -3.5, .02), w(0, -3.5, .02), w(0, 3.5, .02), q(0, 3.5, .02)], 'paint', (.22, .22, .212) if EPOCH == 'now' else (.1, .1, .105))


def objects():
    k = Things(9); new = EPOCH == 'then'; bark, birch = Trunks(), Trunks(); railway(k, new); power(k, new); road(k)
    # Кілометровий стовпчик біля колії і пень, на якому стоїть знахідка, — в обох часах ті самі.
    px, py = PLACES['post']; to = np.array(POINTS['rails']) - np.array([px, py]); f = Frame((px, py), (-to[1], to[0])); k.box(f, -.11, .11, 0, .16, 0, 1.25, 'concrete', (1.25, 1.24, 1.2) if new else (1, 1, .96)); k.box(f, -.115, .115, -.005, .165, .0, .3, 'paint', (.05, .05, .05))
    cx, cy, cz = PLACES['cream']; bark.add(cx, cy, cz - .02, .37, sides=14, step=.14, wrap=3, root=1.35, top=.94, stands=False); k.poly([(cx + math.cos(i / 14 * math.tau) * .35, cy + math.sin(i / 14 * math.tau) * .35, cz - .015) for i in range(14)], 'wood', tint=(1.15, .95, .7) if new else (.8, .72, .62))
    for i, (r0, r1) in enumerate(((.33, .3), (.24, .225), (.15, .137))): k.ring(Frame((cx, cy), (1, 0)), (0, 0), r1, r0, cz - .015, cz - .012, 'wood', 14, (.6, .45, .32))
    if new:
        for x, y, h, r in json.loads((OUT / 'lis-trunks.json').read_text()): close = Point(x, y).distance(WAYS) < 14; bark.add(x, y, h * .8, r, 0 if r < HAND else R.uniform(0, .008), sides=9 if close else 6, step=1.6 if close else 3.4, wrap=1 if r < .2 else 2)
        with k.thing(-23.4, 7.4): shelter(k, -23.4, 7.4)
        with k.thing(*PLACES['board']):
            g = np.array(POINTS['shoulder']) - np.array(PLACES['board']); f = board(k, PLACES['board'], g, 1.5, 1.0, 1.75, (.5, .3, .14), 0)
            for a in (-.75, .75): k.box(f, a - .05, a + .05, -.02, .06, 0, 1.95, 'wood', (.9, .72, .5))
        s = ROAD.project(Point(POINTS['shoulder']))
        for q in along(ROAD, s - 90, s + 150, 9): k.poly([q(a, d, .012) for a, d in ((0, -.06), (3, -.06), (3, .06), (0, .06))], 'paint', tint=(.95, .95, .92))
        for q in along(ROAD, s - 80, s + 140, 20):
            for side in (-1, 1):
                with k.thing(*q(0, side * 4.1, 0)[:2]): k.box(q, -.07, .07, side * 4.1 - .07, side * 4.1 + .07, 0, .75, 'concrete', (1.3, 1.3, 1.26)); k.box(q, -.075, .075, side * 4.1 - .075, side * 4.1 + .075, .5, .62, 'paint', (.03, .03, .03))
    else:
        arch(k)
        for x, y, _ in PLACES['hands']: birch.add(x, y, 7.5, HAND, 0, sides=9, step=.8, wrap=1, tall=1.0, root=1.3, top=.5)
        near = [q for q in np.load(OUT / 'lis-plants-now.npy') if KINDS[int(q[0])].startswith('birch') and Point(q[1], q[2]).distance(WAYS) < 15][:46]
        for q in near[len(PLACES['hands']):]: birch.add(q[1], q[2], q[4] * .55, R.uniform(.08, .13), R.uniform(0, .05), sides=7, step=1.1, wrap=1, tall=1.0, root=1.3, top=.5)
        a, b = np.array(PLACES['board']), np.array(PLACES['warning']); t = np.array(POINTS['shoulder']) - a; u = np.array(POINTS['glade']) - b
        with k.thing(*a): board(k, a, t, 1.25, .84, 1.46, ORANGE, .24)
        with k.thing(*b): board(k, b, u, 1.18, 1.38, 2.0, YELLOW, .3)
        t = t / np.linalg.norm(t); u = u / np.linalg.norm(u)
        left = lambda p, d, s: p + np.array([-d[1], d[0]]) * s
        triangle(k, left(a, t, -1.5), t, 2.2, .62, -.3, ORANGE, BLACK, BLACK); triangle(k, left(b, u, 1.25), u, 2.05, .52, 0, YELLOW, RED, YELLOW)
        for q in ((-13, 44, .1), (1, -72, -.16), (-36, -48, .22)): triangle(k, q[:2], np.array(POINTS['glade']) - np.array(q[:2]), 1.5, .4, q[2], YELLOW, RED, YELLOW)
    groups = {}
    for (mat, p, n, uv, c, glow), at in zip(k.faces, k.stands): groups.setdefault(mat, []).append((p, n, uv, (*c, glow), at))
    out = {}
    for mat, faces in groups.items():
        P, N, U, T, I, A = [], [], [], [], [], []
        for p, n, uv, c, at in faces: A += [at] * len(p); b = len(P); P += list(p); N += [n] * len(p); U += list(uv); T += [c] * len(p); I += [(b, b + j, b + j + 1) for j in range(1, len(p) - 1)]
        out[mat] = dict(pos=np.array(P), nor=np.array(N), uv=np.array(U), tint=np.array(T), idx=np.array(I), stand=np.array(A, float))
    out['bark'] = bark.arrays()
    if not new: out['birch'] = birch.arrays()
    np.savez(OUT / f'lis-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', {m: len(d['idx']) for m, d in out.items()})


# ── Знахідка й сліди ──────────────────────────────────────
def hand():
    """Відбиток долоні: п'ять пальців і подушечка."""
    parts = [Point(0, 0).buffer(.043), Point(-.018, -.02).buffer(.036), Point(.02, -.018).buffer(.036)] + [LineString([(x * .55, .025), (x, y)]).buffer(w) for x, y, w in ((-.05, .098, .0092), (-.018, .118, .0098), (.015, .114, .0098), (.045, .094, .0088))] + [LineString([(.03, -.01), (.082, .03)]).buffer(.0105)]
    return unary_union(parts).simplify(.0015)


def props():
    from mathutils.geometry import tessellate_polygon
    r = np.random.default_rng(5); V, N, C, U = [], [], [], []; glow = (.29, .062, .008)
    def tri(p, n, c, uv=((0, 0),) * 3): V.extend(p); N.extend(n if len(np.shape(n)) == 2 else [n] * 3); C.extend([c] * 3 if len(np.shape(c)) == 1 else c); U.extend(uv)
    # Долоні на березах: хтось уже пробував товар.
    H = hand(); rings = [list(H.exterior.coords)[:-1], *[list(i.coords)[:-1] for i in H.interiors]]; flat = [p for q in rings for p in q]; tris = tessellate_polygon([[(x, y, 0) for x, y in q] for q in rings]); birch = np.load(OUT / 'lis-now.npz'); pos = birch['birch/pos']
    for i, (x, y, name) in enumerate(PLACES['hands']):
        d = np.array(POINTS[name]) - np.array([x, y]); a0 = math.atan2(d[1], d[0]); near = pos[(np.hypot(pos[:, 0] - x, pos[:, 1] - y) < .6)]
        for j in range(2 + i % 2):
            z = 1.05 + j * .27 + r.uniform(0, .1); a1 = a0 + r.uniform(-.35, .35); turn = r.uniform(-.5, .5); flip = -1 if j % 2 else 1; band = near[abs(near[:, 2] - z) < .75]; c0 = band[:, :2].mean(0); rad = np.hypot(*(band[:, :2] - c0).T).mean() * 1.06 + .006; size = 1.12
            def on(p): u, v = (p[0] * math.cos(turn) - p[1] * math.sin(turn)) * flip * size, (p[0] * math.sin(turn) + p[1] * math.cos(turn)) * size; t = a1 + u / rad; e = np.array([math.cos(t), math.sin(t), 0]); return np.array([*c0, z + v]) + e * rad, e
            for t in tris:
                q = [on(flat[k]) for k in t]; p = [k[0] for k in q]
                if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), q[0][1]) < 0: q = q[::-1]; p = p[::-1]
                tri(p, [k[1] for k in q], (*(np.array(glow) * r.uniform(.8, 1.05)), .22))
    # Краплі крему стежкою.
    def blob(x, y, z, s, g=.25):
        n, m = 9, 4; P = [[np.array([x + math.cos(k / n * math.tau) * s * math.cos(q / m * 1.57), y + math.sin(k / n * math.tau) * s * math.cos(q / m * 1.57), z + s * .5 * math.sin(q / m * 1.57)]) for k in range(n + 1)] for q in range(m + 1)]; c = np.array([x, y, z - s * .4])
        for q in range(m):
            for k in range(n):
                for t in ((P[q][k], P[q][k + 1], P[q + 1][k + 1]), (P[q][k], P[q + 1][k + 1], P[q + 1][k])):
                    if np.linalg.norm(np.cross(t[1] - t[0], t[2] - t[0])) > 1e-9: tri(t, [(p - c) / np.linalg.norm(p - c) for p in t], (*glow, g))
    way = LineString([PLACES['post'], (-33, 39.5), POINTS['grove'], (-26, 60), PLACES['cream'][:2]])
    for s in np.arange(2, way.length - 1, 1.15): q = way.interpolate(s); blob(q.x + r.normal(0, .35), q.y + r.normal(0, .35), .02, r.uniform(.03, .065))
    # Туба стоїть на кришці: масивна, промислова фасовка.
    cx, cy, cz = PLACES['cream']; to = np.array(POINTS['stump']) - np.array([cx, cy]); a = math.atan2(to[1], to[0]) + .16; right = np.array([-math.sin(a), math.cos(a), 0]); front = np.array([math.cos(a), math.sin(a), 0]); O = np.array([cx, cy, cz]); S = 32; tube = dict(pos=[], nor=[], uv=[], tint=[])
    def ringed(profile, color, sink, lab=False, g=.0):
        P = []; Q = []
        for z, w, d in profile:
            row = [O + right * math.cos(t) * w + front * math.sin(t) * d + np.array([0, 0, z]) for t in np.arange(S + 1) / S * math.tau]; P.append(row); Q.append([(right * math.cos(t) / max(w, .01) + front * math.sin(t) / max(d, .01)) for t in np.arange(S + 1) / S * math.tau])
        z0, z1 = profile[0][0], profile[-1][0]
        for i in range(len(profile) - 1):
            for j in range(S):
                for t in (((i, j), (i, j + 1), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i + 1, j))):
                    p = [P[u][v] for u, v in t]; n = [Q[u][v] / np.linalg.norm(Q[u][v]) for u, v in t]
                    if lab: tube['pos'] += p; tube['nor'] += n; tube['uv'] += [((S - v) / S * 2, (profile[u][0] - z0) / (z1 - z0)) for u, v in t]; tube['tint'] += [(1, 1, 1, g)] * 3
                    else: tri(p, n, (*color, sink))
    ringed([(0, 0, 0), (0, .085, .085), (.012, .092, .092), (.13, .088, .088), (.142, .07, .07), (.142, 0, 0)], (.36, .085, .012), .1); ringed([(.142, .045, .045), (.17, .045, .045), (.178, .1, .1)], (.75, .72, .66), 0)
    ringed([(.178, .102, .1), (.2, .118, .112), (.34, .126, .1), (.5, .136, .062), (.6, .142, .026), (.645, .144, .012)], None, 0, True, .1); ringed([(.645, .147, .014), (.7, .147, .012), (.7, 0, 0)], (.7, .67, .6), 0)
    for i in range(16): t = r.uniform(0, 6.28); d = r.uniform(.12, .3); blob(cx + math.cos(t) * d, cy + math.sin(t) * d, cz - .01, r.uniform(.022, .055), .25)
    np.savez(OUT / 'lis-props.npz', **{'cream/pos': np.array(V), 'cream/nor': np.array(N), 'cream/tint': np.array(C), 'cream/uv': np.array(U, float), **{f'tube/{q}': np.array(v, float) for q, v in tube.items()}}); print('крем', len(V) // 3, 'туба', len(tube['pos']) // 3)


def train():
    """Дизель-поїзд ДР1, який справді ходив через Янів: кремовий верх, червоний низ."""
    out = {}
    for name in ('head', 'mid'):
        k = Kit(3); f = Frame((0, 0), (1, 0)); L, W, RED_, CREAM, DARK = 25.0, 1.52, (.4, .035, .025), (.8, .66, .42), (.05, .05, .055); z0, z1 = 1.0, 3.55
        panes = [(-L / 2 + 3.1 + i * 1.62, -L / 2 + 4.25 + i * 1.62) for i in range(12)]; doors = (-L / 2 + 1.1, L / 2 - 2.4)
        for side in (-1, 1):
            g = Frame((0, 0), (side, 0)); k.quad(g, -L / 2, L / 2, z0, 1.95, -W, 'metal', RED_); k.quad(g, -L / 2, L / 2, 1.95, 2.06, -W, 'metal', CREAM); k.quad(g, -L / 2, L / 2, 2.06, 2.95, -W, 'metal', CREAM); k.quad(g, -L / 2, L / 2, 2.95, z1, -W, 'metal', RED_)
            for a, b in panes: k.quad(g, a, b, 2.12, 2.84, -W - .015, 'paint', (.5, .33, .14), .75)
            for a in doors: k.quad(g, a, a + 1.25, 1.02, 3.1, -W - .012, 'metal', (.3, .03, .02)); k.quad(g, a + .2, a + 1.05, 2.1, 2.9, -W - .02, 'paint', (.42, .3, .14), .5)
            for a0, a1, y0, y1 in ((-W, -W + .35, z1, z1 + .42), (-W + .35, 0, z1 + .42, z1 + .6)): k.face([g(-L / 2, a0, y0), g(L / 2, a0, y0), g(L / 2, a1, y1), g(-L / 2, a1, y1)], 'metal', (.36, .37, .37))
        for x in (-L / 2 + 4, L / 2 - 4):
            k.box(f, x - 1.6, x + 1.6, -1.1, 1.1, .3, .95, 'metal', DARK)
            for a in (-1.05, 1.05):
                for d in (-.8, .8): k.ring(Frame((x + a, d), (1, 0)), (0, 0), 0, .01, .3, .31, 'metal', 4, DARK); k.tube([(x + a, d - .06, .47), (x + a, d + .06, .47)], .47, 'metal', 14, (.16, .13, .12))
        k.box(f, -L / 2 + 6.4, L / 2 - 6.4, -1.2, 1.2, .45, 1.0, 'metal', DARK)
        for end in (-1, 1):
            g = Frame((0, 0), (0, end)); e = -L / 2
            if name == 'head' and end == 1:
                k.face([g(-W, e, z0), g(W, e, z0), g(W, e, 2.1), g(-W, e, 2.1)], 'metal', RED_); k.face([g(-W, e, 2.1), g(W, e, 2.1), g(W * .92, e + .5, 3.35), g(-W * .92, e + .5, 3.35)], 'metal', CREAM); k.face([g(-W * .92, e + .5, 3.35), g(W * .92, e + .5, 3.35), g(W * .7, e + 1, 4.1), g(-W * .7, e + 1, 4.1)], 'metal', RED_)
                for a, b in ((-1.25, -.08), (.08, 1.25)): k.face([g(a, e + .02, 2.3), g(b, e + .02, 2.3), g(b, e + .38, 3.2), g(a, e + .38, 3.2)], 'paint', (.12, .14, .15), .12)
                k.face([g(-.2, e + .62, 3.52), g(.2, e + .62, 3.52), g(.2, e + .82, 3.82), g(-.2, e + .82, 3.82)], 'paint', (1.6, 1.3, .8), 1)
                for a in (-1.05, .75): k.quad(g, a, a + .3, 1.35, 1.65, e - .02, 'paint', (1.5, 1.2, .8), 1)
                for s in (-1, 1): k.face([g(s * W, e, z0), g(s * W, e, 2.1), g(s * W * .92, e + .5, 3.35), g(s * W, e + .6, z0)][::s], 'metal', CREAM)
            else: k.quad(g, -W, W, z0, z1 + .4, e, 'metal', (.2, .05, .04))
        for mat in ('metal', 'paint'):
            P, N, U, T, I = [], [], [], [], []
            for m, p, n, uv, c, glow in k.faces:
                if m == mat: b = len(P); P += list(p); N += [n] * len(p); U += list(uv); T += [(*c, glow)] * len(p); I += [(b, b + j, b + j + 1) for j in range(1, len(p) - 1)]
            for q, v in dict(pos=P, nor=N, uv=U, tint=T, idx=I).items(): out[f'{name}-{mat}/{q}'] = np.array(v)
    np.savez(OUT / 'lis-train.npz', **out); print('поїзд', {k[:-4]: len(v) for k, v in out.items() if k.endswith('/idx')})


# ── Світло й пакунок ──────────────────────────────────────
def build():
    out, trunks = autumn() if EPOCH == 'now' else pinewood(); np.save(OUT / f'lis-plants-{EPOCH}.npy', np.array(out)); a = np.array(out)
    if EPOCH == 'then': (OUT / 'lis-trunks.json').write_text(json.dumps(trunks))
    f = raster(ROAD.buffer(3.5, cap_style=2)); r = np.random.default_rng(3); n = nd.gaussian_filter(r.normal(size=f.shape), 3); n /= n.std(); m = nd.gaussian_filter(f, 1.0) + (.13 * n * nd.gaussian_filter(f, 3) if EPOCH == 'now' else 0)
    Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8')).convert('RGB').save(OUT / f'lis-mask-{EPOCH}.webp', quality=84, method=6)
    print('рослин', len(a), dict(zip(KINDS, np.bincount(a[:, 0].astype(int), minlength=len(KINDS)).tolist())), 'стовбурів', len(trunks)); objects()
    if EPOCH == 'now': props(); train()


def merged():
    d = np.load(OUT / f'lis-{EPOCH}.npz'); mats = [k[:-4] for k in d.files if k.endswith('/pos')]; P, I, b = [], [], 0
    for m in mats: P.append(d[m + '/pos']); I.append(d[m + '/idx'] + b); b += len(P[-1])
    return np.concatenate(P), np.concatenate(I)


def bake(target, samples):
    begin(samples); P, I = merged(); near = mesh('near', P, I); grey(near, (.4, .36, .3)); size = 2048 if EPOCH == 'then' and samples > 7 else 1024; img, read = sheet(size)
    n = 60; g = np.linspace(-.5, .5, n + 1); xx, yy = np.meshgrid(g, g); gp = np.stack([GX + xx.ravel() * GS, GY + yy.ravel() * GS, np.zeros(xx.size)], 1); gi = np.array([t for r in range(n) for c in range(n) for t in ((r * (n + 1) + c, r * (n + 1) + c + 1, (r + 1) * (n + 1) + c + 1), (r * (n + 1) + c, (r + 1) * (n + 1) + c + 1, (r + 1) * (n + 1) + c))])
    ground = mesh('ground', gp, gi, np.stack([xx.ravel() + .5, yy.ravel() + .5], 1)); grey(ground, (.36, .3, .2) if EPOCH == 'now' else (.2, .2, .1), img if target == 'ground' else None); foliage(np.load(OUT / f'lis-plants-{EPOCH}.npy'), KINDS, CELL, LOW, OUT / 'leaves-lis.webp')
    if target == 'ground': res = shine(ground, SUN, EPOCH == 'now', read, margin=2, margin_type='EXTEND', use_clear=True); np.save(OUT / f'lis-light-ground-{EPOCH}.npy', np.stack(res, 2).astype('f4'))
    else:
        tone = near.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); near.data.color_attributes.active_color = tone
        def read(): a = np.empty(len(P) * 4, 'f'); tone.data.foreach_get('color', a); return a.reshape(-1, 4)[:, :3].mean(1)
        res = shine(near, SUN, EPOCH == 'now', read, target='VERTEX_COLORS'); np.save(OUT / f'lis-light-near-{EPOCH}.npy', np.stack(res, 1))
    print('@@', target, EPOCH, [tuple(np.round((float(q.min()), float(q.mean()), float(q.max())), 2)) for q in res])


def lighten(plants, epoch):
    """Небо й сонце для рослин: трава бере його з карти землі, дерева — променями крізь чужі крони."""
    ground = np.load(OUT / f'lis-light-ground-{epoch}.npy'); n = len(ground); soft = np.stack([nd.uniform_filter(ground[..., i], max(1, n // 512)) for i in range(2)], 2); alpha = np.asarray(Image.open(OUT / 'leaves-lis.webp').convert('RGBA'))[..., 3]; size = len(alpha)
    P, I, T = cards(plants, KINDS, CELL, LOW); tree = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(int(j) for j in t) for t in I]); out = []
    def open_(o, d, reach=60):
        o = Vector(o); d = Vector(d)
        for _ in range(14):
            hit, _, i, dist = tree.ray_cast(o, d, reach)
            if hit is None: return 1.0
            q = I[i]; A, B, C = P[q]; v0, v1, v2 = B - A, C - A, np.array(hit) - A; a, b, c, e, g = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; k = a * c - b * b; v = (c * e - b * g) / k; w = (a * g - b * e) / k; uv = T[q[0]] * (1 - v - w) + T[q[1]] * v + T[q[2]] * w
            if alpha[min(size - 1, int((1 - uv[1]) * size)), min(size - 1, int(uv[0] * size))] > 110: return 0.0
            o = hit + d * .02; reach -= dist
        return 0.0
    s = SUN / np.linalg.norm(SUN)
    for q in plants:
        x, y, z, h = q[1:5]; i, j = int(np.clip((GY + GS / 2 - y) / GS * n, 0, n - 1)), int(np.clip((x - GX + GS / 2) / GS * n, 0, n - 1)); inside = max(abs(x - GX), abs(y - GY)) < GS * .47
        if KINDS[int(q[0])] in LOW: out.append((min(1, soft[i, j, 0] * 1.25), min(1, soft[i, j, 1] / s[2])) if inside else (.8, .5)); continue
        up = .55 + .45 * min(1, soft[i, j, 0] * 1.2) if inside else .9; sun = 1.0 if epoch == 'now' else np.mean([open_((x, y, z + h * k), s) for k in (.35, .6, .85)]) * .8 + .12; out.append((up, sun))
    return np.array(out)


def finish(epoch):
    a = np.load(OUT / f'lis-light-ground-{epoch}.npy'); soft = nd.median_filter(a[..., 2], 3); a = np.stack([nd.median_filter(a[..., 0], 3), a[..., 1], nd.gaussian_filter(soft, .8) * 2], 2); im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im.save(OUT / f'lis-light-{epoch}.webp', quality=80, method=6)


def pack(game):
    game = Path(game); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    for epoch in ('now', 'then'):
        d = np.load(OUT / f'lis-{epoch}.npz'); light = np.load(OUT / f'lis-light-near-{epoch}.npy'); b = 0
        for m in [k[:-4] for k in d.files if k.endswith('/pos')]:
            n = len(d[m + '/pos']); l = light[b:b + n]; b += n; uv = d[m + '/uv']; pk.mesh(f'{epoch}/{m}', turn(d[m + '/pos']), turn(d[m + '/nor']), uv - np.floor(uv.min(0)), np.stack([np.clip(l[:, 0] + (l[:, 2] * .5 if epoch == 'then' else 0), 0, 1), np.clip(l[:, 1], 0, 1)], 1), d[m + '/tint'], d[m + '/idx'], d[m + '/stand'] * [1, -1, 1])
    for name, file in (('props', 'lis-props'), ('train', 'lis-train')):
        d = np.load(OUT / f'{file}.npz')
        for m in [k[:-4] for k in d.files if k.endswith('/pos')]: n = len(d[m + '/pos']); uv = d[m + '/uv']; pk.mesh(f'{name}/{m}', turn(d[m + '/pos']), turn(d[m + '/nor']), uv - np.floor(uv.min(0)), np.zeros((n, 2)), d[m + '/tint'], d[m + '/idx'] if m + '/idx' in d.files else np.arange(n))
    plants = {}
    for e in ('now', 'then'): a = np.load(OUT / f'lis-plants-{e}.npy'); plants[e] = [[int(q[0]), *(round(float(v), 2) for v in (q[1], q[3], -q[2], *q[4:]))] for q in np.c_[a, lighten(a, e)]]; finish(e); (game / f'light-{e}.webp').write_bytes((OUT / f'lis-light-{e}.webp').read_bytes()); (game / f'mask-{e}.webp').write_bytes((OUT / f'lis-mask-{e}.webp').read_bytes())
    (game / 'leaves.webp').write_bytes((OUT / 'leaves-lis.webp').read_bytes()); size = pk.write(game / 'lis.bin', dict(plants=plants, kinds=CELL, track=[[round(x, 2), round(-y, 2)] for x, y in RAIL.coords])); print('lis.bin', size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


cmd = sys.argv[2]
if cmd == 'build': build()
elif cmd == 'bake': bake(sys.argv[3], int(sys.argv[4]))
else: pack(sys.argv[3])
