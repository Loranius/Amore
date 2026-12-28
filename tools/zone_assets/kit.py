"""Конструктор геометрії «Зони»: плоскі грані з матеріалом, тоном і розгорткою.

Осі — метри: x на схід, y на північ, z вгору; нуль — колесо огляду.
Кожна грань отримує дві розгортки: фактура (у метрах, з'єднується на сусідніх
гранях сама) і власне місце в карті запеченого світла (`pack`).
"""
import math

import bpy  # noqa: F401  — з ним приходить mathutils
import numpy as np
from mathutils.geometry import tessellate_polygon
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

# Скільки метрів накриває одна плитка фактури.
SIZES = dict(panel=4, concrete=4, brick=2.4, metal=2, rust=2, stone=1.6, plaster=4, roof=6, facade=12.8, paint=1, glass=1)
FACADE_V = 11.6


class Frame:
    """Місцеві осі стіни: a — вздовж неї, d — углиб, z — вгору."""

    def __init__(self, origin, along, base=0.0):
        n = math.hypot(*along)
        self.o = np.array([*origin, base], float)
        self.a = np.array([along[0] / n, along[1] / n, 0.0])
        self.d = np.array([-self.a[1], self.a[0], 0.0])  # углиб — ліворуч від напрямку

    def __call__(self, a, d, z):
        return self.o + self.a * a + self.d * d + np.array([0, 0, z])

    def turn(self, a, d, left):
        """Рамка в точці (a, d), повернута на чверть."""
        p = self(a, d, 0)
        v = self.d if left else -self.d
        f = Frame((p[0], p[1]), (v[0], v[1]), self.o[2])
        return f


WORLD = Frame((0, 0), (1, 0))


class Kit:
    def __init__(self, seed=3, swap=None):
        self.swap = swap or {}  # яким матеріалом стає названий: у цілому місті цегли з-під плитки не видно
        self.faces = []  # (матеріал, точки, нормаль, uv, тон, сяйво)
        self.rng = np.random.default_rng(seed)

    # ── Грань ─────────────────────────────────────────────
    def face(self, pts, mat, tint=1.0, glow=0.0, uv=None, normal=None):
        mat = self.swap.get(mat, mat); p = np.array(pts, float)
        if normal is None:
            n = np.zeros(3)
            for i in range(len(p)):
                n += np.cross(p[i] - p[0], p[(i + 1) % len(p)] - p[0])
            length = np.linalg.norm(n)
            if length < 1e-9: return
            n /= length
        else:
            n = np.array(normal, float)
        if uv is None:
            if abs(n[2]) > .8:
                t, b = np.array([1.0, 0, 0]), np.array([0, 1.0, 0])
            else:
                t = np.array([-n[1], n[0], 0]); t /= np.linalg.norm(t); b = np.cross(n, t)
            uv = np.stack([p @ t, p @ b], 1)
            uv[:, 0] /= SIZES[mat]; uv[:, 1] /= FACADE_V if mat == 'facade' else SIZES[mat]
        uv = np.array(uv, float); uv -= np.floor(uv.min(0))
        tint = np.broadcast_to(np.array(tint, float), 3)
        self.faces.append((mat, p, n, uv, tint, glow))

    def poly(self, pts, mat, up=True, holes=(), **kw):
        """Горизонтальний многокутник будь-якої форми."""
        rings = [[(*q[:2], q[2]) for q in pts], *[[(*q[:2], q[2]) for q in h] for h in holes]]
        flat = [q for r in rings for q in r]
        for tri in tessellate_polygon(rings):
            t = np.array([flat[i] for i in tri], float)
            if (np.cross(t[1] - t[0], t[2] - t[0])[2] > 0) != up: t = t[::-1]
            self.face(t, mat, **kw)

    # ── Тіла ──────────────────────────────────────────────
    def box(self, f, a0, a1, d0, d1, z0, z1, mat, tint=1.0, top=None, skip='', glow=0.0):
        P = f
        F = dict(
            f=[P(a0, d0, z0), P(a1, d0, z0), P(a1, d0, z1), P(a0, d0, z1)],
            k=[P(a1, d1, z0), P(a0, d1, z0), P(a0, d1, z1), P(a1, d1, z1)],
            l=[P(a0, d1, z0), P(a0, d0, z0), P(a0, d0, z1), P(a0, d1, z1)],
            r=[P(a1, d0, z0), P(a1, d1, z0), P(a1, d1, z1), P(a1, d0, z1)],
            t=[P(a0, d0, z1), P(a1, d0, z1), P(a1, d1, z1), P(a0, d1, z1)],
            b=[P(a0, d1, z0), P(a1, d1, z0), P(a1, d0, z0), P(a0, d0, z0)],
        )
        for k, pts in F.items():
            if k not in skip: self.face(pts, top if k == 't' and top else mat, tint, glow)

    def wall(self, f, a0, a1, z0, z1, mat, holes=(), depth=.35, d=0.0, tint=1.0, reveal=None, pane=None):
        """Стіна з прямокутними прорізами (a0, a1, z0, z1): укоси й темрява за ними."""
        A = sorted({a0, a1, *[v for h in holes for v in h[:2]]}); Z = sorted({z0, z1, *[v for h in holes for v in h[2:4]]})
        inside = lambda a, z: any(h[0] < a < h[1] and h[2] < z < h[3] for h in holes)
        for zi in range(len(Z) - 1):
            zm, start = (Z[zi] + Z[zi + 1]) / 2, None
            for ai in range(len(A)):
                solid = ai < len(A) - 1 and not inside((A[ai] + A[ai + 1]) / 2, zm)
                if solid and start is None: start = A[ai]
                if not solid and start is not None:
                    self.face([f(start, d, Z[zi]), f(A[ai], d, Z[zi]), f(A[ai], d, Z[zi + 1]), f(start, d, Z[zi + 1])], mat, tint); start = None
        for h in holes:
            b0, b1, y0, y1 = h[:4]; e = d + depth; m = reveal or mat
            self.face([f(b0, d, y0), f(b1, d, y0), f(b1, e, y0), f(b0, e, y0)], m, tint)
            self.face([f(b0, e, y1), f(b1, e, y1), f(b1, d, y1), f(b0, d, y1)], m, tint)
            self.face([f(b0, d, y1), f(b0, d, y0), f(b0, e, y0), f(b0, e, y1)], m, tint)
            self.face([f(b1, d, y0), f(b1, d, y1), f(b1, e, y1), f(b1, e, y0)], m, tint)
            if pane: pane(f, b0, b1, y0, y1, e)

    def window(self, frame_tint=(.62, .6, .55), broken=.45, lit=.5):
        """Рама зі стулками; частини шибок нема, у живому місті решта світиться."""
        def draw(f, b0, b1, y0, y1, e):
            r = self.rng
            dark = r.uniform(.05, .12)
            self.face([f(b0, e, y0), f(b1, e, y0), f(b1, e, y1), f(b0, e, y1)], 'paint', (dark, dark * 1.05, dark * 1.05), glow=r.uniform(.5, 1) if r.random() < lit else 0)
            w = .07; split = b0 + (b1 - b0) * .62; o = e - .08
            for x in (b0, split, b1 - w): self.quad(f, x, x + w, y0, y1, o, 'metal', frame_tint)
            for z in (y0, y1 - w): self.quad(f, b0, b1, z, z + w, o, 'metal', frame_tint)
            for x0, x1 in ((b0 + w, split), (split + w, b1 - w)):
                if r.random() < broken: continue
                g = r.uniform(.2, .42); z = y0 + (y1 - y0) * (r.uniform(.2, .6) if r.random() < .3 else 0)
                self.quad(f, x0, x1, z + w, y1 - w, o + .02, 'paint', (g, g * 1.08, g * 1.1))
        return draw

    def whole_window(self, glass, frame_tint=(1.02, 1.0, .95), lit=.5):
        """Те саме вікно, поки в ньому жили: кімната, штори, цілі шибки (окремим набором `glass`)."""
        def draw(f, b0, b1, y0, y1, e):
            r = self.rng; warm = np.array([.34, .27, .19]) * r.uniform(.5, 1.1); w = .07; o = e - .08; split = b0 + (b1 - b0) * .62
            self.face([f(b0, e, y0), f(b1, e, y0), f(b1, e, y1), f(b0, e, y1)], 'paint', warm, glow=r.uniform(.35, .7) if r.random() < lit else 0)
            c = np.array([(.86, .8, .68), (.72, .55, .34), (.55, .66, .66), (.78, .46, .36), (.88, .86, .8), (.6, .66, .42)][r.integers(6)])
            for x0, x1 in ((b0, b0 + (b1 - b0) * r.uniform(.12, .3)), (b1 - (b1 - b0) * r.uniform(.12, .3), b1)): self.quad(f, x0, x1, y0, y1, e - .02, 'paint', c * r.uniform(.8, 1))
            for x in (b0, split, b1 - w): self.quad(f, x, x + w, y0, y1, o, 'metal', frame_tint)
            for z in (y0, y1 - w): self.quad(f, b0, b1, z, z + w, o, 'metal', frame_tint)
            glass.quad(f, b0 + w, b1 - w, y0 + w, y1 - w, o + .02, 'glass')
        return draw

    def quad(self, f, a0, a1, z0, z1, d, mat, tint=1.0, glow=0.0):
        self.face([f(a0, d, z0), f(a1, d, z0), f(a1, d, z1), f(a0, d, z1)], mat, tint, glow)

    def prism(self, outline, z0, z1, mat, top='roof', tint=1.0, bottom=False, glow=0.0, base=None):
        pts = list(outline)
        if Polygon(pts).exterior.is_ccw is False: pts = pts[::-1]
        for i, p in enumerate(pts):
            q = pts[(i + 1) % len(pts)]
            if math.dist(p, q) < .02: continue
            self.face([(*p, z0), (*q, z0), (*q, z1), (*p, z1)], mat, tint, glow)
        if top: self.poly([(*p, z1) for p in pts], top, tint=tint)
        if bottom: self.poly([(*p, z0) for p in pts], base or mat, up=False, tint=tint)

    def tube(self, path, radius, mat, sides=6, tint=1.0, caps=True, glow=0.0):
        """Труба вздовж ламаної; `radius` — число або список за точками."""
        path = [np.array(p, float) for p in path]
        radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(path)
        rings = []; ref = None
        for i, p in enumerate(path):
            t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; t = t / np.linalg.norm(t)
            if ref is None: ref = np.array([1.0, 0, 0]) if abs(t[2]) > .7 else np.array([0, 0, 1.0])
            x = np.cross(ref, t); x = x if np.linalg.norm(x) > 1e-6 else np.cross((0, 1.0, 0), t); x /= np.linalg.norm(x); y = np.cross(t, x); ref = np.cross(t, x) if abs(t[2]) <= .7 else ref
            rings.append([p + (x * math.cos(k / sides * math.tau + .39) + y * math.sin(k / sides * math.tau + .39)) * radii[i] for k in range(sides)])
        for a, b in zip(rings, rings[1:]):
            for k in range(sides):
                j = (k + 1) % sides; self.face([a[k], a[j], b[j], b[k]], mat, tint, glow)
        if caps:
            self.face(rings[-1], mat, tint, glow); self.face(rings[0][::-1], mat, tint, glow)

    def ring(self, f, center, r0, r1, z0, z1, mat, sides=20, tint=1.0, top=None):
        c = lambda r, k, z: f(center[0] + math.cos(k / sides * math.tau) * r, center[1] + math.sin(k / sides * math.tau) * r, z)
        for k in range(sides):
            self.face([c(r1, k, z0), c(r1, k + 1, z0), c(r1, k + 1, z1), c(r1, k, z1)], mat, tint)
            if r0 > 0: self.face([c(r0, k + 1, z0), c(r0, k, z0), c(r0, k, z1), c(r0, k + 1, z1)], mat, tint)
            q = [c(r1, k, z1), c(r1, k + 1, z1), c(r0, k + 1, z1), c(r0, k, z1)] if r0 > 0 else [c(r1, k, z1), c(r1, k + 1, z1), f(*center, z1)]
            self.face(q, top or mat, tint)

    def rail(self, f, points, height, mat='metal', tint=(.5, .42, .36), step=1.9, bars=2, r=.025):
        """Перила з труб: `points` — (a, d, z) у місцевих осях."""
        for p, q in zip(points, points[1:]):
            p, q = np.array(p, float), np.array(q, float); n = max(1, round(np.linalg.norm(q - p) / step))
            for i in range(n + 1):
                s = p + (q - p) * i / n; self.tube([f(*s), f(s[0], s[1], s[2] + height)], r, mat, 4, tint, False)
            for b in range(bars):
                z = height * (1 - b / bars); self.tube([f(p[0], p[1], p[2] + z), f(q[0], q[1], q[2] + z)], r, mat, 4, tint, False)

    def rock(self, at, size, mat='stone', tint=1.0):
        """Уламок: зім'ятий брусок."""
        r = self.rng; s = np.array(size) / 2; yaw = r.uniform(0, 6.28); c, k = math.cos(yaw), math.sin(yaw)
        v = [np.array([x, y, z]) * s * r.uniform(.72, 1.12, 3) for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        tilt = r.normal(0, .16, 2)
        v = [np.array([p[0] * c - p[1] * k, p[0] * k + p[1] * c, p[2] + p[0] * tilt[0] + p[1] * tilt[1]]) + np.array(at) for p in v]
        for q in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): self.face([v[i] for i in q], mat, tint)

    def text(self, word, alphabet, f, a, d, z, height, weight, mat, tint, slant=0.0, gap=.42, thick=.25, back=None, aspect=.62, glow=0.0):
        """Літери зі штрихів: кожна — своє тіло, а не картинка."""
        for ch in word:
            if ch == ' ': a += height * .55; continue
            strokes = alphabet[ch]; w = max(x for s in strokes for x, _ in s)
            shape = unary_union([LineString([((x * aspect + y * slant) * height, y * height) for x, y in s]).buffer(weight, cap_style=2, join_style=1, resolution=2) for s in strokes])
            for g in getattr(shape, 'geoms', [shape]):
                rings = [list(g.exterior.coords)[:-1], *[list(i.coords)[:-1] for i in g.interiors]]
                for ring in rings:
                    for p, q in zip(ring, ring[1:] + ring[:1]):
                        if math.dist(p, q) < .015: continue
                        self.face([f(a + p[0], d, z + p[1]), f(a + p[0], d + thick, z + p[1]), f(a + q[0], d + thick, z + q[1]), f(a + q[0], d, z + q[1])], mat, back or tint)
                flat = [p for r in rings for p in r]
                for tri in tessellate_polygon([[(x, y, 0) for x, y in r] for r in rings]):
                    t = [flat[i] for i in tri]
                    if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]) < 0: t = t[::-1]
                    self.face([f(a + x, d, z + y) for x, y in t], mat, tint, glow)
                    self.face([f(a + x, d + thick, z + y) for x, y in t[::-1]], mat, back or tint)
            a += w * aspect * height + gap * height
        return a


def pack(faces, size, pad=1.5, limit=14.0, tall=None):
    """Місце кожної грані в карті світла: прямокутники полицями, щільність — найбільша, що влазить.
    `tall` — скільки рядків знизу зайняти, коли решту карти віддано ліпленню з власною розгорткою."""
    boxes = []
    for _, p, n, *_ in faces:
        if abs(n[2]) > .8: t = np.array([1.0, 0, 0])
        else: t = np.array([-n[1], n[0], 0]); t /= np.linalg.norm(t)
        t = t - n * (t @ n); t /= np.linalg.norm(t); b = np.cross(n, t); q = np.stack([p @ t, p @ b], 1)
        # Довгу навскісну грань вирівнюємо за першим ребром, інакше вона з'їсть пів карти.
        e = q[1] - q[0]; e = e / (np.linalg.norm(e) + 1e-9); q = np.stack([q @ e, q @ np.array([-e[1], e[0]])], 1); q -= q.min(0)
        boxes.append((q, *q.max(0)))

    def place(density):
        dims = [(max(1.0, w * density) + 2 * pad, max(1.0, h * density) + 2 * pad) for _, w, h in boxes]
        dims = [(w, h, False) if w >= h else (h, w, True) for w, h in dims]
        spot = [None] * len(boxes); x = y = shelf = 0.0
        for i in sorted(range(len(boxes)), key=lambda k: (-dims[k][1], -dims[k][0])):
            w, h, _ = dims[i]
            if w > size: return None
            if x + w > size: x, y, shelf = 0.0, y + shelf, 0.0
            if y + h > (tall or size): return None
            spot[i] = (x, y); x += w; shelf = max(shelf, h)
        return spot, dims

    lo, hi = .2, limit
    for _ in range(18):
        mid = (lo + hi) / 2
        if place(mid): lo = mid
        else: hi = mid
    spot, dims = place(lo); out = []
    for (q, w, h), (x, y), (_, _, flip) in zip(boxes, spot, dims):
        sx = max(1.0, w * lo) / max(w, 1e-6); sy = max(1.0, h * lo) / max(h, 1e-6); r = q * np.array([sx, sy]) + pad
        if flip: r = np.stack([r[:, 1], w * sx + 2 * pad - r[:, 0]], 1)
        out.append((r + np.array([x, y])) / size)
    return out, lo


_ = lambda *p: list(p)
ITALIC = {
    'э': [_((0, .78), (0, 1), (1, 1), (1, 0), (0, 0), (0, .22)), _((.35, .5), (1, .5))],
    'н': [_((0, 0), (0, 1)), _((1, 0), (1, 1)), _((0, .5), (1, .5))],
    'е': [_((1, .22), (1, 0), (0, 0), (0, 1), (1, 1), (1, .5), (0, .5))],
    'р': [_((0, -.22), (0, 1), (1, 1), (1, .32), (0, .32))],
    'г': [_((0, .76), (0, 1), (1, 1), (1, .56), (0, .44), (0, 0), (1, 0), (1, .24))],
    'т': [_((0, 0), (0, 1), (1.7, 1), (1.7, 0)), _((.85, 0), (.85, 1))],
    'и': [_((0, 1), (0, 0), (1, 0), (1, 1))],
    'к': [_((0, 0), (0, 1.32)), _((0, .5), (.4, .5), (1, 1)), _((.4, .5), (1, 0))],
}
BLOCK = {
    'Д': [_((0, -.16), (0, 0), (1, 0), (1, -.16)), _((.15, 0), (.32, 1), (.82, 1), (.82, 0))],
    'В': [_((0, 0), (0, 1), (.7, 1), (.7, .54), (0, .54)), _((.6, .54), (.82, .42), (.82, 0), (0, 0))],
    'О': [_((0, 0), (0, 1), (.85, 1), (.85, 0), (-.05, 0))], 'Р': [_((0, 0), (0, 1), (.8, 1), (.8, .45), (0, .45))],
    'Е': [_((.75, 1), (0, 1), (0, 0), (.75, 0)), _((0, .52), (.62, .52))], 'Ц': [_((0, 1), (0, 0), (.95, 0), (.95, -.2)), _((.75, 0), (.75, 1))],
    'К': [_((0, 0), (0, 1)), _((.8, 1), (.05, .5), (.8, 0))], 'У': [_((0, 1), (.42, .4)), _((.85, 1), (.36, 0), (.08, 0))],
    'Л': [_((0, 0), (.14, .08), (.3, 1), (.85, 1), (.85, 0))], 'Ь': [_((0, 1), (0, 0), (.75, 0), (.75, .52), (0, .52))],
    'Т': [_((0, 1), (.95, 1)), _((.47, 1), (.47, 0))], 'Ы': [_((0, 1), (0, 0), (.65, 0), (.65, .52), (0, .52)), _((1, 0), (1, 1))],
    'Г': [_((0, 0), (0, 1), (.72, 1))], 'П': [_((0, 0), (0, 1), (.82, 1), (.82, 0))], 'І': [_((0, 0), (0, 1))],
    'С': [_((.8, .78), (.8, 1), (0, 1), (0, 0), (.8, 0), (.8, .22))], 'Я': [_((.8, 0), (.8, 1), (0, 1), (0, .45), (.8, .45)), _((.42, .45), (0, 0))],
}
