"""Колесо огляду: модель «Pripyat ferris wheel» автора Ya (Yarik16), CC BY 4.0
(Sketchfab 8e2be4f8…). Лишаємо форму, спрощуємо, колір переносимо у вершини, а
двадцять однакових кабін зводимо до однієї — гра розставляє їх сама.

    python tools/zone_assets/wheel.py <модель.glb> <робоча тека>   →  wheel.npz
"""
import math
import sys

import bpy
import numpy as np

SRC, OUT = sys.argv[1:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
bpy.context.view_layer.update()
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
box = lambda o: np.array([o.matrix_world @ v.co for v in o.data.vertices])
low = min(box(o)[:, 2].min() for o in meshes); high = max(box(o)[:, 2].max() for o in meshes); K = 26 / (high - low)
rim = next(o for o in meshes if o.data.materials[0].name == 'material_14'); hub = (box(rim).max(0) + box(rim).min(0)) / 2
images = {}
def sample(mat, uv):
    img = next((n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    if img is None: return np.full((len(uv), 3), .6)
    if img.name not in images: a = np.array(img.pixels[:], np.float32).reshape(img.size[1], img.size[0], -1); images[img.name] = a[..., :3]
    a = images[img.name]; h, w = a.shape[:2]; s = 24
    out = np.zeros((len(uv), 3))
    for dx in (-s, 0, s):
        for dy in (-s, 0, s): out += a[((uv[:, 1] * h).astype(int) + dy) % h, ((uv[:, 0] * w).astype(int) + dx) % w]
    return out / 9
def take(o, ratio):
    bpy.context.view_layer.objects.active = o
    for q in bpy.context.scene.objects: q.select_set(q is o)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-4); bpy.ops.object.mode_set(mode='OBJECT')
    if ratio < 1: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles(); M = o.matrix_world; uvl = me.uv_layers.active.data
    p, uv = [], []
    for t in me.loop_triangles:
        q = np.array([M @ me.vertices[i].co for i in t.vertices]); n = np.cross(q[1] - q[0], q[2] - q[0])
        if np.linalg.norm(n) < 1e-10: continue
        p.append(q); uv.append([uvl[l].uv[:] for l in t.loops])
    p, uv = np.array(p), np.array(uv); c = sample(me.materials[0], uv.mean(1))
    return p, np.repeat(c[:, None], 3, 1)
parts = dict(frame=[], rotor=[], cabin=[]); small = []; mid = lambda o: (box(o).max(0) + box(o).min(0)) / 2
for o in meshes:
    b = box(o); c = (b.max(0) + b.min(0)) / 2; r = math.hypot(c[0] - hub[0], c[2] - hub[2]); name = o.data.materials[0].name; ext = b.max(0) - b.min(0)
    if r > 1.05 and max(ext) < .5: small.append(o)
    else: parts['rotor' if (max(ext) > 2 and name.startswith('material_1') or name in ('material_14', 'material_15', 'bolts1')) else 'frame'].append(o)
# Дно й сидіння лежать нижче за корпус: за кутом від осі вони дістались би сусідній кабіні, тож шукаємо найближчий корпус.
bodies = sorted((o for o in small if o.data.materials[0].name == 'material'), key=lambda o: abs(mid(o)[2] - hub[2]) + (mid(o)[0] < hub[0]) * 9); per = {i: [] for i in range(len(bodies))}
for o in small: per[min(per, key=lambda i: np.linalg.norm(mid(bodies[i]) - mid(o)))].append(o)
print('@@', {k: [(o.data.materials[0].name, len(o.data.polygons)) for o in v] for k, v in parts.items()}); print('@@ кабіна', [(o.data.materials[0].name, len(o.data.polygons)) for o in per[0]], sorted((k, len(v)) for k, v in per.items()))
data = {}
def put(name, pieces, origin):
    p = np.concatenate([a for a, _ in pieces]).reshape(-1, 3); c = np.concatenate([b for _, b in pieces]).reshape(-1, 3)
    data[name + '/pos'] = (p - origin) * K; data[name + '/tint'] = c; print('@@', name, len(p) // 3, 'трикутників', np.round(((p - origin) * K).min(0), 2), np.round(((p - origin) * K).max(0), 2))
want = dict(frame=9000, rotor=9000)
for name in want:
    total = sum(len(o.data.polygons) for o in parts[name]); put(name, [take(o, min(1, want[name] / total * (1 if len(o.data.polygons) > 500 else 2))) for o in parts[name]], np.array([hub[0], hub[1], hub[2]]))
cab = per[0]; assert len(per) == 20 and sorted(o.data.materials[0].name for o in cab) == ['material', 'metal-construction', 'metal_construction1', 'metal_floor', 'seats'], per
# Кабіни висять на колі, та центр його вище за центри корпусів: рівно на стільки корпус нижче за підвіс.
hang = hub[2] - np.mean([mid(o)[2] for o in bodies]); body = mid(bodies[0]); top = np.array([body[0], hub[1], body[2] + hang]); arm = top - hub
n = sum(len(o.data.polygons) for o in cab); put('cabin', [take(o, 1100 / n) for o in cab], top)
data['radius'] = np.array(math.hypot(arm[0], arm[2]) * K); data['phase'] = np.array(math.atan2(arm[2], arm[0])); data['hub'] = np.array((hub[2] - low) * K); print('@@', 'радіус', data['radius'], 'вісь', data['hub'], 'перша кабіна', data['phase'])
np.savez(f'{OUT}/wheel.npz', **data)
