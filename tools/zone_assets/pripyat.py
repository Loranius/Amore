"""Центр Прип'яті за справжнім планом: контури й доріжки з OpenStreetMap,
висоти й членування фасадів — із фотографій місця.

    python tools/zone_assets/pripyat.py <робоча тека> now|then   →  city-<епоха>.npz

Епохи дві. `now` — місто, яке стоїть зараз. `then` — воно ж до 1986-го: ті самі
стіни на тих самих місцях, але ціле — шибки, облицювання, фарба, клумби. Його
видно у видошукачі й там, куди докотилась хвиля.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit import BLOCK, ITALIC, WORLD, Frame, Kit, pack  # noqa: E402

OUT = Path(sys.argv[1]); PLAN = json.loads((Path(__file__).parent / 'pripyat_plan.json').read_text())
THEN = sys.argv[2] == 'then'
near, far, glass = Kit(3, dict(brick='panel', rust='metal', plaster='concrete') if THEN else None), Kit(4), Kit(5)
either = lambda now, then: then if THEN else now
window = lambda *a, **k: near.whole_window(glass) if THEN else near.window(*a, **k)
R = near.rng
GREY, WARM = either((.82, .82, .8), (1.18, 1.17, 1.13)), (1, .98, .93)
STEEL = (.94, .95, .95)

# ── «Енергетик» ───────────────────────────────────────────
E = Frame((42.8, -211.0), (46.7, 32.0)); W = 56.6
T, S0, S1, OP, TOP = 1.25, 3.55, 5.1, 10.95, 13.3  # тераса, плита балкона, верх прорізів, парапет
k = near
k.wall(E, 0, W, OP, TOP, 'panel', d=.35)
k.face([E(0, .8, OP), E(W, .8, OP), E(W, .35, OP), E(0, .35, OP)][::-1], 'concrete', .8)
step = W / 17
for i in range(18):  # колони йдуть повз прорізи й заходять на стрічку
    a = min(max(i * step, .25), W - .25)
    k.box(E, a - .21, a + .21, -.12, .62, S1, OP + .75, 'concrete', GREY, skip='b')
# балкон-плита, що огинає ріг
def slab(a0, a1, d0, d1):
    k.box(E, a0, a1, d0, d1, S0, S1, 'panel', (.98, .95, .88), top='concrete', skip='b')
    k.face([E(a0, d1, S0), E(a1, d1, S0), E(a1, d0, S0), E(a0, d0, S0)], 'concrete', .7)
slab(-.4, W + 1.3, -1.35, 13.6)
k.rail(E, [(-.3, -1.2, S1), (W + 1.15, -1.2, S1), (W + 1.15, 13, S1)], either(.42, .8), tint=either((.75, .7, .62), STEEL), bars=1, step=1.6)
# зала другого поверху: підлога — плита, стеля з балками, задня стіна з отворами, галерея
k.face([E(0, 13.6, OP), E(W, 13.6, OP), E(W, .8, OP), E(0, .8, OP)], 'concrete', .62)
for i in range(1, 34): k.box(E, i * W / 34 - .12, i * W / 34 + .12, .8, 13.4, OP - .5, OP, 'concrete', .6, skip='tk')
for d in (3.6, 6.8, 10): k.box(E, 0, W, d - .14, d + .14, OP - .42, OP, 'concrete', .55, skip='tlr')
doors = [(a, a + w, S1 + z, S1 + z + h) for a, w, z, h in [(3, 3, 0, 2.5), (9, 1.6, 0, 2.3), (14, 4.2, 0, 2.6), (21, 4.2, 0, 2.6), (28, 1.4, 0, 2.3), (33, 5, 0, 2.6), (41, 2, 0, 2.4), (47, 3, 0, 2.4), (5, 4, 3.4, 1.5), (13, 3, 3.4, 1.6), (18, 5, 3.4, 1.6), (26, 5, 3.4, 1.6), (34, 6, 3.4, 1.6)]]
k.wall(E, 0, W, S1, OP, 'plaster', doors, d=11.2, depth=.5, tint=(.86, .82, .74), pane=lambda f, a, b, y, z, e: k.quad(f, a, b, y, z, e, 'paint', *either((.035,), ((.5, .3, .15), .3))))
k.box(E, 6, 43.3, 8.8, 11.2, S1 + 2.75, S1 + 3.15, 'concrete', .8, skip='k')
k.rail(E, [(6, 8.9, S1 + 3.15), (43.3, 8.9, S1 + 3.15)], 1.0, tint=either((.3, .28, .26), (.95, .8, .45)), step=.55, bars=1, r=.018)
k.box(E, 6, 43.3, 8.76, 8.84, S1 + 2.7, S1 + 3.2, 'metal', (.62, .5, .22), skip='kb')
for i in range(2, 13, 2): k.box(E, i * step + 1.5, i * step + 1.9, 7.6, 8, S1, OP, 'concrete', .72, skip='tb')
if THEN:
    # Скляна стіна за колонами: імпости щопрольоту навпіл, дві поперечки, цілі шибки.
    for i in range(35): x = i * step / 2; k.box(E, max(0, x - .035), min(W, x + .035), .3, .42, S1, OP, 'metal', STEEL, skip='tb')
    for z in (S1 + .02, S1 + 1.0, S1 + 3.9, OP - .1): k.box(E, 0, W, .3, .42, z, z + .07, 'metal', STEEL, skip='lr')
    glass.quad(E, 0, W, S1, OP, .4, 'glass')
    # Розпис у фоє: сонце над хвилями, викладене плиткою.
    for i in range(34):
        for j in range(9):
            a, z = 11 + i * .5, S1 + 3.25 + j * .27; u, v = (i - 17) / 5.2, (j - 2.2) / 5.2 * .54 / .5; ring = math.hypot(u, v); ray = math.sin(math.atan2(v, u) * 12)
            c = (.93, .66, .2) if ring < .42 else (.85, .32, .16) if ring < .56 else ((.9, .55, .2) if ray > .1 else (.7, .22, .14)) if ring < 1.25 and v > -.1 else (.13, .4, .5) if math.sin(i * .55 + j * 1.3) > 0 else (.2, .55, .6)
            if v < -.12: c = (.1, .3, .46) if math.sin(i * .9 + j * 2) > 0 else (.16, .5, .58)
            k.quad(E, a, a + .47, z, z + .24, 11.17, 'paint', np.array(c) * R.uniform(.85, 1.1), .12)
    for i in range(1, 17, 2):
        for d in (2.2, 5.2, 8.4): k.box(E, i * step - .55, i * step + .55, d - .16, d + .16, OP - .62, OP - .52, 'paint', (.95, .86, .66), skip='t', glow=.9)
# два крайні прольоти праворуч закрито: підвіконна стрічка й перегородка
x2 = W - 2 * step
k.box(E, x2 + .2, W - .1, .2, .5, 7.55, 8.75, 'panel', WARM)
k.box(E, x2, x2 + .3, .9, 11.2, S1, OP, 'plaster', (.8, .78, .7), skip='tb')
k.face([E(x2, 11, 7.6), E(W, 11, 7.6), E(W, .5, 7.6), E(x2, .5, 7.6)], 'concrete', .6)
k.face([E(x2, .5, 8.0), E(W, .5, 8.0), E(W, 11, 8.0), E(x2, 11, 8.0)], 'concrete', .7)
# правий бік: ті самі прорізи загинаються за ріг, далі глуха стіна з вузьким вікном
Q = E.turn(W, 0, True); D = 33
pane = window(broken=.7)
k.box(Q, .02, .5, -.12, .3, S1, TOP, 'concrete', GREY, skip='b')
side = [(.6, 3.2, S1 + .02, 7.55), (3.65, 5.4, S1 + .02, 7.55), (.6, 3.2, 8.75, OP), (3.65, 5.4, 8.75, OP), (8.0, 8.7, 8.2, 11.2),
        (11.6, 13.2, S1 + .1, 7.4), (13.7, 15.6, S1 + .1, 7.4), (11.6, 13.2, 8.7, OP), (13.7, 15.6, 8.7, OP), (20, 22.4, 8.7, OP), (25, 27.4, 8.7, OP), (20, 22.4, S1 + .1, 7.4), (25, 27.4, S1 + .1, 7.4)]
def hollow(f, a, b, y, z, e):
    if THEN: (pane if a > 6 else lambda f, *q: glass.quad(f, *q[:4], .2, 'glass'))(f, a, b, y, z, e)
    elif a > 6: k.quad(f, a, b, y, z, e, 'paint', .04)
k.wall(Q, 0, D, S1, TOP, 'panel', side, depth=.35, tint=(.93, .93, .9), pane=hollow)
for a in (3.42, 13.45): k.box(Q, a - .2, a + .2, -.35, .3, S1, OP + .7, 'concrete', GREY, skip='b')
for z in (9.1, 10.1): k.box(Q, 8, 8.7, .02, .2, z, z + .12, 'panel')
k.wall(Q, 13, D, 0, S1, 'panel', [(17, 19, .3, 2.7), (24, 27, 1, 2.8)], tint=(.9, .9, .86), pane=window())
# лівий бік і тил
for a0, a1, d0, d1, z1 in [(0, W, 0, 33.3, TOP)]:
    L = E.turn(0, 33.3, False); k.wall(L, 0, 33.3, 0, z1, 'panel', [(6, 9, 6, 8), (12, 15, 6, 8), (20, 23, 6, 8)], tint=(.86, .86, .83), pane=window())
    B = Frame(E(W, 33.3, 0)[:2], -E.a[:2]); k.wall(B, 0, W, 0, z1, 'panel', [(x, x + 2.2, z, z + 1.7) for x in range(4, 52, 6) for z in (1.4, 5.8, 9.6)], tint=(.86, .86, .83), pane=window())
# дах, парапет, перила вздовж вивіски, сценічна коробка
k.poly([E(0, .35, TOP - .35), E(W, .35, TOP - .35), E(W, 33.3, TOP - .35), E(0, 33.3, TOP - .35)], 'roof')
k.box(E, -.05, W + .05, .3, .75, TOP, TOP + .12, 'metal', (.34, .31, .29), skip='b'); k.box(Q, .3, D, -.05, .4, TOP, TOP + .12, 'metal', (.34, .31, .29), skip='b')
k.rail(E, [(.3, .7, TOP + .1), (W - .3, .7, TOP + .1), (W - .3, 20, TOP + .1)], .95, tint=either((.34, .28, .26), (.8, .8, .8)), step=1.35, bars=3, r=.035)
k.box(E, 9, 40, 15, 33, TOP - .4, TOP + 4.2, 'panel', (.88, .88, .84), top='roof', skip='b')
k.box(E, 4, 9, 20, 28, TOP - .4, TOP + 2.2, 'panel', (.84, .84, .8), top='roof', skip='b')
near.text('энергетик', ITALIC, E, 33.6, .45, TOP + .42, 2.15, .19, 'rust', *either(((1.15, .95, .9),), ((.86, .05, .035),)), .26, .3, .3, back=either((.5, .42, .4), (.6, .08, .05)), aspect=.68, glow=either(.16, .14))
near.text('ДВОРЕЦ КУЛЬТУРЫ', BLOCK, E, 9.5, .5, TOP + .42, 1.12, .1, 'metal', (.95, .93, .88), 0, .3, .14, aspect=.6, glow=either(0, .25))
# перший поверх: глибока тінь, стовпи, скляна стіна без скла
k.face([E(0, 5.5, T), E(W, 5.5, T), E(W, 13, T), E(0, 13, T)], 'concrete', .5)
low = [(x, x + 2.5, T, S0 - .25) for x in np.arange(1.5, W - 3, 3.33)]
k.wall(E, 0, W, T, S0, 'plaster', low, d=5.6, depth=.4, tint=either(.55, .95), pane=either(lambda f, a, b, y, z, e: k.quad(f, a, b, y, z, e, 'paint', .03, glow=.55), near.whole_window(glass, (.62, .42, .26), .9)))
for i in range(0, 18, 2): k.box(E, i * step + (.4 if not i else -.4), i * step + .4 + (.4 if not i else 0), .5, 1.2, T, S0, 'concrete', .72, skip='tb')
k.box(Q, 5.6, 13, 0, .3, T, S0, 'panel', .8, skip='tb')
# тераса: цегла, з якої осипалось облицювання, сходи посередині
F = -4.4
k.face([E(-1, F, T), E(W + 3, F, T), E(W + 3, 5.6, T), E(-1, 5.6, T)], 'concrete', (.86, .84, .78))
def front(a0, a1):
    a = a0
    while a < a1 - .01:  # рвані клапті плитки поверх цегли
        if THEN: k.quad(E, a, a1, 0, T, F, 'panel', (.94, .92, .88)); break
        b = min(a1, a + R.uniform(.7, 2.6)); k.quad(E, a, b, 0, T, F, 'brick', R.uniform(.82, 1.02))
        if R.random() < .42: h = R.uniform(.35, 1) * T; k.box(E, a + .04, b - .04, F - .07, F, T - h, T, 'panel', .95, skip='k')
        a = b
front(-1, 20); front(30, W + 3)
QF = Frame(E(W + 3, F, 0)[:2], E.d[:2]); k.quad(QF, 0, 18, 0, T, 0, 'brick', .92); LF = Frame(E(-1, 12, 0)[:2], -E.d[:2]); k.quad(LF, 0, 12 - F, 0, T, 0, 'brick', .92)
k.box(E, -1.05, W + 3.05, F - .06, F + .3, T, T + .09, 'concrete', .9, skip='b')
for i in range(8): k.box(E, 20.2, 29.8, F - 2.45 + i * .35, F + .2, i * T / 8, (i + 1) * T / 8, 'concrete', (.95, .92, .86) if i % 3 else (.8, .78, .72), skip='bk')
for a in (19.9, 29.8): k.box(E, a, a + .35, F - 2.6, F, 0, T * .75, 'brick', .9, skip='bk')
k.rail(E, [(31, F + .2, T + .09), (W + 2.7, F + .2, T + .09), (W + 2.7, 6, T + .09)], .95, tint=either((.72, .62, .46), STEEL)); k.rail(E, [(1, F + .2, T + .09), (18.5, F + .2, T + .09)], .95, tint=either((.72, .62, .46), STEEL))
for _ in range(either(150, 0)):  # осипана цегла під стіною
    a = R.uniform(0, W + 2); near_wall = R.exponential(.7)
    if 19 < a < 31 and R.random() < .7: continue
    p = E(a, F - .25 - near_wall, .05); s = R.uniform(.12, .34); k.rock(p, (s * 1.7, s, s * .7), 'brick' if R.random() < .6 else 'concrete', R.uniform(.8, 1.05))
# глядацька зала, спортзала, бокові будиночки
def hall(name_at, h, tint=1.0, windows=True, mat='panel'):
    b = min(PLAN, key=lambda q: math.dist(np.mean(q['outline'], 0), name_at)); pts = b['outline']
    k.prism(pts, 0, h, mat, tint=tint); k.prism([tuple(p) for p in pts], h, h + .25, 'concrete', tint=.7)
    return pts
hall_left = [(0, -200.1), (10.5, -215.4), (31, -201.5), (21.5, -185.3)]
k.prism(hall_left, 0, 10.2, 'panel', tint=(.92, .92, .88)); k.prism(hall_left, 10.2, 10.5, 'metal', tint=(.4, .37, .35))
gym = [(56.5, -131.4), (47.5, -118.2), (75.0, -98.9), (84, -112.1)]
G = Frame(gym[0], (gym[3][0] - gym[0][0], gym[3][1] - gym[0][1])); L_ = math.dist(gym[0], gym[3])
k.wall(G, 0, L_, 0, 8.6, 'panel', [(x, x + 2.6, 4.6, 7.4) for x in np.arange(2, L_ - 3, 3.4)] + [(3, 5, .2, 2.5), (20, 23, .2, 2.7)], tint=(.9, .9, .86), pane=window())
G2 = Frame(gym[3], (gym[2][0] - gym[3][0], gym[2][1] - gym[3][1])); k.wall(G2, 0, 16, 0, 8.6, 'panel', [(4, 7, 4.8, 7.2), (9, 12, 4.8, 7.2)], tint=(.9, .9, .86), pane=window())
G3 = Frame(gym[2], (gym[1][0] - gym[2][0], gym[1][1] - gym[2][1])); k.wall(G3, 0, L_, 0, 8.6, 'panel', [(x, x + 2.6, 4.6, 7.4) for x in np.arange(2, L_ - 3, 3.4)], tint=(.88, .88, .84), pane=window())
G4 = Frame(gym[1], (gym[0][0] - gym[1][0], gym[0][1] - gym[1][1])); k.wall(G4, 0, 16, 0, 8.6, 'panel', tint=(.88, .88, .84)); k.poly([(*p, 8.55) for p in gym], 'roof')

# ── Колонада ──────────────────────────────────────────────
col = [tuple(p) for p in [(86.4, -174.5), (96, -170), (104, -168.6), (112, -168.4), (120, -168.6), (127, -170), (133, -172.6), (138, -175.6), (144, -180)]]
inn = [(89.5, -179), (97.5, -175.6), (104.6, -174.4), (112, -174.2), (119.4, -174.5), (125.6, -175.8), (130.8, -178.2), (135, -181), (150, -191.5)]
for i in range(8):
    a, b, c, d = inn[i], inn[i + 1], col[i + 1], col[i]
    k.face([(*a, 3.55), (*b, 3.55), (*b, 4.5), (*a, 4.5)], 'panel', (.95, .93, .87)); k.face([(*c, 3.55), (*d, 3.55), (*d, 4.5), (*c, 4.5)], 'panel', (.95, .93, .87))
    k.poly([(*a, 4.5), (*b, 4.5), (*c, 4.5), (*d, 4.5)], 'roof'); k.poly([(*a, 3.55), (*b, 3.55), (*c, 3.55), (*d, 3.55)], 'concrete', up=False, tint=.7)
    for p, q in ((a, d), (((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((c[0] + d[0]) / 2, (c[1] + d[1]) / 2))):
        for t in (.14, .86): x, y = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t; k.tube([(x, y, 0), (x, y, 3.55)], .21, 'concrete', 8, GREY, False)
c0 = E(W + 3.6, 2.2, 0); k.ring(WORLD, (c0[0], c0[1]), 0, 3.7, 4.1, 4.75, 'panel', 22, (.92, .9, .84)); k.poly([(c0[0] + 3.7 * math.cos(i * math.tau / 22), c0[1] + 3.7 * math.sin(i * math.tau / 22), 4.1) for i in range(22)], 'concrete', up=False, tint=.6)
k.tube([(c0[0], c0[1], 0), (c0[0], c0[1], 4.1)], .3, 'concrete', 10, GREY, False)

# ── Готель «Полісся» ──────────────────────────────────────
ta = math.radians(124.6 - 180); along = (math.cos(ta), math.sin(ta)); H = 13.5; LEN = 51.1
mid = np.array([180.1, -148.0]); start = mid - np.array(along) * LEN / 2 - np.array([-along[1], along[0]]) * H / 2
P = Frame(start, along); bay = LEN / 15; pw = window((.5, .48, .44), .4, .62); shop = near.whole_window(glass, (.8, .8, .8), .8)
win = [(i * bay + .75, i * bay + bay - .75, 4.6 + j * 3.05, 6.35 + j * 3.05) for i in range(15) for j in range(6)]
k.wall(P, 0, LEN, 0, 22.0, 'panel', win + [(i * bay + .5, i * bay + bay - .5, .5, 3) for i in range(0, 6)], tint=(.97, .98, .98), pane=pw)
RISE = 27.2; cut = 7 * bay  # праворуч дах вищий: гофра й велика лоджія
def ribs(f, a0, a1, z0, z1):
    n = round((a1 - a0) / .5)
    for i in range(n):
        x = a0 + (a1 - a0) * i / n; w = (a1 - a0) / n
        k.quad(f, x, x + w * .55, z0, z1, -.18, 'concrete', (1.12, 1.12, 1.08)); k.face([f(x + w * .55, -.18, z0), f(x + w * .55, 0, z0), f(x + w * .55, 0, z1), f(x + w * .55, -.18, z1)], 'concrete', .9)
        k.quad(f, x + w * .55, x + w, z0, z1, 0, 'concrete', .92); k.face([f(x, 0, z0), f(x, -.18, z0), f(x, -.18, z1), f(x, 0, z1)], 'concrete', .9)
ribs(P, 0, LEN, 22.0, 24.0)
k.box(P, 0, cut, -.1, H, 24.0, 24.35, 'metal', (.36, .33, .31), top='roof', skip='b')
k.wall(P, cut, LEN, 24.0, RISE, 'panel', [(cut + .8 + i * 6.7, cut + 6.9 + i * 6.7, 24.35, 26.45) for i in range(4)], depth=2.6, tint=(.9, .9, .87), reveal='concrete', pane=lambda f, a, b, y, z, e: k.quad(f, a, b, y, z, e, 'concrete', .32))
S = P.turn(LEN, 0, True)
k.wall(S, 0, H, 0, RISE, 'panel', [(2, 3.2, 4.6 + j * 3.05, 6.35 + j * 3.05) for j in range(6)] + [(1, H - 1, 24.35, 26.45)], tint=(.9, .92, .93), pane=pw)
k.poly([P(cut, 0, RISE), P(LEN, 0, RISE), P(LEN, H, RISE), P(cut, H, RISE)], 'roof'); k.box(P, cut - .1, LEN + .1, -.15, .3, RISE, RISE + .3, 'metal', (.34, .31, .3), skip='b')
k.wall(P.turn(cut, H, False), 0, H, 24.3, RISE, 'panel', tint=.85)
B = Frame(P(LEN, H, 0)[:2], -P.a[:2]); k.quad(B, 0, LEN, 0, 24.0, 0, 'facade', .95); k.quad(B, 0, LEN - cut, 24.0, RISE, 0, 'panel', .85); k.quad(P.turn(0, H, False), 0, H, 0, 24, 0, 'panel', .9)
near.text('ГОТЕЛЬ ПОЛІССЯ', BLOCK, P, cut + 1.2, .1, RISE + .55, 1.65, .15, 'metal', either((.2, .19, .19), (.86, .08, .05)), 0, .34, .2, aspect=.62, glow=either(.2, .16))
k.rail(P, [(cut + .8, .3, RISE + .3), (LEN - .5, .3, RISE + .3)], .5, tint=(.25, .23, .22), step=2.4, bars=1, r=.04)
# ресторан: низький, козирок-стрічка, під ним темні вітрини, цегла з-під плитки
rest = [(154.4, -190.5), (187, -170.2), (178, -156), (146, -178)]
A = Frame(rest[0], (rest[1][0] - rest[0][0], rest[1][1] - rest[0][1])); LR = math.dist(rest[0], rest[1])
k.wall(A, 0, LR, 0, 4.4, 'brick', [(x, x + 3.1, 1.3, 4.1) for x in np.arange(9, LR - 4, 3.7)], d=1.4, depth=.4, tint=.95, pane=shop if THEN else lambda f, a, b, y, z, e: k.quad(f, a, b, y, z, e, 'paint', .05, glow=.8))
a = .2
while a < LR - 12 and not THEN: b = a + R.uniform(.5, 1.1); (R.random() < .62) and k.box(A, a, b, 1.28, 1.4, .1, R.uniform(1.4, 3.2), 'panel', WARM, skip='kb'); a = b
k.box(A, 0, LR, 0, 16.4, 4.4, 7.0, 'panel', (.94, .95, .95), top='roof', skip='b'); k.face([A(0, 1.4, 4.4), A(LR, 1.4, 4.4), A(LR, 0, 4.4), A(0, 0, 4.4)], 'concrete', .7); k.box(A, -.1, LR + .1, -.12, .2, 7, 7.25, 'rust', (.6, .55, .52), skip='b')
for f, l in ((Frame(rest[3], (rest[0][0] - rest[3][0], rest[0][1] - rest[3][1])), 15.1), (Frame(rest[2], (rest[3][0] - rest[2][0], rest[3][1] - rest[2][1])), 38.8)): k.quad(f, 0, l, 0, 4.4, 0, 'panel', .88)
for x in np.arange(1, LR, 7.4): k.tube([A(x, .3, 0), A(x, .3, 4.4)], .16, 'concrete', 6, GREY, False)
k.box(A, 24, LR + 4, -3.6, 1.2, 0, 1.0, 'brick', .92, top='concrete', skip='b'); k.rail(A, [(26.5, -3.4, 1), (LR + 3.8, -3.4, 1)], 1.0, 'rust', either((1, 1, 1), STEEL))
for i in range(6): k.box(A, 22 + i * .34, 24, -3.4, 1, i / 6, (i + 1) / 6, 'concrete', .85, skip='br')

# ── Парк ──────────────────────────────────────────────────
# Автодром: поміст, обшарпаний каркас, машинки
AD = Frame((-34.5, -96.6), (-(25.3 * math.cos(math.radians(60.3))), 25.3 * math.sin(math.radians(60.3))))
k.box(AD, 0, 25.3, 0, 10.5, 0, .28, 'concrete', .9, top='metal', skip='b')
for d in (0, 10.3): k.box(AD, 0, 25.3, d, d + .2, .28, .62, 'metal', either((.55, .35, .3), (.92, .5, .16)), skip='b')
for a in (0, 25.1): k.box(AD, a, a + .2, 0, 10.5, .28, .62, 'metal', either((.55, .35, .3), (.92, .5, .16)), skip='b')
for i in range(6):
    for d in (.1, 10.4): k.tube([AD(.1 + i * 5.02, d, 0), AD(.1 + i * 5.02, d, 3.9)], .075, 'rust', 6, either(1.0, (.3, .55, .66)))
    k.box(AD, .02 + i * 5.02, .18 + i * 5.02, .1, 10.4, 3.85, 4.1, 'rust', either(1, (.3, .55, .66)))
for d in (.1, 5.2, 10.4): k.box(AD, .1, 25.2, d - .08, d + .08, 4.02, 4.2, 'rust', either(.95, (.3, .55, .66)))
for i in range(26):
    if THEN: k.box(AD, i * .97 + .02, i * .97 + .99, -.3, 10.8, 4.18, 4.24, 'metal', (.94, .9, .8) if i % 2 else (.88, .3, .2)); i % 4 or [k.box(AD, i * .97, i * .97 + .5, d, d + .12, 4.08, 4.16, 'paint', (.95, .86, .66), glow=.9) for d in (2.6, 7.8)]
    elif R.random() < .62: k.box(AD, i * .97 + .1, i * .97 + .2, .1, 10.4, 4.18, 4.24, 'rust', .9)
def car(f, a, d, yaw, tint, tip=0.0, floor=.3):
    c, s = math.cos(yaw), math.sin(yaw); base = f(a, d, floor)
    def at(x, y, z): z += tip * x; return base + np.array([x * c - y * s, x * s + y * c, z])
    n = 16; ring = lambda rx, ry, z, e=2.7: [at(rx * abs(math.cos(t)) ** (2 / e) * np.sign(math.cos(t)), ry * abs(math.sin(t)) ** (2 / e) * np.sign(math.sin(t)), z) for t in np.arange(n) / n * math.tau]
    layers = [(ring(.98, .62, .06), 'paint', (.07, .07, .07)), (ring(1.0, .64, .24), 'paint', (.09, .09, .09)), (ring(.9, .55, .3), 'metal', tint), (ring(.86, .5, .56), 'metal', tint), (ring(.62, .4, .6), 'metal', tint), (ring(.5, .32, .3), 'paint', (.12, .1, .09))]
    for (p, *_), (q, m, t) in zip(layers, layers[1:]):
        for i in range(n): j = (i + 1) % n; k.face([p[i], p[j], q[j], q[i]], m, t)
    k.face(layers[-1][0], 'paint', (.12, .1, .09))
    k.face([at(-.42, -.3, .4), at(-.42, .3, .4), at(-.62, .3, .92), at(-.62, -.3, .92)][::-1], 'metal', tint); k.face([at(-.42, -.3, .4), at(-.42, .3, .4), at(-.62, .3, .92), at(-.62, -.3, .92)], 'paint', (.2, .13, .1))
    k.tube([at(.42, 0, .5), at(.2, 0, .8)], .02, 'metal', 4, .5); wheel = [at(.2 + .1 * math.cos(t) * .5, .15 * math.sin(t), .8 + .1 * math.cos(t)) for t in np.arange(9) / 8 * math.tau]; k.tube(wheel, .016, 'paint', 4, .1, False)
    k.tube([at(-.72, 0, .5), at(-.76, 0, either(2.6, 3.7))], .02, 'rust', 4)
reds = either([(.8, .3, .2), (.85, .55, .18), (.35, .45, .55), (.78, .33, .2), (.85, .62, .22), (.4, .52, .4)], [(.92, .12, .08), (1.0, .6, .06), (.1, .36, .74), (.9, .14, .1), (1.0, .72, .1), (.16, .56, .3)])
for i, (a, d, y) in enumerate([(3, 2.2, .4), (5.2, 6.2, 2.1), (8.8, 3.1, 1.1), (11.5, 7.9, -.3), (14.6, 2.6, 2.6), (17.3, 6.4, .2), (20.2, 3.4, 4.2), (22.8, 8, 1.7)]): car(AD, a, d, y, reds[i % 6])
O_ = Frame((0, 0), (1, 0)); car(O_, -23.6, -74.4, .7, reds[1], either(.03, 0), either(-.03, 0)); car(O_, -29, -66.5, 2.4, reds[0], either(-.03, 0), either(-.03, 0))
# Карусель
c = (-19.4, -30.4); k.ring(WORLD, c, 0, 6.9, 0, .3, 'concrete', 28, .9); k.tube([(*c, .3), (*c, 2.2), (*c, 6.3)], [.62, .3, .24], 'metal', 10, either((.75, .5, .28), (.2, .5, .62))); k.ring(WORLD, c, 0, 1.0, 5.6, 6.0, 'metal', 14, either((.8, .62, .25), (.95, .7, .16)))
for i in range(12):
    t = i / 12 * math.tau; x, y = math.cos(t), math.sin(t); sag = either(R.uniform(-.25, .1), 0)
    k.tube([(c[0] + x * .9, c[1] + y * .9, 5.9), (c[0] + x * 5.4, c[1] + y * 5.4, 5.5 + sag)], .045, 'rust', 5, either(1.0, (.95, .66, .16))); k.tube([(c[0] + x * .3, c[1] + y * .3, 6.9), (c[0] + x * 4, c[1] + y * 4, 5.62)], .015, 'rust', 3)
    if i % 4 == 3 and not THEN: continue
    for g in (-.16, .16): k.tube([(c[0] + x * 5.3 - y * g, c[1] + y * 5.3 + x * g, 5.5 + sag), (c[0] + x * 5.3 - y * g, c[1] + y * 5.3 + x * g, 1.3)], .01, 'rust', 3, .8, False)
    s = Frame((c[0] + x * 5.3, c[1] + y * 5.3), (-y, x)); k.box(s, -.22, .22, -.2, .2, 1.2, 1.26, 'metal', reds[i % 6]); k.box(s, -.22, .22, .17, .21, 1.26, 1.62, 'metal', reds[i % 6])
for i in range(20): t = i / 20 * math.tau; k.tube([(c[0] + 7.6 * math.cos(t), c[1] + 7.6 * math.sin(t), 0), (c[0] + 7.6 * math.cos(t), c[1] + 7.6 * math.sin(t), .95)], .025, 'metal', 4, either((.6, .55, .35), (.95, .78, .3)), False)
k.tube([(c[0] + 7.6 * math.cos(t), c[1] + 7.6 * math.sin(t), .95) for t in np.arange(either(19, 21)) / 20 * math.tau], .025, 'metal', 4, either((.6, .55, .35), (.95, .78, .3)), False)
# каса, тир, вбиральня, навіси
def hut(at, along, a, d, h, mat='panel', tint=1.0, holes=()):
    f = Frame(at, along); k.wall(f, 0, a, 0, h, mat, holes, tint=tint, pane=pane); g = f.turn(a, 0, True); k.quad(g, 0, d, 0, h, 0, mat, tint)
    g2 = Frame(f(a, d, 0)[:2], -f.a[:2]); k.quad(g2, 0, a, 0, h, 0, mat, tint); k.quad(f.turn(0, d, False), 0, d, 0, h, 0, mat, tint); k.box(f, -.35, a + .35, -.5, d + .35, h, h + .18, 'metal', either((.45, .4, .37), (.9, .9, .88)), top='roof', skip=''); return f
hut((13.2, -20.6), (.845, .534), 2.2, 2.0, 2.5, 'metal', either((.45, .62, .66), (.3, .62, .72)), [(.45, 1.75, 1.1, 1.95)])
hut((-30.4, -121.5), (-.531, .847), 17.7, 7.2, 3.3, 'panel', .95, [(1.5, 6.5, 1, 2.7), (8, 16, 1, 2.7)]); hut((35.4, -82), (1, .08), 8.4, 9, 3.1, 'brick', 1.0, [(1, 1.9, .1, 2.2), (6, 6.9, .1, 2.2)])
for x, y, s in ((-19, -46.2, 2.3), (-33, -57, 1.9)): k.tube([(x, y, 0), (x, y, 2.7)], .09, 'rust', 6); k.ring(WORLD, (x, y), 0, s, 2.6, 2.72, 'metal', 10, either((.5, .55, .42), (.95, .5, .2)))
# поміст біля колеса: сходинки, на які приходить кабінка
WF = Frame((0, 0), (math.cos(math.radians(32.3)), math.sin(math.radians(32.3))))
k.box(WF, -8.5, 8.5, -3.6, 3.4, 0, .32, 'concrete', .95, skip='b'); k.box(WF, -2.3, 2.3, -3.5, -1.25, .32, .62, 'metal', either((.55, .5, .46), (.86, .88, .88)), skip='b'); k.rail(WF, [(-8.4, -3.5, .32), (-2.5, -3.5, .32)], 1.0, tint=either((.62, .52, .3), (.95, .78, .3))); k.rail(WF, [(2.5, -3.5, .32), (8.4, -3.5, .32)], 1.0, tint=either((.62, .52, .3), (.95, .78, .3)))

# ── Площа й дрібниці ──────────────────────────────────────
BEDS = [[(112, -200), (122, -213), (130, -207), (121, -194)], [(43, -223), (28, -233), (33, -239), (47, -230)], [(63, -246), (55, -250), (60, -257), (67, -252)], [(76, -236), (81, -242), (88, -236), (80, -224), (77, -226)], [(99, -210), (91, -216), (101, -228), (108, -223)], [(103, -240), (107, -244), (102, -248), (98, -243)]]
from shapely.geometry import Polygon as SP  # noqa: E402
for bed in BEDS:
    pts = list(SP(bed).exterior.coords)
    for p, q in zip(pts, pts[1:]):
        f = Frame(p, (q[0] - p[0], q[1] - p[1])); n = math.dist(p, q); a = 0
        k.box(f, 0, n, -.16, .16, 0, .3, 'concrete', .8, skip='b')
        while a < n - .2:
            b = min(n, a + R.uniform(.7, 1.4)); m = (a + b) / 2; g = Frame(f(m, 0, 0)[:2], f.a[:2] + R.normal(0, either(.035, 1e-9), 2), .29 + either(R.uniform(-.04, .03), 0)); w = (b - a) / 2 - either(.02, .005)
            lift = either(R.uniform(.13, .2), .16); chip = R.uniform(.0, either(.06, 1e-9), 4)
            top = [g(-w + chip[0], -.27, lift), g(w - chip[1], -.27, lift), g(w - chip[2], .27, lift), g(-w + chip[3], .27, lift)]; low = [g(-w, -.29, 0), g(w, -.29, 0), g(w, .29, 0), g(-w, .29, 0)]
            t = R.uniform(.92, 1.12) * either(1, 1.18); k.face(top, 'stone', t)
            for i in range(4): k.face([low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]], 'stone', t)
            a = b
def lamp(x, y, yaw, h=7.5, glow=1.0):
    dx, dy = math.cos(yaw), math.sin(yaw); k.tube([(x, y, 0), (x, y, 1.1), (x, y, h)], [.13, .085, .06], 'concrete', 7, .85, False); k.tube([(x, y, h), (x + dx * .5, y + dy * .5, h + .35), (x + dx * 1.5, y + dy * 1.5, h + .42)], .035, 'metal', 5, .6)
    k.box(Frame((x + dx * 1.5, y + dy * 1.5), (dx, dy)), 0, .65, -.13, .13, h + .34, h + .48, 'metal', .55); k.box(Frame((x + dx * 1.5, y + dy * 1.5), (dx, dy)), .06, .6, -.1, .1, h + .3, h + .34, 'paint', (.75, .72, .64), glow=glow)
LAMPS = [(103, -226, 2.4), (86, -221, 2.6), (134, -215, 2.2), (66, -232, 2.6), (118, -160, 3.1), (128, -140, 3.1), (104, -101, 4.0), (88, -72, 4.0), (70, -44, 4.0), (22, -49, 2.2), (4, -46, 1.2), (-8, -62, .4), (20, -14, 3.6), (-26, -14, 5.6)]
for x, y, t in LAMPS: lamp(x, y, t)
def bench(x, y, yaw):
    f = Frame((x, y), (math.cos(yaw), math.sin(yaw)))
    for a in (.15, 1.55): k.box(f, a, a + .12, 0, .42, 0, .42, 'concrete', .9)
    if THEN: [k.box(f, 0, 1.8, .46, .5, z, z + .11, 'metal', (.62, .36, .16)) for z in (.6, .76)]; [k.box(f, a, a + .1, .44, .5, 0, .88, 'concrete', .9) for a in (.15, 1.55)]
    for i in range(3): k.box(f, 0, 1.8, .02 + i * .14, .13 + i * .14, .42, .46, 'metal', either((.5, .42, .3), (.62, .36, .16)))
for b in ((98, -199, .6), (118, -150, 1.55), (-31, -52, .3), (26, -58, 2.4), (6, -38, .5), *either((), ((104, -190, -1.1), (111, -189.5, -1.6), (86, -226, .6), (72, -240, .6), (123.6, -132, 1.55), (123, -120, 1.55), (112, -98, 2.3), (52, -58, .25), (16, -40, 2.2)))): bench(*b)
# афіша біля сходів (доказ 1), синя табличка на балконі, урна з гранітом
if not THEN:
    near.box(E, 41.4, 44.2, -1.42, -1.36, S0 + .3, S0 + 1.35, 'paint', (.12, .35, .62), skip='')
    near.box(E, 41.55, 42.1, -1.44, -1.42, S0 + .5, S0 + 1.15, 'paint', (.85, .7, .15), skip='k')
for _ in range(either(90, 0)):
    x, y = [(R.uniform(60, 130), R.uniform(-235, -180)), (R.uniform(-50, 30), R.uniform(-100, -8))][R.random() < .55]; s = R.uniform(.05, .16); k.rock((x, y, .02), (s * 1.6, s, s * .7), 'concrete' if R.random() < .7 else 'brick', R.uniform(.75, 1))
if THEN:
    # Гірлянди вздовж алеї до колеса: місто саме готувалось до свята.
    BULB = [(1.0, .62, .2), (.95, .3, .2), (.95, .86, .5), (.3, .62, .8)]
    for (x0, y0, _), (x1, y1, _) in zip(LAMPS[4:12], LAMPS[5:12]):
        n = max(6, int(math.dist((x0, y0), (x1, y1)) / 1.5)); at = lambda t: (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 6.9 - 1.5 * 4 * t * (1 - t))
        k.tube([at(i / 8) for i in range(9)], .012, 'metal', 3, .2, False)
        for i in range(1, n): x, y, z = at(i / n); k.box(Frame((x, y), (1, .3)), -.07, .07, -.07, .07, z - .17, z - .02, 'paint', BULB[i % 4], skip='t', glow=.9)
# паркан парку
fence = [(30, 21), (25, 16), (55, -35), (71, -62), (72, -78)]
for p, q in zip(fence, fence[1:]):
    f = Frame(p, (q[0] - p[0], q[1] - p[1])); n = math.dist(p, q)
    for a in np.arange(0, n - 1, 2.9):
        if not THEN and R.random() < .16: continue
        k.box(f, a, a + .12, 0, .12, 0, 1.5, 'concrete', either(.85, 1.15), skip='b')
        for z in (.35, .85, 1.3): k.tube([f(a, .06, z), f(a + 2.9, .06, z + either(R.normal(0, .02), 0))], .022, 'rust', 4, either(1, (.3, .55, .5)), False)

# ── Далекі будинки: контур і фактура з вікнами ────────────
own = lambda c: any(math.dist(c, q) < r for q, r in (((39, -173), 48), ((174, -160), 34), ((0, 0), 4), ((-19.5, -30.6), 5), ((-19, -46), 3), ((-39, -114), 5), ((-42.7, -84.2), 5), ((-32.9, -56.9), 3), ((62, -114), 26), ((115, -174), 26), ((39.6, -77), 6)))
OBST = []
for b in PLAN:
    c = np.mean(b['outline'], 0); OBST.append(b['outline'])
    if own(c): continue
    fl = b['floors'] or (1 if SP(b['outline']).area < 400 else 5); tint = np.array([1, .98, .94]) * far.rng.uniform(.82, 1.02)
    pts = b['outline'] if SP(b['outline']).exterior.is_ccw else b['outline'][::-1]
    h = fl * 2.9 + .7
    far.prism(pts, 0, h, 'facade' if fl > 1 else 'panel', tint=tint); far.prism(pts, h, h + .8, 'brick' if fl == 5 else 'concrete', tint=(.8, .72, .68), top='roof')

# ── Запис ─────────────────────────────────────────────────
np.random.seed(0); place, density = pack(near.faces, 2048)
def table(faces, places=None):
    M = sorted({f[0] for f in faces}); out = {}
    for m in M:
        pos, nor, uv, lm, tint, idx = [], [], [], [], [], []
        for i, (mat, p, n, t, c, g) in enumerate(faces):
            if mat != m: continue
            b = len(pos); pos += list(p); nor += [n] * len(p); uv += list(t); lm += list(places[i]) if places else [(0, 0)] * len(p); tint += [(*c, g)] * len(p)
            idx += [(b, b + j, b + j + 1) for j in range(1, len(p) - 1)]
        out[m] = [np.array(v, float) for v in (pos, nor, uv, lm, tint)] + [np.array(idx, int)]
    return out
data = {}
for name, t in (('near', table(near.faces, place)), ('far', table(far.faces)), ('pane', table(glass.faces))):
    for m, arrays in t.items():
        for key, v in zip(('pos', 'nor', 'uv', 'lm', 'tint', 'idx'), arrays): data[f'{name}/{m}/{key}'] = v
np.savez(OUT / f'city-{sys.argv[2]}.npz', **data)
json.dump(dict(beds=BEDS, lamps=LAMPS, obstacles=OBST), open(OUT / 'city.json', 'w'))
print('граней', len(near.faces), len(far.faces), 'вершин', sum(len(v) for q, v in data.items() if q.endswith('pos')), 'трикутників', sum(len(v) for q, v in data.items() if q.endswith('idx')), f'щільність світла {density:.1f} на метр')
