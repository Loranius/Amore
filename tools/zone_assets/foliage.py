"""Рослини «Зони»: ростимо дерево листок за листком і знімаємо його з прозорим
тлом. У грі лишається картинка на схрещених картках, а не сто тисяч листків.

    python tools/zone_assets/foliage.py <робоча тека>   →  leaves.webp, leaves.json
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = Path(sys.argv[1]); SIZE = 2048
# Клітинка атласу: x, y, ширина, висота в пікселях; розмір рослини в метрах.
CELLS = dict(
    poplar=(0, 0, 512, 1024, 8, 16), birch=(512, 0, 512, 1024, 7, 14), maple=(1024, 0, 768, 1024, 9.75, 13), pine=(1792, 0, 256, 768, 4, 12),
    bush=(0, 1024, 512, 512, 4, 4), shrub=(512, 1024, 512, 512, 4, 4), bare=(1024, 1024, 512, 768, 6, 9), sapling=(1536, 1024, 256, 512, 2, 4),
    grass=(0, 1536, 512, 256, 1.6, .8), weeds=(512, 1536, 512, 256, 1.6, .8), dry=(0, 1792, 512, 256, 1.6, .8), flowers=(512, 1792, 512, 256, 1.6, .8),
    # Доглянуте місто: клумби, живопліт, молоді тополі й підстрижений кущ.
    roses=(1024, 1792, 512, 256, 1.6, .8), tulips=(1536, 1536, 512, 256, 1.6, .8), hedge=(1536, 1792, 512, 256, 2.4, 1.2), spire=(1792, 1024, 256, 512, 2, 4), ball=(1792, 768, 256, 256, 2.4, 2.4),
)
SUMMER = [(.12, .22, .05), (.16, .28, .07), (.1, .18, .05), (.21, .33, .09)]


class Plant:
    def __init__(self, seed): self.r = np.random.default_rng(seed); self.v, self.f, self.c = [], [], []

    def quad(self, pts, color):
        b = len(self.v); self.v += [tuple(p) for p in pts]; self.f.append(tuple(range(b, b + len(pts)))); self.c.append(color)

    def limb(self, p, q, a, b, color, sides=5):
        t = q - p; t = t / (np.linalg.norm(t) + 1e-9); x = np.cross(t, [.3, 1, .2]); x /= np.linalg.norm(x); y = np.cross(t, x)
        ring = lambda c, r: [c + (x * math.cos(k / sides * math.tau) + y * math.sin(k / sides * math.tau)) * r for k in range(sides)]
        A, B = ring(p, a), ring(q, b)
        for k in range(sides): self.quad([A[k], A[(k + 1) % sides], B[(k + 1) % sides], B[k]], np.array(color) * self.r.uniform(.8, 1.1))

    def leaf(self, at, size, color):
        d = self.r.normal(size=3); d /= np.linalg.norm(d); e = np.cross(d, self.r.normal(size=3)); e /= np.linalg.norm(e)
        self.quad([at - d * size, at + e * size * .55, at + d * size, at - e * size * .55], color)

    def grow(self, p, t, length, radius, depth, o):
        """Гілка, що ламається, тоншає й розгалужується; листя — на тонких кінцях."""
        n = 4; q = p
        for i in range(n):
            t = t + self.r.normal(0, o['wander'], 3) + np.array([0, 0, o['lift']]); t /= np.linalg.norm(t)
            nxt = q + t * length / n; r0, r1 = radius * (1 - i / n * .6), radius * (1 - (i + 1) / n * .6); self.limb(q, nxt, r0, r1, o['bark'])
            if depth > 0:
                for _ in range(o['split']):
                    side = np.cross(t, self.r.normal(size=3)); side /= np.linalg.norm(side); d = t * math.cos(o['angle']) + side * math.sin(o['angle'])
                    self.grow(nxt, d, length * self.r.uniform(.42, .68), r1 * .6, depth - 1, o)
            if depth <= 1:
                for _ in range(o['leaves']):
                    pal = o['palette']; self.leaf(nxt + self.r.normal(0, o['spread'], 3) - np.array([0, 0, abs(self.r.normal(0, o.get('droop', 0)))]), o['leaf'] * self.r.uniform(.7, 1.3), np.array(pal[self.r.integers(len(pal))]) * self.r.uniform(.72, 1.2))
            q = nxt


UP = np.array([0, 0, 1.0]); GREEN = [(.16, .2, .06), (.2, .23, .07), (.13, .17, .06), (.3, .27, .07), (.38, .3, .08)]; BARK = (.13, .11, .09)
def tree(kind):
    p = Plant(dict(poplar=5, birch=8, maple=2, pine=4, bush=9, shrub=12, bare=3, sapling=7, grass=1, weeds=2, dry=3, flowers=4, roses=15, tulips=16, hedge=17, spire=18, ball=19)[kind]); r = p.r; w, h = CELLS[kind][4:]
    if kind == 'poplar':
        q = np.zeros(3)
        for i in range(16):
            n = q + np.array([*r.normal(0, .05, 2), h * .058]); p.limb(q, n, .24 * (1 - i / 17), .24 * (1 - (i + 1) / 17), BARK, 7); q = n
            if i > 1:
                for _ in range(5): a = r.uniform(0, 6.28); p.grow(q, np.array([math.cos(a) * .34, math.sin(a) * .34, 1]), (3.1 * math.sin(min(1, (17 - i) / 11) * 1.57)) * r.uniform(.8, 1.15), .05, 1, dict(wander=.09, lift=.06, bark=BARK, split=2, angle=.42, leaves=13, spread=.2, leaf=.075, palette=GREEN))
    elif kind == 'birch':
        for x0 in (-.5, .7):
            q = np.array([x0, 0, 0]); H = h * (.93 if x0 < 0 else .74)
            for i in range(14):
                n = q + np.array([x0 * .06 + r.normal(0, .05), r.normal(0, .05), H / 14]); p.limb(q, n, .13 * (1 - i / 15), .13 * (1 - (i + 1) / 15), (.5, .49, .45), 7)
                for _ in range(3): c = q + (n - q) * r.random(); p.limb(c, c + (n - q) * r.uniform(.03, .09), .134 * (1 - i / 15), .134 * (1 - i / 15), (.09, .08, .07), 7)
                q = n
                if i > 3:
                    for _ in range(3): a = r.uniform(0, 6.28); p.grow(q, np.array([math.cos(a), math.sin(a), .55]), 2.7 * math.sin(min(1, (15 - i) / 8) * 1.57) * r.uniform(.7, 1.1), .03, 1, dict(wander=.14, lift=-.05, bark=(.1, .08, .07), split=2, angle=.6, leaves=11, spread=.24, droop=.35, leaf=.055, palette=[(.42, .33, .07), (.34, .3, .07), (.24, .25, .07), (.48, .36, .08)]))
    elif kind == 'maple':
        for _ in range(4): a = r.uniform(0, 6.28); p.grow(np.zeros(3), np.array([math.cos(a) * .3, math.sin(a) * .3, 1]), h * .66, .17, 3, dict(wander=.1, lift=.05, bark=BARK, split=1, angle=.72, leaves=17, spread=.34, leaf=.1, palette=GREEN + [(.44, .24, .05), (.4, .3, .06)]))
    elif kind == 'pine':
        p.limb(np.zeros(3), UP * h * .97, .15, .03, (.2, .12, .07), 7)
        for i in range(30):
            z = h * (.3 + .67 * i / 30); L = 1.75 * (1 - i / 32) + .25
            for _ in range(4): a = r.uniform(0, 6.28); p.grow(UP * z, np.array([math.cos(a), math.sin(a), .18]), L, .022, 0, dict(wander=.08, lift=.03, bark=(.14, .09, .06), split=0, angle=.5, leaves=58, spread=.13, leaf=.05, palette=[(.07, .11, .05), (.09, .13, .06), (.06, .09, .05)]))
    elif kind in ('bush', 'shrub', 'sapling', 'bare'):
        o = dict(bush=dict(leaves=20, spread=.17, leaf=.055, palette=GREEN), shrub=dict(leaves=10, spread=.2, leaf=.06, palette=[(.3, .33, .08), (.4, .37, .09), (.22, .27, .07)]), sapling=dict(leaves=15, spread=.13, leaf=.06, palette=[(.27, .34, .08), (.34, .38, .1)]), bare=dict(leaves=1, spread=.2, leaf=.05, palette=[(.3, .2, .08)]))[kind]
        for _ in range(dict(bush=15, shrub=9, sapling=3, bare=5)[kind]): a = r.uniform(0, 6.28); s = r.uniform(.1, .75) if kind != 'sapling' else .12; p.grow(np.array([r.normal(0, w * .06), r.normal(0, .2), 0]), np.array([math.cos(a) * s, math.sin(a) * s, 1]), h * r.uniform(.42, .72), .02 * h / 2.4, 3 if kind == 'bare' else 2, dict(wander=.13, lift=.02, bark=BARK, split=1, angle=.55, **o))
    elif kind == 'spire':
        q = np.zeros(3)
        for i in range(12):
            n = q + np.array([*r.normal(0, .02, 2), h * .08]); p.limb(q, n, .05 * (1 - i / 13), .05 * (1 - (i + 1) / 13), BARK, 6); q = n
            if i > 1:
                for _ in range(5): a = r.uniform(0, 6.28); p.grow(q, np.array([math.cos(a) * .4, math.sin(a) * .4, 1]), .8 * r.uniform(.8, 1.15), .012, 1, dict(wander=.09, lift=.06, bark=BARK, split=2, angle=.42, leaves=9, spread=.07, leaf=.032, palette=SUMMER))
    elif kind in ('ball', 'hedge'):
        # Стрижене: листя лежить рівним шаром на поверхні, а не стирчить.
        for _ in range(9000 if kind == 'ball' else 12000):
            if kind == 'ball': d = r.normal(size=3); d /= np.linalg.norm(d); q = np.array([0, 0, h * .5]) + d * h * .47 * r.uniform(.86, 1.02)
            else: q = np.array([r.uniform(-.49, .49) * w, r.uniform(-.25, .25), h * r.uniform(.02, .9) + r.normal(0, .02)])
            shade = .55 + .6 * q[2] / h; p.leaf(q, .034 * r.uniform(.7, 1.3), np.array(SUMMER[r.integers(4)]) * shade * r.uniform(.8, 1.2))
    elif kind == 'roses':
        # Троянди росли тут на кожній клумбі: темне листя, великі голівки.
        for _ in range(38):
            x0 = r.uniform(-.43, .43) * w; top = h * r.uniform(.55, .95); lean = r.normal(0, .06); q = np.array([x0, r.normal(0, .1), 0]); e = np.array([x0 + lean, q[1], top]); p.limb(q, e, .006, .004, (.14, .2, .07), 4)
            for _ in range(110): t = r.uniform(.12, .95); c = q + (e - q) * t + r.normal(0, .055, 3) * np.array([1, 1, .6]); p.leaf(c, .024 * r.uniform(.7, 1.3), np.array(SUMMER[r.integers(4)]) * r.uniform(.6, 1.1))
            c = np.array([(.78, .06, .08), (.85, .2, .26), (.9, .55, .52), (.86, .8, .7), (.7, .03, .07)][r.integers(5)])
            for _ in range(2 + r.integers(2)):
                m = e + np.array([r.normal(0, .06), r.normal(0, .05), r.normal(-.02, .04)])
                for i in range(26): d = r.normal(size=3); d /= np.linalg.norm(d); p.leaf(m + d * .026, .022, c * (.55 + .5 * (d[2] * .5 + .5)) * r.uniform(.85, 1.1))
    elif kind == 'tulips':
        for i in range(44):
            x0 = (i / 43 - .5) * w * .9 + r.normal(0, .015); top = h * r.uniform(.5, .74); e = np.array([x0 + r.normal(0, .02), r.normal(0, .08), top]); p.limb(np.array([x0, e[1], 0]), e, .005, .005, (.2, .34, .1), 4)
            for sgn in (-1, 1): p.quad([(x0, e[1], 0), (x0 + sgn * .05, e[1], top * .5), (x0 + sgn * .03, e[1], top * .85), (x0 + sgn * .012, e[1], top * .4)], np.array((.17, .32, .12)) * r.uniform(.8, 1.2))
            c = np.array([(.82, .07, .06), (.92, .62, .06), (.88, .3, .34)][(i // 5) % 3])
            for sgn in (-.6, 0, .6): p.quad([(e[0] + sgn * .012, e[1], top - .005), (e[0] + sgn * .05 + .016, e[1], top + .03), (e[0] + sgn * .035, e[1] - .01 * (sgn == 0), top + .085), (e[0] + sgn * .05 - .016, e[1], top + .03)], c * (1.1 if sgn == 0 else .8) * r.uniform(.9, 1.1))
    else:
        n, tall = dict(grass=(430, .66), weeds=(170, .6), dry=(380, .74), flowers=(230, .58))[kind]
        pal = dict(grass=[(.2, .25, .07), (.27, .29, .09), (.36, .33, .13)], weeds=[(.2, .26, .07), (.26, .3, .09)], dry=[(.42, .34, .19), (.5, .42, .25), (.3, .26, .13)], flowers=[(.2, .28, .07), (.24, .32, .09)])[kind]
        for _ in range(n):
            q = np.array([r.normal(0, w * .19), r.normal(0, .12), 0]); L = tall * r.uniform(.35, 1.15) * math.exp(-(q[0] / w * 2.1) ** 2); t = np.array([r.normal(0, .26), r.normal(0, .26), 1]); g = np.array([r.normal(0, .05), r.normal(0, .05), -.13]); c = np.array(pal[r.integers(len(pal))]) * r.uniform(.75, 1.2); wd = r.uniform(.0035, .0075)
            for i in range(5):
                m = q + t / np.linalg.norm(t) * L / 5; t = t + g; s = np.array([wd * (1 - i / 5.5), 0, 0]); s2 = np.array([wd * (1 - (i + 1) / 5.5), 0, 0]); p.quad([q - s, q + s, m + s2, m - s2], c); q = m
                if kind in ('weeds', 'flowers') and i > 0:
                    for _ in range(2): p.leaf(q + r.normal(0, .018, 3), .03, c * r.uniform(.8, 1.2))
            if kind == 'flowers' and r.random() < .42:
                c = np.array([(.8, .3, .42), (.86, .72, .8), (.85, .62, .1), (.7, .7, .75)][r.integers(4)])
                for _ in range(9): p.leaf(q + r.normal(0, .012, 3), .02, c * r.uniform(.8, 1.1))
    # Уся рослина мусить уміститись у клітинку: зрізана крона одразу видає картку.
    v = np.array(p.v); k = min(1, w * .49 / np.percentile(abs(v[:, 0]), 99.95), h * .985 / np.percentile(v[:, 2], 99.95)); p.v = [tuple(q) for q in v * k]
    return p


def shoot(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; p = tree(kind); _, _, pw, ph, w, h = CELLS[kind]
    me = bpy.data.meshes.new('p'); me.from_pydata(p.v, [], p.f); col = me.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER')
    col.data.foreach_set('color', np.repeat(np.c_[np.array(p.c), np.ones(len(p.c))], [len(f) for f in p.f], 0).astype('f').ravel())
    o = bpy.data.objects.new('p', me); s.collection.objects.link(o); m = bpy.data.materials.new('m'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; a = n.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'
    n.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = .1; me.materials.append(m)
    world = bpy.data.worlds.new('w'); s.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); world.node_tree.nodes['Background'].inputs[1].default_value = 1.25
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(w, h); c = bpy.data.objects.new('c', cam); c.location = (0, -40, h / 2); c.rotation_euler = (math.pi / 2, 0, 0); s.collection.objects.link(c); s.camera = c
    s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.max_bounces = 3; s.cycles.use_denoising = False; s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = pw, ph; s.view_settings.view_transform = 'Standard'
    s.render.filepath = str(OUT / f'plant-{kind}.png'); s.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True); print('@@', kind, len(p.f), 'граней')


if len(sys.argv) > 2:
    for kind in sys.argv[2:]: shoot(kind)
else:
    atlas = np.zeros((SIZE, SIZE, 4))
    for kind, (x, y, w, h, *_) in CELLS.items():
        a = np.asarray(Image.open(OUT / f'plant-{kind}.png').convert('RGBA'), float); a[:, [0, -1], 3] = 0; a[0, :, 3] = 0; atlas[y:y + h, x:x + w] = a
        # Колір під прозорим беремо з найближчого листка, інакше по краях темна облямівка.
        solid = a[..., 3] > 90; i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); atlas[y:y + h, x:x + w, :3] = a[..., :3][i[0], i[1]]
    Image.fromarray(atlas.astype('uint8')).save(OUT / 'leaves.webp', quality=74, method=6, exact=True, alpha_quality=70); json.dump({k: [v / SIZE for v in c[:4]] + list(c[4:]) for k, c in CELLS.items()}, open(OUT / 'leaves.json', 'w'))
    print((OUT / 'leaves.webp').stat().st_size >> 10, 'KB')
