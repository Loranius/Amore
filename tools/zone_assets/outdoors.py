"""Просто неба: спільне для локацій без міських кварталів — рослини на місцях,
речі з коренем, стовбури, опори, світло у вершинах і пакунок.

Локація (`lis.py`, `dytiatky.py`) сама знає, що де стоїть, а сюди приходить з
іменем, сонцем, квадратом землі й атласом рослин (`Place`).
"""
import math
from contextlib import contextmanager
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

from kit import Frame, Kit
from light import begin, cards, foliage, grey, mesh, sheet, shine
from packing import Packer


# ── Рослини ───────────────────────────────────────────────
class Bed:
    """Хто де росте; дерева тримають відстань одне від одного."""

    def __init__(self, kinds, rng): self.kinds, self.r = kinds, rng; self.out, self.spots, self.n = [], np.zeros((9000, 3)), 0

    def put(self, kind, x, y, h, z=0.0, tint=(1, 1, 1), yaw=None):
        R = self.r; self.out.append((self.kinds.index(kind), x, y, z, h, R.uniform(0, math.pi) if yaw is None else yaw, *(np.array(tint) * R.uniform(.9, 1.08, 3) * R.uniform(.84, 1.1))))

    def free(self, x, y, gap):
        q = self.spots[:self.n]; ok = bool(np.all((q[:, 0] - x) ** 2 + (q[:, 1] - y) ** 2 > (q[:, 2] + gap) ** 2))
        if ok: self.spots[self.n] = x, y, gap; self.n += 1
        return ok


def scatter(rng, count, bounds, test):
    """Точки навмання в прямокутнику, які пройшли перевірку."""
    x0, y0, x1, y1 = bounds; found = 0
    for _ in range(count * 30):
        if found >= count: return
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if test(x, y): found += 1; yield x, y


# ── Предмети ──────────────────────────────────────────────
class Things(Kit):
    """Kit, який пам'ятає, чому належить грань. Річ із коренем межа двох часів не ріже: вона з'являється цілою.
    `cell` ділить великі чотирикутники на клітинки не більші за стільки метрів: світло живе у вершинах,
    і стіну без них видно такою темною, як її кути."""

    def __init__(self, seed, cell=None): super().__init__(seed); self.stands, self.root, self.cell = [], None, cell

    def face(self, pts, *a, **kw):
        if self.cell and len(pts) == 4 and not kw.get('uv'):
            q = np.array(pts, float); n, m = (max(1, math.ceil(max(math.dist(q[i], q[j]), math.dist(q[k], q[l])) / self.cell)) for i, j, k, l in ((0, 1, 3, 2), (1, 2, 0, 3)))
            if n * m > 1:
                at = lambda u, v: (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[3] * (1 - u) + q[2] * u) * v
                for i in range(n):
                    for j in range(m): self.put([at(i / n, j / m), at((i + 1) / n, j / m), at((i + 1) / n, (j + 1) / m), at(i / n, (j + 1) / m)], *a, **kw)
                return
        self.put(pts, *a, **kw)

    def put(self, *a, **kw):
        n = len(self.faces); super().face(*a, **kw)
        if len(self.faces) > n: self.stands.append((*self.root, 1) if self.root is not None else (0, 0, 0))

    @contextmanager
    def thing(self, x, y): self.root = (x, y); yield; self.root = None


class Trunks:
    """Стовбури гладкі: спільні вершини, нормалі назовні, кора обгортає коло ціле число разів."""

    def __init__(self, rng): self.r = rng; self.pos, self.nor, self.uv, self.idx, self.tint, self.stand = [], [], [], [], [], []

    def add(self, x, y, height, radius, lean=0.0, sides=9, step=1.1, wrap=1, tall=1.2, root=1.5, tint=1.0, top=.62, stands=True):
        n = max(3, int(height / step)); b = len(self.pos); a = self.r.uniform(0, 6.28); u0 = self.r.random()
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


def rebar(k, a, b, tint, r=.013): k.tube([a, b], r, 'metal', 5, tint)


def trefoil(k, at, right, up, size, color):
    """Трилисник: коло й три пелюстки на площині таблички."""
    at, right, up = (np.array(v, float) for v in (at, right, up)); n = np.cross(right, up); P = lambda r, a: at + (right * math.cos(a) + up * math.sin(a)) * r * size
    k.face([P(.17, i / 10 * math.tau) for i in range(10)], 'paint', color, normal=n)
    for c in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        a = np.linspace(c + math.pi / 3 - .52, c + math.pi / 3 + .52, 7)
        for u, v in zip(a, a[1:]): k.face([P(.27, u), P(1, u), P(1, v), P(.27, v)], 'paint', color, normal=n)


def triangle(k, foot, toward, height, size, tilt, paint, mark, rim):
    """Трикутна табличка на пруті; `tilt` — наскільки її за ці роки повело."""
    k.root = tuple(foot[:2]); n = np.array([*toward, 0.0]); n /= np.linalg.norm(n); right = np.cross([0, 0, 1.0], n); up = np.array([0, 0, 1.0]) * math.cos(tilt) + right * math.sin(tilt); right = np.cross(up, n); foot = np.array([*foot, 0.0]); top = foot + up * height
    rebar(k, foot, top + up * .05, paint, .014); low = top - up * size * .92
    corner = lambda s, d: [low - right * size * .54 * s + up * size * (.03 + .46 * (1 - s)) + n * d, low + right * size * .54 * s + up * size * (.03 + .46 * (1 - s)) + n * d, low + up * size * (.96 - .42 * (1 - s)) + n * d]
    k.face(corner(1, .02), 'metal', rim); k.face(corner(1, .012)[::-1], 'metal', np.array(paint) * .6); k.face(corner(.84, .024), 'metal', paint)
    trefoil(k, low + up * size * .36 + n * .028, right, up, size * .215, mark); k.root = None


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


def gather(k):
    """Грані за матеріалами — масивами, як їх чекають світло й пакунок."""
    groups = {}
    for (mat, p, n, uv, c, glow), at in zip(k.faces, k.stands): groups.setdefault(mat, []).append((p, n, uv, (*c, glow), at))
    out = {}
    for mat, faces in groups.items():
        P, N, U, T, I, A = [], [], [], [], [], []
        for p, n, uv, c, at in faces: A += [at] * len(p); b = len(P); P += list(p); N += [n] * len(p); U += list(uv); T += [c] * len(p); I += [(b, b + j, b + j + 1) for j in range(1, len(p) - 1)]
        out[mat] = dict(pos=np.array(P), nor=np.array(N), uv=np.array(U), tint=np.array(T), idx=np.array(I), stand=np.array(A, float))
    return out


# ── Світло й пакунок ──────────────────────────────────────
class Place:
    """Ім'я локації, сонце, квадрат землі й атлас — усе, від чого залежать світло й пакунок."""

    def __init__(self, name, out, places, cells, atlas, low, borrowed=False, inset=False):
        self.borrowed = borrowed  # атлас рослин — сусідньої локації: свою копію не кладемо
        self.inset = inset  # світло міряємо трохи осторонь кута: у самому куті його заступає сусідня грань
        self.name, self.out, self.cells, self.kinds, self.atlas, self.low = name, Path(out), cells, list(cells), Path(atlas), low
        self.sun = np.array(places['sun'], float); self.sun /= np.linalg.norm(self.sun); self.gx, self.gy, self.gs = (places['ground'][k] for k in ('x', 'y', 'size'))

    def raster(self, shape, n=1024):
        im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
        for g in getattr(shape, 'geoms', [shape]): d.polygon([((x - self.gx + self.gs / 2) / self.gs * n, (self.gy + self.gs / 2 - y) / self.gs * n) for x, y in g.exterior.coords], fill=255)
        return np.asarray(im, float) / 255

    def merged(self, epoch):
        d = np.load(self.out / f'{self.name}-{epoch}.npz'); mats = [k[:-4] for k in d.files if k.endswith('/pos')]; P, I, b = [], [], 0
        for m in mats: P.append(d[m + '/pos']); I.append(d[m + '/idx'] + b); b += len(P[-1])
        return np.concatenate(P), np.concatenate(I)

    def probe(self, epoch):
        """Ті самі грані, ледь стягнуті до своєї середини й підняті над поверхнею: там і міряємо світло."""
        d = np.load(self.out / f'{self.name}-{epoch}.npz'); out = []
        for m in [k[:-4] for k in d.files if k.endswith('/pos')]:
            P, N, I = d[m + '/pos'], d[m + '/nor'], d[m + '/idx']; P = P + N * .012
            if m != 'bark':  # стовбури мають спільні вершини, кутів у них нема
                g = np.zeros(len(P), int); g[I] = I[:, :1]; n = np.maximum(np.bincount(g, minlength=len(P)), 1); C = np.stack([np.bincount(g, P[:, i], len(P)) / n for i in range(3)], 1)[g]; v = C - P; L = np.linalg.norm(v, axis=1, keepdims=True); P = P + v / np.maximum(L, 1e-6) * np.minimum(L * .35, .08)
            out.append(P)
        return np.concatenate(out)

    def bake(self, target, samples, epoch):
        begin(samples); P, I = self.merged(epoch); near = mesh('near', P, I); grey(near, (.4, .36, .3)); size = 2048 if epoch == 'then' and samples > 7 else 1024; img, read = sheet(size)
        n = 60; g = np.linspace(-.5, .5, n + 1); xx, yy = np.meshgrid(g, g); gp = np.stack([self.gx + xx.ravel() * self.gs, self.gy + yy.ravel() * self.gs, np.zeros(xx.size)], 1); gi = np.array([t for r in range(n) for c in range(n) for t in ((r * (n + 1) + c, r * (n + 1) + c + 1, (r + 1) * (n + 1) + c + 1), (r * (n + 1) + c, (r + 1) * (n + 1) + c + 1, (r + 1) * (n + 1) + c))])
        ground = mesh('ground', gp, gi, np.stack([xx.ravel() + .5, yy.ravel() + .5], 1)); grey(ground, (.36, .3, .2) if epoch == 'now' else (.2, .2, .1), img if target == 'ground' else None); foliage(np.load(self.out / f'{self.name}-plants-{epoch}.npy'), self.kinds, self.cells, self.low, self.atlas)
        if target == 'ground': res = shine(ground, self.sun, epoch == 'now', read, margin=2, margin_type='EXTEND', use_clear=True); np.save(self.out / f'{self.name}-light-ground-{epoch}.npy', np.stack(res, 2).astype('f4'))
        else:
            if self.inset: near = mesh('probe', self.probe(epoch), I); grey(near, (.4, .36, .3))
            tone = near.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); near.data.color_attributes.active_color = tone
            def read(): a = np.empty(len(P) * 4, 'f'); tone.data.foreach_get('color', a); return a.reshape(-1, 4)[:, :3].mean(1)
            res = shine(near, self.sun, epoch == 'now', read, target='VERTEX_COLORS'); np.save(self.out / f'{self.name}-light-near-{epoch}.npy', np.stack(res, 1))
        print('@@', target, epoch, [tuple(np.round((float(q.min()), float(q.mean()), float(q.max())), 2)) for q in res])

    def mend(self, epoch):
        """Прути тонші за чотири сантиметри запікання лишає чорними: промінь одразу влучає в них самих.
        Світло їм дають найближчі освітлені вершини."""
        path = self.out / f'{self.name}-light-near-{epoch}.npy'; l = np.load(path); P, I = self.merged(epoch); I = np.asarray(I); P = np.asarray(P); T = P[I]; edge = np.min([np.linalg.norm(T[:, a] - T[:, (a + 1) % 3], axis=1) for a in range(3)], axis=0)
        thin = np.zeros(len(P), bool); thin[I[edge < .045].ravel()] = True; dark = thin & (l.sum(1) < .06); lit = l.sum(1) >= .06; far, near = cKDTree(P[lit]).query(P[dark], k=10, distance_upper_bound=4); ok = np.isfinite(far); near = np.where(ok, near, 0); w = ok / np.maximum(far, .05)
        l[dark] = (l[lit][near] * w[..., None]).sum(1) / np.maximum(w.sum(1), 1e-6)[:, None]; np.save(path, l); print('@@ підсвітлено прутів', epoch, int(dark.sum()))

    def lighten(self, plants, epoch):
        """Небо й сонце для рослин: трава бере його з карти землі, дерева — променями крізь чужі крони."""
        ground = np.load(self.out / f'{self.name}-light-ground-{epoch}.npy'); n = len(ground); soft = np.stack([nd.uniform_filter(ground[..., i], max(1, n // 512)) for i in range(2)], 2); alpha = np.asarray(Image.open(self.atlas).convert('RGBA'))[..., 3]; size = len(alpha)
        P, I, T = cards(plants, self.kinds, self.cells, self.low); tree = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(int(j) for j in t) for t in I]); out = []
        def open_(o, d, reach=60):
            o = Vector(o); d = Vector(d)
            for _ in range(14):
                hit, _, i, dist = tree.ray_cast(o, d, reach)
                if hit is None: return 1.0
                q = I[i]; A, B, C = P[q]; v0, v1, v2 = B - A, C - A, np.array(hit) - A; a, b, c, e, g = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; k = a * c - b * b; v = (c * e - b * g) / k; w = (a * g - b * e) / k; uv = T[q[0]] * (1 - v - w) + T[q[1]] * v + T[q[2]] * w
                if alpha[min(size - 1, int((1 - uv[1]) * size)), min(size - 1, int(uv[0] * size))] > 110: return 0.0
                o = hit + d * .02; reach -= dist
            return 0.0
        s = self.sun / np.linalg.norm(self.sun)
        for q in plants:
            x, y, z, h = q[1:5]; i, j = int(np.clip((self.gy + self.gs / 2 - y) / self.gs * n, 0, n - 1)), int(np.clip((x - self.gx + self.gs / 2) / self.gs * n, 0, n - 1)); inside = max(abs(x - self.gx), abs(y - self.gy)) < self.gs * .47
            if self.kinds[int(q[0])] in self.low: out.append((min(1, soft[i, j, 0] * 1.25), min(1, soft[i, j, 1] / s[2])) if inside else (.8, .5)); continue
            up = .55 + .45 * min(1, soft[i, j, 0] * 1.2) if inside else .9; sun = 1.0 if epoch == 'now' else np.mean([open_((x, y, z + h * k), s) for k in (.35, .6, .85)]) * .8 + .12; out.append((up, sun))
        return np.array(out)

    def finish(self, epoch):
        a = np.load(self.out / f'{self.name}-light-ground-{epoch}.npy'); soft = nd.median_filter(a[..., 2], 3); a = np.stack([nd.median_filter(a[..., 0], 3), a[..., 1], nd.gaussian_filter(soft, .8) * 2], 2); im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8')); im.save(self.out / f'{self.name}-light-{epoch}.webp', quality=80, method=6)

    def pack(self, game, extra, meta):
        game = Path(game); pk = Packer(); turn = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
        for epoch in ('now', 'then'):
            d = np.load(self.out / f'{self.name}-{epoch}.npz'); light = np.load(self.out / f'{self.name}-light-near-{epoch}.npy'); b = 0
            for m in [k[:-4] for k in d.files if k.endswith('/pos')]:
                n = len(d[m + '/pos']); l = light[b:b + n]; b += n; uv = d[m + '/uv']; pk.mesh(f'{epoch}/{m}', turn(d[m + '/pos']), turn(d[m + '/nor']), uv - np.floor(uv.min(0)), np.stack([np.clip(l[:, 0] + (l[:, 2] * .5 if epoch == 'then' else 0), 0, 1), np.clip(l[:, 1], 0, 1)], 1), d[m + '/tint'], d[m + '/idx'], d[m + '/stand'] * [1, -1, 1])
        for m in [k[:-4] for k in extra if k.endswith('/pos')]:
            d = {q: extra[f'{m}/{q}'] for q in ('pos', 'nor', 'uv', 'tint')}; n = len(d['pos']); uv = d['uv']; pk.mesh(m, turn(d['pos']), turn(d['nor']), uv - np.floor(uv.min(0)), np.zeros((n, 2)), d['tint'], extra.get(f'{m}/idx', np.arange(n)))
        plants = {}
        for e in ('now', 'then'): a = np.load(self.out / f'{self.name}-plants-{e}.npy'); plants[e] = [[int(q[0]), *(round(float(v), 2) for v in (q[1], q[3], -q[2], *q[4:]))] for q in np.c_[a, self.lighten(a, e)]]; self.finish(e); (game / f'light-{e}.webp').write_bytes((self.out / f'{self.name}-light-{e}.webp').read_bytes()); (game / f'mask-{e}.webp').write_bytes((self.out / f'{self.name}-mask-{e}.webp').read_bytes())
        if not self.borrowed: (game / 'leaves.webp').write_bytes((self.atlas).read_bytes())
        size = pk.write(game / f'{self.name}.bin', dict(plants=plants, kinds=self.cells, **meta)); print(f'{self.name}.bin', size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')
