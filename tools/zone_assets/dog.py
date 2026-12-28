"""Провідниця: чорна коргі з рудими пасмами на шиї. Тіло ліпиться з м'яко злитих
об'ємів, зверху — пасма шерсті, масть — функція від місця на тілі. Масть навмисно
несиметрична: x < 0 — її правий бік (біла лапа й біла щока), x > 0 — лівий, рудий.

    python tools/zone_assets/dog.py <робоча тека> <файл гри dog.bin>

Осі як у грі: x — вбік, y — вгору, z — вперед, метри; кожна частина — у своєму
суглобі, гра їх лише повертає (`locations/dog.ts`).
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from packing import Packer  # noqa: E402
from sculpt import Part, V, ball, both, capsule, melt, mix, r, step  # noqa: E402

BLACK, GINGER, WHITE, TAN, BROWN = (np.array(c, float) for c in ((.0080, .0085, .0120), (.27, .130, .055), (.74, .70, .62), (.45, .295, .170), (.040, .0255, .0175)))
PINK, NOSE = np.array((.62, .30, .27)), np.array((.012, .011, .012))
HIP, NECK = np.array((0, .185, -.165)), np.array((0, .285, .185))  # суглоби стоячи; решту частин підвішено до них


wob = lambda p, k=1.0: (np.sin(p[:, 0] * 190 + p[:, 1] * 130) + np.sin(p[:, 2] * 170 - p[:, 1] * 210) + np.sin(p[:, 0] * 330 + p[:, 2] * 270)) * .0022 * k
bpy.ops.wm.read_factory_settings(use_empty=True); parts = {}

# Тигрові пасма: рудизна йде рваними смугами впоперек росту шерсті.
def streak(p, k=1.0): a = np.sin(p[:, 2] * 150 * k + np.sin(p[:, 0] * 60) * 2 + p[:, 1] * 60) + np.sin(p[:, 1] * 230 * k - p[:, 2] * 90 + p[:, 0] * 120) * .8 + r.normal(0, .28, len(p)); return step(a, .5, 1.7)
bump = lambda a, c, w: np.exp(-((a - c) / w) ** 2)
curl = lambda p: np.sin(p[:, 0] * 95 + np.sin(p[:, 1] * 70) * 1.6) + .7 * np.sin(p[:, 1] * 120 + p[:, 0] * 40)

# ── Тулуб (суглоб — таз): довгий, кремезний ───────────────
body = melt([ball((0, .052, -.030), (.104, .097, .102)), ball((0, .042, .09), (.104, .093, .135)), ball((0, .048, .235), (.108, .106, .108)), ball((0, .080, .300), (.086, .092, .082)), ball((0, .025, .325), (.074, .078, .064))], .05)
def coat(p):
    x, y, z = abs(p[:, 0]), p[:, 1] + wob(p), p[:, 2] + wob(p[:, [1, 2, 0]]); c = np.tile(BLACK, (len(p), 1))
    c = mix(c, BROWN, streak(p) * (.14 + .30 * step(x, .05, .10))); c = mix(c, GINGER, streak(p, .7) * .20 * step(z, .20, .28))  # рудішає до шиї
    c = mix(c, TAN, .75 * step(-y, .018, .036) * (1 - step(z, .2, .24)))
    front = np.arctan2(x, p[:, 2] - .225) + wob(p, 14); c = mix(c, WHITE, (1 - step(front, .62 + .42 * bump(y, .055, .032), .80 + .42 * bump(y, .055, .032))) * (1 - step(y, .135, .165)))
    return c
def lay(p): g = np.tile(V(0, -.35, -1), (len(p), 1)); front = step(p[:, 2], .24, .30); w = curl(p); return mix(g, np.stack([w * .85, -np.ones(len(p)), .2 + 0 * w], 1), front)
b = Part(); b.pelt(body, (-.13, -.08, -.17), (.13, .20, .43), 1500, coat, 6800, lambda p: .019 + .018 * step(p[:, 2], .24, .31) + .010 * step(-p[:, 2], .06, .12) + .012 * step(-p[:, 1], .0, .03), lay, lift=.30, width=.0042); parts['body'] = b

# ── Шия, голова, нашийник (суглоб — основа шиї) ───────────
eye = lambda s: V(s * .0385, .1535, .1345)
skull = [ball((0, .148, .068), (.084, .062, .074)), *both(lambda s: ball((s * .042, .126, .088), (.045, .040, .046))), capsule((0, .130, .12), (0, .1245, .183), .043, .0310), capsule((0, .109, .11), (0, .1060, .172), .028, .020), ball((0, .160, .112), (.036, .026, .03))]
neck = melt([capsule((0, -.03, .0), (0, .10, .040), .082, .068), ball((0, .0, .045), (.068, .07, .055)), *both(lambda s: ball((s * .040, .045, .005), (.048, .062, .055)))], .03)
head = melt(skull, .022)
socket = lambda p: np.minimum(*[np.linalg.norm(p - eye(s), axis=-1) for s in (-1, 1)]) - .0137
whole = lambda p: np.maximum(melt([neck, head], .028)(p), -socket(p))
def face(p):
    side, x, y, z = p[:, 0] + wob(p, .5), abs(p[:, 0]), p[:, 1] + wob(p, .6), p[:, 2]; f = wob(p, .7); c = np.tile(BLACK, (len(p), 1))
    c = mix(c, BROWN, streak(p) * .25)
    c = mix(c, GINGER, streak(p, .7) * .36 * (1 - step(y, .10, .13)) * step(x, .03, .05))  # руді пасма на шиї
    c = mix(c, GINGER, streak(p, 1.4) * .32 * step(x, .042, .054) * (1 - step(y, .135, .15)) * step(z, .06, .08))  # щоки
    c = mix(c, TAN * .7, .85 * (1 - step(np.hypot((x - .029) * 1.0, (y - .1810) * 1.5) + f * .9, .0040, .0110)) * step(z, .085, .095))  # брови
    c = mix(c, GINGER * .62, (.55 + .45 * streak(p, 1.2)) * step(side, .004, .010) * step(z - x * .5, .118, .134) * step(-y, -.152, -.142) * step(y, .112, .118))  # лівий бік морди
    c = mix(c, WHITE, (1 - step(side, .002, .007)) * step(z + f * 1.5 - x * .85, .122, .134) * step(-y, -.156, -.147))  # правий
    lip = (1 - step(y, .1050, .1100)) * step(z - x * .5, .126, .142); c = mix(c, WHITE * .72, lip * .92)
    line = -.0045 * (1 - step(y, .15, .18)); half = .0080 - .0045 * step(y, .165, .205); c = mix(c, WHITE, (1 - step(abs(side - line) + f * .5, half, half + .0035)) * step(z, .055, .075))  # проточина
    for u, v, w in ((-.011, .1495, .155), (-.005, .1475, .170), (-.016, .1395, .176)): c = mix(c, BROWN, .8 * (1 - step(np.linalg.norm(p - V(u, v, w), axis=1), .0035, .0060)))  # цятки
    c = mix(c, NOSE, 1 - step(np.minimum(*[np.linalg.norm(p - eye(s), axis=1) for s in (-1, 1)]), .0175, .0205))  # темна обвідка очей
    front = np.arctan2(x, z - .015) + wob(p, 12); c = mix(c, WHITE, (1 - step(front, .56, .74)) * (1 - step(y - z * .10, .078, .090)) * step(z, .03, .045))  # білий комір
    c = mix(c, TAN, .9 * bump(p[:, 0], .036, .016) * bump(p[:, 1], .070, .018) * step(z, .045, .06))
    return c
def comb(p):
    g = np.stack([p[:, 0] * 6, np.where(p[:, 1] > .13, .25, -.7), -np.ones(len(p))], 1); front = step(p[:, 2], .05, .085) * (1 - step(p[:, 1], .09, .11)); w = curl(p)
    return mix(g, np.stack([w * .7, -np.ones(len(p)), .25 + 0 * w], 1), front)
def longer(p): muzzle = step(p[:, 2], .115, .145); return (.013 + .022 * (1 - step(p[:, 1], .07, .125)) + .008 * step(abs(p[:, 0]), .045, .06)) * (1 - .78 * muzzle) * (1 - .45 * bump(np.linalg.norm(p * V(0, 1, 1) + V(1, 0, 0) * abs(p[:, [0]]) - eye(1), axis=1), .0, .032))
away = lambda p: (np.linalg.norm(p * V(0, 1, 1) + V(1, 0, 0) * abs(p[:, [0]]) - eye(1), axis=1) > .0190) & (np.linalg.norm(p - V(0, .133, .213), axis=1) > .020) & ~((p[:, 1] > .020 - .4 * (p[:, 2] - .03)) & (p[:, 1] < .046 - .4 * (p[:, 2] - .03)) & (p[:, 2] < .115))
h = Part(); hide = h.pelt(whole, (-.13, -.12, -.10), (.13, .23, .23), 2700, face, 6600, longer, comb, lift=.24, width=.0032, only=away)
# Морда: коротка густа шерсть окремим проходом, інакше вона лиса; і вуса.
snout = lambda p: away(p) & (p[:, 2] > .112) & (p[:, 1] > .088); h.fur(*hide, face, 9000, lambda p: .0052 + .004 * (1 - step(p[:, 2], .115, .15)), comb, lift=.20, width=.0014, only=snout)
for s in (-1, 1):
    for k in range(5):
        a = V(s * (.028 + .001 * (k % 2)), .110 + .0035 * k, .176 - .005 * (k % 3)); d = V(s * 1.0, -.34 + .16 * k, -.25 - .1 * (k % 3)); d /= np.linalg.norm(d); w = V(0, .0005, .0003); h.add(np.array([a - w, a + w, a + d * (.040 + .006 * (k % 3))]), np.tile(V(0, 1, 0), (3, 1)), WHITE, [(0, 1, 2), (2, 1, 0)], np.array([.7, .7, 1.0]), .2)
h.solid(melt([ball((0, .1360, .2090), (.0185, .0132, .0118)), *both(lambda s: ball((s * .0096, .1305, .2115), (.0084, .0082, .0082)))], .005), (-.035, .108, .19), (.035, .160, .240), 300, NOSE, 1.0)
for s in (-1, 1):
    o = eye(s) + V(0, 0, -.0015); h.solid(ball(o, (.0130,) * 3), o - .016, o + .016, 220, V(.026, .0105, .0055), 1.0); h.solid(ball(o + V(s * .0006, .0004, .0056), (.0084,) * 3), o - .015, o + .015, 120, V(.004, .003, .003), 1.0); h.solid(ball(o + V(.0034, .0046, .0118), (.0024,) * 3), o - .015, o + .018, 40, V(1.9, 1.9, 1.9), 0.0)
# Рот: лінія по самій поверхні морди, від носа вниз і в боки, кутики трохи вгору.
def ahead(x, y):
    lo, hi = .10, .24
    for _ in range(30): m = (lo + hi) / 2; lo, hi = (m, hi) if whole(V(x, y, m)[None])[0] < 0 else (lo, m)
    return V(x, y, lo)
lips = [ahead(x, .1035 + 14 * x * x) for x in np.linspace(-.023, .023, 11)]; cleft = [ahead(0, y) for y in (.1035, .112, .121)]
h.solid(melt([capsule(a, b, .0013, .0013) for line in (lips, cleft) for a, b in zip(line, line[1:])], .001), (-.03, .095, .13), (.03, .13, .22), 420, NOSE, .2)
# Нашийник лежить похило, бейдж висить спереду на білому комірі.
tilt = .4; ring = lambda p: np.stack([p[:, 0], p[:, 1] - (.033 - tilt * (p[:, 2] - .03)), p[:, 2] - .022], 1)
TEAL = V(.045, .27, .24); around = 40; P, N = [], []
for k in range(around + 1):
    t = k / around * math.tau; d = V(math.cos(t), 0, math.sin(t)); lo, hi = 0, .2
    for _ in range(30):
        m = (lo + hi) / 2; q = V(0, 0, .022) + d * m; q[1] = .033 - tilt * (q[2] - .03)
        if whole(q[None])[0] < 0: lo = m
        else: hi = m
    for dy, dr in ((-.010, .003), (-.008, .0085), (.008, .0085), (.010, .003)): q = V(0, 0, .022) + d * (lo + dr); q[1] = .033 - tilt * (q[2] - .03) + dy; P.append(q); N.append(d + V(0, .7 * np.sign(dy) * (dr < .005), 0))
h.add(np.array(P), np.array([n / np.linalg.norm(n) for n in N]), TEAL, [t for k in range(around) for j in range(3) for a in [k * 4 + j] for t in ((a, a + 1, a + 5), (a, a + 5, a + 4))], None, .35)
front = np.array(P).reshape(-1, 4, 3)[around // 4, 1]; lean = .16; turn = np.array([[1, 0, 0], [0, math.cos(lean), -math.sin(lean)], [0, math.sin(lean), math.cos(lean)]]); at = lambda x, y, z: front + V(0, -.004, .006) + turn @ V(x, y, z)
card = lambda x, y, z, w, t, d, c: h.slab(at(x, y, z), (w / 2, t / 2, d / 2), c, turn)
card(0, -.003, 0, .010, .014, .004, (.55, .55, .55)); card(0, -.043, .001, .058, .070, .003, (.93, .90, .82)); card(0, -.0145, .003, .058, .013, .003, (.80, .20, .06))
card(-.013, -.040, .003, .021, .027, .003, (.33, .52, .60)); h.solid(ball(at(-.013, -.041, .004), (.0065, .0075, .003)), at(-.013, -.041, .004) - .012, at(-.013, -.041, .004) + .012, 60, BLACK, .1)
for s in (-1, 1): card(-.013 + s * .0072, -.0405, .0045, .0032, .0085, .002, BLACK)
card(-.0136, -.0440, .0065, .005, .005, .002, WHITE); card(-.0136, -.0375, .0065, .0014, .008, .002, WHITE)
for i, w in enumerate((.022, .018, .020)): card(.014 - (.022 - w) / 2, -.031 - i * .007, .003, w, .003, .002, (.10, .10, .10) if i == 0 else (.42, .42, .40))
card(0, -.066, .003, .046, .007, .003, TEAL)
parts['neck'] = h

# ── Вуха: висячі; ліве трохи відстовбурчене, кінчик загнутий ──
def ear(s, shapes):
    f = melt(shapes, .014); field = lambda p: f(p * V(s, 1, 1))
    def paint(p): c = np.tile(BLACK, (len(p), 1)); return mix(c, BROWN * 1.5, streak(p, 1.3) * .7 * step(-p[:, 1], -.010, .030))
    e = Part(); e.pelt(field, (-.09, -.10, -.05), (.09, .045, .055), 420, paint, 620, .016, (s * .5, -1, .05), lift=.22, width=.0042); return e
parts['ear-right'] = ear(-1, [ball((.008, .004, 0), (.026, .015, .027)), ball((.025, -.022, .004), (.013, .036, .030)), ball((.029, -.050, .010), (.010, .024, .021))])
parts['ear-left'] = ear(1, [ball((.010, .006, 0), (.030, .015, .026)), ball((.036, .008, .003), (.024, .013, .025)), ball((.052, -.010, .009), (.011, .025, .021))])
lid = Part(); lid.solid(ball((0, 0, 0), (.0148,) * 3), V(-1, -1, -1) * .018, V(1, 1, 1) * .018, 160, BLACK, .05); parts['lid'] = lid

# ── Лапи: короткі; передня права біла, ліва руда ──────────
def sock(top, low, upper=GINGER, lower=WHITE): return lambda p: mix(mix(mix(np.tile(BLACK, (len(p), 1)), BROWN, streak(p) * .6), upper, 1 - step(p[:, 1] + wob(p), top - .012, top + .010)), lower, 1 - step(p[:, 1] + wob(p), low - .010, low + .006))
def paw(y, z): return [ball((0, y + .018, z + .012), (.031, .0185, .038)), *[ball((x, y + .015, z + .038), (.0120, .0138, .0165)) for x in (-.0195, 0, .0195)]]
def claws(part, y, z):
    for x in (-.0195, 0, .0195): a = V(x, y + .012, z + .050); part.solid(capsule(a, a + V(0, -.007, .010), .0036, .0016), a - .014, a + .018, 36, NOSE, .5)
for name, paint in (('front-right', sock(-.062, -.090)), ('front-left', sock(-.056, -.078, GINGER, TAN))):
    f = Part(); f.pelt(melt([capsule((0, .02, -.005), (0, -.055, 0), .046, .034), capsule((0, -.055, 0), (0, -.135, .003), .032, .026), *paw(-.170, .0)], .014), (-.065, -.18, -.065), (.065, .075, .075), 640, paint, 1100, .014, (0, -1, -.25), lift=.25, width=.0045); claws(f, -.170, 0); parts[name] = f
u = Part(); u.pelt(melt([ball((0, -.005, .018), (.048, .074, .070)), capsule((0, -.04, .02), (0, -.085, .0), .042, .029)], .02), (-.065, -.13, -.07), (.065, .085, .10), 460, sock(-.070, -.2), 1000, .018, (0, -.8, -.6), lift=.3); parts['thigh'] = u
l = Part(); l.pelt(melt([capsule((0, .01, 0), (0, -.060, -.008), .029, .023), *paw(-.092, -.004)], .012), (-.055, -.10, -.05), (.055, .045, .07), 500, sock(.004, -.030, GINGER, TAN * .6 + WHITE * .4), 700, .012, (0, -1, -.3), lift=.25, width=.0045); claws(l, -.092, -.004); parts['shin'] = l

# ── Хвіст: довгий, пухнастий, з білим кінчиком ────────────
def tail_paint(p): return mix(mix(np.tile(BLACK, (len(p), 1)), BROWN, streak(p) * .4), WHITE, step(-p[:, 2] + wob(p), .172, .190))
t = Part(); t.pelt(melt([capsule((0, 0, .015), (0, .012, -.09), .029, .024), capsule((0, .012, -.09), (0, .042, -.195), .024, .012)], .02), (-.05, -.05, -.23), (.05, .08, .06), 320, tail_paint, 1100, lambda p: .020 + .014 * step(-p[:, 2], .02, .1), lambda p: np.stack([p[:, 0] * 8, np.full(len(p), -.55), -np.ones(len(p))], 1), lift=.35); parts['tail'] = t

pk = Packer(); total = 0
for name, part in parts.items():
    # Тон — під коренем: чорній шерсті інакше лишилось би чотири відтінки.
    p, n, c, uv, tri = part.done(); total += len(tri); pk.mesh(name, p, n, uv, np.zeros((len(p), 2)), np.c_[np.sqrt(c), np.zeros(len(p))], tri); print(name, len(tri))
print('Бася:', total, 'трикутників,', pk.write(Path(sys.argv[2]), {}) >> 10, 'KB'); np.savez(Path(sys.argv[1]) / 'dog.npz', hip=HIP, neck=NECK)
