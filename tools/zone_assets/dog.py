"""Провідниця: чорна коргі з рудою шиєю. Тіло ліпиться з м'яко злитих об'ємів,
зверху — пасма шерсті, масть — функція від місця на тілі.

    python tools/zone_assets/dog.py <робоча тека> <файл гри dog.bin>

Осі як у грі: x — вбік, y — вгору, z — вперед, метри; кожна частина — у своєму
суглобі, гра їх лише повертає (`locations/dog.ts`).
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from skimage.measure import marching_cubes

sys.path.insert(0, str(Path(__file__).parent))
from packing import Packer  # noqa: E402

r = np.random.default_rng(26)
BLACK, GINGER, WHITE, CREAM = (np.array(c, float) for c in ((.0075, .0085, .0125), (.32, .118, .034), (.86, .82, .74), (.78, .60, .38)))
PINK, NOSE = np.array((.62, .30, .27)), np.array((.012, .011, .012))
HIP, NECK = np.array((0, .185, -.165)), np.array((0, .285, .185))  # суглоби стоячи; решту частин підвішено до них
V = lambda *p: np.array(p, float)


def step(a, lo, hi): t = np.clip((a - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a * (1 - t[:, None]) + b * t[:, None]


# ── Об'єми ────────────────────────────────────────────────
def capsule(a, b, ra, rb): 
    a, b = V(*a), V(*b); d = b - a
    def f(p): t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
    return f


def ball(c, s):
    c, s = V(*c), V(*s)
    def f(p): q = (p - c) / s; k = np.linalg.norm(q, axis=-1); return (k - 1) * s.min() * (.5 + .5 * np.clip(k, 0, 1))
    return f


def both(make): return [make(-1), make(1)]


def melt(shapes, k):
    def f(p):
        d = shapes[0](p)
        for s in shapes[1:]: e = s(p); h = np.clip(.5 + .5 * (d - e) / k, 0, 1); d = d * (1 - h) + e * h - k * h * (1 - h)
        return d
    return f


def skin(field, low, high, triangles, cell=.0032):
    """Поверхня поля: марш кубами, спрощення, нормалі з самого поля — гладкі."""
    low, high = V(*low), V(*high); n = np.ceil((high - low) / cell).astype(int) + 1
    g = np.stack(np.meshgrid(*[low[i] + np.arange(n[i]) * cell for i in range(3)], indexing='ij'), -1)
    v, f, _, _ = marching_cubes(field(g.reshape(-1, 3)).reshape(n), 0, spacing=(cell,) * 3); v = v + low
    me = bpy.data.meshes.new('d'); me.from_pydata(v.tolist(), [], f.tolist()); o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('s', 'DECIMATE'); m.ratio = min(1, triangles / len(f)); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='s'); me = o.data; me.calc_loop_triangles()
    p = np.array([q.co for q in me.vertices], float); t = np.array([list(q.vertices) for q in me.loop_triangles]); bpy.data.objects.remove(o)
    normal = lambda q: (lambda e: e / np.linalg.norm(e, axis=1)[:, None])(np.stack([field(q + d) - field(q - d) for d in np.eye(3) * .002], 1))
    c = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); flip = np.einsum('ij,ij->i', c, normal(p[t].mean(1))) < 0; t[flip] = t[flip][:, ::-1]
    return p, normal(p), t


class Part:
    def __init__(self): self.p, self.n, self.c, self.u, self.t = [], [], [], [], []; self.count = 0

    def add(self, p, n, c, t, u=None, gloss=0.0):
        """`u`: x — від кореня пасма до кінчика, y — блиск (ніс, очі, бейдж)."""
        m = len(p); self.p.append(p); self.n.append(n); self.c.append(np.broadcast_to(c, (m, 3))); self.t.append(np.asarray(t) + self.count); self.count += m
        self.u.append(np.stack([np.broadcast_to(1.0 if u is None else u, m), np.full(m, gloss)], 1))

    def fur(self, p, n, t, paint, count, length, flow, lift=.45, width=.006, only=None):
        """Пасма: вузькі трикутники, що лягають за напрямком росту й трохи стирчать."""
        a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; area = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = r.choice(len(t), count, p=area / area.sum()); w = r.dirichlet((1, 1, 1), count)
        q = np.einsum('ij,ijk->ik', w, p[t[i]]); m = np.einsum('ij,ijk->ik', w, n[t[i]]); m /= np.linalg.norm(m, axis=1)[:, None]
        if only is not None: k = only(q); q, m = q[k], m[k]
        g = flow(q) if callable(flow) else np.broadcast_to(V(*flow), q.shape); g = g + r.normal(0, .22, q.shape); g = g - m * np.einsum('ij,ij->i', g, m)[:, None]; g /= np.linalg.norm(g, axis=1)[:, None] + 1e-9
        size = (length(q) if callable(length) else length) * r.uniform(.65, 1.3, len(q)); side = np.cross(g, m); wide = width * r.uniform(.7, 1.3, len(q))[:, None]
        tip = q + (g + m * lift * r.uniform(.6, 1.3, len(q))[:, None]) * size[:, None]; base = q - m * .002
        P = np.stack([base - side * wide, base + side * wide, tip], 1).reshape(-1, 3); shade = paint(q) * r.uniform(.78, 1.22, len(q))[:, None]
        N = np.repeat(m + g * .25, 3, 0); N /= np.linalg.norm(N, axis=1)[:, None]
        self.add(P, N, np.repeat(shade, 3, 0), np.arange(len(P)).reshape(-1, 3), np.tile([.25, .25, 1.0], len(q)))

    def pelt(self, field, low, high, triangles, paint, strands, length, flow, **k):
        p, n, t = skin(field, low, high, triangles); self.add(p, n, paint(p) * .82, t, .45); self.fur(p, n, t, paint, strands, length, flow, **k)

    def solid(self, field, low, high, triangles, color, gloss): p, n, t = skin(field, low, high, triangles, .0016); self.add(p, n, color, t, None, gloss)

    def slab(self, center, half, color, turn=np.eye(3), gloss=.15):
        """Брусок — для бейджа."""
        for ax in range(3):
            for s in (-1, 1):
                e = np.zeros(3); e[ax] = s; u = np.zeros(3); u[(ax + 1) % 3] = 1; v = np.cross(e, u); h = V(*half); q = np.array([e * h + u * h * a + v * h * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                self.add(V(*center) + q @ turn.T, np.tile(turn @ e, (4, 1)), V(*color), [(0, 1, 2), (0, 2, 3)], None, gloss)

    def done(self): return tuple(np.concatenate(x) for x in (self.p, self.n, self.c, self.u, self.t))


wob = lambda p, k=1.0: (np.sin(p[:, 0] * 190 + p[:, 1] * 130) + np.sin(p[:, 2] * 170 - p[:, 1] * 210) + np.sin(p[:, 0] * 330 + p[:, 2] * 270)) * .0022 * k
bpy.ops.wm.read_factory_settings(use_empty=True); parts = {}

# ── Тулуб (суглоб — таз) ──────────────────────────────────
body = melt([ball((0, .052, -.030), (.098, .095, .100)), ball((0, .045, .10), (.092, .086, .13)), ball((0, .050, .240), (.100, .102, .105)), ball((0, .080, .305), (.078, .088, .078)), ball((0, .03, .320), (.066, .075, .058))], .05)
def coat(p):
    x, y, z = abs(p[:, 0]), p[:, 1] + wob(p), p[:, 2] + wob(p[:, [1, 2, 0]]); c = np.tile(BLACK, (len(p), 1))
    c = mix(c, GINGER, step(z + (y - .1) * .5, .325, .345)); c = mix(c, GINGER, .8 * step(-y, .000, .014) * (1 - step(z, .2, .24)))
    c = mix(c, WHITE, step(-y, .018, .034)); c = mix(c, WHITE, step(z - x * 1.5 + (.05 - y) * .3, .290, .310) * (1 - step(y + x * .6, .088, .108)))
    return c
def lay(p): g = np.tile(V(0, -.35, -1), (len(p), 1)); front = step(p[:, 2], .25, .31); return mix(g, np.tile(V(0, -1, .15), (len(p), 1)), front)
b = Part(); b.pelt(body, (-.12, -.07, -.16), (.12, .20, .42), 1500, coat, 4200, lambda p: .020 + .022 * step(p[:, 2], .24, .31) + .012 * step(-p[:, 2], .06, .12) + .008 * step(-p[:, 1], .0, .03), lay, lift=.34); parts['body'] = b

# ── Шия, голова, нашийник (суглоб — основа шиї) ───────────
eye = lambda s: V(s * .0365, .150, .128)
skull = [ball((0, .150, .072), (.078, .064, .070)), *both(lambda s: ball((s * .040, .126, .090), (.043, .038, .044))), capsule((0, .128, .12), (0, .120, .183), .036, .0225), capsule((0, .108, .11), (0, .104, .168), .022, .014), ball((0, .160, .115), (.034, .026, .03))]
neck = melt([capsule((0, -.03, .0), (0, .10, .045), .076, .060), ball((0, .0, .045), (.060, .07, .05))], .03)
head = melt(skull, .022)
socket = lambda p: np.minimum(*[np.linalg.norm(p - eye(s), axis=-1) for s in (-1, 1)]) - .0137
whole = lambda p: np.maximum(melt([neck, head], .028)(p), -socket(p))
def face(p):
    x, y, z = abs(p[:, 0]), p[:, 1] + wob(p, .6), p[:, 2]; f = wob(p, .7); c = np.tile(BLACK, (len(p), 1))
    c = mix(c, GINGER, 1 - step(y + z * .55 - x * .12, .118, .132) * 1.0)  # руда шия по саме підборіддя
    c = mix(c, GINGER, step(z, .066, .080) * step(-y, -.141, -.127) * step(x, .022, .03))  # щоки
    c = mix(c, GINGER, (1 - step(np.hypot((x - .029) * 1.0, (y - .1765) * 1.35), .0095, .0135)) * step(z, .09, .1))  # брови
    c = mix(c, WHITE, step(z + f, .128, .141) * step(-y - x * .1, -.147, -.139))  # морда
    c = mix(c, WHITE, (1 - step(x + f * .8 + (y - .15) * .06, .0055, .0095)) * step(z, .075, .09))  # проточина
    return c
def comb(p): g = np.stack([p[:, 0] * 6, np.where(p[:, 1] > .13, .25, -.7), -np.ones(len(p))], 1); front = step(p[:, 2], .05, .085) * (1 - step(p[:, 1], .09, .11)); return mix(g, np.tile(V(0, -1, .25), (len(p), 1)), front)
def longer(p): muzzle = step(p[:, 2], .115, .145); return (.013 + .022 * (1 - step(p[:, 1], .07, .125)) + .008 * step(abs(p[:, 0]), .045, .06)) * (1 - .72 * muzzle)
away = lambda p: (np.linalg.norm(p * V(0, 1, 1) + V(1, 0, 0) * abs(p[:, [0]]) - eye(1), axis=1) > .0175) & (np.linalg.norm(p - V(0, .126, .206), axis=1) > .018) & ~((p[:, 1] > .020 - .4 * (p[:, 2] - .03)) & (p[:, 1] < .046 - .4 * (p[:, 2] - .03)) & (p[:, 2] < .115))
h = Part(); h.pelt(whole, (-.12, -.12, -.09), (.12, .23, .23), 2600, face, 5200, longer, comb, lift=.26, width=.0040, only=away)
h.solid(melt([ball((0, .1275, .2035), (.0145, .0105, .0095)), *both(lambda s: ball((s * .0075, .1235, .2055), (.007, .007, .007)))], .005), (-.03, .105, .18), (.03, .15, .225), 260, NOSE, 1.0)
for s in (-1, 1):
    o = eye(s) + V(0, 0, -.0015); h.solid(ball(o, (.0130,) * 3), o - .016, o + .016, 220, V(.050, .020, .008), 1.0); h.solid(ball(o + V(s * .0006, .0004, .0056), (.0084,) * 3), o - .015, o + .015, 120, V(.004, .003, .003), 1.0); h.solid(ball(o + V(.0034, .0046, .0118), (.0024,) * 3), o - .015, o + .018, 40, V(1.9, 1.9, 1.9), 0.0)
h.solid(melt([capsule((-.012, .101, .172), (0, .098, .184), .0028, .0032), capsule((0, .098, .184), (.012, .101, .172), .0032, .0028)], .003), (-.02, .09, .16), (.02, .11, .195), 160, NOSE, .3)
h.solid(ball((0, .0935, .176), (.0095, .0042, .017)), (-.015, .085, .155), (.015, .102, .198), 160, PINK, .6)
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
for s in (-1, 1): card(-.013 + s * .0045, -.0325, .0045, .0035, .008, .002, BLACK)
card(-.013, -.0445, .0065, .005, .005, .002, WHITE)
for i, w in enumerate((.022, .018, .020)): card(.014 - (.022 - w) / 2, -.031 - i * .007, .003, w, .003, .002, (.10, .10, .10) if i == 0 else (.42, .42, .40))
card(0, -.066, .003, .046, .007, .003, TEAL)
parts['neck'] = h

# ── Вухо: велике, стояче, зсередини руде ──────────────────
def ear_field(p):
    y = p[..., 1]; w = .036 * np.sqrt(np.clip(1 - (np.clip(y, 0, .081) / .082) ** 1.9, 0, 1)) + .001; cup = p[..., 2] + 9 * p[..., 0] ** 2 - .006; return np.maximum(np.maximum(np.maximum(abs(p[..., 0]) - w, (abs(cup) - .0045) * .75), y - .080), -y - .02)
def ear_paint(p): inner = p[:, 2] + 9 * p[:, 0] ** 2 - .006 > .0005; c = np.tile(BLACK, (len(p), 1)); c[inner] = GINGER * .55 + PINK * .25; edge = abs(p[:, 0]) > .025 * np.sqrt(np.clip(1 - (np.clip(p[:, 1], 0, .075) / .076) ** 1.9, 0, 1)); c[edge] = BLACK; return c
e = Part(); e.pelt(ear_field, (-.045, -.03, -.03), (.045, .108, .025), 320, ear_paint, 420, .009, (0, 1, 0), lift=.15, width=.0035); parts['ear'] = e
lid = Part(); lid.solid(ball((0, 0, 0), (.0148,) * 3), V(-1, -1, -1) * .018, V(1, 1, 1) * .018, 160, BLACK * 1.5 + GINGER * .06, .05); parts['lid'] = lid

# ── Лапи: короткі, у білих шкарпетках ─────────────────────
sock = lambda top, white: (lambda p: mix(mix(np.tile(BLACK, (len(p), 1)), GINGER, 1 - step(p[:, 1] + wob(p), top - .012, top + .008)), WHITE, 1 - step(p[:, 1] + wob(p), white - .010, white + .006)))
def paw(y, z): return [ball((0, y + .017, z + .012), (.027, .0175, .036)), *[ball((x, y + .014, z + .036), (.0105, .0125, .015)) for x in (-.017, 0, .017)]]
f = Part(); f.pelt(melt([capsule((0, .02, -.005), (0, -.055, 0), .043, .030), capsule((0, -.055, 0), (0, -.135, .003), .028, .0225), *paw(-.170, .0)], .014), (-.06, -.18, -.06), (.06, .075, .07), 640, sock(-.072, -.094), 1000, .014, (0, -1, -.25), lift=.25, width=.0045); parts['front'] = f
u = Part(); u.pelt(melt([ball((0, -.005, .018), (.044, .072, .066)), capsule((0, -.04, .02), (0, -.085, .0), .040, .027)], .02), (-.06, -.13, -.07), (.06, .085, .10), 460, lambda p: mix(np.tile(BLACK, (len(p), 1)), GINGER, 1 - step(p[:, 1] + p[:, 2] * .4 + wob(p), -.075, -.058)), 900, .018, (0, -.8, -.6), lift=.3); parts['thigh'] = u
l = Part(); l.pelt(melt([capsule((0, .01, 0), (0, -.060, -.008), .0265, .021), *paw(-.092, -.004)], .012), (-.05, -.10, -.045), (.05, .045, .065), 500, sock(-.012, -.026), 600, .012, (0, -1, -.3), lift=.25, width=.0045); parts['shin'] = l
t = Part(); t.pelt(melt([ball((0, .018, -.014), (.030, .030, .030)), ball((0, .038, -.022), (.022, .024, .022))], .02), (-.05, -.03, -.065), (.05, .085, .04), 200, lambda p: mix(np.tile(BLACK, (len(p), 1)), WHITE, step(p[:, 1] + wob(p), .018, .034)), 460, .024, lambda p: p - V(0, .0, .01), lift=.8); parts['tail'] = t

pk = Packer(); total = 0
for name, part in parts.items():
    # Тон — під коренем: чорній шерсті інакше лишилось би чотири відтінки.
    p, n, c, uv, tri = part.done(); total += len(tri); pk.mesh(name, p, n, uv, np.zeros((len(p), 2)), np.c_[np.sqrt(c), np.zeros(len(p))], tri); print(name, len(tri))
print('Бася:', total, 'трикутників,', pk.write(Path(sys.argv[2]), {}) >> 10, 'KB'); np.savez(Path(sys.argv[1]) / 'dog.npz', hip=HIP, neck=NECK)
