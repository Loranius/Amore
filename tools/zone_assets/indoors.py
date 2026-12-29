"""Приміщення: кімнати з прорізами, речі, що лежать криво, і карта світла, у яку
сонце заходить крізь справжні вікна.

Надворі світло живе у вершинах (`outdoors.py`), а в кімнаті цього замало: пляма
сонця на підлозі має край. Тож кожна грань дістає місце в карті світла, а небо
й відбите світло, які Cycles рахує з шумом, згладжуються за місцем у кімнаті,
а не за сусідством у карті, — інакше на стиках граней було б видно шви.
"""
import math

import bpy
import numpy as np
from mathutils import Euler, Vector
from scipy.spatial import cKDTree

from kit import Frame
from light import begin, mesh, sheet, shine

# Звідки й куди йде рамка стіни, щоб лице дивилось у кімнату: індекси меж (x, y).
SIDES = dict(south=((1, 0), (0, 0)), north=((0, 1), (1, 1)), west=((0, 0), (0, 1)), east=((1, 1), (1, 0)))


class Loose:
    """Місцеві осі речі, яку перекинули чи розвернули: ті самі a, d, z."""

    def __init__(self, at, yaw=0.0, pitch=0.0, roll=0.0): self.o, self.m = np.array(at, float), np.array(Euler((pitch, roll, yaw), 'XYZ').to_matrix())

    def __call__(self, a, d, z): return self.o + self.m @ np.array([a, d, z], float)


class Room:
    """Прямокутна кімната. `side(name)` — рамка стіни зсередини: d — у стіну, тож меблі стоять на від'ємних d."""

    def __init__(self, bounds, height): self.x0, self.y0, self.x1, self.y1 = bounds; self.h = height

    def side(self, name):
        (i, j), (k, l) = SIDES[name]; p, q = ((self.x0, self.x1)[i], (self.y0, self.y1)[j]), ((self.x0, self.x1)[k], (self.y0, self.y1)[l])
        return Frame(p, (q[0] - p[0], q[1] - p[1])), math.dist(p, q)

    def along(self, name, *values):
        """Координати плану (x для південної й північної стіни, y для бічних) — у відстані вздовж рамки."""
        f, _ = self.side(name); axis = 0 if name in ('south', 'north') else 1
        return sorted((v - f.o[axis]) * f.a[axis] for v in values)

    def build(self, k, wall, floor, ceiling, holes=None, wall_tint=1.0, floor_tint=1.0, ceiling_tint=1.0, floor_uv=None, skip=()):
        """`holes[стіна]` — (від, до, низ, верх, глибина укосу) у координатах плану."""
        for name in SIDES:
            if name in skip: continue
            f, w = self.side(name); cut = [(*self.along(name, *h[:2]), *h[2:4]) for h in (holes or {}).get(name, ())]; deep = max([h[4] for h in (holes or {}).get(name, ())] + [0])
            k.wall(f, 0, w, 0, self.h, wall, cut, depth=deep, tint=wall_tint, reveal='reveal')
        x0, y0, x1, y1 = self.x0, self.y0, self.x1, self.y1
        k.face([(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], floor, floor_tint, uv=floor_uv); k.face([(x0, y1, self.h), (x1, y1, self.h), (x1, y0, self.h), (x0, y0, self.h)], ceiling, ceiling_tint)


def bar(k, f, profile, a0, a1, mat, tint=1.0, caps=True):
    """Тіло з поперечним перерізом (d, z), витягнуте вздовж a: подушка, поручень. Обхід перерізу — спереду вгору й назад."""
    n = len(profile)
    for i in range(n): (d, z), (e, w) = profile[i], profile[(i + 1) % n]; k.face([f(a0, d, z), f(a1, d, z), f(a1, e, w), f(a0, e, w)], mat, tint)
    if caps: k.face([f(a0, d, z) for d, z in profile], mat, tint); k.face([f(a1, d, z) for d, z in profile[::-1]], mat, tint)


def pillow(d0, d1, z0, z1, r=.05, n=3):
    """Переріз із заокругленими кутами для `bar`."""
    out = []
    for cd, cz, t0 in ((d1 - r, z0 + r, -math.pi / 2), (d1 - r, z1 - r, 0), (d0 + r, z1 - r, math.pi / 2), (d0 + r, z0 + r, math.pi)): out += [(cd + math.cos(t0 + i / n * math.pi / 2) * r, cz + math.sin(t0 + i / n * math.pi / 2) * r) for i in range(n + 1)]
    return out[::-1]


def lathe(k, f, a, d, z, profile, mat, tint=1.0, sides=16, glow=0.0):
    """Точене тіло: `profile` — (радіус, висота) знизу вгору. Чашка, ваза, плафон, флакон."""
    P = lambda r, i, h: f(a + math.cos(i / sides * math.tau) * r, d + math.sin(i / sides * math.tau) * r, z + h)
    for (r0, h0), (r1, h1) in zip(profile, profile[1:]):
        for i in range(sides):
            q = [P(r0, i, h0), P(r0, i + 1, h0), P(r1, i + 1, h1), P(r1, i, h1)]
            if r0 < 1e-4: q = q[1:]
            elif r1 < 1e-4: q = q[:3]
            k.face(q, mat, tint, glow)


# ── Карта світла ──────────────────────────────────────────
def arrays(faces, charts=None):
    """Грані за матеріалами — масивами; `charts` — місце кожної в карті світла."""
    groups = {}
    for i, (mat, p, n, uv, c, glow) in enumerate(faces): groups.setdefault(mat, []).append((p, n, uv, (*c, glow), charts[i] if charts else np.zeros((len(p), 2))))
    out = {}
    for mat, group in groups.items():
        P, N, U, T, L, I = [], [], [], [], [], []
        for p, n, uv, c, lm in group: b = len(P); P += list(p); N += [n] * len(p); U += list(uv); T += [c] * len(p); L += list(lm); I += [(b, b + j, b + j + 1) for j in range(1, len(p) - 1)]
        out[mat] = dict(pos=np.array(P), nor=np.array(N, float), uv=np.array(U), tint=np.array(T), lm=np.array(L), idx=np.array(I))
    return out


def texels(P, N, L, I, size):
    """Де в кімнаті лежить кожен тексель: місце, нормаль і чи є він узагалі. Рядки — згори, як у картинці."""
    at, nor, has = np.zeros((size, size, 3), 'f'), np.zeros((size, size, 3), 'f'), np.zeros((size, size), bool); q = np.stack([L[:, 0], 1 - L[:, 1]], 1)[I] * size
    for t, (a, b, c) in enumerate(q):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 1).astype(int).clip(0, size - 1); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 1).astype(int).clip(0, size - 1); den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1]; X, Y = xx + .5, yy + .5; u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; w = 1 - u - v; tol = 1.2 / max(1.0, math.sqrt(abs(den))); ok = (u > -tol) & (v > -tol) & (w > -tol) & ~has[y0:y1 + 1, x0:x1 + 1]
        if not ok.any(): continue
        A, B, C = P[I[t]]; p = u[..., None] * A + v[..., None] * B + w[..., None] * C; at[y0:y1 + 1, x0:x1 + 1][ok] = p[ok]; nor[y0:y1 + 1, x0:x1 + 1][ok] = N[I[t][0]]; has[y0:y1 + 1, x0:x1 + 1][ok] = True
    return at, nor, has


def calm(light, at, nor, has, reach=.05, near=20):
    """Згладжує шум за місцем і нормаллю: сусідня кімната за стіною не домішується."""
    out = light.copy(); key = np.concatenate([at[has], nor[has] * .35], 1); val = light[has]; pick = np.random.default_rng(1).random(len(val)) < min(1, 9e5 / len(val)); tree = cKDTree(key[pick]); src = val[pick]
    d, i = tree.query(key, k=near, distance_upper_bound=reach * 3, workers=-1); ok = np.isfinite(d); w = np.where(ok, np.exp(-(np.where(ok, d, 0) / reach) ** 2), 0); s = w.sum(1); out[has] = np.where(s > 0, (src[np.where(ok, i, 0)] * w).sum(1) / np.maximum(s, 1e-9), val); return out


def shone(parts, blockers, windows, sun, still, samples, size, fills=(), bounces=6, reach=.05, more=None, apart=False):
    """Небо, сонце й відбите — окремими картами. `fills` — (x, y, z, ват): лампи; у тиші — слабке світло, без якого передпокій
    лишився б чорним, у цілому часі — справжні плафони (тепле, тож іде до відбитого). `windows` — (рамка, a0, a1, z0, z1): крізь них Cycles шукає небо. `reach` — на скільки метрів
    згладжується шум: для зали, де тексель більший, і радіус більший. `more` — докласти в сцену своє: крони дерев.
    `apart` — ніч: лампи лягають у третю карту самі, без відбитого сонця, бо воно тут місяць і тепла не дає."""
    s = begin(samples); s.cycles.max_bounces = bounces; s.cycles.diffuse_bounces = bounces; s.render.threads = 2
    P, N, L, I, C, b = [], [], [], [], [], 0
    for d in parts: P.append(d['pos']); N.append(d['nor']); L.append(d['lm']); I.append(d['idx'] + b); C.append(d['albedo']); b += len(d['pos'])
    P, N, L, I, C = (np.concatenate(v) for v in (P, N, L, I, C)); img, read = sheet(size); o = mesh('room', P, I, L)
    tone = o.data.color_attributes.new('albedo', 'FLOAT_COLOR', 'POINT'); tone.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype('f').ravel())
    m = bpy.data.materials.new('room'); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); dif, end, col, tex = (n.nodes.new(q) for q in ('ShaderNodeBsdfDiffuse', 'ShaderNodeOutputMaterial', 'ShaderNodeVertexColor', 'ShaderNodeTexImage')); col.layer_name = 'albedo'; n.links.new(col.outputs[0], dif.inputs[0]); n.links.new(dif.outputs[0], end.inputs[0]); tex.image = img; n.nodes.active = tex; tex.select = True; o.data.materials.append(m)
    for name, (bp, bi, tint) in blockers.items():
        q = mesh(name, bp, bi); m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*tint, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; q.data.materials.append(m)
    for f, a0, a1, z0, z1 in windows:
        lamp = bpy.data.lights.new('portal', 'AREA'); lamp.shape = 'RECTANGLE'; lamp.size, lamp.size_y = a1 - a0, z1 - z0; lamp.cycles.is_portal = True; q = bpy.data.objects.new('portal', lamp); q.location = Vector(f((a0 + a1) / 2, .31, (z0 + z1) / 2)); q.rotation_euler = Vector(f.d).to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(q)
    if more: more()
    options = dict(margin=2, margin_type='EXTEND', use_clear=True); res = shine(o, sun, still, read, **options)
    if fills:
        s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; bpy.data.lights['sun'].energy = 0
        for x, y, z, watts in fills: lamp = bpy.data.lights.new('fill', 'POINT'); lamp.energy = watts; lamp.shadow_soft_size = .25; q = bpy.data.objects.new('fill', lamp); q.location = (x, y, z); s.collection.objects.link(q)
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, **options); i = 0 if still else 2; res[i] = read() + (0 if apart else res[i])
    at, nor, has = texels(P, N, L, I, size); print('@@ карта', size, 'зайнято', round(float(has.mean()), 2))
    return [calm(r, at, nor, has, reach) if i != 1 and r.any() else r for i, r in enumerate(res)]
