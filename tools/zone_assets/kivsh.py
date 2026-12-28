"""Ківш: грейфер на узліссі біля двору Спеціальної інженерної служби, за планом OpenStreetMap.

    python tools/zone_assets/kivsh.py <тека> build now|then            ґрунт, рослини, речі
    python tools/zone_assets/kivsh.py <тека> bake ground|near <зразків> now|then
    python tools/zone_assets/kivsh.py <тека> pack <тека гри>

`now` — грейфер стоїть на землі серед сосен, що виросли на дворі; `then` — робочий двір:
той самий грейфер на гаку крана, самоскиди, цілі гаражі. Нуль — сам ківш, 30.04738° сх. д.,
51.40119° пн. ш.; x на схід, y на північ, z угору, метри. Рослини — з атласу Рудого лісу.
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
from kit import SIZES, Frame, Kit  # noqa: E402
from outdoors import Bed, Place, Things, Trunks, along, gather, scatter, triangle  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'; NEW = EPOCH == 'then'
PLACES = json.loads((HERE / '../../src/features/zone/locations/kivsh/places.json').read_text()); PLAN = json.loads((HERE / 'kivsh_plan.json').read_text())
LOW = ('straw', 'straw2', 'sedge', 'fern', 'berry', 'heather', 'chanterelle', 'dock')
CELL = json.loads((OUT / 'leaves-lis.json').read_text()); KINDS = list(CELL)
PLACE = Place('kiv', OUT, PLACES, CELL, OUT / 'leaves-lis.webp', LOW, borrowed=True, inset=True); GX, GY, GS = PLACE.gx, PLACE.gy, PLACE.gs
SIZES.update(clean=2, wood=2, bark=1.2, bark2=1.2, grab=1.6, swing=2)
POINTS = PLACES['points']; WAYS = unary_union([LineString([POINTS[a], (x, y)]) for a, x, y in PLACES['views']] + [Point(p) for p in POINTS.values()])
ROADS = unary_union([LineString(q) for q in PLAN['roads']]); TRACKS = unary_union([LineString(q) for q in PLAN['tracks']]); HOUSES = unary_union([Polygon(q) for q in PLAN['buildings']])
FOREST = unary_union([Polygon(q).buffer(0) for q in PLAN['forest'] if len(q) > 3])
# Двір, на якому стояв кран: від гаражів до узлісся.
YARD = Polygon([(-33, 26), (-22, 30), (-6, 27.5), (14, 17.5), (13, 6), (9.4, -10), (3, -12.5), (-13, -18), (-15, -9), (-24, -2), (-38, -6)])
R = np.random.default_rng(61 if not NEW else 62); scatter = partial(scatter, R)
IVORY, DARK, BLACK, STEEL, RED, ORANGE = (.86, .8, .66), (.05, .052, .055), (.02, .02, .022), (.42, .43, .44), (.55, .04, .03), (.86, .3, .03)
YELLOW, GREEN = (.95, .56, .05), (.09, .19, .13)


def toward(at, point):
    """Напрям «уздовж» для рамки, чий лицевий бік дивиться на точку."""
    d = np.array(POINTS[point]) - np.array(at[:2]); d /= np.linalg.norm(d); return (-d[1], d[0])


# ── Рослини ───────────────────────────────────────────────
def elders():
    """Сосни, що стояли тут і тоді: на узліссі й за двором. Сьогодні вони ті самі, лише вищі."""
    r = np.random.default_rng(17); nx, ny = PLACES['notice']; out = [(nx, ny, 17.5, .23)]; x0, y0, x1, y1 = WAYS.bounds
    free = unary_union([YARD.buffer(1.5), WAYS.buffer(2.2), ROADS.buffer(5), TRACKS.buffer(2.8), HOUSES.buffer(2.5), Point(PLACES['door']).buffer(4.5)])
    for _ in range(6000):
        if len(out) > 170: break
        x, y = r.uniform(x0 - 32, x1 + 32), r.uniform(y0 - 34, y1 + 26)
        if (contains_xy(FOREST, x, y) or r.random() < .22) and not contains_xy(free, x, y) and all(math.dist((x, y), q[:2]) > 2.1 for q in out): out.append((x, y, r.uniform(15, 19), r.uniform(.12, .2)))
    return out


def crowns(bed, trunks, grown):
    for x, y, h, r in trunks: k = R.uniform(.44, .54); bed.free(x, y, .9); bed.put(['crown', 'crown2'][R.integers(2)], x, y, h * grown * (1.02 - k), h * grown * k, yaw=R.uniform(0, 3.1))


def distance(bed, hard, tall):
    """Далина: суцільний ліс, а понад дорогами — рідше."""
    for x, y in scatter(560, (-190, -190, 190, 200), lambda x, y: Point(x, y).distance(WAYS) > 33 and not contains_xy(hard, x, y) and (contains_xy(FOREST, x, y) or R.random() < .4) and bed.free(x, y, 1.9)): k = list(tall)[R.choice(len(tall), p=[q[0] for q in tall.values()])]; bed.put(k, x, y, tall[k][1] * R.uniform(.75, 1.1))
    for _ in range(240):
        t = R.uniform(0, math.tau); D = R.uniform(170, 280); x, y = GX + math.cos(t) * D, GY + math.sin(t) * D
        if not contains_xy(hard, x, y): k = list(tall)[R.choice(len(tall), p=[q[0] for q in tall.values()])]; bed.put(k, x, y, tall[k][1] * R.uniform(.9, 1.25))


def low(bed, count, reach, kinds, share, size, nope):
    x0, y0, x1, y1 = WAYS.bounds
    def test(x, y): d = Point(x, y).distance(WAYS); return d < reach and R.random() < 1.05 - (d / reach) ** 1.2 and not contains_xy(nope, x, y) and all(math.dist((x, y), p) > .8 for p in POINTS.values())
    for x, y in scatter(count, (x0 - reach, y0 - reach, x1 + reach, y1 + reach), test): bed.put(kinds[R.choice(len(kinds), p=share)], x, y, R.uniform(*size))


PARTS = unary_union([Point(0, 0).buffer(1.5), Point(1.75, -.65).buffer(1.0), box(-3.6, -3.4, -1.8, -1.9), box(-5.2, .2, -.8, 2.2), box(-13.8, -19, -7.4, -12.6)])  # де щось стоїть


def overgrown():
    """Сьогодні: старі сосни, молоді на колишньому дворі, голі берези, торішній лист."""
    bed = Bed(KINDS, R); old = elders(); crowns(bed, old, 1.12); young = []
    hard = unary_union([WAYS.buffer(1.7), PARTS.buffer(.7), ROADS.buffer(4.6), TRACKS.buffer(1.9), HOUSES.buffer(1.6)])
    x0, y0, x1, y1 = WAYS.bounds
    # Самосів: тонкі стовбури впритул один до одного, як на фото за ківшем.
    for x, y in scatter(105, (x0 - 16, y0 - 16, x1 + 14, y1 + 12), lambda x, y: not contains_xy(hard, x, y) and bed.free(x, y, .62)): h = R.uniform(9, 14); young.append((x, y, h, R.uniform(.06, .11)))
    crowns(bed, young, 1)
    for x, y in scatter(46, (x0 - 20, y0 - 22, x1 + 20, y1 + 18), lambda x, y: not contains_xy(hard, x, y) and bed.free(x, y, .9)): bed.put('youngpine', x, y, R.uniform(2.2, 6.4), tint=(1.15, 1.2, 1.05))
    for x, y in scatter(30, (x0 - 22, y0 - 22, x1 + 22, y1 + 20), lambda x, y: not contains_xy(hard, x, y) and bed.free(x, y, 1)): bed.put(['birchbare', 'birchbare', 'birchgold'][R.integers(3)], x, y, R.uniform(7, 12))
    for x, y in scatter(80, (x0 - 24, y0 - 24, x1 + 24, y1 + 22), lambda x, y: not contains_xy(hard, x, y) and bed.free(x, y, .45)): bed.put(['brush', 'brush', 'rowan'][R.integers(3)], x, y, R.uniform(.8, 2.4))
    distance(bed, unary_union([hard, ROADS.buffer(6)]), dict(tallpine=(.5, 18), youngpine=(.12, 7), birchbare=(.2, 12), birchgold=(.1, 11.5), poplargold=(.08, 17)))
    nope = unary_union([PARTS.buffer(.1), ROADS.buffer(3.4), HOUSES]); low(bed, 1150, 30, ('straw', 'straw2', 'sedge', 'fern'), (.42, .38, .12, .08), (.16, .46), nope); low(bed, 120, 26, ('dock',), (1,), (.6, 1.3), nope.union(WAYS.buffer(1)))
    for x, y in scatter(330, (-60, -60, 70, 70), lambda x, y: 18 < Point(x, y).distance(WAYS) < 44 and not contains_xy(nope, x, y)): bed.put('straw', x, y, R.uniform(.5, .9))
    # Де метал і бетон тримають вологу, трава впирається просто в них.
    for x, y in [(1.1, .75), (2.55, -.1), (2.6, -1.3), (1.1, -1.6), (-3.75, -2.2), (-2.6, -3.6), (-1.7, -2.6), (-4.2, .35), (-5.3, 1.6), (-7.2, -14.4), (-13.2, -13.4), (-11, -12.5)]: bed.put('straw' if R.random() < .7 else 'sedge', x, y, R.uniform(.25, .5))
    return bed.out, old, young


def working():
    """Тоді: ліс стоїть навколо, а на дворі ні травинки."""
    bed = Bed(KINDS, R); old = elders(); crowns(bed, old, 1); hard = unary_union([WAYS.buffer(1.8), YARD, ROADS.buffer(5.4), TRACKS.buffer(2.8), HOUSES.buffer(2)])
    distance(bed, hard, dict(tallpine=(.9, 17), youngpine=(.1, 6)))
    for x, y in scatter(34, (-50, -50, 56, 54), lambda x, y: not contains_xy(hard, x, y) and bed.free(x, y, .8)): bed.put('youngpine', x, y, R.uniform(1.2, 3.6), tint=(1.2, 1.25, 1.1))
    nope = unary_union([YARD.buffer(-.3), ROADS.buffer(3.4), TRACKS.buffer(1.8), HOUSES.buffer(.3)]); low(bed, 1300, 34, ('berry', 'fern', 'heather', 'sedge'), (.4, .2, .15, .25), (.28, .6), nope); low(bed, 40, 20, ('chanterelle',), (1,), (.13, .22), nope)
    ring = np.array(YARD.exterior.coords)
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        for s in np.arange(0, math.dist((ax, ay), (bx, by)), .55): t = s / math.dist((ax, ay), (bx, by)); bed.put('sedge' if R.random() < .7 else 'heather', ax + (bx - ax) * t + R.normal(0, .3), ay + (by - ay) * t + R.normal(0, .3), R.uniform(.25, .5)) if Point(ax + (bx - ax) * t, ay + (by - ay) * t).distance(WAYS) > 1.2 else None
    return bed.out, old, []


# ── Грейфер ───────────────────────────────────────────────
class Grab:
    """Шестипелюстковий грейфер, розміри зняті з фото: 3 м заввишки, 2,1 м у поперечнику.

    `spread` — на скільки розкрито пелюстки; `paint` дає матеріал і тон за назвою частини."""
    OUTER = [(.40, 1.57), (.70, 1.55), (.93, 1.45), (1.03, 1.20), (1.05, .92), (1.0, .62), (.87, .35), (.66, .14), (.40, .015), (.17, 0)]
    INNER = [(.30, 1.33), (.54, 1.29), (.73, 1.14), (.82, .97), (.84, .80), (.80, .58), (.69, .39), (.52, .24), (.33, .12), (.17, .05)]
    HALF = [.13, .135, .135, .125, .12, .11, .10, .085, .065, .03]; SCOOP = {4: .10, 5: .24, 6: .33, 7: .30, 8: .19, 9: .05}

    def __init__(self, k, x, y, lift, turn, spread, paint): self.k, self.o, self.turn, self.spread, self.paint = k, np.array([x, y, lift], float), turn, spread, paint

    def at(self, a, r, s, z, swing=False):
        """Точка пелюстки: r — від осі, s — уздовж кола, z — угору; `swing` повертає її довкола шворня."""
        if swing and self.spread: c, q = math.cos(self.spread), math.sin(self.spread); dr, dz = r - .36, z - 1.42; r, z = .36 + dr * c - dz * q, 1.42 + dr * q + dz * c
        return self.o + np.array([math.cos(a) * r - math.sin(a) * s, math.sin(a) * r + math.cos(a) * s, z])

    def face(self, pts, part, shade=1.0): mat, tone = self.paint(part); self.k.face(pts, mat, np.array(tone) * shade)

    def plate(self, a, ring, s0, s1, part, swing=False):
        """Лист завтовшки s1 − s0, вирізаний за обрисом (r, z)."""
        L, H = ([self.at(a, r, s, z, swing) for r, z in ring] for s in (s0, s1)); mat, tone = self.paint(part); c = np.cross(L[1] - L[0], L[2] - L[0]); side = np.array([-math.sin(a), math.cos(a), 0]); L, H = (L, H) if c @ side < 0 else (L[::-1], H[::-1])
        self.k.face(L, mat, tone); self.k.face(H[::-1], mat, tone)
        for i in range(len(L)): j = (i + 1) % len(L); self.k.face([L[j], L[i], H[i], H[j]], mat, np.array(tone) * .85)

    def hub(self):
        k, o = self.k, self.o; mat, tone = self.paint('hub'); prof = [(.16, 1.30), (.33, 1.31), (.40, 1.40), (.40, 1.78), (.31, 1.84), (.30, 2.36), (.42, 2.40), (.43, 2.50), (.33, 2.54), (.31, 2.62), (.02, 2.64)]
        k.tube([o + [0, 0, z] for _, z in prof], [r for r, _ in prof], mat, 16, tone, False)
        for z in (1.5, 1.68, 2.02, 2.2): k.tube([o + [0, 0, z], o + [0, 0, z + .03]], .415 if z < 1.8 else .325, mat, 16, np.array(tone) * .7)
        for i in range(12): a = i / 12 * math.tau; p = o + [math.cos(a) * .43, math.sin(a) * .43, 2.45]; k.tube([p, p + [math.cos(a) * .035, math.sin(a) * .035, 0]], .028, *self.paint('bolt')[:1], 6, self.paint('bolt')[1])
        # Гнутий ковпак і скоба, за яку грейфер чіпляють.
        f = Frame(o[:2], (math.cos(self.turn + .5), math.sin(self.turn + .5)), o[2]); mat, tone = self.paint('hood'); q = [(-.34, 2.60), (-.2, 2.78), (.12, 2.84), (.36, 2.74)]
        for (a0, z0), (a1, z1) in zip(q, q[1:]): v = [f(a0, -.2, z0), f(a1, -.2, z1), f(a1, .2, z1), f(a0, .2, z0)]; k.face(v, mat, tone); k.face([p - [0, 0, .03] for p in v][::-1], mat, np.array(tone) * .6)
        for d in (-.2, .2): v = [f(-.34, d, 2.6), f(.36, d, 2.6), *[f(a, d, z) for a, z in q[::-1]]]; k.face(v if d < 0 else v[::-1], mat, tone)
        mat, tone = self.paint('iron'); ring = [f(math.cos(t) * .16, 0, 2.93 + math.sin(t) * .17) for t in np.linspace(-1.0, math.pi + 1.0, 13)]; k.tube(ring, .042, mat, 7, tone)

    def finger(self, i):
        k = self.k; a = self.turn + i * math.pi / 3; P = lambda r, s, z: self.at(a, r, s, z, True); Q = lambda r, s, z: self.at(a, r, s, z)
        O, I, W = self.OUTER, self.INNER, self.HALF; n = len(O)
        for j in range(n - 1):
            (r0, z0), (r1, z1), (u0, v0), (u1, v1), w0, w1 = O[j], O[j + 1], I[j], I[j + 1], W[j], W[j + 1]
            self.face([P(r0, w0, z0), P(r0, -w0, z0), P(r1, -w1, z1), P(r1, w1, z1)], 'claw'); self.face([P(u0, -w0, v0), P(u0, w0, v0), P(u1, w1, v1), P(u1, -w1, v1)], 'rust')
            self.face([P(r0, -w0, z0), P(u0, -w0, v0), P(u1, -w1, v1), P(r1, -w1, z1)], 'claw'); self.face([P(u0, w0, v0), P(r0, w0, z0), P(r1, w1, z1), P(u1, w1, v1)], 'claw')
            if 1 <= j < n - 2:  # ребро жорсткості по хребту
                e0, e1 = .045, .045; b0, b1 = P(r0 + e0 * .9, 0, z0 + e0 * .35), P(r1 + e1 * .9, 0, z1 + e1 * .1); h0, h1 = np.array(P(r0, .03, z0)) - P(r0, 0, z0), np.array(P(r1, .03, z1)) - P(r1, 0, z1)
                self.face([b0 + h0, b0 - h0, b1 - h1, b1 + h1], 'edge'); self.face([b0 - h0, P(r0, -.03, z0), P(r1, -.03, z1), b1 - h1], 'edge', .8); self.face([P(r0, .03, z0), b0 + h0, b1 + h1, P(r1, .03, z1)], 'edge', .8)
        # Крила: разом шість пар складаються в чашу.
        S = self.SCOOP; mid = lambda j, s: ((O[j][0] * .42 + I[j][0] * .58), (O[j][1] * .42 + I[j][1] * .58))
        for j in range(4, n - 1):
            for sg in (-1, 1):
                for q0, q1 in ((0, .55), (.55, 1)):
                    row = []
                    for m, q in ((j, q0), (j, q1), (j + 1, q1), (j + 1, q0)): r, z = mid(m, q); s = max(W[m] * .8, S[m]) * q if q else W[m] * .5; row.append(P(math.sqrt(max(r * r - s * s * .9, .0004)), sg * s, z))
                    row = row if sg < 0 else row[::-1]; self.face(row, 'rust'); self.face([p - np.array([math.cos(a), math.sin(a), 0]) * .012 for p in row][::-1], 'rust', .7)
        # Шворні.
        for r, z, l, R_ in ((.38, 1.44, .2, .055), (.90, 1.34, .175, .06)): mat, tone = self.paint('bolt'); k.tube([P(r, -l, z), P(r, l, z)], R_, mat, 9, tone)
        # Кожух гідроциліндра: жовте корито, що ширшає донизу, і щоки з вікном під шворінь.
        top, low_ = (.40, 2.46, .10), (.93, 1.76, .205); lip = .15; f0 = [Q(top[0], -top[2], top[1]), Q(top[0], top[2], top[1]), Q(low_[0], low_[2], low_[1]), Q(low_[0], -low_[2], low_[1])]
        inn = np.array([-math.cos(a) * .8, -math.sin(a) * .8, -.6]) * lip; self.face(f0, 'hood') if np.cross(f0[1] - f0[0], f0[2] - f0[0]) @ inn < 0 else self.face(f0[::-1], 'hood'); self.face([p + inn * .08 for p in f0], 'hood', .55); self.face([p + inn * .08 for p in f0][::-1], 'hood', .55)
        for p, q, s in ((f0[0], f0[3], -1), (f0[1], f0[2], 1)): v = [p, q, q + inn, p + inn]; self.face(v, 'hood', .92); self.face(v[::-1], 'hood', .6)
        v = [f0[0], f0[1], f0[1] + inn, f0[0] + inn]; self.face(v, 'hood', .8); self.face(v[::-1], 'hood', .8)
        for s in (-1, 1):
            s0, s1 = sorted((s * .165, s * .2)); self.plate(a, [(.66, 1.98), (.90, 1.80), (1.0, 1.66), (.99, 1.50), (.90, 1.44), (.76, 1.47), (.66, 1.62)], s0, s1, 'claw'); hole = [Q(r, s * .203, z) for r, z in ((.76, 1.66), (.88, 1.66), (.89, 1.54), (.77, 1.54))]; self.face(hole if s < 0 else hole[::-1], 'hole')
        mat, tone = self.paint('bolt'); k.tube([Q(.93, -.21, 1.56), Q(.93, .21, 1.56)], .035, mat, 8, tone); mat, tone = self.paint('rod'); e = P(.90, 0, 1.36); k.tube([Q(.38, 0, 2.2), Q(.68, 0, 1.84)], .075, mat, 9, np.array(tone) * .8); k.tube([Q(.68, 0, 1.84), e], .042, mat, 8, tone)
        # Шланги: петля від осердя до циліндра.
        mat, tone = self.paint('hose')
        for s in (-.07, .06): k.tube([Q(.31, s, 2.06), Q(.44, s * 1.3, 1.98), Q(.52, s * 1.5, 2.06), Q(.52, s, 2.18)], .014, mat, 5, tone, False)

    def build(self): self.hub(); [self.finger(i) for i in range(6)]


def weathered(part):
    t = R.uniform(.9, 1.12)
    return dict(hood=('grab', (1.55 * t, 1.36 * t, .92 * t)), claw=('grab', (1.5 * t, 1.46 * t, 1.36 * t)), edge=('grab', (1.55, 1.44, 1.18)), hub=('grab', (1.4, 1.28, 1.1)), rust=('metal', (.6, .3, .18)), bolt=('metal', (.2, .12, .09)), iron=('metal', (.24, .19, .17)), rod=('metal', (.62, .5, .36)), hose=('paint', (.03, .032, .036)), hole=('paint', (.03, .022, .018)))[part]


def fresh(part): return ('swing', dict(hood=YELLOW, claw=YELLOW, edge=(1.05, .66, .09), hub=(.62, .35, .04), rust=(.3, .31, .33), bolt=(.2, .205, .21), iron=(.16, .165, .17), rod=(1.1, 1.12, 1.15), hose=(.03, .03, .033), hole=(.05, .035, .01))[part])


# ── Двір сьогодні ─────────────────────────────────────────
def tyre(k, x, y, z, turn, tone):
    """Шина навантажувача плазом: профіль по колу й ґрунтозачепи ялинкою."""
    n = 26; prof = [(.36, .06), (.40, .02), (.60, 0), (.67, .06), (.68, .27), (.67, .48), (.60, .54), (.40, .52), (.36, .48)]; at = lambda t, r, h: np.array([x + math.cos(t) * r, y + math.sin(t) * r, z + h])
    for i in range(n):
        t0, t1 = turn + i / n * math.tau, turn + (i + 1) / n * math.tau; c = np.array(tone) * R.uniform(.88, 1.12)
        for (r0, h0), (r1, h1) in zip(prof, prof[1:] + prof[:1]): k.face([at(t1, r0, h0), at(t0, r0, h0), at(t0, r1, h1), at(t1, r1, h1)], 'concrete', c * (1.1 if h1 > .5 else .9))
    for i in range(20):
        t = turn + i / 20 * math.tau
        for h0, h1, sg in ((.03, .30, 1), (.24, .51, -1)):
            t0 = t + (0 if sg > 0 else .157); q = lambda e, r, h: at(t0 + sg * (h - h0) * .5 + e, r, h); a, b = 0, .15; c = np.array(tone) * R.uniform(.95, 1.25)
            k.face([q(a, .735, h0), q(b, .735, h0), q(b, .735, h1), q(a, .735, h1)], 'concrete', c); k.face([q(a, .66, h0), q(a, .735, h0), q(a, .735, h1), q(a, .66, h1)], 'concrete', c * .6); k.face([q(b, .735, h0), q(b, .66, h0), q(b, .66, h1), q(b, .735, h1)], 'concrete', c * .6); k.face([q(a, .66, h1), q(a, .735, h1), q(b, .735, h1), q(b, .66, h1)], 'concrete', c * .9)


def scrap(k):
    """Те, що лежить довкола на фото: дві шини, бетонні плити, іржаве корито, труби, гілля."""
    with k.thing(1.75, -.65): tyre(k, 1.72, -.62, 0, .2, (.25, .255, .25)); tyre(k, 1.8, -.7, .53, .9, (.28, .29, .27))
    slab = (1.02, 1.0, .95)
    for x, y, yaw, L, W, h in ((-3.0, 1.35, .08, 4.0, .62, .2), (-4.7, 2.5, 1.5, 2.6, .9, .17)): f = Frame((x, y), (math.cos(yaw), math.sin(yaw))); k.box(f, -L / 2, L / 2, -W / 2, W / 2, -.05, h, 'concrete', slab, skip='b'); [k.face([f(a, d, h + .004) for a, d in ((q, -W / 2), (q + .02, -W / 2), (q + .03, W / 2), (q, W / 2))], 'paint', (.06, .06, .05)) for q in (-L * .2, L * .22)]
    f = Frame((-2.7, -2.65), (.94, -.34)); t = (.68, .42, .29)
    with k.thing(-2.7, -2.65): k.box(f, -.62, .62, -.42, .42, .2, .74, 'metal', t, skip='t'); k.box(f, -.58, .58, -.38, .38, .6, .62, 'metal', (.16, .1, .07)); [k.box(f, a, a + .05, -.46, .46, .16, .8, 'metal', np.array(t) * .8) for a in (-.66, -.02, .6)]; [k.box(f, a, a + .1, -.4, .4, 0, .2, 'metal', (.2, .13, .1)) for a in (-.5, .4)]; k.tube([f(-.9, -.5, .12), f(1.0, -.62, .12)], .045, 'metal', 7, (.36, .22, .15))
    for p, q, r in (((-1.9, -4.1), (.9, -4.9), .06), ((-1.2, -4.5), (1.6, -3.9), .04), ((3.4, -2.6), (4.6, .4), .05)): k.tube([(*p, r), (*q, r + .04)], r, 'metal', 7, (.4, .25, .17))
    for x, y, lie in ((3.5, -3.6, 0), (4.15, -3.2, 0), (3.6, -4.5, 1)):
        with k.thing(x, y): c = (.3, .34, .36) if not lie else (.46, .28, .18); g = [(0, 0, 0), (0, 0, .29), (0, 0, .31), (0, 0, .58), (0, 0, .6), (0, 0, .88)]; k.tube([np.array([x, y, 0]) + (np.array(p) if not lie else np.array([p[2], .2 * p[2], .29])) for p in g], [.285, .285, .3, .3, .285, .285], 'metal', 14, c)
    for x0, y0, a, L in ((-2.2, 3.0, .5, 1.3), (1.3, 2.7, -.3, .9), (3.0, 3.2, 1.9, 1.6), (-5.6, -4.6, .2, 1.4), (.4, 6.4, 2.6, 1.2), (5.2, 5.2, 1.0, 1.1)):
        p = [np.array([x0 + math.cos(a + .2 * math.sin(s * 4)) * s * L, y0 + math.sin(a + .2 * math.sin(s * 4)) * s * L, .025 + .03 * math.sin(s * 3)]) for s in np.linspace(0, 1, 5)]; k.tube(p, [.022, .02, .016, .012, .006], 'bark2', 5, (.75, .66, .56), False); k.tube([p[2], p[2] + [math.cos(a + .8) * .3, math.sin(a + .8) * .3, .05]], [.012, .005], 'bark2', 4, (.75, .66, .56), False)
    # Знак радіації на жовтому пруті спирається на пелюстку; старий, іржавий, стоїть з другого боку.
    o, yellow, red = (.86, .5, .03), (.86, .5, .03), (.62, .05, .03); triangle(k, (-1.3, .98), np.array(POINTS['claw']) - np.array([-1.3, .98]), 1.72, .34, -.2, o, red, yellow); triangle(k, (.72, 1.25), np.array(POINTS['claw']) - np.array([.72, 1.25]), 1.0, .3, .06, (.34, .2, .13), (.1, .05, .03), (.3, .17, .11)); k.box(Frame((.72, 1.25), (.9, .4)), -.16, .16, -.13, .13, 0, .02, 'metal', (.36, .22, .15))
    for x, y in ((11.5, 8.2), (-10.5, -7.8)): triangle(k, (x, y), np.array(POINTS['yard' if x > 0 else 'store']) - np.array([x, y]), 1.35, .4, .1 * np.sign(x), yellow, red, yellow)


def crate(k):
    """Ящик, на якому лежить знахідка: у двох часах той самий, лише дошки посіріли."""
    x, y, z = PLACES['crate']; f = Frame((x, y), toward((x, y), 'claw')); w = np.array((1.15, .9, .62) if NEW else (1.15, 1.06, .94)); h = .27
    with k.thing(x, y):
        for i in range(5): z0 = .02 + i * (z - .02) / 5; k.box(f, -h, h, -h, h, z0, z0 + (z - .02) / 5 - .012, 'wood', w * R.uniform(.88, 1.1), skip='b')
        for a in (-h, h): [k.box(f, a - .025, a + .025, d - .025, d + .025, 0, z, 'wood', w * .8) for d in (-h, h)]
        k.box(f, -h - .02, h + .02, -h - .02, h + .02, z - .02, z, 'wood', w * 1.05)


def store(k):
    """Склад: зелений вагончик із дверима до двору. На фото він світліє між соснами праворуч від ківша."""
    x, y = PLACES['door']; f = Frame((x, y), toward((x, y), 'store')); L, W, H = 5.4, 2.5, 2.6; mat = 'clean' if NEW else 'metal'; c = np.array((.1, .24, .17) if NEW else (.86, .98, .84)); frame = IVORY if NEW else (.8, .76, .66); c0 = f(0, W / 2, 0)
    with k.thing(*c0[:2]):
        k.wall(f, -L / 2, L / 2, .3, H, mat, [(-.48, .48, .34, 2.3), (1.2, 2.2, 1.15, 1.95)], .07, tint=c, pane=lambda g, b0, b1, y0, y1, e: (k.quad(g, b0, b1, y0, y1, e, 'paint' if y0 > 1 else mat, ((.4, .28, .14) if NEW else (.04, .045, .05)) if y0 > 1 else (c * 1.25), .25 if NEW and y0 > 1 else 0), [k.quad(g, a, a + .05, y0, y1, e - .03, 'clean', frame) for a in (b0, (b0 + b1) / 2 - .025, b1 - .05)] if y0 > 1 else None))
        b = Frame(f(L / 2, W, 0)[:2], -f.a); k.wall(b, 0, L, .3, H, mat, (), .07, tint=c)
        for a, left in ((L / 2, True), (-L / 2, False)): k.face([f(a, 0, .3), f(a, W, .3), f(a, W, H), f(a, 0, H)][::1 if left else -1], mat, c)
        for a in np.arange(-L / 2 + .15, L / 2, .3):  # профіль стін
            if not (-.7 < a < .55 or 1.0 < a < 2.25): k.box(f, a, a + .12, -.03, 0, .34, H - .05, mat, c * .93, skip='kb')
            k.box(b, a + L / 2, a + L / 2 + .12, -.03, 0, .34, H - .05, mat, c * .93, skip='kb')
        n = 7; arc = [(d, H + .42 * math.sin(math.pi * i / n)) for i, d in enumerate(np.linspace(-.18, W + .18, n + 1))]
        for (d0, z0), (d1, z1) in zip(arc, arc[1:]): q = [f(-L / 2 - .15, d0, z0), f(L / 2 + .15, d0, z0), f(L / 2 + .15, d1, z1), f(-L / 2 - .15, d1, z1)]; k.face(q, mat, (.5, .51, .52) if NEW else (.85, .66, .55)); k.face([p - [0, 0, .03] for p in q][::-1], mat, (.2, .2, .2))
        for a, s in ((-L / 2 - .02, -1), (L / 2 + .02, 1)): v = [f(a, d, z) for d, z in arc]; k.face(v if s < 0 else v[::-1], mat, c * .9)
        for a in (-L / 2 + .3, 0, L / 2 - .3): k.box(f, a - .2, a + .2, .1, W - .1, 0, .3, 'concrete', (.9, .9, .86), skip='b')
        k.box(f, -.7, .7, -.75, -.02, 0, .17, 'wood', (.95, .75, .52) if NEW else (.6, .55, .47)); k.box(f, .28, .36, -.0, .05, 1.2, 1.24, 'clean', STEEL); k.box(f, -.56, .56, -.05, .0, 2.3, 2.38, 'clean', frame)


def garages(k):
    """Гаражі служби за планом: довгі корпуси з рядом воріт."""
    for ring in PLAN['buildings']:
        q = np.array(ring); c = q.mean(0); poly = Polygon(q); area = poly.area
        if math.hypot(*c) > 210: continue
        e = max(range(len(q)), key=lambda i: math.dist(q[i], q[(i + 1) % len(q)])); H = 7.2 if area > 2000 else 4.6 if area > 250 else 3.2; mat, tone = ('concrete', (1.35, 1.34, 1.28)) if NEW else ('concrete', (1.5, 1.48, 1.4)); near = poly.distance(Point(0, 0)) < 75; k.cell = 3 if near else None
        with k.thing(*c):
            k.prism([tuple(p) for p in q], 0, H, mat, 'concrete', tone); k.prism([tuple(p) for p in np.array(poly.buffer(.22, join_style=2).exterior.coords)[:-1]], H - .35, H + .12, mat, 'concrete', np.array(tone) * (.72 if not NEW else .8))
            if not near: continue
            ccw = poly.exterior.is_ccw; n = len(q)
            for i in range(n):
                p, r = (q[i], q[(i + 1) % n]) if ccw else (q[(i + 1) % n], q[i]); L = math.dist(p, r)
                if L < 8: continue
                f = Frame(p, (r[0] - p[0], r[1] - p[1])); m = int((L - 1.2) / 5.2); off = (L - m * 5.2) / 2
                for j in range(m):
                    a = off + j * 5.2 + .8; w, h = 3.6, min(3.6, H - .9); door = np.array([(.1, .27, .33), (.12, .3, .2), (.1, .27, .33)][j % 3]) if NEW else np.array([(.8, .72, .56), (.6, .78, .7), (.85, .56, .4)][j % 3])
                    ajar = (j * 7 + i * 3) % 5 == 1; k.box(f, a - .12, a + w + .12, -.05, 0, 0, h + .14, mat, np.array(tone) * .7, skip='kb'); k.quad(f, a, a + w, .02, h, -.06, 'paint', (.022, .02, .018)) if ajar else None
                    for s in (0, 1):
                        b0, b1 = a + s * w / 2 + .02, a + (s + 1) * w / 2 - .02
                        if ajar: g = Frame(f(a if s == 0 else a + w, -.08, 0)[:2], -f.d + f.a * (-.25 if s == 0 else .25)); k.box(g, 0, w / 2, -.03, .03, .05, h, 'clean' if NEW else 'metal', door, skip='b')
                        else: k.box(f, b0, b1, -.1, -.05, .05, h, 'clean' if NEW else 'metal', door, skip='kb'); [k.box(f, b0 + .08, b1 - .08, -.12, -.1, z, z + .1, 'clean' if NEW else 'metal', door * .75, skip='k') for z in (.5, h * .55, h - .4)]
                    if H > 5: k.box(f, a, a + w, -.04, 0, H - 2.0, H - .8, 'paint', (.14, .17, .2) if NEW else (.035, .04, .045), skip='k'); [k.box(f, b, b + .07, -.07, -.04, H - 2.0, H - .8, 'clean', IVORY if NEW else (.4, .38, .34), skip='k') for b in np.linspace(a, a + w - .07, 4)]


# ── Двір тоді ─────────────────────────────────────────────
def wheel(k, f, a, d, r, w, hub=IVORY, out=1):
    """Колесо: шина, скат і маточина з боку `out`."""
    k.tube([f(a, d - w / 2, r), f(a, d - w / 2 + .05, r), f(a, d + w / 2 - .05, r), f(a, d + w / 2, r)], [r * .92, r, r, r * .92], 'paint', 18, (.028, .028, .03)); s = d + out * (w / 2 + .006); k.tube([f(a, s, r), f(a, s + out * .03, r)], [r * .56, r * .5], 'clean', 14, hub); k.tube([f(a, s, r), f(a, s + out * .08, r)], r * .2, 'clean', 10, np.array(hub) * .6)


def lorry(k, x, y, yaw, cab, load):
    """ЗІЛ-130: лобата кабіна, світлі ґрати, дощатий кузов."""
    f = Frame((x, y), (math.cos(yaw), math.sin(yaw))); cab = np.array(cab); pale = (.82, .82, .78); glass = (.13, .16, .18)
    with k.thing(x, y):
        [k.box(f, -3.2, 3.0, d - .06, d + .06, .62, .86, 'clean', DARK) for d in (-.42, .42)]; [wheel(k, f, a, s * d, .5, w, out=s) for s in (-1, 1) for a, d, w in ((2.15, .95, .26), (-1.65, .9, .5))]; k.box(f, -1.75, -1.55, -.8, .8, .42, .58, 'clean', DARK); k.box(f, 2.08, 2.22, -.8, .8, .42, .55, 'clean', DARK)
        # Капот вужчий за крила й заокруглений.
        prof = [(-.66, .95), (-.66, 1.36), (-.5, 1.55), (-.2, 1.63), (.2, 1.63), (.5, 1.55), (.66, 1.36), (.66, .95)]; P = lambda a, q, n=1.0, dz=0.0: f(a, q[0] * n, q[1] + dz)
        for u, v in zip(prof, prof[1:]): k.face([P(1.2, v, 1.12, .06), P(1.2, u, 1.12, .06), P(2.95, u, .92, -.05), P(2.95, v, .92, -.05)][::-1], 'clean', cab)
        k.face([P(2.95, q, .92, -.05) for q in prof], 'clean', pale); [k.box(f, 2.95, 2.98, -.5, .5, z, z + .045, 'paint', DARK, skip='l') for z in np.arange(1.0, 1.42, .1)]
        for s in (-1, 1):
            g = [(1.35, 1.0), (1.45, 1.17), (1.8, 1.24), (2.5, 1.24), (2.92, 1.1), (3.02, .8)]
            for (a0, z0), (a1, z1) in zip(g, g[1:]): v = [f(a0, s * .58, z0), f(a1, s * .58, z1), f(a1, s * 1.2, z1), f(a0, s * 1.2, z0)]; k.face(v if s > 0 else v[::-1], 'clean', cab); k.face([p - [0, 0, .04] for p in (v[::-1] if s > 0 else v)], 'clean', cab * .5); v = [f(a0, s * 1.2, z0), f(a1, s * 1.2, z1), f(a1, s * 1.2, z1 - .16), f(a0, s * 1.2, z0 - .16)]; k.face(v if s > 0 else v[::-1], 'clean', cab)
            c = f(2.99, s * .82, .97); k.tube([c, c + f.a * .05], .13, 'clean', 14, pale); k.tube([c + f.a * .05, c + f.a * .056], .105, 'paint', 14, (1.2, 1.15, 1.0))
            k.box(f, .1, 1.3, *sorted((s * .72, s * 1.2)), .52, .6, 'clean', DARK)
        k.box(f, 3.06, 3.18, -1.15, 1.15, .56, .78, 'clean', pale)
        # Кабіна.
        lo, hi = [(-.35, 1.0), (1.22, 1.0)], [(-.3, 2.3), (.92, 2.3)]; w0, w1 = 1.02, .9
        for s in (-1, 1):
            v = [f(-.35, s * w0, .82), f(1.25, s * w0, .82), f(1.25, s * w0, 1.62), f(.92, s * w1, 2.3), f(-.3, s * w1, 2.3), f(-.35, s * w0, 1.62)]; k.face(v if s < 0 else v[::-1], 'clean', cab); v = [f(.0, s * (w0 + .008), 1.64), f(1.08, s * (w0 + .008), 1.64), f(.84, s * (w1 + .03), 2.16), f(.0, s * (w1 + .03), 2.16)]; k.face(v if s < 0 else v[::-1], 'paint', glass, .1); k.box(f, -.02, .0, *sorted((s * w0, s * (w0 + .014))), .9, 1.62, 'paint', cab * .4); k.box(f, .06, .2, *sorted((s * w0, s * (w0 + .04))), 1.45, 1.49, 'clean', pale)
        v = [f(1.25, -w0, 1.62), f(1.25, w0, 1.62), f(.92, w1, 2.3), f(.92, -w1, 2.3)]; k.face(v, 'clean', cab); [k.face([f(1.262, d0, 1.68), f(1.262, d1, 1.68), f(.965, d1 * .9, 2.24), f(.965, d0 * .9, 2.24)], 'paint', glass, .1) for d0, d1 in ((-.94, -.03), (.03, .94))]; k.face([f(-.35, w0, .82), f(-.35, -w0, .82), f(-.3, -w1, 2.3), f(-.3, w1, 2.3)], 'clean', cab); k.face([f(1.25, -w0, .82), f(1.25, w0, .82), f(1.25, w0, 1.62), f(1.25, -w0, 1.62)], 'clean', cab)
        k.box(f, -.32, .96, -w1, w1, 2.28, 2.36, 'clean', cab * 1.05); k.quad(Frame(f(-.36, .5, 0)[:2], -f.d), 0, 1.0, 1.7, 2.1, -.01, 'paint', glass)
        wood = np.array((.36, .5, .38)); a0, a1 = -3.75, -.5; k.box(f, a0, a1, -1.24, 1.24, 1.06, 1.16, 'wood', (.85, .66, .46))
        for i in range(3): z = 1.17 + i * .2; [k.box(f, a0, a1, d, d + .04, z, z + .185, 'clean', wood * R.uniform(.9, 1.1), skip='b') for d in (-1.25, 1.21)]; [k.box(f, a, a + .04, -1.21, 1.21, z, z + .185, 'clean', wood * R.uniform(.9, 1.1), skip='b') for a in (a0, a1 - .04)]
        if load:
            for i, (d, z) in enumerate([(q * .4 - 1.0, 1.34) for q in range(6)] + [(q * .4 - .8, 1.68) for q in range(5)] + [(q * .4 - .4, 2.0) for q in range(3)]): log(k, f(a0 - .35 + (i % 3) * .08, d, z), f(a1 - .1, d, z), .175)


def log(k, p, q, r):
    k.tube([p, q], [r, r * .92], 'bark2', 10, (1.0, .9, .8), False); d = (np.array(q) - p) / math.dist(p, q)
    for c, s, R_ in ((np.array(p), -1, r), (np.array(q), 1, r * .92)): x = np.cross([0, 0, 1.0], d); x /= np.linalg.norm(x); A = np.linspace(0, math.tau, 11)[:-1]; k.face([c + d * s * .004 + (x * math.cos(t) + np.array([0, 0, 1.0]) * math.sin(t)) * R_ for t in A], 'wood', (1.5, 1.15, .75), normal=d * s); k.face([c + d * s * .008 + (x * math.cos(t) + np.array([0, 0, 1.0]) * math.sin(t)) * R_ * .45 for t in A], 'wood', (1.1, .75, .45), normal=d * s)


TURN = math.radians(78); TIP = (0.0, 0.0, 12.0); LIFT = 1.62  # проміжок між пелюстками дивиться на точку біля ківша; гак крана; на стільки піднято грейфер


def crane(k):
    """Пневмоколісний кран із ґратчастою стрілою: такі й працювали з грейферами."""
    x, y = 4.0, -8.6; yaw = math.atan2(TIP[1] - y, TIP[0] - x); f = Frame((x, y), (math.cos(yaw), math.sin(yaw))); g = Frame((x, y), (math.cos(yaw + .5), math.sin(yaw + .5))); body = np.array((.88, .27, .03)); grey = (.3, .31, .32)
    with k.thing(x, y):
        k.box(g, -2.3, 2.3, -.75, .75, .75, 1.15, 'clean', grey); [wheel(k, g, a, s * 1.12, .62, .42, (.75, .4, .04), s) for a in (-1.6, 1.6) for s in (-1, 1)]; [k.box(g, a - .12, a + .12, -1, 1, .52, .72, 'clean', DARK) for a in (-1.6, 1.6)]
        for a in (-2.3, 2.15): [k.box(g, a, a + .15, *sorted((s * .7, s * 1.9)), .82, .98, 'clean', grey) for s in (-1, 1)]; [k.tube([g(a + .07, s * 1.85, .05), g(a + .07, s * 1.85, .9)], .06, 'clean', 8, STEEL) for s in (-1, 1)]; [k.box(g, a - .15, a + .3, s * 1.85 - .2, s * 1.85 + .2, 0, .06, 'clean', DARK) for s in (-1, 1)]
        k.ring(f, (0, 0), 0, .72, 1.12, 1.32, 'clean', 18, DARK)
        k.box(f, -2.7, .55, -1.35, 1.35, 1.32, 1.5, 'clean', DARK); k.box(f, -2.7, -.5, -1.3, 1.3, 1.5, 2.95, 'clean', body); k.box(f, -2.78, -2.5, -1.2, 1.2, 1.4, 2.4, 'clean', np.array(body) * .8); [k.box(f, a, a + .06, -1.32, -1.3, 1.8, 2.6, 'paint', DARK) for a in np.arange(-2.3, -.8, .16)]
        # Кабіна машиніста попереду праворуч.
        c0, c1, d0, d1 = -.5, .75, -1.35, -.35; k.box(f, c0, c1, d0, d1, 1.5, 2.15, 'clean', body); k.box(f, c0, c1 + .08, d0 - .05, d1 + .05, 3.1, 3.2, 'clean', IVORY); [k.box(f, a, a + .06, d, d + .06, 2.15, 3.1, 'clean', body) for a in (c0, c1 - .06) for d in (d0, d1 - .06)]; k.box(f, c0 + .03, c1 - .03, d0 + .03, d1 - .03, 2.16, 3.08, 'paint', (.12, .15, .17), glow=.08)
        # Стріла: чотири пояси й розкоси, вгорі блок.
        foot = f(.55, .25, 1.75); tip = np.array(TIP) + [0, 0, .25]; ax = tip - foot; L = np.linalg.norm(ax); ax /= L; side = f.d; up = np.cross(side, ax); up *= np.sign(up[2]); n = 13; W = lambda t: .16 + .3 * min(1, t * 6, (1 - t) * 5); C = ((-1, -1), (1, -1), (1, 1), (-1, 1)); node = lambda i, u, v: foot + ax * L * i / n + (side * u + up * v) * W(i / n)
        for i in range(n):
            for q in range(4): u, v = C[q]; u2, v2 = C[(q + 1) % 4]; k.tube([node(i, u, v), node(i + 1, u, v)], .042, 'clean', 5, body, False); k.tube([node(i, *((u, v) if i % 2 else (u2, v2))), node(i + 1, *((u2, v2) if i % 2 else (u, v)))], .022, 'clean', 4, body, False); k.tube([node(i, u, v), node(i, u2, v2)], .02, 'clean', 4, body, False)
        k.tube([tip - side * .2, tip + side * .2], .26, 'clean', 14, DARK)
        # Двонога стійка й канати до гака.
        m = f(-1.9, .1, 5.0); [k.tube([f(a, d, 2.95), m + side * d * .3], .055, 'clean', 6, body, False) for a in (-2.5, -.8) for d in (-.8, .8)]; [k.tube([m + side * d, tip + side * d * .5], .016, 'paint', 4, DARK, False) for d in (-.18, .18)]


def hanging(k):
    """Усе, що гойдається на гаку: канат, гак, грейфер. Їде окремою сіткою."""
    n0 = len(k.faces); o = np.array([0, 0, LIFT]); Grab(k, 0, 0, LIFT, TURN, .34, fresh).build(); hook = o + [0, 0, 3.12]; k.tube([hook, hook + [0, 0, .12], hook + [0, 0, .5], hook + [0, 0, .62]], [.05, .16, .16, .08], 'swing', 12, RED); [k.tube([hook + [d, 0, .55], np.array(TIP) + [d, 0, .1]], .018, 'swing', 5, DARK, False) for d in (-.09, .09)]
    return len(k.faces) - n0


def yard(k):
    lorry(k, 6.6, .4, math.radians(96), (.16, .4, .52), True); lorry(k, -23.4, 8.2, math.radians(22), (.42, .5, .3), False); crane(k)
    # Штабель колод, які кран перекидає в кузов.
    base = np.array([-4.6, -3.6]); d = np.array([.5, -.86]); s = np.array([.86, .5])
    with k.thing(*(base + d * .4)):
        for r, m in enumerate((4, 3, 2)):
            for i in range(m): c = base * [1, 1] + np.array([2.2, -1.4]) + s * ((i - (m - 1) / 2) * .37); log(k, (*(c - d * 1.5), .18 + r * .32), (*(c + d * 1.5), .18 + r * .32), .18)
    # Пожежний щит біля складу і бочка з піском: на такому дворі без них не можна.
    x, y = -5.0, -13.6; f = Frame((x, y), toward((x, y), 'store'))
    with k.thing(x, y):
        [k.box(f, a - .04, a + .04, .02, .1, 0, 2.0, 'wood', (.9, .7, .48)) for a in (-.65, .65)]; k.box(f, -.75, .75, -.02, .02, .85, 1.85, 'clean', RED); k.tube([f(-.45, -.08, 1.0), f(-.45, -.08, 1.7)], .018, 'wood', 6, (1.1, .85, .58)); k.box(f, -.55, -.35, -.09, -.07, .92, 1.16, 'clean', STEEL); k.tube([f(.0, -.12, 1.3), f(.0, -.12, 1.62)], [.02, .15], 'clean', 12, (.75, .06, .04)); k.tube([f(.45, -.08, .98), f(.45, -.08, 1.72)], .02, 'clean', 6, (.75, .06, .04))


def paths(k):
    """Дорога поза картою землі."""
    for q in PLAN['roads']:
        line = LineString(q).intersection(box(-300, -300, 300, 300)); lines = getattr(line, 'geoms', [line])
        for g in lines:
            if g.length < 14: continue
            for a, b in zip(along(g, 0, g.length - 1, 12), along(g, 12, g.length - 1, 12)):
                if max(abs(a.o[0] - GX), abs(a.o[1] - GY)) > GS * .455: k.face([a(0, -3, .02), b(0, -3, .02), b(0, 3, .02), a(0, 3, .02)], 'paint', (.1, .1, .105) if NEW else (.2, .2, .19))


def objects(old, young):
    k = Things(9, 1.5); bark = Trunks(R); k.cell = None; paths(k); k.cell = 3; garages(k); k.cell = 1.3; store(k); crate(k); nx, ny = PLACES['notice']
    f = Frame((nx, ny), toward((nx, ny), 'lane'))
    with k.thing(nx, ny): k.box(f, -.36, .36, -.275, -.245, 1.0, 1.98, 'wood', (1.0, .8, .56) if NEW else (.72, .67, .6)); [k.box(f, -.36, .36, -.25, -.2, z, z + .07, 'wood', (.7, .55, .4)) for z in (1.12, 1.78)]
    grown = 1 if NEW else 1.12
    for i, (x, y, h, r) in enumerate(old): close = Point(x, y).distance(WAYS) < 11; bark.add(x, y, h * grown * .82, r * (1 if NEW else 1.14) if i else .23, 0 if i == 0 else R.uniform(0, .008), sides=8 if close else 5, step=1.7 if close else 4, wrap=1 if r < .2 else 2)
    for x, y, h, r in young: bark.add(x, y, h * .82, r, R.uniform(0, .03), sides=6 if Point(x, y).distance(WAYS) < 9 else 4, step=2.4, wrap=1, tint=1.08, top=.45)
    if NEW: hanging(k); yard(k)
    else:
        with k.thing(0, 0): Grab(k, 0, 0, -.01, TURN, 0, weathered).build()
        scrap(k)
    out = gather(k); b = bark.arrays(); extra = out.pop('bark2', None)
    if extra: n = len(b['pos']); b = {q: np.concatenate([b[q], extra[q] + (n if q == 'idx' else 0)]) for q in b}
    out['bark'] = b; np.savez(OUT / f'kiv-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', {m: len(d['idx']) for m, d in out.items()}, sum(len(d['idx']) for d in out.values()))


# ── Знахідка й сліди ──────────────────────────────────────
def props():
    """Маніпула лазерного апарата: кремовий корпус, рубінове віконце, кабель кільцями — і рівні рядки спалахів на землі."""
    k = Kit(5); x, y, z = PLACES['crate']; f = Frame((x, y), toward((x, y), 'claw')); cream, chrome, dark, ruby = (.82, .72, .55), (.8, .78, .72), (.09, .085, .09), (1.0, .05, .09)
    # Вилка-підставка, на ній маніпула боком до глядачки: ручка вниз, носик угору ліворуч.
    P = lambda a, d, h: f(a, d, z + h); k.box(f, -.2, .2, -.11, .11, z, z + .022, 'paint', dark, glow=.04)
    for a in (-.07, .1): k.box(f, a - .012, a + .012, -.035, .035, z + .02, z + .2 + a * .45, 'paint', chrome, glow=.1)
    ax = np.array([-.93, .36]); ax /= np.linalg.norm(ax); up = np.array([ax[1], -ax[0]]); up = up if up[1] > 0 else -up; c = np.array([.03, .285]); B = lambda s, u, d=0.0: P(*(lambda q: (q[0], d, q[1]))(c + ax * s + up * u))
    # Корпус обертання вздовж осі: хвіст, груди, шийка.
    body = [(-.2, .02), (-.195, .05), (-.16, .068), (-.05, .078), (.06, .076), (.13, .062), (.17, .05)]; k.tube([B(s, 0) for s, _ in body], [r for _, r in body], 'paint', 22, cream, glow=.12)
    for s, r in ((-.165, .071), (.135, .066), (.172, .055)): k.tube([B(s, 0), B(s + .016, 0)], r, 'paint', 22, chrome, glow=.16)
    k.tube([B(.186, 0), B(.25, 0)], [.05, .042], 'paint', 20, dark, glow=.04); k.tube([B(.25, 0), B(.262, 0)], .047, 'paint', 20, chrome, glow=.16); k.tube([B(.262, 0), B(.292, 0)], [.04, .036], 'paint', 18, ruby, glow=1)
    # Дві дужки, що тримають рівну відстань до шкіри.
    for d in (-.05, .05): k.tube([B(.2, -.02, d), B(.3, -.035, d * 1.05), B(.36, -.03, d)], .0065, 'paint', 7, chrome, glow=.16); k.tube([B(.355, -.03, d), B(.372, -.03, d)], .012, 'paint', 9, cream, glow=.1)
    # Ручка з гашеткою.
    g0, g1 = B(-.075, -.05), B(-.13, -.25); k.tube([g0, g0 + (g1 - g0) * .5, g1, g1 + (g1 - g0) * .05], [.043, .037, .044, .03], 'paint', 16, cream, glow=.12); k.tube([B(-.02, -.07), B(-.045, -.125)], [.016, .02], 'paint', 10, ruby, glow=.5); k.tube([B(.0, -.075), B(-.02, -.15), B(-.09, -.17)], .0065, 'paint', 6, chrome, glow=.14, caps=False)
    # Табло згори й лампочка «готово».
    k.box(Frame(B(-.1, .07)[:2], f.a), -.05, .05, -.035, .035, B(-.1, .07)[2] - .005, B(-.1, .07)[2] + .03, 'paint', dark, glow=.05); k.tube([B(-.085, .1), B(-.083, .112)], .014, 'paint', 10, (.15, 1.0, .3), glow=.8)
    # Кабель: з ручки кільцями на кришку й з ящика на землю.
    e = g1 + (g1 - g0) * .05; r = np.random.default_rng(3); coil = [e, e + [0, 0, -.02]]
    for t in np.linspace(0, math.tau * 2.2, 40): coil.append(P(.12 + math.cos(t) * (.105 + t * .002), .1 + math.sin(t) * .09, .022 + t * .0022))
    drop = P(.3, .02, .0); coil += [P(.24, .06, .03), drop + [0, 0, .012], P(.335, 0, -.12), P(.35, -.02, -.42), P(.36, -.06, -z + .02), P(.52, -.2, -z + .015), P(.6, -.42, -z + .015)]; k.tube(coil, .011, 'paint', 7, (.12, .115, .12), glow=.03, caps=False)
    # Сліди: рівні рядки рубінових віконець — хтось пробував лазер на моху.
    way = LineString([(-9.0, -11.8), (-7.0, -8.0), (-5.2, -3.6), (-4.3, -.6), (-3.1, 2.9), (-1.9, 3.1), (-.75, 2.0)])
    for i, s in enumerate(np.arange(0, way.length, .42)):
        p, q = way.interpolate(s), way.interpolate(min(way.length, s + .3)); q = q if s < way.length - .3 else Point(0, 0); h = Frame((p.x, p.y), (q.x - p.x, q.y - p.y)); fade = r.uniform(.2, .36); deck = .2 if box(-5, 1.0, -1, 1.7).contains(p) else 0
        for d in (-.13, 0, .13):
            ring = [h(a, d + b, deck + .024) for a, b in ((-.052, -.03), (-.035, -.045), (.035, -.045), (.052, -.03), (.052, .03), (.035, .045), (-.035, .045), (-.052, .03))]; k.face(ring, 'paint', (.95, .09, .1), fade, normal=(0, 0, 1))
    P_, N_, U, T_, I = [], [], [], [], []
    for m, p, n_, uv, c_, glow in k.faces: b = len(P_); P_ += list(p); N_ += [n_] * len(p); U += list(uv); T_ += [(*c_, glow)] * len(p); I += [(b, b + j, b + j + 1) for j in range(1, len(p) - 1)]
    np.savez(OUT / 'kiv-props.npz', **{'props/laser/pos': np.array(P_), 'props/laser/nor': np.array(N_, float), 'props/laser/uv': np.array(U), 'props/laser/tint': np.array(T_), 'props/laser/idx': np.array(I)}); print('маніпула', len(I))


# ── Ґрунт, світло, пакунок ────────────────────────────────
def build():
    out, old, young = overgrown() if not NEW else working(); a = np.array(out); np.save(OUT / f'kiv-plants-{EPOCH}.npy', a); r = np.random.default_rng(3)
    road = PLACE.raster(ROADS.buffer(3.1, cap_style=2)); lane = PLACE.raster(unary_union([TRACKS.buffer(1.7, cap_style=2), YARD])); n = nd.gaussian_filter(r.normal(size=road.shape), 3); n /= n.std(); n2 = nd.gaussian_filter(r.normal(size=road.shape), 9); n2 /= n2.std()
    # Сьогодні двір прозирає крізь листя лише латками.
    m = np.maximum(nd.gaussian_filter(road, .8) + .12 * n * nd.gaussian_filter(road, 2.4), nd.gaussian_filter(lane, 1.6) * np.clip(.27 + .13 * n + .12 * n2, 0, .62)) if not NEW else np.maximum(nd.gaussian_filter(road, .8), nd.gaussian_filter(lane, 1.1) * (.96 + .05 * n))
    Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8')).convert('RGB').save(OUT / f'kiv-mask-{EPOCH}.webp', quality=84, method=6)
    print('рослин', len(a), dict(zip(KINDS, np.bincount(a[:, 0].astype(int), minlength=len(KINDS)).tolist())), 'стовбурів', len(old), len(young)); objects(old, young)
    if not NEW: props()


def pack(game): d = np.load(OUT / 'kiv-props.npz'); PLACE.pack(game, {k: d[k] for k in d.files}, dict(tip=[TIP[0], TIP[2], -TIP[1]]))


cmd = sys.argv[2]
if cmd == 'build': build()
elif cmd == 'bake':
    PLACE.bake(sys.argv[3], int(sys.argv[4]), EPOCH)
    if sys.argv[3] == 'near': PLACE.mend(EPOCH)
else: pack(sys.argv[3])
