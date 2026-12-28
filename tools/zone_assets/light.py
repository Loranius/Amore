"""Запечене світло «Зони»: сцена з сірих мас і карток рослин, три проходи — небо,
сонце, відбите. Спільне для всіх локацій."""
import math

import bpy
import numpy as np
from mathutils import Vector


def mesh(name, P, I, uv=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype('f').ravel()); n = len(I); me.loops.add(n * 3); me.loops.foreach_set('vertex_index', I.astype('i').ravel()); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(n, dtype='i') * 3); me.polygons.foreach_set('loop_total', np.full(n, 3, 'i')); me.update()
    if uv is not None: me.uv_layers.new(name='lm').data.foreach_set('uv', uv[I.ravel()].astype('f').ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def grey(o, albedo, image=None):
    m = bpy.data.materials.new(o.name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); d = n.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*albedo, 1); q = n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(d.outputs[0], q.inputs[0])
    if image: t = n.nodes.new('ShaderNodeTexImage'); t.image = image; n.nodes.active = t; t.select = True
    o.data.materials.append(m); return m


def cards(plants, kinds, cells, low):
    """Дерева й кущі — ті самі три картки, що й у грі; трава (`low`) тіні не кидає."""
    P, I, T = [], [], []
    for q in plants:
        k = kinds[int(q[0])]; x, y, w, h, mw, mh = cells[k]
        if k in low: continue
        H = q[4]; W = H * mw / mh
        for j in range(3):
            t = q[5] + j * math.pi / 3; c, s = math.cos(t) * W / 2, math.sin(t) * W / 2; b = len(P); P += [(q[1] - c, q[2] - s, q[3]), (q[1] + c, q[2] + s, q[3]), (q[1] + c, q[2] + s, q[3] + H), (q[1] - c, q[2] - s, q[3] + H)]; T += [(x, 1 - y - h), (x + w, 1 - y - h), (x + w, 1 - y), (x, 1 - y)]; I += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    return np.array(P), np.array(I), np.array(T)


def foliage(plants, kinds, cells, low, atlas):
    P, I, T = cards(plants, kinds, cells, low); leaf = mesh('leaf', P, I, T); m = grey(leaf, (.2, .2, .1)); t = m.node_tree; tex = t.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(atlas)); tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); dif = next(q for q in t.nodes if q.type == 'BSDF_DIFFUSE'); out = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL')
    t.links.new(tex.outputs['Alpha'], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(dif.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0]); return leaf


def begin(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 2; s.cycles.transparent_max_bounces = 12; s.render.threads_mode = 'FIXED'; s.render.threads = 2; return s


def shine(obj, sun, still, read, bulbs=None, **options):
    """Печемо `obj`; `read()` забирає готовий прохід. Тиха пора (`still`) бачить лише небо.
    `bulbs` — вечір: замість сонця лампи, кожна [x, y, z, вати]."""
    s = bpy.context.scene; world = bpy.data.worlds.new('w'); s.world = world; world.use_nodes = True; bg = world.node_tree.nodes['Background']
    lamp = bpy.data.lights.new('sun', 'SUN'); lamp.angle = .02; lo = bpy.data.objects.new('sun', lamp); lo.rotation_euler = Vector(sun).to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(lo)
    for i, (x, y, z, watts) in enumerate(bulbs or ()):
        b = bpy.data.lights.new(f'bulb{i}', 'POINT'); b.energy = watts; b.shadow_soft_size = .12; bo = bpy.data.objects.new(f'bulb{i}', b); bo.location = (x, y, z); s.collection.objects.link(bo)
    bulbs = [q for q in s.objects if q.name.startswith('bulb')]
    for q in s.objects: q.select_set(q is obj)
    bpy.context.view_layer.objects.active = obj; res = []
    for sky, power, passes in ((1, 0, {'DIRECT', 'INDIRECT'}), (0, math.pi, {'DIRECT'}), (0, math.pi, {'INDIRECT'}))[:1 if still else 3]:
        bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = sky; lamp.energy = 0 if bulbs else power
        for q in bulbs: q.hide_render = sky == 1
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, **options); res.append(read())
    return res + [np.zeros_like(res[0])] * (3 - len(res))


def sheet(size):
    """Порожня карта світла й читач із неї."""
    img = bpy.data.images.new('light', size, size, float_buffer=True, alpha=True); img.pixels.foreach_set(np.zeros(size * size * 4, 'f'))
    def read(): a = np.empty(size * size * 4, 'f'); img.pixels.foreach_get(a); return a.reshape(size, size, 4)[::-1, :, :3].mean(2)
    return img, read
