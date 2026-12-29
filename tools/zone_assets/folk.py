"""Люди й речі для секретів: ті самі злиті об'єми, що й у звірів (`sculpt.py`), плюс складки,
тінь у западинах і фактура. Осі гри: y — вгору, фігура дивиться в +z, метри."""
import math

import numpy as np
from scipy.ndimage import map_coordinates

from sculpt import Part, V, ball, capsule, melt, mix, skin, step

rng = np.random.default_rng(303)
_LATTICE = rng.random((32, 32, 32))


def noise(p, f):
    """Плавний шум −1…1; `f` — скільки горбів на метр."""
    return map_coordinates(_LATTICE, (np.asarray(p) * f).T % 32, order=1, mode='grid-wrap') * 2 - 1


# ── Об'єми ──
def block(center, half, r=.01, turn=None):
    c, h = V(*center), V(*half) - r
    def f(p):
        q = p - c
        if turn is not None: q = q @ turn
        q = abs(q) - h; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    return f


def rod(a, b, radius, r=.004):
    a, b = V(*a), V(*b); d = b - a; L = np.linalg.norm(d); d /= L
    def f(p):
        t = (p - a) @ d; q = np.stack([np.linalg.norm(p - a - t[..., None] * d, axis=-1) - radius + r, abs(t - L / 2) - L / 2 + r], -1)
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    return f


def ring(center, axis, R, r):
    c, a = V(*center), V(*axis) / np.linalg.norm(axis)
    def f(p): q = p - c; h = q @ a; return np.hypot(np.linalg.norm(q - h[..., None] * a, axis=-1) - R, h) - r
    return f


def limb(points, radii, k=.02): return melt([capsule(a, b, ra, rb) for a, b, ra, rb in zip(points, points[1:], radii, radii[1:])], k) if len(points) > 2 else capsule(*points, *radii)
def cut(f, g, k=.0): return lambda p: np.maximum(f(p), -g(p) + k)
def rough(f, amp, freq): return lambda p: f(p) + amp * noise(p, freq)
def folds(f, amp, freq=9):
    """Складки тканини: навскіс, густіші там, де шум гребенем."""
    return lambda p: f(p) - amp * (1 - abs(noise(p * V(1, 2.2, 1) + p[..., [1, 2, 0]] * .5, freq))) ** 3
def union(*fs): return lambda p: np.min([f(p) for f in fs], 0)
def spin(axis, a):
    c, s = math.cos(a), math.sin(a); return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), 'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]


def dress(f, thick, region):
    """Вбрання: та сама форма, товща на `thick`, лише там, де `region` від'ємний. Край — справжня кромка, а не пляма."""
    return lambda p: np.maximum(f(p) - thick, region(p))


def surface(f, x, y, near=.02, far=.25):
    """Де поверхня спереду, над точкою (x, y)."""
    lo, hi = near, far
    for _ in range(24): m = (lo + hi) / 2; lo, hi = (m, hi) if f(V(x, y, m)[None])[0] < 0 else (lo, m)
    return lo


def hollow(p, n, near, reach=1.0):
    """Скільки неба бачить точка: чим ближче сусідня поверхня, тим темніше."""
    a = np.ones(len(p))
    for d, k in ((.025, .35), (.07, .45), (.18, .55)): d = d * reach; a *= 1 - k * np.clip((d - near(p + n * d)) / d, 0, 1)
    return a


class Model:
    """Одна рухома частина: кілька шкірок, зведених у сітку з кольором, тінню й розкладкою."""
    def __init__(self, near=None, reach=1.0): self.part, self.near, self.reach, self.glow = Part(), near, reach, []

    def add(self, field, low, high, triangles, paint, cell=.009, glow=0.0):
        p, n, t = skin(field, low, high, triangles, cell); return self.raw(p, n, t, paint, field, glow)

    def raw(self, p, n, t, paint, field=None, glow=0.0):
        c = np.array(paint(p) if callable(paint) else np.broadcast_to(V(*paint), (len(p), 3)), float); near = self.near or field
        shade = hollow(p, n, near, self.reach) if near and not glow else np.ones(len(p)); m = len(p); self.part.add(p, n, c * (shade * (1 + .07 * noise(p, 23)))[:, None], t); self.glow.append(np.full(m, glow)); return p, n, t

    def hair(self, p, n, t, paint, count, length, flow, **k):
        before = self.part.count; self.part.fur(p, n, t, paint, count, length, flow, **k); m = self.part.count - before; q = self.part.p[-1]
        if self.near: self.part.c[-1] = self.part.c[-1] * hollow(q, self.part.n[-1], self.near, self.reach)[:, None] ** .6
        # Кінчики світліші за корінь: пасма читаються здалеку.
        self.part.c[-1] = self.part.c[-1] * np.where(self.part.u[-1][:, :1] > .5, 1.25, .72); self.glow.append(np.zeros(m))

    def sheet(self, grid, paint, thick=False):
        """Полотно з сітки точок (плащ, прапорець): обидва боки."""
        a, b, _ = grid.shape; p = grid.reshape(-1, 3); du, dv = np.gradient(grid, axis=0), np.gradient(grid, axis=1); n = np.cross(dv, du).reshape(-1, 3); n /= np.linalg.norm(n, axis=1)[:, None]
        i = np.arange((a - 1) * b).reshape(a - 1, b)[:, :-1].ravel(); t = np.concatenate([np.stack([i, i + 1, i + b], 1), np.stack([i + 1, i + b + 1, i + b], 1)])
        for s in (1, -1): self.raw(p + n * s * .004, n * s, t if s < 0 else t[:, ::-1], paint)

    def write(self, pack, name, origin=(0, 0, 0), uv='box', scale=2.2):
        p, n, c, u, t = self.part.done(); glow = np.concatenate(self.glow)
        if uv == 'box': a = abs(n); w = a.argmax(1); q = np.where((w == 0)[:, None], p[:, [2, 1]], np.where((w == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) * scale
        else: q = np.stack([(np.arctan2(p[:, 0], -p[:, 2]) / math.tau + .5) * scale * 3, p[:, 1] * scale / 2.6], 1)
        q = q - np.floor(q.min(0)); q = np.clip(q, 0, 63)
        if any(origin): ORIGINS[name] = [round(float(x), 4) for x in origin]
        pack.mesh(name, p - V(*origin), n, q, np.zeros((len(p), 2)), np.c_[np.clip(c, 0, 2), glow], t); print(f'  {name}: {len(t)}'); return len(t)


# Де в кожної рухомої частини суглоб: гра ставить її сюди й обертає довкола.
ORIGINS = {}


# ── Людина ──
SKIN = V(.62, .37, .25)
SHOULDER, HIP = V(.185, 1.46, -.005), V(.092, .93, 0)


def face(m, tone=SKIN, brow=(.09, .05, .03), iris=(.06, .035, .02), lips=(.44, .17, .13), female=False, stern=0.0, stubble=0.0, ears=True):
    """Голова: центр 1,68 м. Очі, брови й губи — окремі тверді форми, тож видно їх і здалеку."""
    C = V(0, 1.675, .012); w = .94 if female else 1.0
    skull = [ball(C + V(0, .028, -.014), (.077 * w, .094, .098)), ball(C + V(0, -.035, .022), (.056 if female else .060, .070, .068)), ball(C + V(0, -.086, .048), (.023 if female else .037, .022, .028)), capsule((0, 1.50, -.015), (0, 1.60, -.012), .052 * w, .049 * w)]
    g = .76 if female else 1.0; nose = [capsule(C + V(0, .012, .088), C + V(0, -.026, .107 if not female else .104), .0085 * g, .0135 * g), *[ball(C + V(s * .0115 * g, -.030, .094), (.0085 * g, .008 * g, .010 * g)) for s in (-1, 1)]]
    cheeks = [ball(C + V(s * .036, -.022, .062), (.026, .024, .024)) for s in (-1, 1)]; ridge = [capsule(C + V(0, .028, .083), C + V(s * .042, .027, .066), .011, .009) for s in (-1, 1)]
    lug = [ball(C + V(s * .080 * w, -.004, -.012), (.010, .030, .019)) for s in (-1, 1)] if ears else []
    whole = melt([melt([*skull, *cheeks, *ridge], .026), melt(nose, .010), *lug], .010)
    sockets = lambda p: np.min([np.linalg.norm((p - C - V(s * .031, .010, .090)) / V(1.25, .85, 1), axis=-1) for s in (-1, 1)], 0) - .013
    head = lambda p: whole(p) + .0065 * np.exp(-np.maximum(sockets(p) + .013, 0) ** 2 / .00022)
    def paint(p):
        q = p - C; c = np.tile(tone, (len(p), 1)); warm = np.exp(-((abs(q[:, 0]) - .038) ** 2 + (q[:, 1] + .024) ** 2) / .0009) * step(q[:, 2], .02, .06); c = c * (1 + warm[:, None] * V(.16, -.10, -.10)); c = mix(c, c * V(.62, .60, .62), np.exp(-((abs(q[:, 0]) - .031) ** 2 / .0004 + (q[:, 1] - .010) ** 2 / .00018)) * step(q[:, 2], .04, .07) * .7)
        c = mix(c, V(.16, .11, .08), stubble * step(-q[:, 1], .030, .050) * step(q[:, 2], -.02, .02) * (.7 + .3 * noise(p, 160))); return c
    out = m.add(head, C - V(.10, .20, .13), C + V(.10, .135, .135), 2600, paint, .0052)
    for s in (-1, 1):
        e = C + V(s * .031, .009, .0745); m.add(ball(e, (.0155, .0095, .0125)), e - .02, e + .02, 60, (.78, .74, .70), .0024); i = e + V(-s * .001, .0, .0098); m.add(ball(i, (.0066, .0076, .0045)), i - .012, i + .012, 40, iris, .0018)
        lid = [e + V(s * u, .0088 - abs(u) * .28, .0085 - abs(u) * .35) for u in (-.014, 0, .015)]; m.add(limb(lid, (.0022, .0032 if female else .0024, .0026), .002), e - .03, e + .03, 60, (.05, .03, .025) if female else tone * .5, .0022)
        b = [C + V(s * x, y - stern * (1 - x / .05) * .012, z) for x, y, z in ((.014, .031, .0935), (.032, .036, .087), (.050, .030, .070))]; m.add(limb(b, (.0042, .0044, .0024) if female else (.0058, .0062, .0034), .003), C + V(-.07, -.01, .04), C + V(.07, .07, .12), 90, brow, .003)
    k = 1.2 if female else 1.0; on = lambda x, y, z=0.0: V(x, C[1] + y, surface(head, x, C[1] + y) + z); up, low = [on(x * k, y, .0005) for x, y in ((-.023, -.0560), (-.008, -.0535), (.008, -.0535), (.023, -.0560))], [on(x * k, y, .0005) for x, y in ((-.017, -.0600), (0, -.0635), (.017, -.0600))]
    m.add(melt([limb(up, (.0022, .0042 * k, .0042 * k, .0022), .003), limb(low, (.0026, .0054 * k, .0026), .003)], .0012), np.min(up + low, 0) - .012, np.max(up + low, 0) + .012, 240, lips, .0022)
    return head, out


def hand(wrist, way, spread=.0, k=1.0):
    """Кисть: долоня, чотири пальці трохи зігнуті, великий убік."""
    w, d = V(*wrist), V(*way) / np.linalg.norm(way); side = np.cross(d, V(0, 0, 1)); side = side / np.linalg.norm(side) if np.linalg.norm(side) > .2 else V(1, 0, 0); up = np.cross(side, d); palm = w + d * .055 * k; out = [melt([capsule(w, palm, .027 * k, .032 * k), ball(palm, (.036 * k, .042 * k, .030 * k))], .012)]
    for i in range(4): a = palm + side * (i - 1.5) * .017 * k + d * .025 * k; b = a + d * .040 * k + side * (i - 1.5) * spread; out.append(limb([a, b, b + (d * .8 + up * .5) * .030 * k], (.0105 * k, .0098 * k, .0080 * k), .004))
    a = w + d * .030 * k + up * .018 * k; out.append(limb([a, a + (up * .8 + d * .5) * .042 * k, a + (up * .8 + d * 1.1) * .062 * k], (.0125 * k, .0112 * k, .0088 * k), .004)); return melt(out, .007)


def trunk(female=False, broad=1.0, puff=0.0):
    if female: return melt([ball((0, 1.33, -.004), (.142, .160, .093)), ball((0, 1.10, 0), (.110, .150, .080)), ball((0, .945, -.008), (.158, .115, .108)), *[ball((s * .062, 1.315, .068), (.056, .056, .050)) for s in (-1, 1)], capsule((-.145, 1.455, -.01), (.145, 1.455, -.01), .046, .046), capsule((0, 1.44, -.012), (0, 1.55, -.012), .055, .043)], .05)
    b = broad; return melt([ball((0, 1.32, -.004), (.175 * b + puff, .175, .112 * b + puff)), ball((0, 1.10, .004), (.150 * b + puff, .165, .105 + puff)), ball((0, .955, 0), (.158 + puff, .105, .108 + puff)), capsule((-.165 * b, 1.462, -.008), (.165 * b, 1.462, -.008), .060 * b + puff * .5, .060 * b + puff * .5), capsule((0, 1.44, -.014), (0, 1.54, -.014), .068 * b, .056 * b)], .05)


def arm(s, elbow, wrist, r=(.056, .045, .034), k=1.0, broad=1.0): S = SHOULDER * V(s * broad, 1, 1); return S, limb([S, V(*elbow), V(*wrist)], [x * k for x in r], .025)
def leg(s, r=(.088, .058, .044), k=1.0, bend=.02): H = HIP * V(s, 1, 1); return H, limb([H, V(s * .098, .50, bend), V(s * .100, .095, -.012)], [x * k for x in r], .03)
def shoe(s, long=.13, h=.05): return melt([capsule((s * .100, .045, -.045), (s * .108, .036, long - .03), .044, .038), ball((s * .100, .085, -.030), (.050, h, .054))], .02)
def flat_sole(f): return cut(f, block((0, -.5, 0), (3, .5, 3), .0))
