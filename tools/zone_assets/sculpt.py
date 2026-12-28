"""Ліплення звірів: м'яко злиті об'єми, поверхня поля й пасма шерсті зверху.
Спільне для провідниці (`dog.py`) і кота на підвіконні (`cat.py`)."""
import bpy
import numpy as np
from skimage.measure import marching_cubes

r = np.random.default_rng(26)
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
        p, n, t = skin(field, low, high, triangles); self.add(p, n, paint(p) * .82, t, .45); self.fur(p, n, t, paint, strands, length, flow, **k); return p, n, t

    def solid(self, field, low, high, triangles, color, gloss): p, n, t = skin(field, low, high, triangles, .0016); self.add(p, n, color, t, None, gloss)

    def slab(self, center, half, color, turn=np.eye(3), gloss=.15):
        """Брусок — для бейджа."""
        for ax in range(3):
            for s in (-1, 1):
                e = np.zeros(3); e[ax] = s; u = np.zeros(3); u[(ax + 1) % 3] = 1; v = np.cross(e, u); h = V(*half); q = np.array([e * h + u * h * a + v * h * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                self.add(V(*center) + q @ turn.T, np.tile(turn @ e, (4, 1)), V(*color), [(0, 1, 2), (0, 2, 3)], None, gloss)

    def done(self): return tuple(np.concatenate(x) for x in (self.p, self.n, self.c, self.u, self.t))
