"""Блочний щит керування: сьогодні (`now`, за фото четвертого) і зміна триває (`then`, за фото третього, його близнюка).

    python tools/zone_assets/shchyt.py <тека> build now|then
    python tools/zone_assets/shchyt.py <тека> bake <розмір> <зразків> now|then
    python tools/zone_assets/shchyt.py <тека> pack <тека гри>

Осі — метри: нуль — середина дуги щита, y від неї до панелей, x праворуч уздовж зали, z угору. Кут — від y за
годинниковою. Креслення зали у відкритому доступі нема, тож розміри знято з двох фото за перспективою.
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
from textures_shchyt import A as SHEET, GEAR  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'; NEW = EPOCH == 'then'
PLACES = json.loads((HERE / '../../src/features/zone/locations/shchyt/places.json').read_text())
SIZES.update(bare=4, marble=3, steel=2, slab=4, white=1, ceiling=3, veneer=2, gear=1, screen=1, channels=1, selsyn=1)
X0, Y0, X1, Y1 = PLACES['hall']; TOP = PLACES['ceiling'][EPOCH]; PLATES = PLACES['plates']; ARC = PLACES['arc']; R0 = ARC['r']; CREASE = ARC['crease']; LEAN = math.radians(ARC['lean']); SLOPE = ARC['slope']; DESK = PLACES['desk']; COLUMNS = PLACES['columns']; HALF, DEEP = PLACES['column']; BOARD, DISC, MIDST = PLACES['board']
WORLD = Frame((0, 0), (1, 0)); BACK, FRONT, LEFT, RIGHT = Frame((X1, Y0), (-1, 0)), Frame((X0, Y1), (1, 0)), Frame((X0, Y0), (0, 1)), Frame((X1, Y1), (0, -1))
PANEL = (.31, .335, .30) if NEW else (1.0, 1.0, .98); BODY = (.255, .305, .355) if NEW else (.80, .98, 1.18); FACE = (.31, .345, .34) if NEW else (.94, .97, .95); SHELL = 'white' if NEW else 'steel'; DARK = (.10, .105, .10) if NEW else (.13, .11, .085); STEEL = (.66, .68, .70); RUST = (.26, .15, .10)
R = np.random.default_rng(61 if NEW else 60)
rad = math.radians


def arc(angle, r=0.0):
    """Рамка, що дивиться з дуги на оператора: a — праворуч, d — від нього до панелей; нуль d — на відстані r."""
    t = rad(angle); return Frame((math.sin(t) * r, math.cos(t) * r), (math.cos(t), -math.sin(t)))


class Tilt:
    """Похила площина на рамці: a — вздовж, s — углиб, t — вгору по схилу. `lean` > 0 — верх нависає на оператора."""

    def __init__(self, f, d, z, lean): self.f, self.d, self.z, self.c, self.s = f, d, z, math.cos(lean), math.sin(lean)

    def __call__(self, a, s, t): return self.f(a, self.d + s * self.c - t * self.s, self.z + t * self.c + s * self.s)


# ── Прилади ───────────────────────────────────────────────
def spot(name): x, y, w, h = GEAR[name]; e = 1.0; return (x + e) / SHEET, 1 - (y + h - e) / SHEET, (x + w - e) / SHEET, 1 - (y + e) / SHEET


def print_(k, f, name, a, z, w, h, d, mat='gear', tint=1.0): u0, v0, u1, v1 = spot(name); k.face([f(a - w / 2, d, z), f(a + w / 2, d, z), f(a + w / 2, d, z + h), f(a - w / 2, d, z + h)], mat, tint, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def device(k, f, name, a, z, w, h, out=.025, mat='gear', gone=0.0, tint=None):
    """Прилад, що виступає з панелі на `out`; сьогодні з імовірністю `gone` на його місці діра."""
    if not NEW and R.random() < gone: print_(k, f, f'hole{0 if w > h * .7 else 1}' if w < h * 1.4 else 'hole2', a, z, w, h, -.003); return
    k.box(f, a - w / 2, a + w / 2, -out, 0, z, z + h, 'paint', tint or DARK, skip='fk'); print_(k, f, name, a, z, w, h, -out, mat if NEW else 'gear')


def seam(k, f, a, z0, z1): k.quad(f, a - .004, a + .004, z0, z1, -.0015, 'paint', np.array(PANEL) * .35 if NEW else (.16, .13, .10))


# ── Панелі ────────────────────────────────────────────────
def wall(k):
    a0, a1 = PLACES['map'][1], ARC['to']; n = ARC['facets']; step = (a1 - a0) / n; w = R0 * math.tan(rad(step / 2)); r = np.random.default_rng(7)
    for i in range(n):
        f = arc(a0 + step * (i + .5), R0); g = Tilt(f, 0, CREASE, LEAN); t = np.array(PANEL) * r.uniform(.95, 1.05)
        k.quad(f, -w, w, .10, CREASE, 0, SHELL, t); k.quad(f, -w, w, 0, .10, .02, 'paint', DARK)
        q = w * (1 - SLOPE * math.sin(LEAN) / R0); k.face([g(-w, 0, 0), g(w, 0, 0), g(q, 0, SLOPE), g(-q, 0, SLOPE)], SHELL, t * .97); k.face([g(-q, 0, SLOPE), g(q, 0, SLOPE), g(q, .3, SLOPE), g(-q, .3, SLOPE)], SHELL, t * .8)
        seam(k, f, -w, .1, CREASE); seam(k, g, -w, 0, SLOPE); k.quad(f, -w, w, CREASE - .006, CREASE + .004, -.002, 'paint', DARK)
        # Верх: світлові табло мнемосхеми.
        kind = r.random()
        if kind < .58: device(k, g, f'mimic{r.integers(4)}', 0, .56, .56, 1.20, .03, 'screen', .02)
        elif kind < .80: device(k, g, f'slim{r.integers(2)}', -.145, .56, .27, 1.20, .03, 'screen', .02); device(k, g, f'slim{r.integers(2)}', .145, .56, .27, 1.20, .03, 'screen', .02) if r.random() < .7 else None
        elif kind < .94: device(k, g, 'small', 0, .82, .54, .74, .03, 'screen', .05)
        # Під табло — ряд сигналів, як на фото третього.
        if r.random() < .8: device(k, g, ('lamps', 'strip', 'lamps')[r.integers(3)], 0, .22, .50, .19, .02, 'screen', .05)
        # Низ: сигнали, самописці, прилади.
        if i == 1: device(k, f, 'tv', 0, 1.56, .46, .46, .05, 'screen', 0); device(k, f, 'twin0', 0, 1.06, .30, .30, .03, gone=.4); continue
        if i == 11: device(k, f, 'strip', 0, 2.24, .44, .16, .02, 'screen')
        elif r.random() < .86: device(k, f, f'alarm{r.integers(3)}', 0, 2.18, .44, .29, .02, 'screen', .03)
        kind = r.random(); z = 1.62
        if kind < .42: [device(k, f, f'rec{r.integers(3)}', a, z, .165, .37, .05, gone=.34) for a in ((-.185, 0, .185) if r.random() < .5 else (-.12, .12))]
        elif kind < .74: device(k, f, f'twin{r.integers(2)}', -.11, z + .03, .31, .31, .03, gone=.2); device(k, f, f'rec{r.integers(3)}', .17, z, .165, .37, .05, gone=.34)
        elif kind < .92: device(k, f, 'strip', 0, z + .22, .46, .15, .02, 'screen', .1); device(k, f, f'twin{r.integers(2)}', 0, z - .12, .30, .30, .03, gone=.25)
        kind = r.random(); z = 1.10
        if kind < .45: [device(k, f, f'rec{r.integers(3)}', a, z, .15, .33, .05, gone=.3) for a in (-.17, 0, .17)]
        elif kind < .8: [device(k, f, 'dial', a, y, .15, .15, .03, gone=.3) for a in (-.18, 0, .18) for y in (z, z + .18)]
        k.quad(f, -.23, .23, .22, .226, -.002, 'paint', DARK); k.quad(f, -.23, .23, .88, .886, -.002, 'paint', DARK); k.box(f, .17, .20, -.02, 0, .50, .56, 'paint', DARK, skip='k')
    # Годинник на панелі, як на третьому щиті.
    f = arc(PLACES['clock'], R0 - .012); u0, v0, u1, v1 = spot('clock'); g = Tilt(f, 0, CREASE, LEAN); P = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, 25)[:-1]]; s = .21; m = .90
    for (a, b), (c, e) in zip(P, P[1:] + P[:1]): k.face([g(c * s, -.06, m + e * s), g(a * s, -.06, m + b * s), g(a * s, .01, m + b * s), g(c * s, .01, m + e * s)], 'paint', DARK)
    k.face([g(a * s, -.06, m + b * s) for a, b in P], 'gear', 1.0, uv=[((u0 + u1) / 2 + a * (u1 - u0) / 2, (v0 + v1) / 2 + b * (v1 - v0) / 2) for a, b in P])


def boards(k):
    """Два великі круги ліворуч: сельсини й мнемотабло каналів."""
    for name, (a0, a1) in (('selsyn', PLACES['selsyn']), ('channels', PLACES['map'])):
        f = arc((a0 + a1) / 2, R0); w = R0 * math.tan(rad((a1 - a0) / 2)); g = Tilt(f, 0, BOARD, rad(38)); t = np.array(PANEL); s = DISC; z = MIDST
        k.quad(f, -w, w, .10, .5, 0, SHELL, t); k.quad(f, -w, w, 0, .10, .02, 'paint', DARK); board = (.60, .57, .44) if NEW else (.98, .94, .80)
        # Поле довкола круга — тієї ж фарби, що й тло самої картинки.
        for u0, u1, z0, z1 in ((-w, -s, .5, BOARD), (s, w, .5, BOARD), (-s, s, .5, z - s), (-s, s, z + s, BOARD)): k.quad(f, u0, u1, z0, z1, 0, SHELL, board)
        k.face([f(-s, 0, z - s), f(s, 0, z - s), f(s, 0, z + s), f(-s, 0, z + s)], name, 1.0, uv=[(0, 0), (.9999, 0), (.9999, .9999), (0, .9999)]); k.face([g(-w, 0, 0), g(w, 0, 0), g(w * .985, 0, .34), g(-w * .985, 0, .34)], SHELL, t); seam(k, f, -w, .1, BOARD)
        for i in range(1, 6): a = -w + 2 * w * i / 6; k.quad(g, a - .004, a + .004, 0, .34, -.002, 'paint', DARK)
    # Торець похилого верху сусідніх панелей.
    f = arc(PLACES['map'][1], R0); g = Tilt(f, 0, CREASE, LEAN); p = [f(0, 0, CREASE), g(0, 0, SLOPE), f(0, 0, CREASE + SLOPE * math.cos(LEAN))]; k.face(p, SHELL, np.array(PANEL) * .8); k.face(p[::-1], SHELL, np.array(PANEL) * .8)
    for angle, side in ((ARC['from'], -1), (ARC['to'], 1)):  # від дуги до торця зали
        p = np.array(arc(angle, R0)(0, 0, 0)); q = np.array((X0 if side < 0 else X1, p[1] - .1, 0)); u, v = (q, p) if side < 0 else (p, q); up = np.array((0, 0, BOARD + .3)); k.face([u, v, v + up, u + up], SHELL, np.array(PANEL) * .9)


# ── Пульти ────────────────────────────────────────────────
def consoles(k):
    zf, zb, deep, top, slope, crown = (DESK[n] for n in ('front', 'back', 'deep', 'top', 'slope', 'crown')); r = np.random.default_rng(12)
    plates = (('keys0', 'field', 'keys1', 'keys0', 'field', 'keys1'), ('keys1', 'keys0', 'keys1', '', 'keys0', 'keys1'), ('keys0', 'keys1', 'keys0', '', 'keys1', 'keys0')); pitch = -math.atan2(deep, zb - zf); lay = -math.atan2(slope, top - zb); L, S = math.hypot(deep, zb - zf), math.hypot(slope, top - zb)
    for c, (a0, a1, F) in enumerate(PLACES['consoles']):
        n = PLATES; step = (a1 - a0) / n; w = lambda q: q * math.tan(rad(step / 2)); B = F + deep + slope + crown
        for i, plate in enumerate(plates[c]):
            f = arc(a0 + step * (i + .5)); t = r.uniform(.95, 1.05); body, face = np.array(BODY) * t, np.array(FACE) * t; open_ = not NEW and (c, i) in ((0, 1), (1, 1), (1, 5), (2, 4))
            strip = lambda p, q, m, tint: k.face([f(-w(p[0]), *p), f(w(p[0]), *p), f(w(q[0]), *q), f(-w(q[0]), *q)], m, tint)
            strip((F, zf - .08), (F, zf), 'paint', np.array(BODY) * .55); strip((F, zf), (F + deep, zb), SHELL, body if NEW else np.array((.60, .63, .62)) * t); strip((F + deep, zb), (F + deep + slope, top), SHELL, face); strip((F + deep + slope, top), (B, top), SHELL, body * .92); k.face([f(w(B), B, 0), f(-w(B), B, 0), f(-w(B), B, top), f(w(B), B, top)], SHELL, body * .8); strip((F + .6, zf - .02), (F, zf - .08), 'paint', np.array(BODY) * .3)
            if open_:
                for s in (-1, 1): p = [f(s * w(q), q, z) for q, z in ((F + .55, 0), (F + deep + .3, 0), (F + deep + .3, zf - .02), (F + .55, zf - .02))]; k.face(p if s < 0 else p[::-1], SHELL, body * .45)  # нутро тумби: стінки до сусідів
                strip((F + deep + .3, 0), (F + deep + .3, zf), 'paint', (.035, .032, .028)); [k.box(Frame(tuple(f(s * (w(F + .5) - .04), F + .5, 0)[:2]), f.a[:2]), -.03, .03, 0, .05, 0, zf - .04, 'paint', (.17, .15, .11), skip='tb') for s in (-1, 1)]
                for _ in range(16): a = r.uniform(-w(F) + .1, w(F) - .1); q = [f(a, F + .75 + r.uniform(-.1, .1), .68)]; [q.append(q[-1] + f.a * r.normal(0, .07) + f.d * r.normal(-.04, .07) - np.array((0, 0, r.uniform(.08, .16)))) for _ in range(4)]; k.tube(q, .006, 'paint', 3, ((.30, .12, .07), (.12, .13, .10), (.36, .29, .16), (.08, .08, .08))[r.integers(4)], False)
            else: strip((F + .55, .08), (F + .55, zf), SHELL, body * .9); strip((F + .6, 0), (F + .6, .08), 'paint', DARK); [k.box(f, s * w(F) * .3 - .03, s * w(F) * .3 + .03, F + .53, F + .55, .42, .45, 'paint', DARK, skip='k') for s in (-1, 1)]
            d, g = Tilt(f, F, zf, pitch), Tilt(f, F + deep, zb, lay); half = w(F + deep)
            k.quad(d, w(F) - .008, w(F), .02, L - .02, -.002, 'paint', DARK); k.quad(g, half - .006, half, 0, S, -.002, 'paint', DARK)
            for s in (-1, 1): device(k, g, f'scales{r.integers(2)}', s * half * .47, .07, .53, .35, .012, 'gear', .06)
            if plate: print_(k, d, plate, 0, .27, .94, .58, -.004, 'gear' if plate != 'field' else 'screen' if NEW else 'gear')
            if plate.startswith('keys'):
                for u in range(8):
                    for v in range(4):
                        a, q = -.47 + .94 * (u + .5) / 8, .27 + .58 * (1 - (v + .72) / 4); turn = r.integers(3)
                        if not NEW and R.random() < .32: continue
                        e, h = (.011, .030) if turn else (.030, .011); k.box(d, a - e, a + e, -.045, 0, q - h, q + h, 'paint', (.045, .045, .05) if NEW else (.13, .115, .09), skip='k')
            if NEW and (c, i) in ((0, 2), (1, 0), (1, 5), (2, 1)): phone(k, d, -.24); print_(k, d, 'pad', .02, .03, .13, .21, -.012); print_(k, d, 'pad', .19, .03, .13, .21, -.012)
            if NEW and (c, i) in ((0, 0), (0, 5), (1, 4), (2, 2)): q = Tilt(f, F, zf + .004, pitch); k.quad(q, -.16, .06, .02, .25, -.004, 'paint', (.92, .90, .82)); k.quad(q, .08, .29, .03, .25, -.005, 'paint', (.86, .84, .74)); k.box(q, -.02, -.01, -.012, -.004, .05, .19, 'paint', (.10, .22, .52))
        for a, side in ((a0, -1), (a1, 1)):  # торці сині, як на обох фото
            f = arc(a - side * step / 2); blue = (.26, .42, .58) if NEW else (.72, 1.0, 1.32); low = zf - .02
            # Три опуклі куски: увігнутий контур `arrays` розрізав би віялом повз форму. Лицем — назовні.
            for ring in ([(B, 0), (B, low), (F + .55, low), (F + .55, 0)], [(B, low), (B, top), (F + deep + slope, top), (F + deep, zb), (F + deep, low)], [(F, zf - .08), (F + deep, low), (F + deep, zb), (F, zf)]):
                p = [f(side * w(q), q, z) for q, z in ring]; n = np.cross(p[1] - p[0], p[2] - p[0]); k.face(p if (n @ f.a) * side > 0 else p[::-1], SHELL, blue)
    if not NEW:  # порох і крихти штукатурки на стільницях
        for _ in range(240): c = r.integers(3); a0, a1, F = PLACES['consoles'][c]; f = arc(r.uniform(a0 + .5, a1 - .5)); q = r.uniform(.05, .85); s = r.uniform(.01, .035); k.rock(f(0, F + q, zf + (zb - zf) * q / deep + s * .3), (s, s * .8, s * .5), 'slab', r.uniform(.6, 1.0))


def phone(k, d, a):
    """Телефон зі слухавкою: на третьому щиті вони білі."""
    f = lambda u, v, z: d(a + u, -z, .13 + v); t = (.90, .88, .80); k.box(f, -.10, .10, -.09, .09, 0, .035, 'paint', t, skip='b'); k.box(f, -.095, .095, .02, .085, .035, .06, 'paint', t, skip='b'); bar(k, f, pillow(.03, .075, .065, .095, .012, 2), -.12, .12, 'paint', np.array(t) * .94); [k.box(f, u - .025, u + .025, .025, .08, .045, .07, 'paint', np.array(t) * .9, skip='t') for u in (-.095, .095)]; [k.box(f, -.05 + i * .035, -.028 + i * .035, -.07 + j * .03, -.05 + j * .03, .035, .040, 'paint', (.25, .25, .26), skip='b') for i in range(4) for j in range(3)]


# ── Зала ──────────────────────────────────────────────────
def shell(k):
    floor, side = ('marble', 'white') if NEW else ('bare', 'slab'); W = X1 - X0; D = Y1 - Y0; tint = (.70, .68, .61) if NEW else (.92, .90, .84)
    n, m = 4, 2
    for i in range(n):
        for j in range(m): x0, x1, y0, y1 = X0 + W * i / n, X0 + W * (i + 1) / n, Y0 + D * j / m, Y0 + D * (j + 1) / m; k.face([(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], floor)
    k.quad(BACK, 0, W, 0, TOP, 0, side, tint); k.quad(FRONT, 0, W, 0, TOP, 0, side, np.array(tint) * .8)
    d0, d1 = PLACES['doors']
    for f, a in ((LEFT, sorted((d0 - Y0, d1 - Y0))), (RIGHT, sorted((Y1 - d0, Y1 - d1)))):
        lower = 'white' if NEW else 'slab'; k.wall(f, 0, D, 0, 2.6 if NEW else TOP, lower, [(*a, 0, 2.1)], depth=.25, tint=(.33, .27, .205) if NEW else tint, reveal=side)
        if NEW: k.quad(f, 0, D, 2.6, TOP, 0, side, tint); k.quad(f, *a, 0, 2.1, .12, 'veneer', (.62, .66, .60)); k.quad(f, a[0] + .1, a[1] - .1, .15, 1.95, .115, 'veneer', (.70, .74, .66)); s = a[1] - .16 if f is LEFT else a[0] + .06; k.box(f, s, s + .1, .05, .10, 1.0, 1.03, 'paint', STEEL)
        else: k.quad(f, *a, 0, 2.1, .25, 'paint', (.03, .028, .025))
        k.box(f, a[0] - .07, a[1] + .07, -.03, 0, 2.1, 2.18, 'paint', (.36, .26, .18) if NEW else RUST, skip='k'); [k.box(f, q - .035, q + .035, -.03, 0, 0, 2.1, 'paint', (.36, .26, .18) if NEW else RUST, skip='kb') for q in (a[0] - .035, a[1] + .035)]
    mat, t = ('slab', (1.0, 1.0, .97)) if NEW else ('slab', (.98, .94, .86))
    for x in COLUMNS:  # колона з косинцем під стелею
        f = Frame((x + HALF, Y0 + DEEP), (-1, 0)); h = TOP - 1.25; k.box(f, 0, 2 * HALF, 0, DEEP, 0, TOP, mat, t, skip='ktb'); k.face([f(0, 0, h), f(2 * HALF, 0, h), f(2 * HALF, -1.1, TOP - .25), f(0, -1.1, TOP - .25)], mat, np.array(t) * .85); k.quad(Frame((x + HALF, Y0 + DEEP + 1.1), (-1, 0)), 0, 2 * HALF, TOP - .25, TOP, 0, mat, t); [k.face(p if s else p[::-1], mat, np.array(t) * .92) for s, a in ((1, 0), (0, 2 * HALF)) for p in [[f(a, 0, h), f(a, -1.1, TOP - .25), f(a, -1.1, TOP), f(a, 0, TOP)]]]
    (ceiling if NEW else slabs)(k)


def ceiling(k):
    """Підвісна стеля плитами 60 см, світильники й заокруглений карниз над щитом."""
    n, m = 6, 3; W, D = X1 - X0, Y1 - Y0
    for i in range(n):
        for j in range(m): x0, x1, y0, y1 = X0 + W * i / n, X0 + W * (i + 1) / n, Y0 + D * j / m, Y0 + D * (j + 1) / m; k.face([(x0, y1, TOP), (x1, y1, TOP), (x1, y0, TOP), (x0, y0, TOP)], 'ceiling')
    n = 30; step = (ARC['to'] - ARC['from'] + 34) / n; low = 4.3; band = (.80, .80, .75)
    for i in range(n):
        a = ARC['from'] - 17 + step * (i + .5); f = arc(a); w = lambda q: q * math.tan(rad(step / 2)); r0, r1 = R0 - 1.7, R0 + .4; clip = lambda p: (min(max(p[0], X0), X1), p[1], p[2])
        k.face([clip(f(-w(r0), r0, low)), clip(f(w(r0), r0, low)), clip(f(w(r0), r0, TOP)), clip(f(-w(r0), r0, TOP))], 'white', band); k.face([clip(f(-w(r1), r1, low)), clip(f(w(r1), r1, low)), clip(f(w(r0), r0, low)), clip(f(-w(r0), r0, low))], 'white', np.array(band) * .94)
    glade(k)
    for x, y in LAMPS: k.poly([(x - .58, y - .28, TOP - .012), (x + .58, y - .28, TOP - .012), (x + .58, y + .28, TOP - .012), (x - .58, y + .28, TOP - .012)], 'paint', up=False, tint=(1, 1, .96), glow=.85); [k.box(WORLD, x + u - .02, x + u + .02, y - .3, y + .3, TOP - .03, TOP, 'paint', (.7, .7, .68), skip='t') for u in (-.6, 0, .6)]


def glade(k):
    """Світна стеля третього щита: матові шибки в білій решітці, розгорнуті віялом уздовж пультів."""
    r0, r1, half, n, m = GLADE; w = lambda q, a: arc(a, q)(0, 0, 0)[:2]; at = lambda q, a, z: (*w(q, a), z); A = np.linspace(-half, half, n + 1); Q = np.linspace(r0, r1, m + 1)
    for a, b in zip(A, A[1:]):
        for q, p in zip(Q, Q[1:]): k.poly([at(q, a, TOP - .02), at(q, b, TOP - .02), at(p, b, TOP - .02), at(p, a, TOP - .02)], 'paint', up=False, tint=(.93, 1.0, .93), glow=.72)
    rib = lambda f, a0, a1, d0, d1, deep: k.box(f, a0, a1, d0, d1, TOP - deep, TOP, 'paint', (.74, .75, .71), skip='t')
    for a in A: rib(arc(a), -.02, .02, r0, r1, .07)
    for i, q in enumerate(Q):
        e = i in (0, m)
        for a, b in zip(A, A[1:]): h = q * math.tan(rad((b - a) / 2)); rib(arc((a + b) / 2), -h, h, q - (.07 if e else .02), q + (.07 if e else .02), .12 if e else .06)


GLADE = (8.2, 14.6, 42, 14, 5)
LAMPS = [(x, y) for x in (-12.6, -9.8, -7.0, -4.2, -1.4, 1.4, 4.2, 7.0, 9.8, 12.6) for y in (4.6, 6.4) if math.hypot(x, y) < 14 and (math.hypot(x, y) < 7.8 or abs(math.degrees(math.atan2(x, y))) > 45)]
# Де під світною стелею справді стоять лампи: для запікання.
TUBES = [(math.sin(rad(a)) * q, math.cos(rad(a)) * q) for q in (9.6, 13.0) for a in range(-36, 37, 12)]


def slabs(k):
    """Стеля сьогодні: плити, балки впоперек зали, арматура, на якій висіла підвісна стеля."""
    xs = [X0, -9.0, -3.0, 3.0, 9.0, X1]; D = Y1 - Y0; t = lambda: np.array((.95, .92, .84)) * R.uniform(.82, 1.02)
    for x0, x1 in zip(xs, xs[1:]):
        for j in range(3): y0, y1 = Y0 + D * j / 3, Y0 + D * (j + 1) / 3; k.face([(x0, y1, TOP), (x1, y1, TOP), (x1, y0, TOP), (x0, y0, TOP)], 'slab', t())
    for x in xs[1:-1]: k.box(WORLD, x - .28, x + .28, Y0, Y1, TOP - .95, TOP, 'slab', t(), skip='tfk'); k.box(WORLD, x - .14, x + .14, Y0 + .4, Y1 - 1.5, TOP - 1.06, TOP - .95, 'paint', (.62, .60, .54), skip='t')
    for _ in range(110):
        x, y = R.uniform(X0 + .5, X1 - .5), R.uniform(Y0 + .4, Y1 - .6); L = R.uniform(.25, .95)
        if min(abs(x - q) for q in xs[1:-1]) < .34: continue
        k.box(WORLD, x - .05, x + .05, y - .05, y + .05, TOP - .03, TOP, 'paint', (.07, .06, .05), skip='t'); k.tube([(x, y, TOP), (x + R.uniform(-.05, .05), y + R.uniform(-.05, .05), TOP - L)], .009, 'paint', 3, RUST, False)
    for y in (6.2, 12.4): k.tube([(X0, y, TOP - 1.0), (X1, y, TOP - 1.0)], .028, 'paint', 5, (.70, .68, .62), False)
    for x, y in ((-7.8, 6.2), (1.6, 12.4), (7.8, 6.2)): lathe(k, Frame((x, y), (1, 0)), 0, 0, TOP - 1.17, [(.001, 0), (.05, .02), (.06, .07), (.035, .12), (.03, .16)], 'paint', (.86, .84, .76), 10, .0)


def chair(k, x, y, yaw):
    """Крісло оператора; сидять лицем до +d."""
    q = Loose((x, y, 0), yaw); t = (.10, .11, .125); bar(k, q, pillow(-.23, .23, .44, .52, .035), -.23, .23, 'paint', t); bar(k, q, pillow(-.30, -.24, .62, 1.0, .028), -.21, .21, 'paint', t); k.tube([q(0, -.2, .46), q(0, -.29, .52), q(0, -.30, .7)], .018, 'paint', 5, (.2, .2, .21), False); k.tube([q(0, 0, .12), q(0, 0, .45)], .025, 'paint', 6, (.3, .3, .31), False)
    for i in range(5): a = i / 5 * math.tau; k.tube([q(0, 0, .13), q(math.cos(a) * .28, math.sin(a) * .28, .06)], .018, 'paint', 4, (.16, .16, .17), False)


def supervisor(k):
    """Стіл начальника зміни посеред зали: дерев'яний кутник із шухлядами, похилий пульт і багряний килим під ними."""
    x, y = PLACES['chief']; wood, edge, steel = (1.0, .86, .72), (.42, .20, .09), (.62, .63, .62); q = Loose((x, y, 0), 0)
    k.poly([(x - 2.3, y - 1.9, .008), (x + 2.3, y - 1.9, .008), (x + 2.3, y + 1.35, .008), (x - 2.3, y + 1.35, .008)], 'paint', tint=(.30, .045, .06))
    for s in (-1, 1): k.poly([(x + s * 2.18 - .05, y - 1.8, .010), (x + s * 2.18 + .05, y - 1.8, .010), (x + s * 2.18 + .05, y + 1.25, .010), (x + s * 2.18 - .05, y + 1.25, .010)], 'paint', tint=(.46, .16, .08))
    def slab(a0, a1, d0, d1, z0, z1, t=1.0): k.box(q, a0, a1, d0, d1, z0, z1, 'veneer', np.array(wood) * t)
    # Стільниця, приставка ліворуч і тумби з шухлядами.
    slab(-1.35, 1.35, .10, .95, .72, .77); slab(-1.35, -.62, -1.15, .10, .72, .77, .97); k.box(q, -1.36, 1.36, .945, .955, .715, .775, 'paint', edge); k.box(q, -1.36, 1.36, .095, .10, .715, .775, 'paint', edge)
    for a0, a1, d0, d1 in ((.80, 1.28, .18, .88), (-1.30, -.70, -1.08, -.35)): slab(a0, a1, d0, d1, .10, .72, .9)
    for j in range(3): k.box(q, .82, 1.26, .165, .18, .13 + j * .195, .30 + j * .195, 'veneer', np.array(wood) * 1.08); k.box(q, .98, 1.10, .150, .165, .225 + j * .195, .24 + j * .195, 'paint', steel)
    for j in range(3): k.box(q, -.70, -.685, -1.06, -.37, .13 + j * .195, .30 + j * .195, 'veneer', np.array(wood) * 1.08); k.box(q, -.685, -.67, -.78, -.65, .225 + j * .195, .24 + j * .195, 'paint', steel)
    for a in (-1.28, 1.28): k.tube([q(a, .88, 0), q(a, .88, .72)], .02, 'paint', 6, steel, False)
    # Похилий пульт із клавішами, телефони, журнал, лампа.
    d = Tilt(q, .62, .80, -1.15); k.box(q, -.55, .62, .60, .94, .77, .80, 'paint', (.36, .37, .36), skip='b'); k.quad(d, -.55, .62, 0, .34, -.012, 'paint', (.40, .42, .41)); print_(k, d, 'keys0', -.24, .02, .56, .30, -.016); print_(k, d, 'scales0', .33, .02, .50, .30, -.016, 'screen')
    k.box(q, -.30, .02, .20, .42, .77, .774, 'paint', (.93, .91, .83), skip='b'); k.box(q, .08, .40, .19, .43, .77, .795, 'paint', (.16, .24, .20), skip='b'); k.box(q, -1.20, -.86, -.92, -.66, .77, .83, 'paint', (.90, .88, .80), skip='b'); k.box(q, -1.17, -.89, -.89, -.69, .83, .845, 'paint', (.30, .31, .32), skip='b')
    k.tube([q(1.15, .72, .77), q(1.15, .72, 1.10), q(1.02, .60, 1.22)], .012, 'paint', 6, (.12, .12, .13), False); lathe(k, lambda a, dd, z: q(1.0 + a, .58 + dd, z), 0, 0, 1.12, [(.10, 0), (.06, .07), (.02, .10)], 'paint', (.14, .30, .26), 14, .25)
    chair(k, x - .05, y - .42, 0.12)


def furniture(k):
    if NEW:
        for a, r in ((-41, 13.2), (-29, 13.25), (-10.5, 13.0), (8.5, 12.95), (21, 12.7), (40, 12.7)): t = rad(a); chair(k, math.sin(t) * r, math.cos(t) * r, -t + R.normal(0, .22))
        supervisor(k)
        # Стіл із вазоном і шафа — з фото третього щита.
        f = Frame((8.6, 4.35), (-1, 0)); k.box(f, 0, 1.6, -.75, 0, .71, .75, 'paint', (.80, .78, .70)); [k.box(f, a, a + .04, -.72, -.03, 0, .71, 'paint', (.10, .10, .11), skip='t') for a in (0, 1.56)]; k.box(f, .04, 1.56, -.06, -.03, .25, .71, 'paint', (.78, .76, .68)); k.box(f, .2, .62, -.5, -.2, .75, .762, 'paint', (.94, .92, .85), skip='b'); k.box(f, .7, 1.0, -.55, -.15, .75, .80, 'paint', (.42, .20, .16), skip='b')
        g = lambda a, d, z: f(1.3 + a, -.4 + d, z); lathe(k, g, 0, 0, .75, [(.07, 0), (.10, .14), (.085, .14)], 'paint', (.62, .30, .18), 12); r = np.random.default_rng(4)
        for i in range(17):
            a = i * 2.4; L = r.uniform(.2, .38); h = r.uniform(.16, .36); c, s = math.cos(a), math.sin(a); p, q, e = (c * .02, s * .02, .88), (c * L * .55, s * L * .55, .88 + h), (c * L, s * L, .88 + h * .55); n = (-s * .035, c * .035)
            for u, v, wu, wv in ((p, q, .3, 1), (q, e, 1, .1)): z = [g(u[0] - n[0] * wu, u[1] - n[1] * wu, u[2]), g(u[0] + n[0] * wu, u[1] + n[1] * wu, u[2]), g(v[0] + n[0] * wv, v[1] + n[1] * wv, v[2]), g(v[0] - n[0] * wv, v[1] - n[1] * wv, v[2])]; m = np.array((.16, .42, .14)) * r.uniform(.8, 1.3); k.face(z, 'paint', m); k.face([z[0], *z[:0:-1]], 'paint', m * .8)
        f = Frame((11.3, 4.05), (-1, 0)); k.box(f, 0, 1.4, 0, .62, 0, 1.12, 'paint', (.80, .81, .78), skip='bk'); [k.quad(f, a, a + .008, .06, 1.06, -.002, 'paint', (.4, .4, .4)) for a in (.47, .93)]
        return
    # Брухт із фото: лист обшивки сторчма, обрізки труб, кабелі, крихти бетону.
    r = np.random.default_rng(23)
    for x, y, yaw, w, h, lean in ((-9.0, 10.0, .5, .55, .62, -.18), (3.0, 12.6, -.7, .7, .45, .3), (12.6, 8.6, 2.0, .8, 1.1, .16), (-3.4, 10.6, 1.1, 1.2, .8, .22)): q = Loose((x, y, 0), yaw, lean); k.box(q, -w / 2, w / 2, 0, .012, .0, h, 'steel', (.62, .58, .50))
    for _ in range(70):
        a, s = r.uniform(-48, 48), r.uniform(.02, .10); p = arc(a)(0, r.uniform(12.7, 13.5) if r.random() < .55 else r.uniform(16.1, 17.8), s * .3); k.rock(p, (s * 1.6, s * 1.2, s), 'slab', r.uniform(.55, .95))
    for _ in range(130): x = r.uniform(X0 + .2, X1 - .2); s = r.uniform(.015, .07); k.rock((x, Y0 + .12 + abs(r.normal(0, .35)), s * .3), (s * 1.6, s * 1.2, s), 'slab', r.uniform(.55, .95))
    for _ in range(13):
        a = r.uniform(-46, 42); f = arc(a); p = [f(0, r.uniform(12.9, 13.5), .012)]; [p.append(p[-1] + f.a * r.uniform(.12, .3) + f.d * r.normal(0, .1)) for _ in range(6)]; k.tube(p, .010, 'paint', 4, ((.06, .06, .06), (.20, .13, .08), (.24, .22, .16))[r.integers(3)], False)
    for x, y, a, L in ((-12.8, 9.4, 1.2, 1.5), (7.8, 4.1, .1, 1.7), (-3.0, 4.6, -.2, 1.1)): q = Loose((x, y, .03), a); k.tube([q(-L / 2, 0, 0), q(L / 2, 0, 0)], .025, 'paint', 6, RUST)


# ── Знахідка й сліди ──────────────────────────────────────
def props():
    """Пульт до лазера: одна велика рожева ручка, три лампи режимів, рубінове віконце — і сліди від журналу до нього."""
    k = Kit(5); angle, q = PLACES['remote']; a0, a1, F = PLACES['consoles'][2]; step = (a1 - a0) / PLATES; mid = a0 + step * (int((angle - a0) / step) + .5); f = arc(mid); desk = Tilt(f, F, DESK['front'], -math.atan2(DESK['deep'], DESK['back'] - DESK['front'])); off = (F + q) * math.tan(rad(angle - mid)); B = 1.5
    p = lambda a, d, z: desk(off + a * B, -z * B, q + d * B); cream, gold, rose, ruby, ink = (.95, .91, .82), (.95, .72, .32), (.90, .22, .42), (.86, .02, .09), (.20, .22, .26)
    bar(k, p, pillow(-.13, .13, 0, .012, .004), -.19, .19, 'paint', ink); bar(k, p, pillow(-.125, .125, .012, .085, .022), -.185, .185, 'paint', cream, .06); k.box(p, -.172, .172, -.108, .108, .085, .0855, 'paint', (.16, .30, .36), skip='b')
    # Велика ручка: рифлений рожевий диск, гребінь-хват упоперек, поділки довкола.
    lathe(k, p, .072, 0, .0855, [(.058, 0), (.056, .020), (.050, .024), (.001, .024)], 'paint', rose, 28, .14); spin = lambda t: lambda a, d, z: p(.072 + a * math.cos(t) - d * math.sin(t), a * math.sin(t) + d * math.cos(t), .0855 + z)
    for i in range(28): k.box(spin(i / 28 * math.tau), .054, .062, -.0032, .0032, 0, .019, 'paint', np.array(rose) * .82, skip='kb', glow=.1)
    grip = spin(math.pi * .75); k.box(grip, -.052, .052, -.012, .012, .024, .052, 'paint', rose, skip='b', glow=.18); k.box(grip, .012, .050, -.003, .003, .052, .054, 'paint', cream, skip='b', glow=.6)
    for i in range(9): u = spin(math.pi * (.75 - i * .1875)); k.box(u, .070, .070 + (.014 if i % 4 == 0 else .009), -.002, .002, 0, .0012, 'paint', cream, skip='b', glow=.5)
    # Три режими: сильно, ніжно, дуже ніжно; світиться останній.
    for i, (d, on) in enumerate(((-.075, 0), (-.005, 0), (.065, 1))): lathe(k, p, -.135, d, .085, [(.020, 0), (.020, .006), (.016, .008)], 'paint', gold, 14, .3); lathe(k, p, -.135, d, .091, [(.016, 0), (.012, .010), (.001, .013)], 'paint', rose if on else (.46, .36, .38), 14, .9 if on else .1); k.box(p, -.108, -.108 + (.040, .055, .075)[i], d - .005, d + .005, .0855, .0868, 'paint', cream, skip='b', glow=.4)
    # Рубінове віконце, з якого й сиплються квадратики.
    k.box(p, -.05, .05, -.131, -.124, .054, .078, 'paint', ruby, skip='kb', glow=.3)
    coil = [p(.19 + .02 * i / 40 * 6 + math.sin(i * 1.3) * .012, .06 + math.cos(i * 1.3) * .012, .03 + .002 * math.sin(i)) for i in range(0, 41)]; k.tube(coil, .006, 'paint', 4, ink, False)
    way = np.array(PLACES['trail']); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]; r = np.random.default_rng(3)
    for i, s in enumerate(np.arange(.15, run[-1], .34)):
        x, y = np.interp(s, run, way[:, 0]), np.interp(s, run, way[:, 1]); nx, ny = np.interp(s + .1, run, way[:, 0]) - x, np.interp(s + .1, run, way[:, 1]) - y; a = math.atan2(ny, nx)
        if i % 2 == 0:
            for _ in range(2): g = Loose((x + r.uniform(-.14, .14), y + r.uniform(-.14, .14), .007), r.uniform(0, 1.5)); u = r.uniform(.022, .036); k.poly([g(-u, -u, 0), g(u, -u, 0), g(u, u, 0), g(-u, u, 0)], 'paint', tint=ruby, glow=.8)
            continue
        side = .07 * (1 if i % 4 == 1 else -1); g = Loose((x - math.sin(a) * side, y + math.cos(a) * side, .008), a); disc = lambda u, v, w, h: k.poly([g(u + math.cos(t) * w, v + math.sin(t) * h, 0) for t in np.linspace(0, math.tau, 9)[:-1]], 'paint', tint=rose, glow=.42); disc(-.018, 0, .024, .028); [disc(.022 + .012 * (1 - abs(v) / .034), v, .0115, .0095) for v in (-.033, -.011, .011, .033)]
    d = arrays(k.faces)['paint']; np.savez(OUT / 'shc-props.npz', **{f'props/remote/{n}': v for n, v in d.items()}); (OUT / 'shc-labels.json').write_text(json.dumps(dict(remote=[*(float(v) for v in p(.0, -.1295, .029)), -rad(mid)]))); print('пульт', len(d['idx']))


# ── Збірка, світло, пакунок ───────────────────────────────
LINEAR = lambda v: ((np.asarray(v, float) / 255) ** 2.2)
LOCAL = HERE / '../../src/features/zone/locations'
FILE = {'gear': 'gear2', 'screen': 'gear2', 'channels': 'channels2', 'selsyn': 'selsyn2'} if NEW else {}
BORROWED = dict(slab='pripyat/assets/concrete.webp', veneer='kvartyra/assets/veneer.webp', ceiling='lazurnyi/assets/ceiling2.webp')


def albedo(mat, tint):
    if mat in ('white', 'paint'): c = np.ones(3)
    else: file = LOCAL / BORROWED[mat] if mat in BORROWED else OUT / 'tex-shc' / f'{FILE.get(mat, mat)}.webp'; c = LINEAR(np.asarray(Image.open(file).convert('RGB'), float).reshape(-1, 3).mean(0))
    return np.clip(c * tint[:, :3], .02, .85)


def build():
    k = Kit(9); shell(k); wall(k); boards(k); consoles(k); furniture(k)
    charts, dense = chart(k.faces, 2048, pad=1.5, limit=90); out = arrays(k.faces, charts); np.savez(OUT / f'shc-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', sum(len(d['idx']) for d in out.values()), {m: len(d['idx']) for m, d in out.items()}, 'текселів на метр', round(dense, 1))
    if not NEW: props()


def load(name): d = np.load(OUT / f'{name}.npz'); mats = {k[:-4] for k in d.files if k.endswith('/pos')}; return {m: {k[len(m) + 1:]: d[k] for k in d.files if k.startswith(m + '/')} for m in sorted(mats)}


def bake(size, samples):
    """Вікон тут нема: сьогодні світять кілька слабких ламп екскурсії, тоді — уся стеля."""
    parts = load(f'shc-{EPOCH}'); [d.update(albedo=albedo(m, d['tint'])) for m, d in parts.items()]
    fills = [(x, y, TOP - .35, 30.0) for x, y in LAMPS] + [(x, y, TOP - .45, 62.0) for x, y in TUBES] if NEW else [(-11.4, 9.4, 3.4, 78.0), (-5.6, 9.2, 3.8, 70.0), (1.0, 10.4, 3.9, 100.0), (7.0, 9.0, 3.8, 62.0), (11.4, 8.6, 3.4, 70.0), (-8.3, 16.0, 4.7, 26.0), (5.2, 17.4, 4.7, 34.0), (-2.0, 5.2, 3.6, 30.0)]
    res = shone(list(parts.values()), {}, [], np.array((0, 0, 1.0)), True, samples, size, fills, reach=.12)
    np.save(OUT / f'shc-light-{EPOCH}.npy', np.stack(res, 2).astype('f4')); print('@@', EPOCH, [tuple(np.round((np.quantile(q[q > 0], .05), np.median(q[q > 0]), np.quantile(q[q > 0], .98)), 3)) if q.any() else 0 for q in res])


def finish(epoch):
    r = np.maximum(np.load(OUT / f'shc-light-{epoch}.npy')[..., 0], 0)
    if epoch == 'now': a = np.stack([.13 + 1.12 * r ** .55, 0 * r, 0 * r], 2)
    else: v = np.minimum(1.12 * r ** .72, 1); a = np.stack([v, .26 * v, 0 * v], 2)  # лампи денного світла: стільки неба й сонця, щоб разом вийшло біле
    im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im = im.resize((2048, 2048), Image.BILINEAR) if im.width != 2048 else im; im.save(OUT / f'shc-light-{epoch}.webp', quality=82, method=6)


def pack(game):
    game = Path(game); game.mkdir(parents=True, exist_ok=True); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    one = lambda name, d, lm: pk.mesh(name, turn(d['pos']), turn(d['nor']), d['uv'] - np.floor(d['uv'].min(0)), lm, d['tint'], d['idx'])
    for epoch in ('now', 'then'): [one(f'{epoch}/{m}', d, d['lm']) for m, d in load(f'shc-{epoch}').items()]; finish(epoch); (game / f'light-{epoch}.webp').write_bytes((OUT / f'shc-light-{epoch}.webp').read_bytes())
    d = load('shc-props')['props/remote']; one('props/remote', d, d['lm'])
    for f in (OUT / 'tex-shc').iterdir(): (game / f.name).write_bytes(f.read_bytes())
    labels = {n: [round(float(v), 4) for v in (x, z, -y, yaw)] for n, (x, y, z, yaw) in json.loads((OUT / 'shc-labels.json').read_text()).items()}
    size = pk.write(game / 'shc.bin', dict(labels=labels)); print('shc.bin', size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


if __name__ == '__main__':
    cmd = sys.argv[2]
    if cmd == 'build': build()
    elif cmd == 'bake': bake(int(sys.argv[3]), int(sys.argv[4]))
    else: pack(sys.argv[3])
