"""Рослини, земля й запечене світло для центру Прип'яті.

    python tools/zone_assets/scene.py <тека> plant now|then       розставити рослини, намалювати маску бруківки
    python tools/zone_assets/scene.py <тека> bake near|ground <зразків> now|then
    python tools/zone_assets/scene.py <тека> pack <тека гри>

`now` — місто, яке стоїть зараз; `then` — воно ж цілим. Геометрія, рослини й
світло в кожної епохи свої. Занедбане місто сонця не бачить, тож йому печемо
саме небо.

Карта світла: червоний — небо, зелений — сонце з тінями, синій — відбите від
сусідів. Гра множить кожен канал на свій колір, тож тиха й жива пора беруть
світло з тієї самої картинки. Значення — під коренем: у тінях бракує біт.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).parent))
from packing import Packer  # noqa: E402

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent
PLACES = json.loads((HERE / '../../src/features/zone/locations/pripyat/places.json').read_text())
SUN = np.array(PLACES['sun'], float); SUN /= np.linalg.norm(SUN); GX, GY, GS = (PLACES['ground'][k] for k in ('x', 'y', 'size'))
CITY = json.loads((OUT / 'city.json').read_text()) if (OUT / 'city.json').exists() else None
KINDS = list(json.loads((OUT / 'leaves.json').read_text()))
CELL = json.loads((OUT / 'leaves.json').read_text())


EPOCH = sys.argv[-1] if sys.argv[-1] in ('now', 'then') else 'now'


def city(epoch=None): return np.load(OUT / f'city-{epoch or EPOCH}.npz')


def soup(prefixes):
    """Трикутники міста одним мішком: позиції та індекси."""
    d = city(); P, I, b = [], [], 0
    for k in d.files:
        if k.endswith('/pos') and k.split('/')[0] in prefixes: P.append(d[k]); I.append(d[k[:-3] + 'idx'] + b); b += len(d[k])
    return np.concatenate(P), np.concatenate(I)


def wheel_soup():
    w = np.load(OUT / 'wheel.npz'); t = math.radians(32.3); c, s = math.cos(t), math.sin(t); hub, r = float(w['hub']), float(w['radius'])
    turn = lambda p: np.stack([p[:, 0] * c - p[:, 1] * s, p[:, 0] * s + p[:, 1] * c, p[:, 2] + hub], 1)
    out = [turn(w['frame/pos']), turn(w['rotor/pos'])]
    for i in range(20): a = i / 20 * math.tau; out.append(turn(w['cabin/pos'] + np.array([math.cos(a) * r, 0, math.sin(a) * r])))
    return np.concatenate(out)


def plan():
    """Де стіни, де бруківка, де клумби — спільне для обох епох."""
    osm = json.loads((HERE / 'pripyat_paths.json').read_text())
    blocks = unary_union([Polygon(o).buffer(0) for o in CITY['obstacles']]); solid = blocks.buffer(1.6)
    arcade = LineString([(88, -177), (104, -171.5), (120, -171.5), (133, -175), (147, -186)]).buffer(4.2)
    plaza = Polygon([(9, -256), (-24, -210), (-5, -200), (16, -223), (43, -211), (62, -200), (89, -181), (89, -174), (104, -168), (118, -168), (118, -150), (131, -150), (131, -170), (146, -180), (154, -193), (188, -172), (203, -176), (232, -196), (176, -300), (60, -306)])
    fair = Polygon([(-52, -100), (-60, -66), (-44, -30), (-22, 2), (-6, 14), (16, 16), (26, -4), (32, -30), (44, -52), (56, -76), (34, -70), (8, -72), (-16, -92), (-30, -104)])
    walks = unary_union([LineString(p).buffer(w) for p, w in osm] + [LineString([(119, -150), (120, -111), (79, -49), (24, 34)]).buffer(3.1), LineString([(98, -78), (66, -70), (44, -64), (20, -46)]).buffer(2.6)])
    beds = unary_union([Polygon(b) for b in CITY['beds']])
    paved = unary_union([plaza, fair, walks]).difference(beds)
    lines = unary_union([LineString([PLACES['points'][a], (x, y)]).buffer(2.4).union(Point(PLACES['points'][a]).buffer(5.5)) for a, x, y in PLACES['views']])
    return blocks, solid, arcade, beds, paved, lines, unary_union([Point(p) for p in PLACES['points'].values()])


def raster(paved):
    N = 1024; im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); px = lambda p: ((p[0] - GX + GS / 2) / GS * N, (GY + GS / 2 - p[1]) / GS * N)
    # Від більших до менших: майданчик парку лежить усередині кільця алей, і дірка кільця затерла б його.
    for g in sorted(getattr(paved, 'geoms', [paved]), key=lambda g: -Polygon(g.exterior).area):
        d.polygon([px(p) for p in g.exterior.coords], fill=255)
        for h in g.interiors: d.polygon([px(p) for p in h.coords], fill=0)
    return np.asarray(im, float) / 255


def plant():
    r = np.random.default_rng(11); blocks, solid, arcade, beds, paved, lines, walkline = plan(); f = raster(paved); N = len(f)
    # Край асфальту з'їдає земля: рівної лінії там уже сорок років нема.
    n = nd.gaussian_filter(r.normal(size=(N, N)), 7); n /= n.std(); n2 = nd.gaussian_filter(r.normal(size=(N, N)), 2.2); n2 /= n2.std()
    soft = nd.gaussian_filter(f, 4.5) + .13 * n * nd.gaussian_filter(f, 14) + .05 * n2; hole = nd.gaussian_filter(r.normal(size=(N, N)), 13); hole /= hole.std(); soft -= .5 * np.clip(hole - 1.35, 0, 1)
    mask = np.clip((soft - .34) / .22, 0, 1); Image.fromarray((mask * 255).astype('uint8')).convert('RGB').save(OUT / 'mask-now.webp', quality=78, method=6)
    facade = Polygon([(117, -197), (118, -204), (100, -214), (42, -214), (86, -176)]); clear = unary_union([lines, facade, arcade, Point(-19.4, -30.4).buffer(8.4), Polygon([(-34, -98), (-49, -73), (-55, -76), (-41, -102)]).buffer(2), Point(0, 0).buffer(13), beds.buffer(.5)])
    out = []; taken = []; spots = np.zeros((4000, 3))
    def put(kind, x, y, h, z=0.0, tint=None):
        out.append((KINDS.index(kind), x, y, z, h, r.uniform(0, math.pi), *(np.array(tint if tint is not None else (1, 1, 1)) * r.uniform(.82, 1.12, 3) * r.uniform(.85, 1.1))))
    def take(x, y, gap): spots[len(taken)] = x, y, gap; taken.append(1)
    def free(x, y, gap): q = spots[:len(taken)]; return bool(np.all((q[:, 0] - x) ** 2 + (q[:, 1] - y) ** 2 > (q[:, 2] + gap) ** 2))
    hard = solid.union(clear)
    tries = 0
    while len(taken) < 880 and tries < 60000:
        tries += 1; x, y = r.uniform(-135, 265), r.uniform(-300, 95)
        on = contains_xy(paved, x, y)
        if contains_xy(hard, x, y) or (on and r.random() < .982): continue
        near = Point(x, y).distance(walkline) < 55; kind = r.choice(['poplar', 'birch', 'maple', 'pine', 'bare'], p=[.2, .27, .33, .1, .1]); gap = dict(poplar=1.2, birch=1.5, maple=1.9, pine=1.2, bare=1.4)[kind]
        if not near and r.random() < .55 or not free(x, y, gap): continue
        h = dict(poplar=17, birch=13, maple=11, pine=13, bare=8)[kind] * r.uniform(.72, 1.12); take(x, y, gap); put(kind, x, y, h if not on else h * .5)
    for _ in range(20000):
        x, y = r.uniform(-90, 200), r.uniform(-260, 40)
        if len(taken) > 1500: break
        if contains_xy(hard, x, y) or contains_xy(paved, x, y) or not free(x, y, .2) or Point(x, y).distance(walkline) > 48: continue
        take(x, y, .9); put(r.choice(['bush', 'shrub', 'sapling'], p=[.45, .35, .2]), x, y, r.uniform(1.6, 3.7))
    E = lambda a, d: (42.8 + .8255 * a - .5646 * d, -211 + .5646 * a + .8255 * d)
    for a, d, k, h in [(12.8, -7.2, 'bush', 3.6), (8, -7, 'bush', 3.1), (20, -9, 'shrub', 2.6), (43.6, -7.6, 'bush', 3.7), (49.8, -7.4, 'bush', 3.2), (56.4, -6.6, 'sapling', 4.4), (27.2, -6.4, 'bush', 3.2), (18.4, -6, 'bush', 3.7), (21.8, -7.6, 'bush', 3.3), (15.6, -6.2, 'shrub', 2.7), (25.4, -8.6, 'sapling', 4.9), (10, -5.8, 'shrub', 2.1), (40.5, -6.6, 'bush', 2.3), (46.5, -6.4, 'shrub', 1.5), (53, -6.6, 'shrub', 1.9), (4.6, -5.9, 'bush', 2.6), (58.6, -5.5, 'sapling', 3)]: put(k, *E(a, d), h)
    for a, d, h in [(51, -.8, 2.1), (55.9, -.9, 2.7), (47.6, .9, 2.0), (40, -.9, 1.5), (34.2, .7, 1.7), (24, -.7, 2.2), (13, .5, 1.8), (6.5, -.6, 2.3), (57.4, 4, 1.9)]: put('sapling', *E(a, d), h, 5.1)
    for b in CITY['beds']:
        P = Polygon(b).buffer(-1.0); x0, y0, x1, y1 = P.bounds
        for _ in range(26):
            x, y = r.uniform(x0, x1), r.uniform(y0, y1)
            if contains_xy(P, x, y) and Point(x, y).distance(walkline) > 6 and not contains_xy(lines, x, y): put(r.choice(['shrub', 'bush', 'weeds']), x, y, r.uniform(.7, 2.0))
    # Трава: густа на землі біля стежок, поодинока — в тріщинах асфальту.
    edge = paved.boundary; grass = 0
    for _ in range(120000):
        if grass >= 2700: break
        x, y = r.uniform(-75, 190), r.uniform(-250, 32); dist = Point(x, y).distance(walkline)
        if dist > 34 or r.random() > 1.15 - dist / 34 or contains_xy(solid, x, y): continue
        on = contains_xy(paved, x, y)
        if on and (Point(x, y).distance(edge) > 1.6 and r.random() < .9): continue
        if dist < 1.2: continue
        grass += 1; put(r.choice(['grass', 'weeds', 'dry', 'flowers'], p=[.36, .2, .3, .14]), x, y, r.uniform(.3, .8) * (.62 if on else 1))
    for i in range(190):  # далеке узлісся
        t = r.uniform(0, math.tau); R = r.uniform(215, 330); x, y = 60 + math.cos(t) * R, -110 + math.sin(t) * R
        if not contains_xy(solid, x, y): put(r.choice(['poplar', 'maple', 'birch']), x, y, r.uniform(13, 21))
    lighten(out)


def garden():
    """Доглянуті насадження: тополі рядами вздовж доріжок, троянди на клумбах, стрижені кущі."""
    r = np.random.default_rng(12); blocks, solid, arcade, beds, paved, lines, walkline = plan(); f = raster(paved)
    # Рівний край: на ньому шейдер викладає бордюр.
    Image.fromarray((nd.gaussian_filter(f, 1.3) * 255).astype('uint8')).convert('RGB').save(OUT / 'mask-then.webp', quality=90, method=6)
    out, taken = [], []; lawn = paved.buffer(.7)
    def put(kind, x, y, h, z=0.0, tint=1.0, yaw=None): out.append((KINDS.index(kind), x, y, z, h, r.uniform(0, math.pi) if yaw is None else yaw, *(np.ones(3) * tint * r.uniform(.9, 1.08))))
    def tree(kind, x, y, h, gap):
        if contains_xy(solid, x, y) or contains_xy(lawn, x, y) or contains_xy(beds, x, y) or contains_xy(lines, x, y) or any((x - u) ** 2 + (y - v) ** 2 < (gap + g) ** 2 for u, v, g in taken): return
        taken.append((x, y, gap)); put(kind, x, y, h)
    rows = paved.buffer(2.6)
    for g in getattr(rows, 'geoms', [rows]):
        for ring in (g.exterior, *g.interiors):
            for s in np.arange(0, ring.length, 8.4):
                q = ring.interpolate(s)
                if q.distance(walkline) < 95: tree('spire', q.x, q.y, r.uniform(6.2, 8.2), 2.6)
    for _ in range(9000):
        if len(taken) > 900: break
        x, y = r.uniform(-130, 260), r.uniform(-295, 90)
        if Point(x, y).distance(walkline) > 70 and r.random() < .5: continue
        kind = ['birch', 'maple', 'spire', 'pine'][r.choice(4, p=[.34, .4, .18, .08])]; tree(kind, x, y, dict(birch=8, maple=7, spire=7.5, pine=8)[kind] * r.uniform(.8, 1.15), 3.4)
    for _ in range(6000):  # біля стежок гущіше: саме їх і видно
        if len(taken) > 1150: break
        x, y = r.uniform(-75, 200), r.uniform(-255, 45)
        if Point(x, y).distance(walkline) < 60: kind = ['birch', 'maple', 'spire'][r.choice(3, p=[.4, .4, .2])]; tree(kind, x, y, dict(birch=7.5, maple=6.5, spire=7)[kind] * r.uniform(.8, 1.15), 2.5)
    patches = 0
    for _ in range(900):  # круглі клумби серед газону
        x, y, R = r.uniform(-60, 190), r.uniform(-250, 35), r.uniform(2.2, 3.4); spot = Point(x, y).buffer(R + .8)
        if patches >= 26 or not 7 < Point(x, y).distance(walkline) < 42 or spot.intersects(paved) or spot.intersects(solid) or spot.intersects(beds) or any((x - u) ** 2 + (y - v) ** 2 < (R + g + 1) ** 2 for u, v, g in taken): continue
        patches += 1; taken.append((x, y, R + 5))
        for ring in np.arange(R, 0, -.85):
            for t in np.arange(0, math.tau, 1.0 / max(ring, .5)): put('tulips' if ring == R else 'roses', x + math.cos(t) * ring, y + math.sin(t) * ring, r.uniform(.5, .6) if ring == R else r.uniform(.75, 1.0))
    for b in CITY['beds']:
        P = Polygon(b).buffer(-.62); x0, y0, x1, y1 = P.bounds
        for x in np.arange(x0, x1, .92):
            for y in np.arange(y0, y1, .92):
                u, v = x + r.normal(0, .12), y + r.normal(0, .12)
                if contains_xy(P, u, v): rim = P.exterior.distance(Point(u, v)); put('tulips' if rim < .8 else 'roses', u, v, r.uniform(.5, .62) if rim < .8 else r.uniform(.78, 1.05))
    E = lambda a, d: (42.8 + .8255 * a - .5646 * d, -211 + .5646 * a + .8255 * d); wall = math.atan2(.5646, .8255)
    for a in [*np.arange(.5, 19, 1.15), *np.arange(31.5, 58, 1.15)]:  # під терасою: стрижений ряд, перед ним тюльпани
        if not contains_xy(lines, *E(a, -5.6)): put('hedge', *E(a, -5.3), .82, 0, 1, wall); put('tulips', *E(a, -6.2), .55)
    edge = paved.buffer(1.1)
    for g in getattr(edge, 'geoms', [edge]):  # тюльпани й кулі самшиту вздовж паркових доріжок
        for ring in (g.exterior, *g.interiors):
            for s in np.arange(0, ring.length, 1.5):
                q = ring.interpolate(s)
                if q.distance(walkline) > 46 or contains_xy(solid, q.x, q.y) or contains_xy(beds, q.x, q.y): continue
                if int(s / 9) % 3 == 0: put('tulips', q.x, q.y, r.uniform(.5, .6))
                elif int(s / 1.5) % 6 == 3 and not contains_xy(lines, q.x, q.y): put('ball', q.x, q.y, r.uniform(1.0, 1.35))
    for i in range(190):
        t = r.uniform(0, math.tau); R = r.uniform(215, 330); x, y = 60 + math.cos(t) * R, -110 + math.sin(t) * R
        if not contains_xy(solid, x, y): put(r.choice(['poplar', 'maple', 'birch']), x, y, r.uniform(11, 17))
    lighten(out)


def lighten(out):
    """Скільки неба й сонця дістає кожна рослина."""
    a = np.array(out); P, I = soup(('near', 'far')); tree = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(int(j) for j in t) for t in I]); s = Vector(SUN); up = []
    rays = [Vector((math.cos(t) * math.cos(e), math.sin(t) * math.cos(e), math.sin(e))) for e in (.25, .7, 1.2) for t in np.arange(8) / 8 * math.tau]
    for q in a:
        o = Vector((q[1], q[2], q[3] + max(.3, q[4] * .55))); sun = sum(tree.ray_cast(Vector((q[1], q[2], q[3] + q[4] * k + .15)), s)[0] is None for k in (.3, .6, .95)) / 3; up.append((sum(tree.ray_cast(o, d)[0] is None for d in rays) / len(rays), sun))
    np.savez(OUT / f'plants-{EPOCH}.npz', plants=np.c_[a, np.array(up)]); print('рослин', len(a), dict(zip(KINDS, np.bincount(a[:, 0].astype(int), minlength=len(KINDS)))))


def mesh(name, P, I, uv=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype('f').ravel()); n = len(I); me.loops.add(n * 3); me.loops.foreach_set('vertex_index', I.astype('i').ravel()); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(n, dtype='i') * 3); me.polygons.foreach_set('loop_total', np.full(n, 3, 'i')); me.update()
    if uv is not None: me.uv_layers.new(name='lm').data.foreach_set('uv', uv[I.ravel()].astype('f').ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def grey(o, albedo, image=None):
    m = bpy.data.materials.new(o.name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); d = n.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*albedo, 1); q = n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(d.outputs[0], q.inputs[0])
    if image: t = n.nodes.new('ShaderNodeTexImage'); t.image = image; n.nodes.active = t; t.select = True
    o.data.materials.append(m); return m


def cards():
    a = np.load(OUT / f'plants-{EPOCH}.npz')['plants']; P, I, T = [], [], []
    for q in a:
        k = KINDS[int(q[0])]; x, y, w, h, mw, mh = CELL[k]
        if k in ('grass', 'weeds', 'dry', 'flowers', 'roses', 'tulips'): continue
        H = q[4]; W = H * mw / mh
        for j in range(3):
            t = q[5] + j * math.pi / 3; c, s = math.cos(t) * W / 2, math.sin(t) * W / 2; b = len(P); P += [(q[1] - c, q[2] - s, q[3]), (q[1] + c, q[2] + s, q[3]), (q[1] + c, q[2] + s, q[3] + H), (q[1] - c, q[2] - s, q[3] + H)]; T += [(x, 1 - y - h), (x + w, 1 - y - h), (x + w, 1 - y), (x, 1 - y)]; I += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    return np.array(P), np.array(I), np.array(T)


def bake(target, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 2; s.cycles.transparent_max_bounces = 12; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    d = city(); size = 2048; img = bpy.data.images.new('light', size, size, float_buffer=True, alpha=True)
    P, I, U, b = [], [], [], 0
    for k in d.files:
        if k.startswith('near/') and k.endswith('/pos'): P.append(d[k]); I.append(d[k[:-3] + 'idx'] + b); U.append(d[k[:-3] + 'lm']); b += len(d[k])
    near = mesh('near', np.concatenate(P), np.concatenate(I), np.concatenate(U)); grey(near, (.5, .48, .44) if EPOCH == 'now' else (.68, .66, .61), img if target == 'near' else None)
    n = 60; g = np.linspace(-.5, .5, n + 1); xx, yy = np.meshgrid(g, g); gp = np.stack([GX + xx.ravel() * GS, GY + yy.ravel() * GS, np.zeros(xx.size)], 1); gi = [(r * (n + 1) + c, r * (n + 1) + c + 1, (r + 1) * (n + 1) + c + 1) for r in range(n) for c in range(n)] + [(r * (n + 1) + c, (r + 1) * (n + 1) + c + 1, (r + 1) * (n + 1) + c) for r in range(n) for c in range(n)]
    ground = mesh('ground', gp, np.array(gi), np.stack([xx.ravel() + .5, yy.ravel() + .5], 1)); grey(ground, (.3, .29, .25) if EPOCH == 'now' else (.4, .41, .33), img if target == 'ground' else None)
    P, I = soup(('far',)); grey(mesh('far', P, I), (.45, .43, .4)); w = wheel_soup(); grey(mesh('wheel', w, np.arange(len(w)).reshape(-1, 3)), (.4, .3, .15))
    P, I, T = cards(); leaf = mesh('leaf', P, I, T); m = grey(leaf, (.2, .2, .1)); t = m.node_tree; tex = t.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(OUT / 'leaves.webp')); tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); dif = next(q for q in t.nodes if q.type == 'BSDF_DIFFUSE'); out = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL')
    t.links.new(tex.outputs['Alpha'], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(dif.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0])
    obj = dict(near=near, ground=ground)[target]; world = bpy.data.worlds.new('w'); s.world = world; world.use_nodes = True; bg = world.node_tree.nodes['Background']
    lamp = bpy.data.lights.new('sun', 'SUN'); lamp.angle = .02; lo = bpy.data.objects.new('sun', lamp); lo.rotation_euler = Vector(SUN).to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(lo)
    for q in s.objects: q.select_set(q is obj)
    bpy.context.view_layer.objects.active = obj; img.pixels.foreach_set(np.zeros(size * size * 4, 'f')); res = []
    for sky, sun, passes in ((1, 0, {'DIRECT', 'INDIRECT'}), (0, math.pi, {'DIRECT'}), (0, math.pi, {'INDIRECT'}))[:1 if EPOCH == 'now' else 3]:
        bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = sky; lamp.energy = sun
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=2, margin_type='EXTEND', use_clear=True); a = np.empty(size * size * 4, 'f'); img.pixels.foreach_get(a); res.append(a.reshape(size, size, 4)[::-1, :, :3].mean(2))
    res += [np.zeros_like(res[0])] * (3 - len(res)); np.save(OUT / f'light-{target}-{EPOCH}.npy', np.stack(res, 2)); print('@@', target, [tuple(np.round((q.min(), q.mean(), q.max()), 2)) for q in res])


def finish(target, epoch):
    a = np.load(OUT / f'light-{target}-{epoch}.npy'); soft = nd.median_filter(a[..., 2], 3); a = np.stack([nd.median_filter(a[..., 0], 3), a[..., 1], nd.gaussian_filter(soft, .8) if target == 'ground' else soft], 2)
    a[..., 2] *= 2; im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8'))
    # Небо над землею без сонця — гладка пляма: половини роздільності їй досить.
    if (target, epoch) == ('ground', 'now'): im = im.resize((1024, 1024), Image.LANCZOS)
    im.save(OUT / f'light-{target}-{epoch}.webp', quality=82, method=6)


def pack(game):
    game = Path(game); game.mkdir(parents=True, exist_ok=True); pk = Packer()
    def one(name, pos, nor, *rest): pk.mesh(name, np.stack([pos[:, 0], pos[:, 2], -pos[:, 1]], 1), np.stack([nor[:, 0], nor[:, 2], -nor[:, 1]], 1), *rest)
    for epoch in ('now', 'then'):
        d = city(epoch)
        for k in d.files:
            # Далекі квартали в обох епох ті самі: різні лише їхні фактури.
            if not k.endswith('/pos') or k.startswith('far/') and epoch == 'then': continue
            n = k[:-4]; one(n if n.startswith('far/') else f"{epoch}/{n.split('/')[1]}", *(d[f'{n}/{q}'] for q in ('pos', 'nor', 'uv')), d[n + '/lm'], d[n + '/tint'], d[n + '/idx'])
    w = np.load(OUT / 'wheel.npz')
    for part in ('frame', 'rotor', 'cabin'):
        p = w[part + '/pos']; t = p.reshape(-1, 3, 3); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1)[:, None]; axis = np.argmax(abs(n), 1); uv = np.stack([np.where(axis[:, None] == 0, t[..., 1], t[..., 0]), np.where(axis[:, None] == 2, t[..., 1], t[..., 2])], 2) / 2; uv -= np.floor(uv.min(1, keepdims=True)); c = w[part + '/tint']
        one('wheel/' + part, p, np.repeat(n, 3, 0), uv.reshape(-1, 2), np.zeros((len(p), 2)), np.c_[c / .62, np.zeros(len(p))], np.arange(len(p)).reshape(-1, 3))
    q = np.load(OUT / 'props.npz')
    for part in ('treasure', 'stand'): n = len(q[part + '/pos']); one('props/' + part, q[part + '/pos'], q[part + '/nor'], q[part + '/uv'] if part + '/uv' in q else np.zeros((n, 2)), np.zeros((n, 2)), q[part + '/tint'], np.arange(n))
    plants = lambda epoch: [[int(q[0]), *(round(float(v), 2) for v in (q[1], q[3], -q[2], *q[4:]))] for q in np.load(OUT / f'plants-{epoch}.npz')['plants']]
    pk.write(game / 'city.bin', dict(plants={e: plants(e) for e in ('now', 'then')}, kinds={k: CELL[k] for k in KINDS}, lamps=CITY['lamps'], obstacles=[[[round(v, 1) for v in p] for p in o] for o in CITY['obstacles']], wheel=dict(hub=float(w['hub']), radius=float(w['radius']), yaw=32.3)))
    names = [f'light-{t}-{e}' for t in ('near', 'ground') for e in ('now', 'then')]
    for n in names: finish(*n.split('-')[1:])
    for n in ('leaves', 'mask-now', 'mask-then', *names): (game / f'{n}.webp').write_bytes((OUT / f'{n}.webp').read_bytes())
    print('city.bin', (game / 'city.bin').stat().st_size >> 10, 'KB', 'усе', sum(f.stat().st_size for f in game.iterdir()) >> 10, 'KB')


cmd = sys.argv[2]
if cmd == 'plant': plant() if EPOCH == 'now' else garden()
elif cmd == 'bake': bake(sys.argv[3], int(sys.argv[4]))
else: pack(sys.argv[3])
