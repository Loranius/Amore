"""Фотоательє з темною кімнатою: сьогодні (`now`) і в робочий день (`then`).

    python tools/zone_assets/labor.py <тека> build now|then
    python tools/zone_assets/labor.py <тека> bake <розмір> <зразків> now|then
    python tools/zone_assets/labor.py <тека> pack <тека гри>

Осі — метри: x на схід, y на північ, z угору. Вітрина дивиться на південь, темна кімната — за північною стіною.
Плану чи фото саме прип'ятського ательє у відкритому доступі не знайдено: це реконструкція типового будинку побуту
вісімдесятих. Обладнання — за описами музейних речей (павільйонна камера, збільшувач типу УПА, червоний ліхтар).
"""
import json
import math
import sys
from pathlib import Path

import bpy  # noqa: F401  — з ним приходить mathutils
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from blocks import block  # noqa: E402
from indoors import Loose, Room, arrays, bar, lathe, pillow, shone  # noqa: E402
from kit import SIZES, Frame, Kit, pack as chart  # noqa: E402
from packing import Packer  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'; NEW = EPOCH == 'then'
LOCAL = HERE / '../../src/features/zone/locations'; PLACES = json.loads((LOCAL / 'labor/places.json').read_text())
SIZES.update(mortar=3, oil=2, lime=4, boards=2, redfloor=2, lino=1, parquet=1.6, veneer=1.2, enamel=1, cloth=.5, white=1, backdrop=1, shots=1, slab=4, rust=2)
H = PLACES['ceiling']; ROOM = {n: Room(b, H if n == 'salon' else 2.7) for n, b in PLACES['rooms'].items()}; SAL, DARK = ROOM['salon'], ROOM['dark']; SUN = np.array(PLACES['sun'], float); SUN /= np.linalg.norm(SUN)
WHITE = (.94, .92, .86) if NEW else (.80, .77, .68); STEEL, BLACK, IRON = (.62, .64, .65), (.045, .043, .042), (.30, .17, .11); WOOD = 1.25 if NEW else .85; BRASS = (.80, .60, .26) if NEW else (.42, .32, .18)
R = np.random.default_rng(91); rad = math.radians


# ── Стіни ─────────────────────────────────────────────────
def shell(k):
    D0, D1 = PLACES['doorway']; W, E, V = PLACES['window'], PLACES['entrance'], PLACES['hatch']; HO = 2.12
    south = [(*W, .36), (*E, 0, 2.3, .36)]; north = [(D0, D1, 0, HO, .15)]
    SAL.build(k, 'mortar', 'parquet' if NEW else 'boards', 'lime', dict(south=south, north=north), wall_tint=(.90, .74, .52) if NEW else (.98, .90, .78), ceiling_tint=(.95, .94, .90) if NEW else 1.0)
    DARK.build(k, 'oil', 'lino', 'lime', dict(south=[(D0, D1, 0, HO, .153)], west=[(*V, .30)]), wall_tint=(.50, .52, .50) if NEW else (1.0, .92, .80), ceiling_tint=.9 if NEW else .85)
    # Дерев'яна панель по низу салону й рейка над нею.
    cuts = dict(south=[W[:2], E[:2]], north=[(D0, D1)], west=[], east=[])
    for name, holes in cuts.items():
        f, w = SAL.side(name); a = 0
        for b0, b1 in [*sorted(SAL.along(name, *h) for h in holes), (w, w)]:
            if b0 - a > .05:
                k.box(f, a, b0, -.022, 0, 0, .70, 'veneer', WOOD, skip='kb'); k.box(f, a, b0, -.034, 0, .70, .735, 'veneer', WOOD * .8, skip='k')
                for s in np.arange(a + .4, b0 - .1, .4): k.box(f, s, s + .012, -.027, -.022, .06, .70, 'paint', (.10, .05, .03), skip='kbt')
            a = b1
            if name == 'south' and b0 < W[1] and b1 > W[0] and b1 < w: pass
    f, _ = SAL.side('south'); a0, a1 = SAL.along('south', *W[:2]); k.box(f, a0, a1, -.022, 0, 0, W[2] - .03, 'veneer', WOOD, skip='kb')
    # Карниз під стелею.
    for name in cuts: f, w = SAL.side(name); k.box(f, 0, w, -.07, 0, H - .09, H, 'white', WHITE, skip='kt')
    for name in ('north', 'west', 'east', 'south'):
        f, w = DARK.side(name)
        for b0, b1 in ([(0, w)] if name != 'south' else [(0, DARK.along('south', D0, D1)[0]), (DARK.along('south', D0, D1)[1], w)]): k.box(f, b0, b1, -.016, 0, 0, .09, 'paint', (.25, .2, .17), skip='kb')
    # Наличники проходу з обох боків.
    for room, side in ((SAL, 'north'), (DARK, 'south')):
        f, _ = room.side(side); a0, a1 = room.along(side, D0, D1); w = .085
        for u0, u1, z0, z1 in ((a0 - w, a0, 0, HO + w), (a1, a1 + w, 0, HO + w), (a0, a1, HO, HO + w)): k.box(f, u0, u1, -.026, 0, z0, z1, 'enamel', WHITE, skip='k')
    curtain(k, D0, D1); window(k); entrance(k); hatch(k)


def folds(k, f, a0, a1, z0, z1, d, tint, waves, deep=.035, mat='cloth'):
    """Завіса хвилями, з обох боків."""
    n = waves * 6; pts = [(a0 + (a1 - a0) * i / n, d + deep * math.sin(i / n * math.tau * waves)) for i in range(n + 1)]
    # Виворіт відступає по нормалі: на крутих боках складок зсув углиб нічого не розділяє.
    slope = [deep * math.tau * waves / (a1 - a0) * math.cos(i / n * math.tau * waves) for i in range(n + 1)]; back = [(p - .006 * m / math.hypot(1, m), u + .006 / math.hypot(1, m)) for (p, u), m in zip(pts, slope)]
    for (p, u), (q, v) in ((back[0], pts[0]), (pts[-1], back[-1])): k.face([f(p, u, z0), f(q, v, z0), f(q, v, z1), f(p, u, z1)], mat, np.array(tint) * .9)
    for (p, u), (q, v), (r, w), (s, x) in zip(pts, pts[1:], back, back[1:]): shade = .84 + .16 * math.cos((p - a0) / (a1 - a0) * math.tau * waves); k.face([f(p, u, z0), f(q, v, z0), f(q, v, z1), f(p, u, z1)], mat, np.array(tint) * shade); k.face([f(s, x, z0), f(r, w, z0), f(r, w, z1), f(s, x, z1)], mat, np.array(tint) * shade * .9)


def curtain(k, x0, x1):
    """Чорна завіса темної кімнати: зсунута вбік; сьогодні трималась би на двох кільцях із шести."""
    f = Frame((x0, 4.40), (1, 0)); w = x1 - x0; k.tube([f(-.16, -.10, 2.24), f(w + .16, -.10, 2.24)], .014, 'paint', 8, BRASS); t = (.13, .07, .08) if NEW else (.16, .13, .12)
    if NEW: folds(k, f, w - .10, w + .30, .03, 2.24, -.10, t, 5)
    else: folds(k, f, w + .02, w + .28, .02, 1.94, -.10, t, 4); k.face([f(w + .02, -.10, 1.94), f(w + .28, -.10, 1.94), f(w + .22, -.10, 2.24)], 'cloth', t)
    # Ліхтар «іде проявка» над проходом.
    k.box(f, w / 2 - .19, w / 2 + .19, -.13, 0, 2.42, 2.60, 'paint', (.12, .11, .11), skip='k'); k.box(f, w / 2 - .165, w / 2 + .165, -.136, -.13, 2.445, 2.575, 'paint', (.95, .10, .06) if NEW else (.30, .09, .07), skip='k', glow=.7 if NEW else 0)


def sash(k, f, a0, a1, z0, z1, d, w=.055, mat='enamel', t=None):
    for u0, u1, y0, y1 in ((a0, a0 + w, z0, z1), (a1 - w, a1, z0, z1), (a0 + w, a1 - w, z0, z0 + w), (a0 + w, a1 - w, z1 - w, z1)): k.box(f, u0, u1, d, d + .05, y0, y1, mat, WHITE if t is None else t)


def window(k):
    """Вітрина: дві великі шиби, низький подіум зі зразками, фіранки з боків."""
    x0, x1, z0, z1 = PLACES['window']; f, _ = SAL.side('south'); a0, a1 = SAL.along('south', x0, x1); m = (a0 + a1) / 2; sash(k, f, a0, a1, z0, z1, .20, .06); k.box(f, m - .03, m + .03, .20, .25, z0, z1, 'enamel', WHITE); k.box(f, a0, a1, .20, .24, 2.06, 2.11, 'enamel', WHITE)
    k.box(f, a0 - .06, a1 + .06, -.20, .20, z0 - .05, z0 + .004, 'veneer', WOOD, skip='')
    if NEW:
        k.box(f, a0 - .35, a1 + .35, -.19, -.16, 2.62, 2.66, 'veneer', WOOD)
        for b0, b1 in ((a0 - .30, a0 + .22), (a1 - .22, a1 + .30)): folds(k, f, b0, b1, .06, 2.63, -.175, (.62, .16, .15), 5)
        k.box(f, a0 - .35, a1 + .35, -.205, -.15, 2.44, 2.68, 'cloth', (.58, .14, .13))
        # Зразки на підставках: лицем у салон, на вулицю — таблички.
        for i, a in enumerate((a0 + .45, m + .55, a1 - .5)): easel(k, Loose(f(a, .02, z0 + .004), math.atan2(f.a[1], f.a[0]) + (.22, -.12, -.3)[i], rad(-9)), (9, 11, 10)[i], .30)
    else:
        for u, v in ((a0 + .07, m - .03),): k.quad(f, u, v, z0 + .06, 2.06, .225, 'paint', (.42, .45, .44))  # уціліла шиба, сіра від пилу
        folds(k, f, a1 - .02, a1 + .26, .9, 2.55, -.13, (.40, .24, .20), 3); k.box(f, a0 - .35, a1 + .35, -.15, -.12, 2.55, 2.59, 'veneer', WOOD)
        for q in ((a0 + .5, .0, .05), (a1 - .7, .02, -.4)): k.box(Loose(f(q[0], q[1], z0 + .01), q[2], rad(84)), 0, .26, 0, .014, 0, .33, 'veneer', .8)


def shot(k, f, a0, a1, z0, z1, d, cell, back=True):
    """Відбиток із картинкою номер `cell` з аркуша кадрів."""
    c, r = cell % 4, cell // 4; e = .006; u0, u1, v1, v0 = (c + e) / 4, (c + 1 - e) / 4, 1 - (r + e) / 4, 1 - (r + 1 - e) / 4; k.face([f(a0, d, z0), f(a1, d, z0), f(a1, d, z1), f(a0, d, z1)], 'shots', 1.0, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    if back: k.face([f(a1, d + .002, z0), f(a0, d + .002, z0), f(a0, d + .002, z1), f(a1, d + .002, z1)], 'paint', (.80, .77, .70))


def framed(k, f, a, z, w, cell, tilt=0.0):
    """Рамка на стіні: `a`, `z` — середина. Без кадру — порожня, з темною стіною за склом."""
    h = w * 1.25; q = Loose(f(a, -.004, z), math.atan2(f.a[1], f.a[0]), 0, tilt); b = .034; t = WOOD * .8
    for u0, u1, y0, y1 in ((-w / 2 - b, w / 2 + b, h / 2, h / 2 + b), (-w / 2 - b, w / 2 + b, -h / 2 - b, -h / 2), (-w / 2 - b, -w / 2, -h / 2, h / 2), (w / 2, w / 2 + b, -h / 2, h / 2)): k.box(q, u0, u1, -.024, 0, y0, y1, 'veneer', t, skip='k')
    if cell is None: k.quad(q, -w / 2, w / 2, -h / 2, h / 2, -.004, 'paint', (.30, .26, .20))
    else: k.quad(q, -w / 2, w / 2, -h / 2, h / 2, -.004, 'paint', (.90, .88, .82)); shot(k, q, -w / 2 + .04, w / 2 - .04, -h / 2 + .05, h / 2 - .05, -.006, cell, False)


def easel(k, q, cell, w):
    """Відбиток у паспарту на підставці."""
    h = w * 1.25; k.box(q, -w / 2, w / 2, 0, .012, 0, h, 'paint', (.92, .90, .84)); shot(k, q, -w / 2 + .03, w / 2 - .03, .035, h - .03, -.002, cell, False); k.tube([q(0, .012, h * .7), q(0, .16, .02)], .008, 'veneer', 6, WOOD)


def entrance(k):
    """Вхідні двері з вузькою шибою."""
    x0, x1 = PLACES['entrance']; f, _ = SAL.side('south'); a0, a1 = SAL.along('south', x0, x1); sash(k, f, a0, a1, 0, 2.3, .16, .06)
    q = f if NEW else Loose((*f(a0 + .06, .14, 0)[:2], 0), math.atan2(f.a[1], f.a[0]) - .55); b0, b1 = (a0 + .06, a1 - .06) if NEW else (0, a1 - a0 - .12); d = .15 if NEW else 0; t = WOOD * .95
    for u0, u1, y0, y1 in ((b0, b0 + .13, .01, 2.23), (b1 - .13, b1, .01, 2.23), (b0 + .13, b1 - .13, .01, .85), (b0 + .13, b1 - .13, 2.08, 2.23), (b0 + .13, b1 - .13, 1.42, 1.50)): k.box(q, u0, u1, d, d + .045, y0, y1, 'veneer', t)
    k.tube([q(b1 - .07, d - .05, .98), q(b1 - .07, d - .05, 1.28)], .013, 'paint', 8, BRASS); [k.tube([q(b1 - .07, d, z), q(b1 - .07, d - .05, z)], .009, 'paint', 6, BRASS) for z in (1.0, 1.26)]
    if NEW: k.box(f, a0 + .1, a1 - .1, -.75, -.05, 0, .012, 'cloth', (.24, .16, .12)); lathe(k, f, a0 + .16, .06, 2.02, [(.001, .07), (.02, .065), (.03, .03), (.045, 0)], 'paint', BRASS, 12)


def hatch(k):
    """Віконце темної кімнати: у робочий день — глухий щит, сьогодні щит на підлозі."""
    y0, y1, z0, z1 = PLACES['hatch']; f, _ = DARK.side('west'); a0, a1 = DARK.along('west', y0, y1); sash(k, f, a0, a1, z0, z1, .20, .045)
    if NEW:
        k.box(f, a0 - .05, a1 + .05, -.03, 0, z0 - .05, z1 + .05, 'paint', (.10, .09, .09), skip='k')
        for z in (z0 + .1, z1 - .1): k.box(f, a0 - .1, a1 + .1, -.045, -.03, z - .02, z + .02, 'paint', IRON)
    else: k.box(Loose((.80, 5.55, 0), rad(90) - .1, rad(-16)), -.4, .4, 0, .025, 0, .72, 'paint', (.13, .115, .105))


# ── Салон ─────────────────────────────────────────────────
def salon(k):
    f, w = SAL.side('west'); a0, a1 = SAL.along('west', 1.15, 3.55); t = WOOD
    # Прилавок уздовж західної стіни: тумби, стільниця, скляна полиця.
    k.box(f, a0, a1, -.98, -.52, .08, .90, 'veneer', t, skip='b'); k.box(f, a0 + .03, a1 - .03, -.95, -.55, 0, .08, 'paint', BLACK, skip='tb'); k.box(f, a0 - .04, a1 + .04, -1.03, -.47, .90, .94, 'white', (.86, .82, .70) if NEW else (.55, .50, .40))
    for i in range(4): u = a0 + .06 + i * .585; k.box(f, u, u + .53, -.994, -.98, .16, .84, 'veneer', t * R.uniform(.9, 1.08), skip='kb'); k.box(f, u + .24, u + .29, -1.004, -.994, .76, .78, 'paint', BRASS, skip='k')
    top = .94
    if NEW:
        k.box(Loose(f(a0 + .50, -.80, top), math.atan2(f.a[1], f.a[0]) + .1), -.16, .16, -.11, .11, 0, .028, 'paint', (.30, .10, .10)); k.box(Loose(f(a0 + .50, -.80, top + .028), math.atan2(f.a[1], f.a[0]) + .1), -.15, .15, -.10, .10, 0, .006, 'paint', (.93, .90, .80))
        lathe(k, f, a1 - .40, -.82, top, [(.001, 0), (.05, 0), (.052, .008), (.03, .012), (.045, .035), (.02, .06), (.001, .062)], 'paint', BRASS, 16); lathe(k, f, a1 - .40, -.82, top + .062, [(.006, 0), (.006, .012), (.001, .014)], 'paint', STEEL, 8)
        easel(k, Loose(f(a1 - .72, -.72, top), math.atan2(f.a[1], f.a[0]) + .2, rad(-10)), 13, .19); easel(k, Loose(f(a0 + .16, -.70, top), math.atan2(f.a[1], f.a[0]) - .2, rad(-10)), 12, .19)
        lamp_desk(k, f, a0 + 1.12, -.62, top); tulips(k, f, a1 - .12, -.72, top)
        for i, (y, z, s, c) in enumerate(((.55, 1.75, .34, 9), (3.86, 1.78, .36, 10))): framed(k, f, SAL.along('west', y)[0], z, s, c)
    else:
        for i in range(7): k.box(Loose(f(a0 + R.uniform(.1, 2.2), R.uniform(-.92, -.58), top + .002 + i * .001), R.uniform(0, 3)), -.07, .07, -.09, .09, 0, .001, 'paint', np.array((.72, .66, .52)) * R.uniform(.7, 1.05))
        k.box(Loose((1.45, 3.05, .012), .5, rad(86)), 0, .53, 0, .014, 0, .68, 'veneer', t); framed(k, f, SAL.along('west', .55)[0], 1.70, .34, None, .16)
    # Північна стіна салону: рамки між проходом і рогом. Одну сьогодні перекосило.
    f, w = SAL.side('north')
    for i, (x, z, s, c) in enumerate(((4.05, 1.80, .32, 12), (4.62, 1.58, .40, 11), (5.20, 1.84, .32, 13))): framed(k, f, x, z, s, c if NEW else None, 0 if NEW or i != 1 else -.21)
    # Диванчик для черги під рамками: сьогодні — самі ніжки й сидіння.
    q = lambda a, d, z: f(4.62 + a, d, z); c = (.24, .40, .38) if NEW else (.30, .31, .26); [k.tube([q(a, d, 0), q(a, d, .30)], .018, 'veneer', 8, t) for a in (-.62, .62) for d in (-.52, -.10)]; k.box(q, -.68, .68, -.56, -.06, .28, .33, 'veneer', t); bar(k, q, pillow(-.56, -.08, .33, .45, .05), -.67, .67, 'cloth', c)
    if NEW: bar(k, Loose(q(0, -.12, .45), 0, rad(-10)), pillow(0, .10, 0, .42, .045), -.67, .67, 'cloth', np.array(c) * .95)
    chandelier(k); scene(k); camera(k); floodlights(k)


def lamp_desk(k, f, a, d, z): lathe(k, f, a, d, z, [(.001, 0), (.075, 0), (.075, .012), (.012, .03), (.012, .27)], 'paint', BRASS, 16); lathe(k, f, a, d, z + .25, [(.135, 0), (.075, .13), (.02, .14)], 'paint', (.30, .52, .36), 18, .5); lathe(k, f, a, d, z + .255, [(.001, .06), (.12, .0)], 'paint', (1.0, .90, .66), 18, .9)


def tulips(k, f, a, d, z):
    lathe(k, f, a, d, z, [(.001, 0), (.04, 0), (.052, .07), (.036, .15), (.042, .18)], 'paint', (.80, .84, .86), 14, .1)
    for i in range(9):
        t = i * 2.4; s = .05 + .012 * i; p = [f(a, d, z + .10), f(a + math.cos(t) * s * .5, d + math.sin(t) * s * .5, z + .27), f(a + math.cos(t) * s, d + math.sin(t) * s, z + .37 + .012 * (i % 3))]; k.tube(p, .004, 'paint', 5, (.22, .44, .14)); lathe(k, f, a + math.cos(t) * s, d + math.sin(t) * s, z + .37 + .012 * (i % 3), [(.004, -.01), (.022, .008), (.020, .035), (.008, .055)], 'paint', ((.90, .16, .14), (.96, .70, .18), (.94, .46, .50))[i % 3], 8, .2)


def chandelier(k):
    f = Frame((3.0, 2.3), (1, 0)); k.tube([f(0, 0, H), f(0, 0, H - .42)], .012, 'paint', 8, BRASS)
    for i in range(3 if NEW else 2):
        t = i / 3 * math.tau; a, d = math.cos(t) * .26, math.sin(t) * .26; k.tube([f(0, 0, H - .42), f(a, d, H - .40)], .009, 'paint', 6, BRASS); lathe(k, f, a, d, H - .55, [(.001, 0), (.05, .01), (.085, .08), (.07, .16), (.03, .18)], 'paint', (1.0, .94, .80) if NEW else (.62, .58, .48), 14, .8 if NEW else 0)


def scene(k):
    """Тло на валу: зі стіни сходить на підлогу. Сьогодні лівий край зірвався й звис."""
    y0, y1 = .72, 3.68; f, _ = SAL.side('east'); a0, a1 = SAL.along('east', y0, y1); k.tube([f(a0 - .12, -.12, 2.72), f(a1 + .12, -.12, 2.72)], .05, 'veneer', 12, WOOD); [k.box(f, a - .02, a + .02, -.14, 0, 2.66, 2.80, 'paint', IRON) for a in (a0 - .1, a1 + .1)]
    path = [(-.07, 2.72), (-.07, 1.6), (-.07, .62), (-.10, .36), (-.19, .17), (-.36, .05), (-.60, .014), (-1.1, .010), (-1.62, .010)]; run = np.r_[0, np.cumsum([math.dist(p, q) for p, q in zip(path, path[1:])])]; run /= run[-1]; n = 8
    drop = lambda s: 0 if NEW else max(0, (s - .45) / .55) ** 1.6
    def P(i, s):
        d, z = path[i]; b = drop(s); a = a0 + (a1 - a0) * s
        return f(a - b * .10, d - b * (.16 + .10 * math.sin(s * 9)) * min(1, z / 1.2), max(z - b * 1.25 * (z / 2.72) ** 1.2, .012 + .01 * b * (1 + math.sin(s * 31 + i))))
    for i in range(len(path) - 1):
        for j in range(n): s, e = j / n, (j + 1) / n; k.face([P(i + 1, s), P(i + 1, e), P(i, e), P(i, s)], 'backdrop', 1.0 if NEW else 1.1, uv=[(s * .998 + .001, 1 - run[i + 1] * .998), (e * .998 + .001, 1 - run[i + 1] * .998), (e * .998 + .001, 1 - run[i] * .998), (s * .998 + .001, 1 - run[i] * .998)])
        if not NEW:
            for j in range(4, n): s, e = j / n, (j + 1) / n; o = np.array((.005, 0, -.006)); k.face([P(i, s) + o, P(i, e) + o, P(i + 1, e) + o, P(i + 1, s) + o], 'cloth', (.62, .56, .44))
    # Стілець для портрета: віденський, з круглим сидінням.
    q = Loose((5.18, 2.16, 0), rad(-96)) if NEW else Loose((5.0, 1.25, .24), .5, rad(82), .1); t = WOOD * .75
    for i in range(4): a = i / 4 * math.tau + .785; k.tube([q(math.cos(a) * .20, math.sin(a) * .20, .0), q(math.cos(a) * .15, math.sin(a) * .15, .45)], [.013, .017], 'veneer', 8, t)
    lathe(k, q, 0, 0, .44, [(.001, 0), (.20, 0), (.21, .012), (.20, .03), (.001, .034)], 'veneer', t, 20); lathe(k, q, 0, 0, .2, [(.155, 0), (.17, .008), (.155, .016), (.145, .008), (.155, 0)], 'veneer', t, 16)
    for r, h in ((.19, .92), (.12, .80)): k.tube([q(math.cos(a) * r, .17 + .05 * math.sin(a), .47 + math.sin(a) * (h - .47)) for a in np.linspace(0, math.pi, 13)], .011, 'veneer', 8, t)


def camera(k):
    """Павільйонна камера: дерев'яний станок на колесах, дві рамки, гармошка, об'єктив у латуні, темне покривало."""
    x, y = 3.86, 1.16; t = WOOD * .72; turn = rad(90) + math.atan2(2.16 - y, 5.18 - x) + (0 if NEW else .22); q = Loose((x, y, 0), turn)  # d<0 — до стільця
    for a in (-.26, .26):
        k.box(q, a - .025, a + .025, -.34, .34, .07, .13, 'veneer', t); k.box(q, a - .03, a + .03, -.05, .05, .13, 1.02, 'veneer', t)
        for d in (-.30, .30): lathe(k, Loose(q(a - .015, d, .035), turn + rad(90), rad(90)), 0, 0, 0, [(.001, 0), (.035, 0), (.035, .03), (.001, .03)], 'paint', BLACK, 12)
        k.tube([q(a, -.28, .13), q(a, -.04, .62)], .014, 'veneer', 6, t); k.tube([q(a, .28, .13), q(a, .04, .62)], .014, 'veneer', 6, t)
    k.box(q, -.23, .23, -.03, .03, .34, .40, 'veneer', t); k.tube([q(-.34, 0, .78), q(.34, 0, .78)], .012, 'paint', 8, BRASS); lathe(k, Loose(q(.34, 0, .78), turn + rad(90), rad(90)), 0, 0, 0, [(.02, 0), (.075, .005), (.075, .02), (.02, .025)], 'paint', BRASS, 14)
    k.box(q, -.30, .30, -.44, .40, 1.02, 1.06, 'veneer', t)
    for d0, d1, s, h in ((-.34, -.29, .17, .36), (.18, .27, .23, .48)): z = 1.06; k.box(q, -s, s, d0, d1, z, z + h, 'veneer', t * 1.1)
    n = 9  # гармошка
    ring = lambda i: (-.29 + .47 * i / n, .15 + (.21 - .15) * i / n - (.022 if i % 2 else 0), .32 + (.44 - .32) * i / n - (.03 if i % 2 else 0))
    for i in range(n):
        (d0, s0, h0), (d1, s1, h1) = ring(i), ring(i + 1); c0 = 1.06 + .18 + .06 * i / n; c1 = 1.06 + .18 + .06 * (i + 1) / n; A = [q(-s0, d0, c0 - h0 / 2), q(s0, d0, c0 - h0 / 2), q(s0, d0, c0 + h0 / 2), q(-s0, d0, c0 + h0 / 2)]; B = [q(-s1, d1, c1 - h1 / 2), q(s1, d1, c1 - h1 / 2), q(s1, d1, c1 + h1 / 2), q(-s1, d1, c1 + h1 / 2)]; tone = np.array((.34, .08, .07) if NEW else (.20, .13, .11)) * (1.0 if i % 2 else .7)
        for u in range(4): v = (u + 1) % 4; k.face([A[u], B[u], B[v], A[v]], 'paint', tone)
    o = Loose(q(0, -.34, 1.24), turn, rad(90)); lathe(k, o, 0, 0, 0, [(.10, 0), (.10, .012), (.062, .014), (.062, .07), (.072, .075), (.072, .13), (.058, .132)], 'paint', BRASS, 20); lathe(k, o, 0, 0, .128, [(.058, 0), (.001, .012)], 'paint', (.10, .14, .22), 20)
    # Покривало з-за спини: у робочий день відкинуте набік.
    c = (.09, .085, .10) if NEW else (.13, .12, .11); w = .27
    def sheet(P, B, hems):
        """Полотно з виворотом: `hems` — номери країв, які підшито, щоб крізь шов не просвічувало."""
        k.face(P, 'cloth', c); k.face(B[::-1], 'cloth', c); [k.face([P[(n + 1) % 4], P[n], B[n], B[(n + 1) % 4]], 'cloth', c) for n in hems]
    top = 1.565; line = [(.14, top), (.30, top), (.335, 1.30), (.37, 1.18 if NEW else .98)]; wave = lambda a: .02 * math.sin(a * 40)
    lie = lambda a, n, off=0: q(a, line[n][0] + wave(a) - (off if n > 1 else 0), line[n][1] - off)
    for i in range(6):
        a0, a1 = -w + i * w / 3, -w + (i + 1) * w / 3
        for n in range(3): sheet([lie(a0, n), lie(a1, n), lie(a1, n + 1), lie(a0, n + 1)], [lie(a0, n, .008), lie(a1, n, .008), lie(a1, n + 1, .008), lie(a0, n + 1, .008)], {0: (0,), 1: (), 2: (2,)}[n])
    for s in (-1, 1): z = [q(s * w, .14, top), q(s * w, .30, top), q(s * (w + .02), .335, 1.10), q(s * (w + .02), .17, 1.14)]; z = z if s < 0 else z[::-1]; sheet(z, [p - q.m @ np.array((s * .006, 0, 0)) for p in z], range(4))


FLOOD = [((4.55, .52), 2.02, (5.18, 2.16)), ((4.62, 3.80), 2.12, (5.18, 2.16))]


def floodlights(k):
    """Два софіти на триногах: рефлектори дивляться на стілець."""
    for i, ((x, y), z, to) in enumerate(FLOOD):
        t = (.30, .31, .32) if NEW else (.24, .20, .17); fallen = not NEW and i == 0; q = Loose((x, y, 0), 0) if not fallen else Loose((4.35, .42, .07), 0, 0, rad(88)); k.tube([q(0, 0, .12), q(0, 0, z)], .014, 'paint', 8, t)
        for j in range(3): a = j / 3 * math.tau + .5; k.tube([q(0, 0, .45), q(math.cos(a) * (.40 if not fallen else .12), math.sin(a) * (.40 if not fallen else .12), .012)], .010, 'paint', 6, t)
        if fallen: h = Loose((2.55, .50, .20), .7, rad(35))
        else: yaw = math.atan2(to[1] - y, to[0] - x) + rad(90); h = Loose((x, y, z), yaw, rad(16))
        # Рефлектор: тарілка лицем уперед (d < 0), усередині лампа.
        g = Loose(h(0, 0, 0), 0); g.m = h.m @ np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float); lathe(k, g, 0, 0, -.10, [(.001, 0), (.05, .004), (.06, .05)], 'paint', t, 18); lathe(k, g, 0, 0, -.05, [(.06, 0), (.13, .06), (.18, .16)], 'paint', (.72, .73, .72) if NEW else (.42, .36, .30), 18); inner = [(.178, .16), (.128, .064), (.06, .008), (.001, .004)]; lathe(k, g, 0, 0, -.05, inner, 'paint', (1.0, .96, .84) if NEW else (.52, .47, .40), 18, .8 if NEW else 0); lathe(k, g, 0, 0, -.03, [(.02, 0), (.045, .05), (.035, .09), (.001, .105)], 'paint', (1.0, .95, .80) if NEW else (.6, .58, .52), 12, 1.0 if NEW else 0)


# ── Темна кімната ─────────────────────────────────────────
TRAYS = [(.62, 1.18), (1.34, 1.90), (3.02, 3.50)]


def dark(k):
    f, w = DARK.side('north'); t = WOOD * .9; zinc = (.58, .60, .60) if NEW else (.42, .34, .26); top = .86
    # Мокрий стіл: стільниця, оббита цинком, полиця з бутлями під нею, жолоб раковини.
    k.box(f, .42, 4.72, -.64, 0, .80, top, 'white', zinc, skip='k'); k.box(f, .42, 4.72, -.655, -.64, .76, top + .022, 'white', np.array(zinc) * .9); k.box(f, .46, 4.70, -.56, -.02, .22, .25, 'veneer', t, skip='k')
    for a in (.44, 1.86, 3.28, 4.65): k.box(f, a, a + .06, -.62, -.56, 0, .80, 'veneer', t, skip='tb'); k.box(f, a, a + .06, -.08, -.02, 0, .80, 'veneer', t, skip='tb')
    for i, (a0, a1) in enumerate(TRAYS): tray(k, f, a0, a1, -.56, -.14, top, i)
    basin(k, f, 3.72, 4.42, top)
    # Червоний ліхтар на стіні.
    x, y, z = PLACES['lantern']; a = x - DARK.x0; k.box(f, a - .12, a + .12, -.15, 0, z - .15, z + .15, 'paint', (.10, .10, .10), skip='k'); k.quad(f, a - .092, a + .092, z - .115, z + .115, -.153, 'paint', (.95, .05, .02) if NEW else (.26, .06, .05), .38 if NEW else 0); k.box(f, a - .14, a + .14, -.18, 0, z + .15, z + .165, 'paint', (.10, .10, .10), skip='k'); k.tube([f(a, -.06, z + .165), f(a, -.03, 2.7)], .008, 'paint', 6, BLACK)
    line(k, f, w); shelves(k); bench(k); lamp(k)
    if not NEW: litter(k)


def tray(k, f, a0, a1, d0, d1, z, i):
    """Емальована кювета з рідиною; у кожній — своя мить відбитка."""
    h = .065; t = (.93, .93, .90) if NEW else (.70, .60, .48); rim = ((.72, .14, .12), (.16, .34, .62), (.20, .46, .26))[i] if NEW else (.34, .20, .13); s = .012
    if not NEW and i == 1: f = (lambda g: lambda a, d, q: g(a + .07, d - .05 + .12 * (a - a0), q))(f)
    for u0, u1, v0, v1 in ((a0, a1, d0, d0 + s), (a0, a1, d1 - s, d1), (a0, a0 + s, d0 + s, d1 - s), (a1 - s, a1, d0 + s, d1 - s)): k.box(f, u0, u1, v0, v1, z, z + h, 'enamel', t, skip='b'); k.box(f, u0 - .003, u1 + .003, v0 - .003, v1 + .003, z + h, z + h + .007, 'paint', rim)
    liquid = ((.80, .62, .36), (.74, .80, .82), (.62, .74, .72))[i] if NEW else (.36, .24, .16); k.face([f(a0 + s, d0 + s, z + .036), f(a1 - s, d0 + s, z + .036), f(a1 - s, d1 - s, z + .036), f(a0 + s, d1 - s, z + .036)], 'paint', liquid)
    if NEW:
        c = (15, 6, 9)[i]; am, dm, ww, hh = (a0 + a1) / 2, (d0 + d1) / 2, .15, .12; q = Loose(f(am, dm, z + .040), math.atan2(f.a[1], f.a[0]) + rad(90) + (.12, -.1, .06)[i], rad(-90)); shot(k, q, -hh * .95, hh * .95, -ww * .8, ww * .8, 0, c, False)
        p = [f(a1 - .10, d0 - .02, z + h + .012), f(a1 - .16, (d0 + d1) / 2, z + h + .03)]; [k.tube([p[0] + np.array((o, 0, 0)), p[1]], .005, 'veneer', 6, 1.3) for o in (-.012, .012)]


def basin(k, f, a0, a1, top):
    t = (.93, .93, .90) if NEW else (.66, .54, .42); d0, d1, h, s = -.58, -.12, .15, .02
    for u0, u1, v0, v1 in ((a0, a1, d0, d0 + s), (a0, a1, d1 - s, d1), (a0, a0 + s, d0 + s, d1 - s), (a1 - s, a1, d0 + s, d1 - s)): k.box(f, u0, u1, v0, v1, top, top + h, 'enamel', t, skip='b')
    k.face([f(a0 + s, d0 + s, top + .03), f(a1 - s, d0 + s, top + .03), f(a1 - s, d1 - s, top + .03), f(a0 + s, d1 - s, top + .03)], 'paint', (.60, .70, .72) if NEW else (.30, .20, .14)); m = (a0 + a1) / 2; c = STEEL if NEW else IRON
    k.tube([f(m, -.0, 1.28), f(m, -.10, 1.28), f(m, -.20, 1.26), f(m, -.24, 1.19)], .013, 'paint', 8, c)
    for a in (m - .12, m + .12): k.tube([f(a, 0, 1.28), f(a, -.06, 1.28)], .016, 'paint', 8, c); k.tube([f(a - .03, -.07, 1.28), f(a + .03, -.07, 1.28)], .008, 'paint', 6, c); k.tube([f(a, -.045, 1.28), f(a, -.045, 2.7)], .011, 'paint', 6, (.80, .80, .76) if NEW else IRON)


def line(k, f, w):
    """Шворка над столом. У робочий день на ній сохнуть дев'ять кадрів і один чистий аркуш."""
    z = 2.16; d = -.42; k.tube([f(u * w, d, z - .05 * (1 - (2 * u - 1) ** 2)) for u in np.linspace(0, 1, 13)], .0035, 'paint', 5, (.80, .76, .62) if NEW else (.45, .40, .32)); at = lambda a: z - .05 * (1 - (2 * a / w - 1) ** 2); W, HH = .235, .294
    cells = [*range(9), 14] if NEW else [None, 15, None, None, 15, None]
    for i, c in enumerate(cells):
        a = .30 + i * (w - .6) / (len(cells) - 1); q = Loose(f(a, d, at(a)), math.atan2(f.a[1], f.a[0]) + (.10 * math.sin(i * 2.3) if NEW else .4 * math.sin(i * 2)), rad(4)); [k.box(q, u - .006, u + .006, -.008, .010, -.032, .022, 'veneer', 1.5 if NEW else .9) for u in ((-.08, .08) if c is not None else (0,))]
        if c is not None: k.quad(q, -W / 2, W / 2, -HH - .008, -.004, -.0005, 'paint', (.90, .88, .82)); shot(k, q, -W / 2 + .012, W / 2 - .012, -HH + .006, -.018, -.002, c)


def bottle(k, f, a, d, z, r, h, tint, label=True, cap=BLACK):
    lathe(k, f, a, d, z, [(.001, 0), (r, 0), (r, h * .62), (r * .8, h * .74), (r * .34, h * .82), (r * .34, h * .92)], 'paint', tint, 12, .05 if NEW else 0); lathe(k, f, a, d, z + h * .92, [(r * .42, 0), (r * .42, h * .08), (.001, h * .082)], 'paint', cap, 10)
    if label: q = Loose(f(a, d - r - .002, z + h * .16), math.atan2(f.a[1], f.a[0])); k.quad(q, -r * .62, r * .62, 0, h * .34, 0, 'paint', (.90, .86, .74) if NEW else (.56, .48, .34)); [k.quad(q, -r * .44, r * .44, h * v, h * v + .004, -.001, 'paint', (.2, .16, .14)) for v in (.10, .17, .24)]


def shelves(k):
    """Полиці з реактивами на західній стіні, південніше віконця."""
    f, _ = DARK.side('west'); a0, a1 = DARK.along('west', 4.80, 5.85); r = np.random.default_rng(12); brown, green, clear = ((.34, .14, .05), (.12, .28, .16), (.66, .72, .72))
    for j, z in enumerate((1.02, 1.42, 1.82)):
        if not NEW and j == 2: k.box(Loose(f(a0, -.24, z), math.atan2(f.a[1], f.a[0]), 0, rad(12)), 0, a1 - a0, 0, .24, 0, .02, 'veneer', WOOD)
        else: k.box(f, a0, a1, -.24, 0, z, z + .02, 'veneer', WOOD, skip='k')
        for i in range(6):
            if not NEW and (j == 2 or r.random() < .55): r.uniform(size=3); continue
            u = r.uniform(size=3); tint = np.array((brown, brown, green, clear)[int(u[0] * 4)]) * (1 if NEW else .7); bottle(k, f, a0 + .10 + i * .17, -.12 + .03 * (u[1] - .5), z + .02, .042 + .02 * u[1], .20 + .10 * u[2], tint)
    for a in (a0 + .02, a1 - .04): k.box(f, a, a + .02, -.22, 0, .90, 2.06, 'veneer', WOOD, skip='k')
    # Комод під полицями.
    k.box(f, a0, a1, -.40, 0, .06, .84, 'veneer', WOOD, skip='kb'); [k.box(f, a0 + .02, a1 - .02, -.412, -.40, z, z + .23, 'veneer', WOOD * 1.08, skip='k') or k.box(f, (a0 + a1) / 2 - .05, (a0 + a1) / 2 + .05, -.424, -.412, z + .11, z + .125, 'paint', BRASS, skip='k') for z in (.10, .35, .60)]
    if NEW: [k.box(Loose(f(a0 + .30 + i * .34, -.2, .84), math.atan2(f.a[1], f.a[0]) + .1 * i), -.12, .12, -.09, .09, 0, .05 + .03 * i, 'paint', ((.16, .30, .52), (.78, .62, .20))[i]) for i in range(2)]


def bench(k):
    """Сухий стіл під східною стіною: збільшувач, пачки паперу, годинник. Контрольний аркуш на стіні вішає гра."""
    f, _ = DARK.side('east'); a0, a1 = DARK.along('east', 4.95, 7.28); t = WOOD; k.box(f, a0, a1, -.58, 0, .74, .78, 'veneer', t, skip='k')
    for a in (a0 + .03, a1 - .09): k.box(f, a, a + .06, -.55, -.49, 0, .74, 'veneer', t, skip='tb'); k.box(f, a, a + .06, -.08, -.02, 0, .74, 'veneer', t, skip='tb')
    k.box(f, a0 + .06, a1 - .06, -.55, -.52, .62, .74, 'veneer', t * .9, skip='t'); k.box(f, a0 + .06, a1 - .06, -.5, -.02, .20, .22, 'veneer', t, skip='k')
    e = Loose(f(DARK.along('east', 5.55)[0], -.30, .78), math.atan2(f.a[1], f.a[0]) + (0 if NEW else .12)); enlarger(k, e)
    b = lambda y, d, yaw=0.0: Loose(f(DARK.along('east', y)[0], d, .78), math.atan2(f.a[1], f.a[0]) + yaw)
    if NEW:
        for i, c in enumerate(((.80, .62, .18), (.14, .28, .50), (.62, .12, .12))): k.box(b(6.98, -.22, .1 * i - .1), -.13, .13, -.10, .10, i * .036, i * .036 + .034, 'paint', c); k.box(b(6.98, -.22, .1 * i - .1), -.09, .09, -.1012, -.10, i * .036 + .008, i * .036 + .026, 'paint', (.92, .90, .82), skip='k')
        q = b(6.18, -.18, -.1); k.box(q, -.09, .09, -.05, .05, 0, .17, 'paint', (.12, .12, .13)); k.poly([q(math.cos(i / 20 * math.tau) * .066, -.0515, .092 + math.sin(i / 20 * math.tau) * .066) for i in range(20)], 'paint') if False else [k.face([q(0, -.0515, .092), q(math.cos(i / 20 * math.tau) * .066, -.0515, .092 + math.sin(i / 20 * math.tau) * .066), q(math.cos((i + 1) / 20 * math.tau) * .066, -.0515, .092 + math.sin((i + 1) / 20 * math.tau) * .066)], 'paint', (.94, .92, .84)) for i in range(20)]
        [k.box(q, u - .002, u + .002, -.053, -.0515, z0, z1, 'paint', (.75, .1, .08), skip='k') for u, z0, z1 in ((0, .092, .146),)]; [k.quad(q, math.cos(i / 12 * math.tau) * .056 - .003, math.cos(i / 12 * math.tau) * .056 + .003, .092 + math.sin(i / 12 * math.tau) * .056 - .003, .092 + math.sin(i / 12 * math.tau) * .056 + .003, -.0525, 'paint', BLACK) for i in range(12)]
        shot(k, Loose(b(6.55, -.36, .3)(0, 0, .004), math.atan2(f.a[1], f.a[0]) + .3, rad(-90)), -.09, .09, -.11, .11, 0, 9, False); lathe(k, b(6.62, -.12), 0, 0, 0, [(.001, 0), (.034, 0), (.03, .05), (.036, .10), (.034, .10), (.028, .05), (.001, .01)], 'paint', (.62, .50, .34), 14)
        # Картонна тека для відбитків на стільці.
    else:
        for i in range(3): k.box(b(6.9 - i * .16, -.26 + i * .05, .5 * i), -.12, .12, -.09, .09, 0, .03, 'paint', np.array(((.56, .46, .26), (.30, .32, .34), (.42, .24, .18))[i]))
    # Дзиґлик.
    q = Loose((4.35, 5.25, 0), .3) if NEW else Loose((4.2, 5.2, .17), 1.0, rad(90)); [k.tube([q(math.cos(i * math.tau / 3) * .19, math.sin(i * math.tau / 3) * .19, 0), q(math.cos(i * math.tau / 3) * .10, math.sin(i * math.tau / 3) * .10, .50)], .012, 'paint', 8, STEEL if NEW else IRON) for i in range(3)]; lathe(k, q, 0, 0, .50, [(.001, 0), (.16, 0), (.17, .02), (.15, .045), (.001, .05)], 'cloth', (.36, .10, .09) if NEW else (.24, .16, .14), 18)


def enlarger(k, q):
    """Збільшувач: дошка, похила стійка, голова-гриб із лампою, гармошка, об'єктив і червоний фільтр під ним."""
    g = (.40, .43, .45) if NEW else (.30, .24, .20); k.box(q, -.22, .22, -.25, .20, 0, .028, 'veneer', WOOD * .8); k.tube([q(0, .16, .028), q(0, .10, .86)], .019, 'paint', 12, STEEL if NEW else IRON); c = (0, -.06)
    k.box(q, -.035, .035, -.02, .15, .60, .68, 'paint', g); lathe(k, q, *c, .60, [(.001, 0), (.075, 0), (.08, .02), (.08, .05), (.095, .06), (.098, .16), (.085, .23), (.05, .27), (.022, .285), (.022, .32), (.001, .322)], 'paint', g, 20); lathe(k, q, *c, .655, [(.099, .0), (.101, .008), (.099, .016)], 'paint', BLACK, 20)
    for i in range(5): r0, r1 = (.055, .045) if i % 2 else (.045, .055); lathe(k, q, *c, .50 + i * .02, [(r0, 0), (r1, .02)], 'paint', BLACK, 14)
    lathe(k, q, *c, .455, [(.001, 0), (.024, 0), (.026, .02), (.032, .03), (.032, .045)], 'paint', BRASS, 14); k.tube([q(.03, -.06, .44), q(.03, .02, .47)], .004, 'paint', 5, STEEL); lathe(k, q, *c, .432, [(.001, 0), (.034, 0), (.034, .006), (.001, .006)], 'paint', (1.0, .12, .06) if NEW else (.34, .08, .06), 16, .8 if NEW else 0); k.tube([q(-.12, .06, .64), q(-.035, .06, .64)], .02, 'paint', 10, BLACK)
    # Рамка під папір і чистий аркуш у червоному світлі.
    for u0, u1, v0, v1 in ((-.15, .15, -.18, -.165), (-.15, .15, .05, .065), (-.15, -.135, -.165, .05), (.135, .15, -.165, .05)): k.box(q, u0, u1, v0, v1, .028, .040, 'paint', STEEL if NEW else IRON, skip='b')
    k.face([q(-.135, -.165, .032), q(.135, -.165, .032), q(.135, .05, .032), q(-.135, .05, .032)], 'paint', (.95, .93, .87) if NEW else (.50, .44, .34), .35 if NEW else 0)


def lamp(k):
    f = Frame((3.3, 6.2), (1, 0)); k.tube([f(0, 0, 2.7), f(0, 0, 2.42)], .008, 'paint', 6, BLACK); lathe(k, f, 0, 0, 2.30, [(.17, 0), (.09, .08), (.02, .13)], 'paint', (.22, .24, .24) if NEW else (.30, .22, .17), 18); lathe(k, f, 0, 0, 2.302, [(.001, .06), (.10, .055), (.165, .002)], 'paint', (.80, .20, .14) if NEW else (.40, .34, .28), 18, .5 if NEW else 0); lathe(k, f, 0, 0, 2.27, [(.001, 0), (.028, .012), (.034, .04), (.016, .09)], 'paint', (1.0, .16, .08) if NEW else (.5, .46, .4), 12, 1.0 if NEW else 0)


def litter(k):
    """Тиньк, що осипався, аркуші фотопаперу й картонні коробки по підлозі обох кімнат."""
    r = np.random.default_rng(5); free = lambda x, y: all(math.dist((x, y), p) > .35 for p in [*PLACES['points'].values(), *PLACES['posts'].values()])
    for _ in range(150):
        s = r.uniform(.02, .10); x, y = (r.uniform(1.15, 6.2), r.uniform(.2, 4.25)) if r.random() < .6 else (r.uniform(1.0, 4.6), r.uniform(4.9, 7.5))
        if free(x, y): k.rock((x, y, s * .25), (s, s * r.uniform(.6, 1), s * .5), 'mortar', r.uniform(.8, 1.15))
    for i in range(46):
        x, y = (r.uniform(1.15, 4.6), r.uniform(.3, 4.2)) if i < 20 else (r.uniform(.95, 4.6), r.uniform(4.9, 7.6)); q = Loose((x, y, .006 + .0004 * i), r.uniform(0, 6.3), r.normal(0, .04), r.normal(0, .05)); w, h = r.uniform(.06, .12), r.uniform(.08, .15); t = np.array((.80, .75, .62)) * r.uniform(.6, 1.05); k.face([q(-w, -h, 0), q(w, -h, 0), q(w, h, .0), q(-w, h, .012)], 'paint', t)
    for x, y, a in ((1.25, 7.35, .3), (4.55, 7.45, 1.2)): q = Loose((x, y, 0), a); [k.box(q, *b, 'paint', (.44, .33, .20)) for b in ((-.18, .18, -.13, -.12, 0, .2), (-.18, .18, .12, .13, 0, .2), (-.18, -.17, -.12, .12, 0, .2), (.17, .18, -.12, .12, 0, .2), (-.17, .17, -.12, .12, .004, .01))]


# ── Знахідка ──────────────────────────────────────────────
def props():
    """«Проявник сяйва»: лабораторний бутель, баночка ватних кружалець, піпетка й кружальця, що ведуть до столу."""
    k = Kit(5); x, y, z = PLACES['developer']; px, py = PLACES['points']['trays']; yaw = math.atan2(y - py, x - px) - math.pi / 2; f = Loose((x, y, z), yaw); amber, gold, cream, milk = (.40, .13, .025), (.90, .60, .16), (.92, .87, .74), (.95, .66, .56)
    k.box(f, -.24, .24, -.13, .11, 0, .012, 'paint', (.86, .88, .86), glow=.04)
    lathe(k, f, 0, 0, .012, [(.001, 0), (.062, 0), (.066, .008), (.066, .165), (.058, .195), (.030, .215), (.028, .245), (.034, .248), (.034, .262)], 'paint', amber, 24, .12); lathe(k, f, 0, 0, .274, [(.026, 0), (.030, .012), (.026, .03), (.040, .045), (.044, .066), (.032, .088), (.001, .094)], 'paint', gold, 20, .16)
    lathe(k, f, 0, 0, .150, [(.0668, 0), (.0674, .004), (.0668, .008)], 'paint', gold, 24, .3)
    c = lambda a, d: (a, d); a, d = c(-.155, .0); lathe(k, f, a, d, .012, [(.001, 0), (.046, 0), (.048, .06), (.044, .066)], 'paint', (.80, .88, .90), 18, .14)
    for i in range(4): lathe(k, f, a, d, .040 + i * .013, [(.001, 0), (.040, 0), (.043, .005), (.040, .011), (.001, .012)], 'paint', cream, 18, .16)
    lathe(k, f, .150, .01, .012, [(.001, 0), (.030, 0), (.030, .056), (.012, .068), (.012, .078)], 'paint', milk, 16, .2); lathe(k, f, .150, .01, .090, [(.014, 0), (.014, .022), (.008, .03), (.010, .058), (.004, .066), (.001, .067)], 'paint', (.70, .12, .12), 12, .24)
    for a, d, t in ((.075, -.085, .2), (-.07, -.092, 1.3)): lathe(k, Loose(f(a, d, .0125), t), 0, 0, 0, [(.040, 0), (.043, .004), (.040, .009), (.001, .010)], 'paint', cream, 18, .2)
    way = np.array([(2.1, 2.6), (2.55, 3.6), (3.05, 4.3), (3.05, 5.0), (2.6, 5.7), (2.45, 6.2), (3.0, 7.2), (3.1, 7.5)]); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]; r = np.random.default_rng(3)
    for s in np.arange(.2, run[-1], .42):
        x, y = np.interp(s, run, way[:, 0]) + r.uniform(-.06, .06), np.interp(s, run, way[:, 1]) + r.uniform(-.06, .06)
        if all(math.dist((x, y), p) > .2 for p in PLACES['points'].values()): lathe(k, Loose((x, y, .014), r.uniform(0, 6)), 0, 0, 0, [(.040, 0), (.043, .004), (.040, .009), (.001, .010)], 'paint', cream, 16, .3)
    d = arrays(k.faces)['paint']; np.savez(OUT / 'lab-props.npz', **{f'props/bottle/{q}': v for q, v in d.items()}); p = f(0, -.0672, .092); (OUT / 'lab-labels.json').write_text(json.dumps(dict(bottle=[*map(float, p), yaw]))); print('проявник', len(d['idx']))


def street():
    """Те, що видно крізь вітрину: будинки навпроти й дерева. Світла для них не печемо."""
    k = Kit(6); g = PLACES['street']; block(k, g, 22, -30, (-1, .02), 38.4, 5, 12, 0); block(k, g, -26, -62, (-1, .1), 51.2, 9, 12, 2); block(k, g, 58, -52, (-.7, -.7), 38.4, 9, 12, 1); out = arrays(k.faces); np.savez(OUT / 'lab-far.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()})
    names = list(json.loads((OUT / 'leaves.json').read_text()))
    for epoch in ('now', 'then'):
        r = np.random.default_rng(8); rows = []; put = lambda kind, x, y, h: rows.append((names.index(kind), x, y, g, h, r.uniform(0, 3.1), *(r.uniform(.86, 1.08, 3)), .92, r.uniform(.6, .95)))
        for x, y in ((-3.2, -9), (1.2, -11), (4.9, -8.6), (8.8, -10.5), (-8, -11.5), (13, -9.5)): put('birch' if epoch == 'now' else 'maple', x, y, r.uniform(9, 12) if epoch == 'now' else r.uniform(5, 6.5))
        for _ in range(60 if epoch == 'now' else 22): put(('bush', 'birch', 'maple')[r.integers(3)] if epoch == 'now' else 'bush', r.uniform(-24, 28), r.uniform(-24, -13), r.uniform(1.6, 6) if epoch == 'now' else r.uniform(.8, 1.3))
        for i in range(26): put('weeds' if epoch == 'now' else 'tulips', -4 + i * .42, r.uniform(-3.4, -2.6), r.uniform(.5, .9) if epoch == 'now' else r.uniform(.36, .46))
        for _ in range(260): t = r.uniform(math.pi * 1.02, math.pi * 1.98); D = r.uniform(110, 240); put(('pine', 'birch')[r.integers(2)], math.cos(t) * D, math.sin(t) * D, r.uniform(13, 21))
        np.save(OUT / f'lab-plants-{epoch}.npy', np.array(rows, float))
    n = 128; yy, xx = np.mgrid[0:n, 0:n]; Y = 50 - (yy + .5) / n * 100 - 40; path = (Y > -6.4) & (Y < -3.8); Image.fromarray((path * 255).astype('uint8')).convert('RGB').save(OUT / 'lab-yard.webp', quality=80, method=6)
    a = np.stack([np.full((n, n), .82), np.full((n, n), .8 * SUN[2]), np.full((n, n), .16)], 2); Image.fromarray((np.sqrt(a) * 255).astype('uint8')).save(OUT / 'lab-yard-light.webp', quality=82, method=6)


# ── Збірка, світло, пакунок ───────────────────────────────
LINEAR = lambda v: ((np.asarray(v, float) / 255) ** 2.2)
KVA = 'kvartyra/assets/'; FILE = dict(mortar=KVA + 'mortar.webp', oil=KVA + 'oil.webp', lime=KVA + 'lime.webp', boards=KVA + 'boards.webp', lino=KVA + 'lino.webp', parquet=KVA + 'parquet.webp', veneer=KVA + 'veneer.webp', enamel=KVA + 'enamel.webp', cloth=KVA + 'cloth.webp')


def albedo(mat, tint):
    """Скільки світла вертає поверхня. У червоному світлі темної кімнати беремо ту саму частку: колір додасть гра."""
    if mat in ('white', 'paint'): c = np.ones(3)
    else: c = LINEAR(np.asarray(Image.open(LOCAL / FILE[mat] if mat in FILE else OUT / 'tex-lab' / f'{mat if NEW or mat != "backdrop" else "backdrop2"}.webp').convert('RGB'), float).reshape(-1, 3).mean(0))
    return np.clip(c * tint[:, :3], .02, .85)


def build():
    k = Kit(9, swap=dict(mortar='white', oil='white', lime='white', enamel='white', reveal='white') if NEW else dict(reveal='enamel')); shell(k); salon(k); dark(k)
    charts, dense = chart(k.faces, 2048, pad=1.5, limit=120); faces = k.faces
    # Усе за північною стіною — окремим набором: тоді там горить лише червоний ліхтар.
    if NEW: faces = [(('red:' if np.mean(p, 0)[1] > 4.55 else '') + m, p, *q) for m, p, *q in faces]
    out = arrays(faces, charts); np.savez(OUT / f'lab-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', sum(len(d['idx']) for d in out.values()), {m: len(d['idx']) for m, d in out.items()}, 'текселів на метр', round(dense))
    if not NEW: street(); props()


def load(name): d = np.load(OUT / f'{name}.npz'); mats = {k[:-4] for k in d.files if k.endswith('/pos')}; return {m: {k[len(m) + 1:]: d[k] for k in d.files if k.startswith(m + '/')} for m in sorted(mats)}


def bake(size, samples):
    parts = load(f'lab-{EPOCH}'); [d.update(albedo=albedo(m.split(':')[-1], d['tint'])) for m, d in parts.items()]; s = 300.0; g = PLACES['street']; plane = np.array([(-s, -s, g), (s, -s, g), (s, -.42, g), (-s, -.42, g)]); wall = np.array([(-16, -30, g), (22, -30, g), (22, -30, 15), (-16, -30, 15)], float); windows = []
    for room, side, key in ((SAL, 'south', PLACES['window']), (SAL, 'south', (*PLACES['entrance'], .1, 2.25)), (DARK, 'west', PLACES['hatch'])):
        if NEW and room is DARK: continue
        f, _ = room.side(side); windows.append((f, *room.along(side, *key[:2]), *key[2:]))
    x, y, z = PLACES['lantern']
    fills = [(3.0, 2.3, 2.1, 26.0), *[(px + (tx - px) * .16, py + (ty - py) * .16, pz - .05, 22.0) for (px, py), pz, (tx, ty) in FLOOD], (x, y - .42, z + .05, 5.5), (3.3, 6.2, 2.15, 5.0)] if NEW else [(4.9, 3.4, 2.2, 1.6), (3.0, 1.9, 2.4, 1.2), (3.6, 6.4, 2.0, 1.4)]
    res = shone(list(parts.values()), dict(yard=(plane, np.array([(0, 1, 2), (0, 2, 3)]), (.17, .18, .10)), across=(wall, np.array([(0, 2, 1), (0, 3, 2)]), (.45, .43, .38))), windows, SUN, not NEW, samples, size, fills)
    np.save(OUT / f'lab-light-{EPOCH}.npy', np.stack(res, 2).astype('f4')); print('@@', EPOCH, [tuple(np.round((q[q > 0].min() if q.any() else 0, np.median(q[q > 0]) if q.any() else 0, q.max()), 3)) for q in res])


def finish(epoch):
    a = np.load(OUT / f'lab-light-{epoch}.npy'); r, g, b = (np.maximum(a[..., i], 0) for i in range(3)); a = np.stack([1.95 * r ** .5, 0 * r, 0 * r] if epoch == 'now' else [.9 * r ** .5, g, 1.25 * b ** .60], 2)
    im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im = im.resize((2048, 2048), Image.BILINEAR) if im.width != 2048 else im; im.save(OUT / f'lab-light-{epoch}.webp', quality=84, method=6)


def pack(game):
    game = Path(game); game.mkdir(parents=True, exist_ok=True); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); cells = json.loads((OUT / 'leaves.json').read_text())
    one = lambda name, d, lm: pk.mesh(name, turn(d['pos']), turn(d['nor']), d['uv'] - np.floor(d['uv'].min(0)), lm, d['tint'], d['idx'])
    for epoch in ('now', 'then'):
        [one(f'{epoch}/{m}', d, d['lm']) for m, d in load(f'lab-{epoch}').items()]
        if (OUT / f'lab-light-{epoch}.npy').exists(): finish(epoch); (game / f'light-{epoch}.webp').write_bytes((OUT / f'lab-light-{epoch}.webp').read_bytes())
    for m, d in load('lab-far').items(): one(f'far/{m}', d, d['lm'])
    d = load('lab-props')['props/bottle']; one('props/bottle', d, d['lm'])
    for n in ('yard', 'yard-light'): (game / f'{n}.webp').write_bytes((OUT / f'lab-{n}.webp').read_bytes())
    for f in (OUT / 'tex-lab').iterdir(): (game / f.name).write_bytes(f.read_bytes())
    plants = {e: [[int(q[0]), *(round(float(v), 2) for v in (q[1], q[3], -q[2], *q[4:]))] for q in np.load(OUT / f'lab-plants-{e}.npy')] for e in ('now', 'then')}; labels = {n: [round(float(v), 4) for v in (x, z, -y, yaw)] for n, (x, y, z, yaw) in json.loads((OUT / 'lab-labels.json').read_text()).items()}
    size = pk.write(game / 'lab.bin', dict(plants=plants, kinds=cells, labels=labels)); print('lab.bin', size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


if __name__ == '__main__':
    cmd = sys.argv[2]
    if cmd == 'build': build()
    elif cmd == 'bake': bake(int(sys.argv[3]), int(sys.argv[4]))
    else: pack(sys.argv[3])
