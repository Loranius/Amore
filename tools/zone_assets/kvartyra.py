"""Квартира в панельному будинку Прип'яті: занедбана (`now`) і та сама показова (`then`).

    python tools/zone_assets/kvartyra.py <тека> build now|then
    python tools/zone_assets/kvartyra.py <тека> bake <розмір> <зразків> now|then
    python tools/zone_assets/kvartyra.py <тека> pack <тека гри> [<тека карт>]

Планування типове для панельних будинків, а не обміряне: кімнати складено за
фото чотирьох різних квартир. Осі — метри: x на схід, y на північ, z вгору; нуль —
південна стіна вітальні, підлога п'ятого поверху. Вікна дивляться на південь.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, str(Path(__file__).parent))
from indoors import Loose, Room, arrays, bar, lathe, pillow, shone  # noqa: E402
from kit import SIZES, Frame, Kit, pack as chart  # noqa: E402
from packing import Packer  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'; NEW = EPOCH == 'then'
PLACES = json.loads((HERE / '../../src/features/zone/locations/kvartyra/places.json').read_text()); H = PLACES['ceiling']; GROUND = PLACES['ground']
SIZES.update(daisy=2, mortar=3, oil=2, lime=4, boards=2, redfloor=2, parquet=1.6, check=1.2, veneer=1.2, enamel=1, gold=1, cloth=.5, rug=1, lino=1, white=1, board=1.2, glasswork=1)
ROOM = {n: Room(b, H) for n, b in PLACES['rooms'].items()}; DOOR = {(a, b): (x, y) for a, b, x, y in PLACES['doors']}
SUN = np.array(PLACES['sun'], float); SUN /= np.linalg.norm(SUN)
# Вікна: стіна, від і до в координатах плану, низ, верх, межі стулок.
WINDOWS = dict(living=(-1.12, 1.06, .86, 2.26, (-1.12, -.42, .36, 1.06)), kitchen=(2.72, 3.92, .92, 2.26, (2.72, 3.32, 3.92)), bedroom=(-4.42, -2.98, .86, 2.26, (-4.42, -3.7, -2.98)))
DEEP = .30
CREAM, DARK, BLACK, STEEL, BROWN, PINK = (.80, .76, .62), (.10, .055, .035), (.03, .03, .032), (.55, .56, .57), (.30, .16, .09), (.62, .30, .27)
WHITE = (.86, .85, .81) if NEW else (.95, .93, .88)
R = np.random.default_rng(31 if NEW else 30)


# ── Коробка ───────────────────────────────────────────────
def shell(k):
    W = {n: [(w[0], w[1], w[2], w[3], DEEP)] for n, w in WINDOWS.items()}; gap = .43
    (hx, _), (px, _), (lx, _), (_, by) = DOOR[('hall', 'passage')], DOOR[('passage', 'kitchen')], DOOR[('hall', 'living')], DOOR[('living', 'bedroom')]
    P = ROOM['passage']; tall = 2.06
    look = dict(hall=('gold', 'parquet', .92) if NEW else ('mortar', 'boards', 1), passage=('gold', 'parquet', .92) if NEW else ('mortar', 'boards', 1), kitchen=('white', 'check', (.40, .74, .70)) if NEW else ('oil', 'redfloor', 1), living=('gold', 'parquet', 1) if NEW else ('mortar', 'lino', 1), bedroom=('daisy', 'parquet', 1) if NEW else ('daisy', 'boards', 1))
    holes = dict(
        hall=dict(south=[(P.x0, P.x1, 0, H, 0), (lx - .4, lx + .4, 0, tall, 0)]), passage=dict(south=[(px - .4, px + .4, 0, tall, 0)]),
        kitchen=dict(south=W['kitchen'], north=[(px - .4, px + .4, 0, tall, .14)]), living=dict(south=W['living'], north=[(lx - .4, lx + .4, 0, tall, .14)], west=[(by - .4, by + .4, 0, tall, .16)]),
        bedroom=dict(south=W['bedroom'], east=[(by - .4, by + .4, 0, tall, 0)]))
    for name, room in ROOM.items():
        wall, floor, tint = look[name]; uv = None
        if floor == 'lino': uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
        room.build(k, wall, floor, 'white' if NEW else 'lime', holes[name], wall_tint=tint, floor_uv=uv, floor_tint=1, ceiling_tint=.9 if NEW else 1, skip=('north',) if name == 'passage' else ())
    # Пороги в прорізах: між кімнатами підлога не рветься.
    for x0, x1, y0, y1 in ((lx - .4, lx + .4, 4.9, 5.04), (px - .4, px + .4, 3.28, 3.42), (-2, -1.84, by - .4, by + .4)): k.box(Frame((x0, y0), (1, 0)), 0, x1 - x0, 0, y1 - y0, -.02, .012, 'board', .9, skip='b')
    skirting(k, holes)
    for room, name, at, two in ((ROOM['living'], 'north', lx, 0), (ROOM['hall'], 'south', lx, 0), (ROOM['kitchen'], 'north', px, 0), (ROOM['passage'], 'south', px, 0), (ROOM['living'], 'west', by, 0), (ROOM['bedroom'], 'east', by, 0)): casing(k, room, name, at - .4, at + .4, tall)


def skirting(k, holes):
    t = (.42, .22, .12) if NEW else (.30, .22, .17)
    for name, room in ROOM.items():
        for side in ('south', 'north', 'west', 'east'):
            if name == 'passage' and side == 'north': continue
            f, w = room.side(side); cuts = sorted(room.along(side, *h[:2]) for h in holes[name].get(side, ()) if h[2] == 0); a = 0
            for b0, b1 in [*cuts, (w, w)]:
                if b0 - a > .05: k.box(f, a, b0, -.018, 0, 0, .062, 'paint', t, skip='bk')
                a = b1


def casing(k, room, side, v0, v1, top):
    f, _ = room.side(side); a0, a1 = room.along(side, v0, v1); w = .075
    for u0, u1, z0, z1 in ((a0 - w, a0, 0, top + w), (a1, a1 + w, 0, top + w), (a0, a1, top, top + w)): k.box(f, u0, u1, -.022, 0, z0, z1, 'enamel', WHITE, skip='k')


def leaf(k, f, a0, d0, z0, w, h, mat='enamel', tint=None, pane=False):
    """Дверна стулка: полотно з двома фільонками й ручкою; `f` уже повернута вздовж полотна."""
    t = tint or WHITE; k.box(f, a0, a0 + w, d0, d0 + .036, z0, z0 + h, mat, t)
    for z, q in ((.16, .62), (.98, .9)):
        for d, s in ((d0 - .008, 1), (d0 + .036, -1)): k.box(f, a0 + .12, a0 + w - .12, d, d + .008, z0 + z, z0 + z + q, 'paint' if pane and z > .5 else mat, (.42, .47, .48) if pane and z > .5 else np.array(t) * .9)
    for d in (d0 - .055, d0 + .05): k.box(f, a0 + w - .1, a0 + w - .07, d, d + .04, z0 + 1.0, z0 + 1.02, 'paint', STEEL); k.box(f, a0 + w - .17, a0 + w - .07, d if d < d0 else d + .03, (d if d < d0 else d + .03) + .015, z0 + .995, z0 + 1.02, 'paint', STEEL)


def doors(k):
    (px, _), (lx, _), (_, by) = DOOR[('passage', 'kitchen')], DOOR[('hall', 'living')], DOOR[('living', 'bedroom')]
    # Міжкімнатні: відчинені й приставлені до стіни. Сьогодні з вітальні одну знято, стоїть під стіною в передпокої.
    leaf(k, Frame((1.80, 4.82), (0, -1)), 0, -.02, .015, .78, 2.02, pane=True) if NEW else leaf(k, Loose((-.55, 6.30, .02), 0, math.radians(8.5)), 0, 0, 0, .78, 2.02, tint=(.95, .72, .58))
    leaf(k, Frame((2.03, 2.46), (0, 1)), 0, -.02, .015, .78, 2.02, pane=True); leaf(k, Frame((-2.05, 4.52), (0, -1)), 0, -.02, .015, .78, 2.02)
    f = Frame((3.1, 4.98), (0, -1))  # ванна й туалет: зачинені
    for a in (.08, .82): k.box(f, a - .05, a + .69, -.03, 0, 0, 2.09, 'enamel', WHITE, skip='k'); leaf(k, f, a, -.05, .01, .62, 1.98)
    f, _ = ROOM['hall'].side('east'); a0, a1 = ROOM['hall'].along('east', 5.36, 6.22); k.box(f, a0 - .08, a1 + .08, -.04, 0, 0, 2.14, 'enamel', WHITE, skip='k'); k.box(f, a0, a1, -.075, -.04, .01, 2.05, 'cloth', (.24, .12, .08) if NEW else (.26, .2, .17), skip='k')
    for i in range(5):
        for j in range(9): k.box(f, a0 + .1 + i * .165, a0 + .12 + i * .165, -.082, -.075, .18 + j * .21, .2 + j * .21, 'paint', (.72, .56, .26), skip='k')


# ── Вікна ─────────────────────────────────────────────────
def sash(k, f, a0, a1, z0, z1, d=0.0, w=.055):
    for u0, u1, y0, y1 in ((a0, a0 + w, z0, z1), (a1 - w, a1, z0, z1), (a0 + w, a1 - w, z0, z0 + w), (a0 + w, a1 - w, z1 - w, z1)): k.box(f, u0, u1, d, d + .05, y0, y1, 'enamel', WHITE)


def window(k, name):
    v0, v1, z0, z1, parts = WINDOWS[name]; room = ROOM[name]; f, _ = room.side('south'); a0, a1 = room.along('south', v0, v1); cuts = room.along('south', *parts); sash(k, f, a0, a1, z0, z1, .15, .05)
    for a in cuts[1:-1]: k.box(f, a - .035, a + .035, .14, .20, z0, z1, 'enamel', WHITE)
    for i, (b0, b1) in enumerate(zip(cuts, cuts[1:])):
        if name == 'living' and i == 2: sash(k, f, b0 + .02, b1 - .02, z0 + .03, 1.72, .135); sash(k, f, b0 + .02, b1 - .02, 1.76, z1 - .03, .135); continue  # кватирка
        if name == 'bedroom' and i == 1 and not NEW: continue
        sash(k, f, b0 + .02, b1 - .02, z0 + .03, z1 - .03, .135)
    if name == 'bedroom' and not NEW:
        # Стулка, яку протяг відчинив у кімнату ще давно; скло на ній сіре від пилу.
        hinge = f(cuts[2] - .02, .13, 0); q = Loose((hinge[0], hinge[1], 0), math.radians(180 + 66)); w = cuts[2] - cuts[1] - .03; g = lambda a, d, z: q(-a, d, z)
        sash(k, Mirror(q), 0, w, z0 + .03, z1 - .03, 0)
        for d, turn in ((.02, 1), (.03, -1)): p = [Mirror(q)(a, d, z) for a, z in ((.055, z0 + .085), (w - .055, z0 + .085), (w - .055, z1 - .085), (.055, z1 - .085))]; k.face(p if turn > 0 else p[::-1], 'paint', (.50, .54, .55))
    wide = -.2 if name == 'living' else -.12; k.box(f, a0 - .07, a1 + .07, wide, .15, z0 - .045, z0 + .003, 'enamel', WHITE); k.box(f, a0, a1, .2, .36, z0 - .03, z0 - .01, 'paint', STEEL)
    if NEW: curtains(k, f, a0, a1, dict(living=(.86, .56, .22), kitchen=(.92, .90, .82), bedroom=(.92, .86, .74))[name], name == 'kitchen')


class Mirror:
    """Стулка на правих петлях: a рахуємо від петлі всередину кімнати, лице — до вікна."""

    def __init__(self, q): self.q = q

    def __call__(self, a, d, z): return self.q(a, d, z)


def curtains(k, f, a0, a1, tint, short):
    low = 1.0 if short else .06; top = 2.40; side, inner = (.1, .16) if short else (.3, .12); k.box(f, a0 - side - .04, a1 + side + .04, -.16, -.13, top - .02, top + .02, 'veneer', 1)
    for b0, b1 in ((a0 - side, a0 + inner), (a1 - inner, a1 + side)):
        n = 30; pts = [(b0 + (b1 - b0) * i / n, -.145 + .026 * math.sin(i / n * math.tau * 5)) for i in range(n + 1)]
        for (p, u), (q, v) in zip(pts, pts[1:]): face = [f(p, u, low), f(q, v, low), f(q, v, top), f(p, u, top)]; k.face(face, 'cloth', tint, .16); back = [f(q, v + .003, low), f(p, u + .003, low), f(p, u + .003, top), f(q, v + .003, top)]; k.face(back, 'cloth', np.array(tint) * .9, .16)
    k.box(f, a0 - side - .04, a1 + side + .04, -.175, -.125, top - .19 if not short else top - .3, top + .01, 'cloth', np.array(tint) * .94, glow=.06)


# ── Меблі ─────────────────────────────────────────────────
def radiator(k, f, a, n, z=.16, h=.5):
    t = WHITE if NEW else (.92, .90, .84)
    for i in range(n):
        x = a + i * .078
        for d in (-.15, -.085): k.tube([f(x, d, z), f(x, d, z + h)], .021, 'enamel', 8, t, False)
        k.box(f, x - .012, x + .012, -.15, -.085, z + .04, z + h - .04, 'enamel', t); bar(k, f, pillow(-.178, -.058, z - .035, z + .03, .03), x - .037, x + .037, 'enamel', t); bar(k, f, pillow(-.178, -.058, z + h - .03, z + h + .035, .03), x - .037, x + .037, 'enamel', t)
    for q in (z, z + h): k.tube([f(a - .3, -.118, q), f(a, -.118, q)], .014, 'enamel', 8, t)
    k.tube([f(a - .3, -.118, 0), f(a - .3, -.118, H)], .014, 'enamel', 8, t)


def convector(k, f, a0, a1):
    t = WHITE if NEW else (.72, .74, .62); k.box(f, a0, a1, -.1, -.085, .30, .62, 'enamel', t); k.box(f, a0, a1, -.085, 0, .60, .62, 'enamel', t, skip='k')
    for a in (a0, a1 - .012): k.box(f, a, a + .012, -.09, 0, .30, .62, 'enamel', t)
    for z in (.36, .46): k.tube([f(a0 - .12, -.05, z), f(a1 + .5, -.05, z)], .013, 'enamel', 8, t)
    for i in range(int((a1 - a0) / .05)): k.box(f, a0 + .03 + i * .05, a0 + .034 + i * .05, -.082, -.01, .31, .52, 'paint', (.25, .25, .24) if NEW else (.2, .17, .14))


def cabinet(k, f, a0, a1, z0, z1, deep, shelves=(), doors=(), back=DARK, tint=1.0, mat='veneer'):
    """Короб меблевої стінки: боковини, полиці, задня стінка. `doors` — (від, до, низ, верх, вид, кут)."""
    t = .018; k.box(f, a0, a0 + t, -deep, 0, z0, z1, mat, tint, skip='k'); k.box(f, a1 - t, a1, -deep, 0, z0, z1, mat, tint, skip='k'); k.quad(f, a0 + t, a1 - t, z0, z1, -.006, 'paint', back)
    for z in (z0, *shelves, z1 - t): k.box(f, a0 + t, a1 - t, -deep, -.006, z, z + t, mat, tint, skip='klr')
    for b0, b1, y0, y1, kind, turn in doors:
        p = f(b0 if turn >= 0 else b1, -deep, 0); base = math.atan2(f.a[1], f.a[0]); q = Loose((p[0], p[1], 0), base - math.radians(turn)); u0, u1 = (0, b1 - b0) if turn >= 0 else (b0 - b1, 0)
        if kind == 'glass':
            for v0, v1, w0, w1 in ((u0, u0 + .05, y0, y1), (u1 - .05, u1, y0, y1), (u0 + .05, u1 - .05, y0, y0 + .05), (u0 + .05, u1 - .05, y1 - .05, y1)): k.box(q, v0, v1, -.018, 0, w0, w1, mat, tint)
            if not NEW: k.quad(q, u0 + .05, u1 - .05, y0 + .05, y1 - .05, -.01, 'paint', (.34, .36, .35))
        else: k.box(q, u0, u1, -.018, 0, y0, y1, mat, np.array(tint) * R.uniform(.9, 1.06)); h = u1 - .06 if turn >= 0 else u0 + .05; k.box(q, h, h + .012, -.03, -.018, (y0 + y1) / 2 - .05, (y0 + y1) / 2 + .05, 'paint', (.7, .6, .34))


def wall_unit(k):
    """«Стінка» вздовж західної стіни вітальні, від вікна до дверей у спальню."""
    f, _ = ROOM['living'].side('west'); D = .42; t = 1.35 if NEW else 1.2; a = .2; hi = 2.18
    if NEW:
        cabinet(k, f, a, a + .8, .06, .82, D, (), ((a, a + .4, .08, .81, 'wood', 0), (a + .4, a + .8, .08, .81, 'wood', 0)), tint=t); cabinet(k, f, a, a + .8, .82, hi, .30, (1.2, 1.55, 1.88), ((a, a + .4, .84, hi - .02, 'glass', 0), (a + .4, a + .8, .84, hi - .02, 'glass', 0)), back=(.36, .17, .08), tint=t)
        cabinet(k, f, a + .8, a + 1.72, .06, .62, D, (), ((a + .8, a + 1.26, .08, .34, 'wood', 0), (a + 1.26, a + 1.72, .08, .34, 'wood', 0), (a + .8, a + 1.26, .35, .61, 'wood', 0), (a + 1.26, a + 1.72, .35, .61, 'wood', 0)), tint=t); cabinet(k, f, a + .8, a + 1.72, .62, hi, .30, (1.36, 1.74), (), back=(.36, .17, .08), tint=t); cabinet(k, f, a + 1.72, a + 2.5, .06, hi, D, (), ((a + 1.72, a + 2.11, .08, hi - .02, 'wood', 0), (a + 2.11, a + 2.5, .08, hi - .02, 'wood', 0)), tint=t)
        books(k, f, a + .84, a + 1.5, 1.38, -.27); books(k, f, a + .95, a + 1.68, 1.76, -.27); books(k, f, a + .05, a + .5, 1.9, -.25)
        for i in range(5): lathe(k, f, a + .12 + i * .14, -.15, 1.22, [(.001, 0), (.026, .002), (.006, .012), (.006, .06), (.03, .08), (.034, .15)], 'paint', (.80, .84, .86), 10)
        for i in range(4): lathe(k, f, a + .14 + i * .17, -.15, 1.57, [(.001, 0), (.03, 0), (.05, .035), (.052, .06)], 'paint', (.92, .88, .82), 12); lathe(k, f, a + .14 + i * .17, -.15, 1.60, [(.052, .0), (.053, .008)], 'paint', (.66, .16, .14), 12)
        television(k, f, a + 1.26, .64)
    else:
        # Те саме, що лишилось на фото: каркас стоїть, половини дверцят нема, шухляди на підлозі.
        cabinet(k, f, a, a + .8, .06, .82, D, (.42,), ((a + .4, a + .8, .08, .81, 'wood', 38),), tint=t); cabinet(k, f, a, a + .8, .82, hi, .30, (1.2, 1.55, 1.88), ((a + .4, a + .8, .84, hi - .02, 'glass', 0),), tint=t); cabinet(k, f, a + .8, a + 1.72, .06, .62, D, (.34,), ((a + 1.26, a + 1.72, .35, .61, 'wood', 0),), tint=t); cabinet(k, f, a + .8, a + 1.72, .62, hi, .30, (1.36, 1.74), (), tint=t); cabinet(k, f, a + 1.72, a + 2.5, .06, hi, D, (1.62,), ((a + 1.72, a + 2.11, .08, hi - .02, 'wood', 72), (a + 2.11, a + 2.5, .08, 1.62, 'wood', 0)), tint=t)
        for x, y, yaw, pitch in ((-1.02, 1.02, .5, 0), (-.72, 1.42, 1.9, .06), (-.95, .52, -.2, .4)): drawer(k, Loose((x, y, .012 if not pitch else .05), yaw, pitch), t)
        k.box(Loose((-1.15, 1.95, .02), 1.2, math.radians(-62)), 0, .46, 0, .018, 0, .74, 'veneer', .8); k.box(Loose((-.62, .74, .01), .35, math.radians(88)), 0, .4, 0, .018, 0, .92, 'veneer', .7); k.box(Loose((-1.38, .3, .85), 1.5, math.radians(30)), 0, .5, 0, .016, 0, .36, 'veneer', .75)


def drawer(k, q, t):
    w, d, h = .42, .36, .13
    for a0, a1, d0, d1 in ((0, w, 0, .016), (0, w, d - .012, d), (0, .012, .016, d - .012), (w - .012, w, .016, d - .012)): k.box(q, a0, a1, d0, d1, 0, h, 'veneer' if d0 == 0 else 'paint', t if d0 == 0 else (.50, .44, .36))
    k.box(q, .012, w - .012, .016, d - .012, .004, .012, 'paint', (.58, .54, .46))


def books(k, f, a0, a1, z, d):
    r = np.random.default_rng(int(a0 * 100 + z * 10)); a = a0; tones = ((.42, .08, .07), (.08, .17, .30), (.12, .26, .16), (.62, .46, .20), (.76, .70, .58), (.28, .13, .09), (.35, .36, .38))
    while a < a1:
        w = r.uniform(.018, .042); h = r.uniform(.19, .27); c = np.array(tones[r.integers(7)]) * r.uniform(.8, 1.15); k.box(f, a, a + w - .001, d, d + .16, z, z + h, 'paint', c); k.box(f, a + .003, a + w - .004, d - .001, d, z + h * .72, z + h * .8, 'paint', (.82, .66, .32), skip='klrtb'); a += w


def television(k, f, a, z):
    """Лампово-напівпровідниковий кольоровий: полірований корпус, опуклий екран, планка з кнопками."""
    k.box(f, a - .36, a + .36, -.40, -.03, z, z + .50, 'veneer', .8); k.box(f, a - .33, a + .15, -.412, -.40, z + .05, z + .45, 'paint', (.03, .03, .032), skip='k')
    n = 6; P = lambda i, j: f(a - .30 + .42 * i / n, -.413 - .018 * (1 - (2 * i / n - 1) ** 2) * (1 - (2 * j / n - 1) ** 2), z + .08 + .34 * j / n)
    for i in range(n):
        for j in range(n): k.face([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], 'paint', (.10, .125, .13))
    k.box(f, a + .18, a + .33, -.408, -.40, z + .05, z + .45, 'paint', (.42, .42, .40), skip='k')
    for j in range(6): k.box(f, a + .2, a + .235, -.42, -.408, z + .16 + j * .045, z + .185 + j * .045, 'paint', (.8, .8, .76), skip='k')
    for j in range(3): k.tube([f(a + .285, -.408, z + .2 + j * .08), f(a + .285, -.43, z + .2 + j * .08)], .017, 'paint', 10, (.75, .74, .7))
    for j in range(5): k.box(f, a + .2, a + .31, -.41, -.408, z + .07 + j * .014, z + .076 + j * .014, 'paint', BLACK, skip='k')


def armchair(k, f, tint):
    """Крісло на тонких ніжках: дерев'яні бильця, дві подушки. Лице — у бік −d."""
    for s in (-1, 1):
        a = s * .31
        for d in (-.28, .30): k.tube([f(a, d, .0), f(a, d + (-.02 if d < 0 else .03), .56)], [.013, .019], 'veneer', 8, .8)
        k.box(f, a - .025, a + .025, -.33, .34, .54, .575, 'veneer', .85); k.box(f, a - .012, a + .012, -.27, .3, .26, .31, 'veneer', .8)
    bar(k, f, pillow(-.30, .26, .30, .44, .05), -.27, .27, 'cloth', tint); q = Loose(f(0, .20, .38), math.atan2(f.a[1], f.a[0]), math.radians(-14)); bar(k, q, pillow(0, .12, 0, .52, .05), -.27, .27, 'cloth', np.array(tint) * .96)


def sofa(k):
    """Диван-ліжко під західною стіною спальні: рожева оббивка, темні поліровані бильця."""
    f, _ = ROOM['bedroom'].side('west'); a0, a1 = 1.12, 3.06; pink = (.86, .43, .39) if NEW else (.66, .40, .37); t = .55 if NEW else .42
    for a in (a0, a1 - .04): k.box(f, a, a + .04, -.86, -.04, .10, .60, 'veneer', t); [k.tube([f(a + .02, d, 0), f(a + .02, d, .1)], [.012, .02], 'veneer', 8, t) for d in (-.78, -.14)]
    k.box(f, a0 + .04, a1 - .04, -.80, -.08, .14, .26, 'veneer', t); bar(k, f, pillow(-.84, -.22, .26, .44, .07, 4), a0 + .045, a1 - .045, 'cloth', pink)
    q = Loose(f(0, -.30, .40), math.atan2(f.a[1], f.a[0]), math.radians(-13)); bar(k, q, pillow(0, .19, 0, .46, .08, 4), a0 + .045, a1 - .045, 'cloth', np.array(pink) * .97)
    if NEW:
        for a, c in ((1.42, (.90, .84, .70)), (2.72, (.40, .62, .52))): bar(k, Loose(f(a, -.42, .44), math.atan2(f.a[1], f.a[0]) + .1, math.radians(-22)), pillow(0, .11, 0, .34, .05), -.19, .19, 'cloth', c)
        # Килим на стіні: без нього така кімната — не вісімдесяті.
        k.face([f(1.0, -.012, 1.02), f(3.2, -.012, 1.02), f(3.2, -.012, 2.42), f(1.0, -.012, 2.42)], 'rug', 1.0, uv=[(0, 0), (1, 0), (1, 1), (0, 1)]); k.box(f, 1.0, 3.2, -.0115, 0, 1.02, 2.42, 'paint', (.10, .02, .025), skip='kf')


def kitchen(k):
    f, _ = ROOM['kitchen'].side('east')
    if NEW:
        c = (.90, .86, .74); at = lambda y0, y1: ROOM['kitchen'].along('east', y0, y1)
        for y0, y1, kind in ((1.22, 1.82, 'sink'), (1.82, 2.42, 'top')):
            a0, a1 = at(y0, y1); k.box(f, a0, a1, -.56, 0, .08, .82, 'paint', c, skip='k'); k.box(f, a0 + .01, a1 - .01, -.576, -.56, .1, .8, 'paint', (.80, .33, .20), skip='k'); k.box(f, a1 - .09, a1 - .05, -.59, -.576, .62, .72, 'paint', STEEL); k.box(f, a0, a1, -.52, 0, 0, .08, 'paint', DARK, skip='k')
            if kind == 'top': k.box(f, a0, a1, -.60, 0, .82, .86, 'paint', (.84, .82, .78), skip='k'); lathe(k, f, (a0 + a1) / 2, -.2, .86, [(.001, 0), (.07, .0), (.075, .13), (.06, .15), (.03, .17), (.001, .19)], 'paint', (.75, .12, .10)); k.tube([f((a0 + a1) / 2 + .06, -.2, .95), f((a0 + a1) / 2 + .13, -.2, 1.01)], [.016, .009], 'paint', 8, (.75, .12, .10))
            else: basin(k, f, a0, a1, -.60, 0, .86, (.93, .93, .90)); k.tube([f((a0 + a1) / 2, -.05, .86), f((a0 + a1) / 2, -.05, 1.06), f((a0 + a1) / 2, -.12, 1.10), f((a0 + a1) / 2, -.26, 1.06)], .011, 'paint', 8, (.8, .8, .8))
        stove(k, Loose(f(at(.62, 1.18)[0], -.58, 0), math.atan2(f.a[1], f.a[0])), whole=True)
        a0, a1 = at(1.22, 2.42); k.box(f, a0, a1, -.32, 0, 1.52, 2.16, 'paint', c, skip='k')
        for i in range(3): k.box(f, a0 + i * .4 + .008, a0 + i * .4 + .392, -.336, -.32, 1.535, 2.145, 'paint', (.80, .33, .20), skip='k')
        a0, a1 = at(.62, 2.42)
        for i in range(18):
            for j in range(4): k.box(f, a0 + i * .1 + .002, a0 + i * .1 + .098, -.008, 0, .90 + j * .1, .998 + j * .1, 'paint', (.93, .93, .89) if (i + j) % 5 else (.40, .62, .66), skip='kb')
        a0, a1 = at(2.6, 3.18); bar(k, Loose(f(a0, 0, 0), math.atan2(f.a[1], f.a[0])), pillow(-.62, -.02, .06, 1.36, .07, 4), 0, a1 - a0, 'paint', (.93, .92, .87)); k.box(f, a0 + .0, a0 + .02, -.63, -.62, .3, 1.2, 'paint', (.6, .6, .58)); k.box(f, a0 + .06, a0 + .1, -.67, -.62, .72, .94, 'paint', STEEL)
        table(k)
    else:
        # Шафка з мийкою повалилась на бік, плита без верху: за фото.
        q = Loose((4.14, 1.02, .015), math.radians(66), 0, math.radians(-9)); t = (.88, .84, .70); k.box(q, 0, .5, 0, .012, 0, .82, 'enamel', t); k.box(q, 0, .5, .46, .472, 0, .82, 'enamel', t); k.box(q, 0, .012, 0, .47, 0, .82, 'enamel', t); k.box(q, .488, .5, 0, .47, 0, .82, 'enamel', t); k.box(q, 0, .5, 0, .47, .8, .82, 'veneer', .6); k.box(q, 0, .5, 0, .47, 0, .01, 'enamel', t)
        s = Loose((4.12, 1.12, .92), math.radians(80), math.radians(-52), math.radians(8)); basin(k, s, 0, .52, -.02, .46, .16, (.80, .77, .68)); stove(k, Loose((2.98, .52, .015), math.radians(-14), 0, math.radians(5)), whole=False)
        b = Loose((2.12, .80, .014), .1); k.box(b, 0, .42, 0, .34, 0, .006, 'paint', (.12, .12, .13)); [k.box(b, *v, 0, .03, 'paint', (.1, .1, .11)) for v in ((0, .42, 0, .008), (0, .42, .332, .34), (0, .008, 0, .34), (.412, .42, 0, .34))]
        for x, y, z, yaw, w, l, c in ((2.35, 1.35, .012, 1.0, .12, .74, .5), (3.62, .50, .012, 2.0, .28, .4, .72), (3.0, 1.75, .012, .2, .09, .6, .45)): k.box(Loose((x, y, z), yaw), 0, w, 0, l, 0, .018, 'veneer', c)
        w, _ = ROOM['kitchen'].side('west'); k.tube([w(.2, -.06, 0), w(.2, -.06, H)], .02, 'enamel', 8, WHITE)
        for _ in range(130):
            x, y = R.uniform(2.05, 4.6), R.uniform(.08, 3.2)
            if math.dist((x, y), PLACES['points']['kitchen']) < .25: continue
            s = R.uniform(.015, .05); q = Loose((x, y, .006), R.uniform(0, 6.3), R.uniform(-.25, .25)); k.face([q(-s, -s * .6, 0), q(s * .9, -s * .8, .004), q(s, s * .7, .0), q(-s * .6, s, .006)], 'paint', np.array((.62, .74, .70)) * R.uniform(.6, 1.1))


def basin(k, f, a0, a1, d0, d1, z, tint):
    """Емальована мийка: широкий борт і чаша зі стоком."""
    r = .07; b0, b1, e0, e1 = a0 + r, a1 - r, d0 + r, d1 - r * 1.4; c0, c1, g0, g1 = b0 + .04, b1 - .04, e0 + .04, e1 - .04; low = z - .16
    for q in ([(a0, d0), (a1, d0), (b1, e0), (b0, e0)], [(a1, d0), (a1, d1), (b1, e1), (b1, e0)], [(a1, d1), (a0, d1), (b0, e1), (b1, e1)], [(a0, d1), (a0, d0), (b0, e0), (b0, e1)]): k.face([f(*p, z) for p in q], 'paint', tint)
    for (p, q), (u, v) in zip((((b0, e0), (b1, e0)), ((b1, e0), (b1, e1)), ((b1, e1), (b0, e1)), ((b0, e1), (b0, e0))), (((c0, g0), (c1, g0)), ((c1, g0), (c1, g1)), ((c1, g1), (c0, g1)), ((c0, g1), (c0, g0)))): k.face([f(*p, z), f(*q, z), f(*v, low), f(*u, low)], 'paint', np.array(tint) * .92); k.face([f(*q, z - .004), f(*p, z - .004), f(*u, low - .01), f(*v, low - .01)], 'paint', np.array(tint) * .6)
    k.face([f(c0, g0, low), f(c1, g0, low), f(c1, g1, low), f(c0, g1, low)], 'paint', np.array(tint) * .85); lathe(k, f, (c0 + c1) / 2, (g0 + g1) / 2, low + .002, [(.03, 0), (.001, .001)], 'paint', (.25, .22, .18), 10); k.box(f, a0, a1, d0, d1, z - .035, z - .001, 'paint', tint, skip='tb')


def stove(k, q, whole):
    """Плита «на чотири конфорки»: духовка з віконцем, ручки; сьогодні верх знято й видно нутро."""
    w, d, h = .5, .56, .85; t = (.94, .94, .91) if whole else (.80, .78, .70); m = 'paint' if whole else 'enamel'
    for a in (0, w - .014): k.box(q, a, a + .014, 0, d, .06, h, m, t)
    k.box(q, 0, w, d - .012, d, .06, h, m, t); k.box(q, 0, w, 0, d, .06, .074, m, t); k.box(q, 0, w, -.012, 0, h - .13, h, m, t); [k.box(q, a, a + .03, b, b + .03, 0, .06, 'paint', BLACK) for a in (.02, w - .05) for b in (.02, d - .05)]
    if whole:
        k.box(q, 0, w, -.012, 0, .08, h - .14, m, t); k.box(q, .08, w - .08, -.016, -.012, .32, .58, 'paint', (.06, .06, .065)); k.tube([q(.06, -.045, h - .19), q(w - .06, -.045, h - .19)], .01, 'paint', 8, STEEL); k.box(q, 0, w, -.012, d, h, h + .012, m, t); k.box(q, 0, w, d - .012, d, h, h + .4, m, t)
        for a in (.13, .37):
            for b in (.14, .40): lathe(k, q, a, b, h + .012, [(.045, 0), (.045, .012), (.001, .013)], 'paint', (.06, .06, .06), 12); [k.box(Loose(q(a, b, h + .03), i * math.pi / 2 + .785), .02, .1, -.004, .004, 0, .006, 'paint', (.07, .07, .07)) for i in range(4)]
    else:
        k.quad(q, .014, w - .014, .08, h - .14, .30, 'paint', (.05, .05, .055)); k.box(q, .02, w - .02, .02, .3, .34, .35, 'paint', (.08, .08, .085)); [k.box(q, a, a + .02, 0, .03, .08, h - .13, 'paint', (.07, .07, .075)) for a in (.014, w - .034)]; dq = Loose(q(.01, -.006, .085), math.atan2(q.m[1, 0], q.m[0, 0]), math.radians(82)); k.box(dq, 0, w - .02, 0, .02, 0, .46, 'enamel', t); k.quad(q, .014, w - .014, h - .13, h - .01, d - .05, 'paint', (.16, .14, .12)); k.box(q, .05, w - .05, .08, d - .1, h - .12, h - .11, 'paint', (.18, .15, .12))
    for i in range(5): lathe(k, Loose(q(.07 + i * .09, -.012, h - .065), math.atan2(q.m[1, 0], q.m[0, 0]), math.radians(90)), 0, 0, 0, [(.017, 0), (.015, .02), (.001, .021)], 'paint', (.08, .08, .085) if whole or i % 2 else (.5, .5, .48), 10)


def table(k):
    """Стіл під західною стіною кухні: клітчаста цератa, салатниця, огірок і ніж для рецепта."""
    f = Frame((2.0, .30), (0, 1)); [k.tube([f(a, d, 0), f(a, d, .73)], .014, 'paint', 8, STEEL) for a in (.06, .94) for d in (-.54, -.06)]; k.box(f, 0, 1.0, -.60, 0, .73, .75, 'check', 1.0); [k.box(f, 0, 1.0, d, d + .002, .60, .75, 'check', .95) for d in (-.602,)]; k.box(f, 0, .002, -.6, 0, .60, .75, 'check', .95); k.box(f, .998, 1.0, -.6, 0, .60, .75, 'check', .95)
    lathe(k, f, .34, -.32, .752, [(.001, 0), (.05, 0), (.06, .012), (.12, .07), (.13, .10), (.122, .098), (.09, .06), (.001, .055)], 'paint', (.90, .90, .86), 20)
    for i in range(16): a = i * 2.4; r = .02 + .0052 * i; lathe(k, Loose(f(.34 + math.cos(a) * r, -.32 + math.sin(a) * r, .845 + .012 * math.sin(i * 1.7)), a, .35 * math.sin(i)), 0, 0, 0, [(.026, 0), (.026, .005), (.001, .0052)], 'paint', (.62, .80, .38) if i % 3 else (.80, .16, .10), 10)
    for x, y in ((2.76, .42),): lathe(k, Frame((x, y), (1, 0)), 0, 0, .42, [(.001, 0), (.16, 0), (.165, .02), (.15, .035), (.001, .04)], 'cloth', (.80, .33, .20), 16); [k.tube([(x + math.cos(t) * .11, y + math.sin(t) * .11, .42), (x + math.cos(t) * .16, y + math.sin(t) * .16, 0)], .011, 'veneer', 7, .9) for t in np.linspace(.78, 5.5, 4)]


# ── Трюмо ─────────────────────────────────────────────────
def dresser_frame(): x, y, z = PLACES['dresser']; px, py = PLACES['points']['bedroom']; v = np.array((px - x, py - y)); v /= np.linalg.norm(v); return Frame((x, y), (-v[1], v[0])), z


LEAVES = ((-.255, .255, 0.0, 1.16), (-.255 - .33, -.255, 32.0, 1.04), (.255, .255 + .33, -32.0, 1.04))  # середнє дзеркало й два бічних: від, до, кут, висота


def mirrors():
    """Чотири кути кожного дзеркала. За ними гра малює скло, а `mirror.py` — відбиток."""
    f, z = dresser_frame(); base = math.atan2(f.a[1], f.a[0]); out = []
    for a0, a1, turn, h in LEAVES:
        hinge = a1 if turn > 0 else a0; q = Loose(f(hinge, .10, z), base + math.radians(turn)); u0, u1 = a0 - hinge, a1 - hinge; out.append((q, u0, u1, .03, h))
    return out


def dresser(k):
    f, z = dresser_frame(); t = 1.55 if NEW else 1.2; w = .56
    k.box(f, -w, w, -.19, .17, z - .30, z, 'veneer', t); [k.tube([f(a, d, 0), f(a, d, z - .3)], [.012, .02], 'veneer', 8, t * .8) for a in (-w + .05, w - .05) for d in (-.15, .13)]
    for a0, a1 in ((-w + .02, -.01), (.01, w - .02)): k.box(f, a0, a1, -.204, -.19, z - .27, z - .03, 'veneer', t * 1.08, skip='k'); k.tube([f((a0 + a1) / 2, -.204, z - .15), f((a0 + a1) / 2, -.226, z - .15)], [.008, .014], 'paint', 10, (.80, .64, .30))
    for q, u0, u1, z0, h in mirrors():
        e = .028; k.box(q, u0, u1, .004, .024, 0, h + e, 'veneer', t * .7)
        for v0, v1, w0, w1 in ((u0, u0 + e, 0, h + e), (u1 - e, u1, 0, h + e), (u0 + e, u1 - e, 0, z0), (u0 + e, u1 - e, h, h + e)): k.box(q, v0, v1, -.012, .004, w0, w1, 'veneer', t)
        k.quad(q, u0 + e, u1 - e, z0, h, .002, 'glasswork', 1.0)
    if NEW:
        # Пуфик збоку, щоб не заступав, і доріжка.
        p = Frame((-3.42, .48), (1, 0)); lathe(k, p, 0, 0, .30, [(.001, 0), (.19, 0), (.20, .03), (.20, .10), (.17, .145), (.001, .155)], 'cloth', (.86, .43, .39), 18); [k.tube([p(math.cos(t) * .13, math.sin(t) * .13, .30), p(math.cos(t) * .17, math.sin(t) * .17, 0)], [.018, .011], 'veneer', 8, .7) for t in np.linspace(.78, 5.5, 4)]


# ── Решта речей ───────────────────────────────────────────
def lamp(k, x, y, kind):
    p = Frame((x, y), (1, 0))
    if not NEW: k.tube([p(0, 0, H), p(.01, .0, H - .2), p(-.012, .01, H - .42)], .004, 'paint', 5, (.12, .1, .08)); lathe(k, p, -.012, .01, H - .47, [(.001, 0), (.016, 0), (.018, .05), (.001, .05)], 'paint', (.1, .09, .08), 8); return
    k.tube([p(0, 0, H), p(0, 0, H - .34)], .006, 'paint', 6, (.7, .56, .26)); lathe(k, p, 0, 0, H - .03, [(.05, 0), (.045, .025), (.001, .03)], 'paint', (.7, .56, .26))
    if kind == 'globe': lathe(k, p, 0, 0, H - .56, [(.001, 0), (.06, .008), (.105, .05), (.12, .11), (.105, .17), (.05, .215)], 'paint', (.96, .92, .82), 18, glow=.35)
    else:
        for i in range(3): t = i / 3 * math.tau + .5; c = (math.cos(t) * .2, math.sin(t) * .2); k.tube([p(0, 0, H - .32), p(c[0] * .7, c[1] * .7, H - .37), p(*c, H - .33)], .007, 'paint', 6, (.7, .56, .26)); lathe(k, p, *c, H - .35, [(.02, 0), (.06, .03), (.085, .10), (.09, .16)], 'paint', (.98, .82, .56), 14, glow=.4); lathe(k, p, *c, H - .35, [(.088, .16), (.058, .032), (.001, .01)], 'paint', (.98, .86, .62), 14, glow=.4)


def living(k):
    f, _ = ROOM['living'].side('south'); a0, a1 = ROOM['living'].along('south', -.2, 1.0); convector(k, f, a0, a1); k.tube([f(.09, -.07, 0), f(.09, -.07, H)], .022, 'enamel', 8, WHITE); wall_unit(k); lamp(k, 0, 2.5, 'three')
    if NEW:
        x0, y0 = -1.1, 1.05; k.face([(x0, y0, .008), (x0 + 1.5, y0, .008), (x0 + 1.5, y0 + 2.25, .008), (x0, y0 + 2.25, .008)], 'rug', 1.0, uv=[(0, 1), (0, 0), (1, 0), (1, 1)])
        armchair(k, Frame((1.32, 1.05), (.25, .97)), (.52, .60, .34)); armchair(k, Frame((1.34, 2.55), (-.12, .99)), (.52, .60, .34)); t = Frame((1.30, 1.80), (0, 1)); lathe(k, t, 0, 0, .50, [(.001, 0), (.24, 0), (.245, .012), (.24, .024), (.001, .025)], 'veneer', .95, 22); [k.tube([t(math.cos(q) * .1, math.sin(q) * .1, .5), t(math.cos(q) * .2, math.sin(q) * .2, 0)], [.016, .011], 'veneer', 8, .8) for q in np.linspace(.5, 4.7, 3)]
        lathe(k, t, .02, .03, .525, [(.001, 0), (.045, 0), (.06, .05), (.045, .12), (.028, .16), (.036, .18)], 'paint', (.22, .42, .55), 16)
        r = np.random.default_rng(12)
        for i in range(9): a = i * 2.4; tip = t(.02 + math.cos(a) * r.uniform(.04, .13), .03 + math.sin(a) * r.uniform(.04, .13), .86 + r.uniform(-.05, .06)); k.tube([t(.02, .03, .66), (np.array(t(.02, .03, .66)) + tip) / 2 + [0, 0, .03], tip], .003, 'paint', 4, (.16, .34, .12), False); g = Loose(tip, a, .7 * math.sin(i)); lathe(k, g, 0, 0, 0, [(.001, 0), (.02, .006), (.032, .02), (.026, .034), (.001, .03)], 'paint', ((.94, .92, .86), (.95, .72, .20), (.90, .48, .52))[i % 3], 9)
        fern(k, .30)
    else:
        for i in range(9): q = Loose((R.uniform(-1.3, 1.6), R.uniform(.3, 4.3), .008), R.uniform(0, 6.3), R.uniform(-.1, .1)); s = R.uniform(.05, .13); k.face([q(-s, -s * .5, 0), q(s, -s * .7, .006), q(s * .8, s * .6, .002), q(-s * .7, s * .5, .01)], 'paint', np.array((.60, .56, .48)) * R.uniform(.6, 1.1))


def fern(k, x):
    """Зелень на підвіконні вітальні: горщик і вузьке листя, що звисає."""
    p = Frame((x - .95, -.03), (1, 0)); z = WINDOWS['living'][2]; lathe(k, p, 0, 0, z, [(.001, 0), (.05, 0), (.07, .11), (.074, .12), (.06, .118), (.001, .10)], 'paint', (.72, .30, .16), 14); r = np.random.default_rng(8)
    for i in range(34):
        a = r.uniform(0, math.tau); L = r.uniform(.14, .30); w = r.uniform(.006, .011); up = r.uniform(.10, .24); c = np.array((.16, .36, .10)) * r.uniform(.7, 1.5); pts = [np.array(p(math.cos(a) * L * u, math.sin(a) * L * u * .62, z + .11 + up * math.sin(u * 2.5) * (1 - .3 * u))) for u in np.linspace(.04, 1, 6)]; side = np.array((-math.sin(a), math.cos(a), 0)) * w
        for j, (u, v) in enumerate(zip(pts, pts[1:])): s0, s1 = (1 - j / 5) ** .5, (1 - (j + 1) / 5) ** .5; quad = [u - side * s0, u + side * s0, v + side * s1, v - side * s1]; k.face(quad, 'paint', c, normal=(0, 0, 1)); k.face(quad[::-1], 'paint', c * .7, normal=(0, 0, -1))


def bedroom(k):
    f, _ = ROOM['bedroom'].side('south'); a0 = ROOM['bedroom'].along('south', -3.35)[0]; radiator(k, f, a0, 7); sofa(k); dresser(k); lamp(k, -3.5, 2.4, 'globe')
    if NEW: k.face([(-3.95, 1.05, .008), (-2.55, 1.05, .008), (-2.55, 2.95, .008), (-3.95, 2.95, .008)], 'rug', (.95, 1.0, 1.0), uv=[(0, 1), (0, 0), (1, 0), (1, 1)])
    else:
        pts = [(-3.5 + .42 * math.cos(t) + .1 * math.sin(2.3 * t), 1.75 + .26 * math.sin(t) + .06 * math.cos(3.1 * t), .008) for t in np.linspace(.4, 9.5, 46)]; k.tube(pts, .006, 'paint', 5, (.03, .03, .032), False)
        for _ in range(70):
            x, y = R.uniform(-4.0, -2.2), R.uniform(.3, 4.6); q = Loose((x, y, .006), R.uniform(0, 6.3)); s = R.uniform(.02, .07); w = s * R.uniform(.1, .7); k.face([q(-s, -w, 0), q(s, -w * .8, .003), q(s * .9, w, .001), q(-s * .8, w * .9, .005)], 'paint', np.array(((.62, .60, .54), (.44, .52, .44), (.52, .40, .28))[R.integers(3)]) * R.uniform(.7, 1.1))


def hall(k):
    x, y = PLACES['notice']; f, _ = ROOM['hall'].side('west'); lamp(k, 3.3, 5.8, 'globe'); g, _ = ROOM['hall'].side('north')
    if NEW:
        a0, a1 = ROOM['hall'].along('north', .1, 1.2); k.box(g, a0, a1, -.03, 0, 1.62, 1.80, 'veneer', .95, skip='k'); [k.tube([g(a0 + .12 + i * .17, -.03, 1.72), g(a0 + .12 + i * .17, -.09, 1.70), g(a0 + .12 + i * .17, -.10, 1.75)], .008, 'paint', 7, (.75, .6, .3)) for i in range(6)]; k.box(g, a0, a1, -.26, 0, 1.86, 1.885, 'veneer', .95, skip='k')
        a0, a1 = ROOM['hall'].along('north', 3.0, 3.75); k.box(g, a0, a1, -.32, 0, .66, .69, 'veneer', .95, skip='k'); [k.box(g, a, a + .025, -.30, 0, 0, .66, 'veneer', .9, skip='k') for a in (a0 + .02, a1 - .045)]; phone(k, Loose(g((a0 + a1) / 2, -.17, .69), .12))
        k.face([(-1.0, 5.42, .008), (1.9, 5.42, .008), (1.9, 6.16, .008), (-1.0, 6.16, .008)], 'rug', (1.0, .95, .9), uv=[(0, 0), (1, 0), (1, 1), (0, 1)]); k.box(Frame((3.9, 5.55), (0, 1)), 0, .5, -.02, .28, .002, .014, 'cloth', (.32, .22, .14))
    else:
        for _ in range(60): x, y = R.uniform(-1.4, 4.4), R.uniform(5.1, 6.42); q = Loose((x, y, .006), R.uniform(0, 6.3)); s = R.uniform(.02, .08); w = s * R.uniform(.3, .9); k.face([q(-s, -w, 0), q(s, -w * .8, .004), q(s * .9, w, .001), q(-s * .8, w * .9, .008)], 'paint', np.array((.56, .52, .46)) * R.uniform(.55, 1.15))
        k.box(Loose((3.35, 6.42, .012), 0, math.radians(14)), 0, .62, 0, .018, 0, 1.3, 'veneer', .62)


def phone(k, q):
    red = (.72, .07, .06); bar(k, q, [(-.09, 0), (-.085, .03), (.02, .085), (.09, .085), (.10, 0)], -.10, .10, 'paint', red); bar(k, Loose(q(0, .055, .10), math.atan2(q.m[1, 0], q.m[0, 0])), pillow(-.022, .022, 0, .034, .012), -.115, .115, 'paint', red); [bar(k, Loose(q(s * .085, .055, .082), math.atan2(q.m[1, 0], q.m[0, 0])), pillow(-.03, .03, 0, .04, .012), -.03, .03, 'paint', red) for s in (-1, 1)]
    d = Loose(q(0, -.034, .060), math.atan2(q.m[1, 0], q.m[0, 0]), math.radians(28)); lathe(k, d, 0, 0, 0, [(.052, 0), (.052, .008), (.001, .009)], 'paint', (.92, .90, .84), 18)
    for i in range(10): t = i / 13 * math.tau + .3; lathe(k, d, math.cos(t) * .037, math.sin(t) * .037, .009, [(.0075, 0), (.001, .0005)], 'paint', (.10, .10, .11), 8)


# ── За вікном ─────────────────────────────────────────────
def outside():
    """Двір п'ятьма поверхами нижче: панельні будинки, які видно з вікон на фото. Світла тут не печемо: далеко."""
    k = Kit(6); g = GROUND
    def block(x, y, along, length, floors, deep, boxes):
        f = Frame((x, y), along, g); h = floors * 2.9 + .9; fac = 'facade'
        for q, L in ((f, length), (f.turn(length, 0, True), deep), (f.turn(length, deep, True).turn(0, 0, False).turn(0, 0, True), length), (f.turn(0, 0, True), 0)):
            if L: k.quad(q, 0, L, .9, h, 0, fac if L == length else 'panel', 1.0); k.quad(q, 0, L, 0, .9, -.02, 'panel', .7)
        k.poly([f(0, 0, h), f(length, 0, h), f(length, deep, h), f(0, deep, h)], 'roof'); k.box(f, -.1, length + .1, -.12, .2, h - .1, h + .45, 'panel', .9, skip='b'); k.quad(f.turn(length, 0, True), 0, deep, 0, h, 0, 'panel')
        end = Frame(f(0, deep, 0)[:2], -f.d[:2], g); k.quad(end, 0, deep, 0, h, 0, 'panel')
        for i in range(boxes): a = length * (i + .5) / boxes; k.box(f, a - 2.2, a + 2.2, 3, 8, h, h + 2.6, 'panel', .95, skip='b')
        for i in range(int(length // 12.8)):
            for fl in range(1, floors): a = i * 12.8 + 6.4; z = .9 + fl * 2.9; k.box(f, a - 1.5, a + 1.5, -1.05, 0, z - .16, z + .92, 'panel', (1.0, .98, .95) if fl % 2 else (.86, .9, .92), skip='k')
    # Наш будинок дивиться на південь, тож лице сусідів — на північ: уздовж −x.
    block(20, -46, (-1, .06), 51.2, 5, 12, 0); block(-30, -104, (-1, .16), 51.2, 9, 12, 3); block(52, -112, (-1, -.05), 38.4, 9, 12, 2); block(-88, -58, (-.35, 1), 38.4, 5, 12, 0); block(74, -40, (-.2, -1), 51.2, 5, 12, 0)
    out = arrays(k.faces); np.savez(OUT / 'kva-far.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print('далина', sum(len(d['idx']) for d in out.values()))
    cells = json.loads((OUT / 'leaves.json').read_text()); names = list(cells); r = np.random.default_rng(15); road = [(-60, 60, -24, -19)]
    for epoch in ('now', 'then'):
        r = np.random.default_rng(15); rows = []; put = lambda kind, x, y, h: rows.append((names.index(kind), x, y, g, h, r.uniform(0, 3.1), *(r.uniform(.84, 1.08, 3)), .92, r.uniform(.62, .95)))
        near = [('birch', -2.6, -9.5, 14.2), ('poplar', 4.6, -14, 15.5), ('birch', 7.5, -10.5, 11.0), ('maple', -8.6, -12, 12.4), ('birch', -13, -16.5, 13.5), ('maple', 1.2, -17, 11.5), ('pine', -5.2, -18, 12.5)] if epoch == 'now' else [('birch', -2.6, -9.5, 7.6), ('poplar', 4.6, -14, 11.2), ('maple', -8.6, -12, 6.8), ('birch', -13, -16.5, 7.2)]
        for t in near: put(*t)
        for _ in range(150 if epoch == 'now' else 60):
            x, y = r.uniform(-75, 70), r.uniform(-98, -20)
            if any(a - 3 < x < b + 3 and c - 3 < y < d + 3 for a, b, c, d in ((-34, 22, -62, -44), (-84, -28, -122, -100), (12, 54, -128, -108), (-104, -72, -62, -18), (60, 90, -96, -36), *((q[0], q[1], q[2], q[3]) for q in road))): continue
            put(('birch', 'poplar', 'maple', 'pine', 'bush')[r.choice(5, p=(.32, .2, .2, .16, .12))], x, y, r.uniform(8, 14) if epoch == 'now' else r.uniform(4, 9))
        for _ in range(420): t = r.uniform(math.pi * 1.02, math.pi * 1.98); D = r.uniform(150, 290); put(('pine', 'birch', 'poplar')[r.choice(3, p=(.6, .25, .15))], math.cos(t) * D, math.sin(t) * D, r.uniform(13, 21))
        for _ in range(110): x, y = r.uniform(-45, 45), r.uniform(-42, -6); put('bush' if epoch == 'now' else ('bush', 'flowers')[r.integers(2)], x, y, r.uniform(1.2, 2.6) if epoch == 'now' else r.uniform(.8, 1.4)) if not (-24.5 < y < -18.5) else None
        if epoch == 'now': rows.append((names.index('sapling'), .28, 1.0, 0, .36, .4, 1, 1.05, 1, .34, .3)); rows.append((names.index('sapling'), .30, 2.55, 0, .24, 1.4, 1, 1.1, 1, .22, .2))
        np.save(OUT / f'kva-plants-{epoch}.npy', np.array(rows, float))
    # Земля двору: доріжка, тіні будинків і крон.
    n = 512; yy, xx = np.mgrid[0:n, 0:n]; X = (xx + .5) / n * 300 - 150; Y = 150 - (yy + .5) / n * 300 - 90
    path = ((Y > -24) & (Y < -19)) | ((abs(X - 9) < 2) & (Y > -44) & (Y < -19)) | ((abs(X + 26) < 3) & (Y > -100) & (Y < -19)); Image.fromarray((nd.gaussian_filter(path.astype(float), .7) * 255).astype('uint8')).convert('RGB').save(OUT / 'kva-yard.webp', quality=80, method=6)
    sun = np.ones((n, n)); sh = SUN[:2] / SUN[2]
    for x0, x1, y0, y1, h in ((-34, 22, -60, -44, 15.4), (-84, -28, -120, -98, 27), (12, 54, -126, -108, 27), (60, 90, -96, -36, 15.4)):
        for t in np.linspace(0, 1, 24): c = -sh * h * t; sun[(X > x0 + c[0]) & (X < x1 + c[0]) & (Y > y0 + c[1]) & (Y < y1 + c[1])] = .04
    for q in np.load(OUT / 'kva-plants-then.npy')[:60]: c = q[1:3] - sh * q[4] * .5; sun[np.hypot(X - c[0], Y - c[1]) < q[4] * .24] *= .3
    a = np.stack([np.full((n, n), .82), nd.gaussian_filter(sun, 1.0) * SUN[2], np.full((n, n), .16)], 2); Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')).save(OUT / 'kva-yard-light.webp', quality=82, method=6)


# ── Знахідка й сліди ──────────────────────────────────────
def props():
    """Косметика на трюмо й кружальця огірка, які ведуть до неї з кухні."""
    k = Kit(5); f, z = dresser_frame(); gold, glass, rose, cream = (.95, .70, .26), (.98, .72, .30), (.95, .32, .42), (.94, .88, .74); L = {}
    # «Дзінтарс»: бурштиновий флакон із гранованою пробкою і його коробка.
    def flacon(a, d, h, w, tint, cap): lathe(k, f, a, d, z, [(.001, .001), (w, .001), (w * 1.06, h * .12), (w, h * .52), (w * .62, h * .62), (w * .34, h * .66), (w * .34, h * .72)], 'paint', tint, 8, .16); lathe(k, f, a, d, z + h * .72, [(w * .44, 0), (w * .56, h * .10), (w * .40, h * .26), (.001, h * .28)], 'paint', cap, 8, .22)
    flacon(-.02, -.02, .20, .045, glass, gold); b = Loose(f(-.21, .02, z), math.atan2(f.a[1], f.a[0]) + .22); k.box(b, -.05, .05, -.03, .03, 0, .17, 'paint', (.62, .10, .10), glow=.06); k.box(b, -.051, .051, -.031, .031, .045, .05, 'paint', gold, glow=.2); L['dzintars'] = (*b(0, -.0318, .108), math.atan2(b.m[1, 0], b.m[0, 0]))
    # Три маленькі флакони в ряд — три ноти: верхня, серце, база.
    for a, tint, cap in ((-.13, (.98, .90, .52), cream), (0.0, (.98, .46, .52), cream), (.13, (.74, .40, .20), cream)): flacon(a, -.145, .105, .026, tint, cap)
    # Лак для волосся, пудра, крем, помада, туш із щіточкою.
    lathe(k, f, .23, .03, z, [(.001, 0), (.031, 0), (.031, .185), (.024, .20), (.012, .205)], 'paint', (.36, .66, .70), 18, .10); lathe(k, f, .23, .03, z + .205, [(.013, 0), (.013, .022), (.001, .023)], 'paint', cream, 12, .16); L['spray'] = (*f(.23, .03 - .0322, z + .10), math.atan2(f.a[1], f.a[0]))
    lathe(k, f, .33, -.07, z, [(.001, 0), (.05, 0), (.052, .012), (.048, .02), (.001, .021)], 'paint', gold, 22, .16); q = Loose(f(.33, -.02, z + .012), math.atan2(f.a[1], f.a[0]), math.radians(-14)); u = Loose(q(0, 0, .05), math.atan2(f.a[1], f.a[0]), math.radians(76)); lathe(k, u, 0, 0, 0, [(.001, 0), (.05, 0), (.05, .008), (.044, .009), (.001, .0085)], 'paint', gold, 22, .16); lathe(k, u, 0, 0, .009, [(.042, .0), (.001, .0006)], 'paint', (.72, .82, .86), 22, .3); lathe(k, f, .33, -.07, z + .021, [(.042, 0), (.04, .003), (.001, .004)], 'paint', (.98, .74, .60), 22, .12)
    lathe(k, f, -.35, -.04, z, [(.001, 0), (.042, 0), (.046, .01), (.046, .04)], 'paint', cream, 20, .14); lathe(k, f, -.35, -.04, z + .04, [(.049, 0), (.049, .022), (.044, .027), (.001, .028)], 'paint', (.30, .60, .46), 20, .12); L['cream'] = (*f(-.35, -.04 - .0465, z + .024), math.atan2(f.a[1], f.a[0]))
    lathe(k, f, -.26, -.12, z, [(.001, 0), (.012, 0), (.012, .034), (.010, .035), (.010, .05)], 'paint', gold, 14, .2); lathe(k, f, -.26, -.12, z + .05, [(.0085, 0), (.0085, .012), (.006, .022), (.001, .026)], 'paint', (.95, .05, .10), 14, .4); lathe(k, f, -.225, -.15, z, [(.001, 0), (.0125, 0), (.0125, .032), (.001, .034)], 'paint', gold, 14, .2)
    m = Loose(f(.22, -.14, z), math.atan2(f.a[1], f.a[0]) - .3); k.box(m, -.045, .045, -.016, .016, 0, .012, 'paint', (.10, .10, .12), glow=.02); k.box(m, -.038, .038, -.011, .011, .012, .013, 'paint', (.02, .02, .022)); k.tube([m(-.05, -.03, .004), m(.02, -.034, .006)], .0035, 'paint', 6, (.95, .9, .8), glow=.1); k.tube([m(.02, -.034, .006), m(.05, -.036, .008)], .006, 'paint', 8, (.1, .1, .1))
    puff = Loose(f(.44, -.03, z), 0); lathe(k, puff, 0, 0, 0, [(.001, .002), (.03, .0), (.042, .012), (.03, .026), (.001, .03)], 'paint', (1.0, .62, .68), 16, .16)
    # Огірок: кружальця від кухонного столу до трюмо, крізь обоє дверей.
    way = np.array([(3.55, .55), (3.0, 1.6), (2.68, 3.35), (2.58, 5.0), (2.1, 5.45), (1.5, 5.3), (1.35, 4.97), (1.1, 4.3), (-.2, 3.75), (-1.92, 3.36), (-2.7, 2.9), (-2.95, 1.5)]); step = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]; r = np.random.default_rng(3)
    for s in np.arange(.1, step[-1], .43):
        x, y = np.interp(s, step, way[:, 0]) + r.uniform(-.07, .07), np.interp(s, step, way[:, 1]) + r.uniform(-.07, .07)
        if any(math.dist((x, y), p) < .2 for p in PLACES['points'].values()): continue
        c = Loose((x, y, .016), r.uniform(0, 6.3), r.uniform(-.05, .05)); lathe(k, c, 0, 0, 0, [(.034, 0), (.034, .007)], 'paint', (.10, .42, .10), 16, .25); lathe(k, c, 0, 0, .007, [(.034, 0), (.030, .0004)], 'paint', (.22, .62, .18), 16, .35); lathe(k, c, 0, 0, .0074, [(.030, 0), (.001, .0004)], 'paint', (.70, .92, .48), 16, .5)
        for i in range(6): t = i / 6 * math.tau; lathe(k, c, math.cos(t) * .014, math.sin(t) * .014, .0079, [(.004, 0), (.001, .0003)], 'paint', (.92, .96, .74), 6, .5)
    d = arrays(k.faces)['paint']; np.savez(OUT / 'kva-props.npz', **{f'props/beauty/{q}': v for q, v in d.items()}); (OUT / 'kva-labels.json').write_text(json.dumps(L)); print('косметика', len(d['idx']))


# ── Збірка, світло, пакунок ───────────────────────────────
LINEAR = lambda v: ((np.asarray(v, float) / 255) ** 2.2)


def albedo(mat, tint):
    """Скільки світла вертає поверхня: середній колір фактури на тон."""
    names = dict(white=None, paint=None, glasswork=None); file = None if mat in names else OUT / 'tex-kva' / f'{FILE.get(mat, mat)}.webp'; c = np.ones(3) if file is None else LINEAR(np.asarray(Image.open(file).convert('RGB'), float).reshape(-1, 3).mean(0)); return np.clip(c * tint[:, :3], .02, .85)


FILE = dict(board='veneer', daisy='daisy2') if NEW else dict(board='veneer')


def build():
    k = Kit(9, swap=dict(reveal='enamel', board='veneer') if not NEW else dict(reveal='white', enamel='white', board='veneer')); shell(k); doors(k); [window(k, n) for n in WINDOWS]; living(k); bedroom(k); kitchen(k); hall(k)
    charts, dense = chart(k.faces, 2048, pad=1.5, limit=110); out = arrays(k.faces, charts); np.savez(OUT / f'kva-{EPOCH}.npz', **{f'{m}/{q}': v for m, d in out.items() for q, v in d.items()}); print(EPOCH, 'трикутників', sum(len(d['idx']) for d in out.values()), {m: len(d['idx']) for m, d in out.items()}, 'текселів на метр', round(dense))
    if not NEW: outside(); props()


def load(name): d = np.load(OUT / f'{name}.npz'); mats = {k[:-4] for k in d.files if k.endswith('/pos')}; return {m: {k[len(m) + 1:]: d[k] for k in d.files if k.startswith(m + '/')} for m in sorted(mats)}


def bake(size, samples):
    parts = load(f'kva-{EPOCH}'); [d.update(albedo=albedo(m, d['tint'])) for m, d in parts.items()]; far = load('kva-far'); P, I, b = [], [], 0
    for d in far.values(): P.append(d['pos']); I.append(d['idx'] + b); b += len(d['pos'])
    s = 400.0; plane = np.array([(-s, -s, GROUND), (s, -s, GROUND), (s, 40, GROUND), (-s, 40, GROUND)]); windows = []
    for n, w in WINDOWS.items(): f, _ = ROOM[n].side('south'); windows.append((f, *ROOM[n].along('south', w[0], w[1]), w[2], w[3]))
    hx, hy = 1.6, 5.8; fills = [(hx, hy, 2.0, 9.0 if NEW else 2.2)] + ([(-3.5, 2.4, 1.9, 5.0), (0, 2.5, 1.9, 5.0)] if NEW else [(2.5, 4.3, 1.9, .7), (3.9, 5.8, 1.6, .5)])
    res = shone(list(parts.values()), dict(far=(np.concatenate(P), np.concatenate(I), (.34, .33, .30)), yard=(plane, np.array([(0, 1, 2), (0, 2, 3)]), (.16, .16, .09))), windows, SUN, not NEW, samples, size, fills)
    np.save(OUT / f'kva-light-{EPOCH}.npy', np.stack(res, 2).astype('f4')); print('@@', EPOCH, [tuple(np.round((q[q > 0].min() if q.any() else 0, np.median(q[q > 0]) if q.any() else 0, q.max()), 3)) for q in res])


def finish(epoch):
    """Очі в кімнаті звикають до напівтемряви, фотоплівка теж: небо й відбите піднімаємо, тіні лишаємо тінями."""
    a = np.load(OUT / f'kva-light-{epoch}.npy'); r, g, b = (np.maximum(a[..., i], 0) for i in range(3))
    a = np.stack([1.45 * r ** .5, 0 * r, 0 * r] if epoch == 'now' else [.9 * r ** .5, g, 1.8 * b ** .55], 2)
    im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im = im.resize((2048, 2048), Image.BILINEAR) if im.width != 2048 else im; im.save(OUT / f'kva-light-{epoch}.webp', quality=84, method=6)


def pack(game):
    game = Path(game); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); cells = json.loads((OUT / 'leaves.json').read_text())
    one = lambda name, d, lm: pk.mesh(name, turn(d['pos']), turn(d['nor']), d['uv'] - np.floor(d['uv'].min(0)), lm, d['tint'], d['idx'])
    for epoch in ('now', 'then'): [one(f'{epoch}/{m}', d, d['lm']) for m, d in load(f'kva-{epoch}').items()]; finish(epoch); (game / f'light-{epoch}.webp').write_bytes((OUT / f'kva-light-{epoch}.webp').read_bytes())
    for m, d in load('kva-far').items(): one(f'far/{m}', d, d['lm'])
    d = load('kva-props')['props/beauty']; one('props/beauty', d, d['lm'])
    if (OUT / 'kva-cat.npz').exists(): c = np.load(OUT / 'kva-cat.npz'); pk.mesh('then/cat', turn(c['pos']), turn(c['nor']), np.zeros((len(c['pos']), 2)), c['light'], c['tint'], c['idx'])
    for n in ('kva-yard', 'kva-yard-light'): (game / f"{n[4:]}.webp").write_bytes((OUT / f'{n}.webp').read_bytes())
    plants = {e: [[int(q[0]), *(round(float(v), 2) for v in (q[1], q[3], -q[2], *q[4:]))] for q in np.load(OUT / f'kva-plants-{e}.npy')] for e in ('now', 'then')}; labels = {n: [round(float(v), 4) for v in (x, z, -y, yaw)] for n, (x, y, z, yaw) in json.loads((OUT / 'kva-labels.json').read_text()).items()}
    glass = [[[round(float(v), 4) for v in turn(np.array([q(u, .001, z)]))[0]] for u, z in ((u0 + .028, z0), (u1 - .028, z0), (u1 - .028, h), (u0 + .028, h))] for q, u0, u1, z0, h in mirrors()]
    size = pk.write(game / 'kva.bin', dict(plants=plants, kinds=cells, labels=labels, mirrors=glass)); print('kva.bin', size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


if __name__ == '__main__':
    cmd = sys.argv[2]
    if cmd == 'build': build()
    elif cmd == 'bake': bake(int(sys.argv[3]), int(sys.argv[4]))
    else: pack(sys.argv[3])
