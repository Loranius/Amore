"""Рослини «Зони»: ростимо дерево листок за листком і знімаємо його з прозорим
тлом. У грі лишається картинка на схрещених картках, а не сто тисяч листків.

    python tools/zone_assets/foliage.py <робоча тека> <види…>       зняти рослини по одній
    python tools/zone_assets/foliage.py <робоча тека>               скласти leaves.webp, leaves.json
    python tools/zone_assets/foliage.py <робоча тека> lis [види…]   те саме для Рудого лісу → leaves-lis.*
    python tools/zone_assets/foliage.py <робоча тека> dyt [види…]   те саме для Дитяток → leaves-dyt.*
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = Path(sys.argv[1]); SIZE = 2048; ATLAS = sys.argv[2] if sys.argv[2:3] in (['lis'], ['dyt']) else 'city'; NAMES = sys.argv[2 if ATLAS == 'city' else 3:]
# Клітинка атласу: x, y, ширина, висота в пікселях; розмір рослини в метрах.
CELLS = dict(
    poplar=(0, 0, 512, 1024, 8, 16), birch=(512, 0, 512, 1024, 7, 14), maple=(1024, 0, 768, 1024, 9.75, 13), pine=(1792, 0, 256, 768, 4, 12),
    bush=(0, 1024, 512, 512, 4, 4), shrub=(512, 1024, 512, 512, 4, 4), bare=(1024, 1024, 512, 768, 6, 9), sapling=(1536, 1024, 256, 512, 2, 4),
    grass=(0, 1536, 512, 256, 1.6, .8), weeds=(512, 1536, 512, 256, 1.6, .8), dry=(0, 1792, 512, 256, 1.6, .8), flowers=(512, 1792, 512, 256, 1.6, .8),
    # Доглянуте місто: клумби, живопліт, молоді тополі й підстрижений кущ.
    roses=(1024, 1792, 512, 256, 1.6, .8), tulips=(1536, 1536, 512, 256, 1.6, .8), hedge=(1536, 1792, 512, 256, 2.4, 1.2), spire=(1792, 1024, 256, 512, 2, 4), ball=(1792, 768, 256, 256, 2.4, 2.4),
)
if ATLAS == 'lis':
    CELLS = dict(
        # Крони на справжніх стовбурах, ціла сосна для далини, осінні берези.
        crown=(0, 0, 512, 512, 9, 9), crown2=(0, 512, 512, 512, 9, 9), tallpine=(512, 0, 512, 1024, 9.5, 19), birchbare=(1024, 0, 512, 1024, 7, 14), birchgold=(1536, 0, 512, 1024, 7, 14),
        poplargold=(0, 1024, 256, 1024, 4.5, 18), youngpine=(256, 1024, 512, 768, 5, 7.5), brush=(768, 1024, 512, 512, 4, 4), rowan=(1280, 1024, 512, 512, 4, 4), dock=(1792, 1024, 256, 512, .8, 1.6),
        straw=(768, 1536, 512, 256, 1.9, .95), straw2=(1280, 1536, 512, 256, 1.9, .95), fern=(768, 1792, 512, 256, 1.6, .8), berry=(1280, 1792, 512, 256, 1.0, .5), sedge=(256, 1792, 512, 256, 1.6, .8),
        heather=(1792, 1536, 256, 256, .8, .8), chanterelle=(1792, 1792, 256, 256, .4, .4),
    )
if ATLAS == 'dyt':
    CELLS = dict(
        # Осінь на пропускному пункті; тополя, береза й сосна — ті самі знімки, що в лісі.
        poplargold=(0, 0, 256, 1024, 4.5, 18), birchgold=(512, 0, 512, 1024, 7, 14), lindengold=(1536, 0, 512, 768, 8, 12), spruce=(0, 1024, 384, 768, 5, 10), brush=(896, 1024, 512, 512, 4, 4),
        straw=(384, 1536, 512, 256, 1.9, .95), straw2=(896, 1536, 512, 256, 1.9, .95),
        # Літо на сільській дорозі: ті самі дерева, соняхи, мальви, яблуні.
        poplargreen=(256, 0, 256, 1024, 4.5, 18), linden=(1024, 0, 512, 768, 8, 12), apple=(384, 1024, 512, 512, 5, 5), lilac=(1408, 1024, 512, 512, 4, 4),
        wheat=(1024, 768, 512, 256, 1.8, .9), meadow=(1536, 768, 512, 256, 1.6, .8), daisies=(896, 1792, 512, 256, 1.6, .8), sunflower=(1408, 1536, 256, 512, 1.1, 2.2), mallow=(1664, 1536, 256, 512, .9, 1.8), sunrow=(384, 1792, 512, 256, 3.8, 1.9),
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
NEEDLES = [(.045, .085, .04), (.06, .105, .045), (.04, .07, .035), (.075, .12, .05)]; GOLD = [(.62, .29, .03), (.7, .38, .05), (.5, .2, .025), (.42, .27, .05)]; SEEDS = dict(crown=21, crown2=22, tallpine=23, birchbare=24, birchgold=25, poplargold=26, youngpine=27, brush=28, rowan=29, dock=30, straw=31, straw2=32, fern=33, berry=34, sedge=35, heather=36, chanterelle=37, lindengold=41, linden=41, poplargreen=26, spruce=43, apple=44, lilac=45, wheat=46, meadow=47, daisies=48, sunflower=49, mallow=50, sunrow=51)


def pine_top(p, z0, z1, reach, count):
    """Стара сосна тримає хвою лише вгорі: криві гілки, на кінцях — подушки голок."""
    r = p.r
    for i in range(count):
        k = i / count; z = z0 + (z1 - z0) * k ** .85; L = reach * (.55 + .6 * math.sin(min(1, k * 1.25 + .2) * 2.6)) * r.uniform(.6, 1.1); a = i * 2.4 + r.normal(0, .4); t = np.array([math.cos(a), math.sin(a), .1 + .5 * k]); q = np.array([0, 0, z]); n = 6
        for j in range(n):
            t = t + r.normal(0, .16, 3) + np.array([0, 0, .06]); t /= np.linalg.norm(t); m = q + t * L / n; p.limb(q, m, .055 * (1 - j / 7), .055 * (1 - (j + 1) / 7), (.2, .11, .06)); q = m
            if j < 1: continue
            # Багато дрібних подушок замість кількох великих зірок: зблизька край крони голчастий, а не кленовий.
            for _ in range(17):
                c = q + r.normal(0, .36, 3) * np.array([1, 1, .42]); tone = r.uniform(.6, 1.25)
                for _ in range(44): d = r.normal(size=3) * np.array([1, 1, .7]); d /= np.linalg.norm(d); e = c + d * r.uniform(.07, .2); w = np.cross(d, r.normal(size=3)); w *= .0095 / (np.linalg.norm(w) + 1e-9); p.quad([c + d * .04 - w, c + d * .04 + w, e + w * .4, e - w * .4], np.array(NEEDLES[r.integers(4)]) * tone * r.uniform(.8, 1.2) * (.75 + .5 * max(0, d[2])))


def wild(p, kind, w, h):
    """Рослини Рудого лісу: осінь тепер, сосновий бір тоді."""
    r = p.r
    if kind in ('crown', 'crown2'):
        p.limb(UP * h * .5, UP * h * .93, .085, .02, (.2, .1, .05), 7); pine_top(p, h * .06, h * .92, 3.5, 30)  # нижче стовбур — справжній, з сітки: намальований визирав би з-за нього
    elif kind == 'tallpine':
        q = np.zeros(3)
        for i in range(14): n = q + np.array([*r.normal(0, .03, 2), h * .068]); c = np.array((.13, .1, .08)) * (1 - i / 14) + np.array((.34, .16, .07)) * i / 14; p.limb(q, n, .19 * (1 - i / 16), .19 * (1 - (i + 1) / 16), c, 7); q = n
        for _ in range(9): a = r.uniform(0, 6.28); b = UP * h * r.uniform(.25, .52); p.limb(b, b + np.array([math.cos(a), math.sin(a), r.uniform(-.3, .2)]) * r.uniform(.4, 1.3), .02, .006, (.13, .1, .08))
        pine_top(p, h * .55, h * .95, 3.3, 28)
    elif kind in ('birchbare', 'birchgold'):
        gold = kind == 'birchgold'
        for x0, share in ((-.45, .95), (.5, .8), (.05, .62)) if not gold else ((-.2, .94), (.55, .74)):
            q = np.array([x0, r.normal(0, .1), 0]); H = h * share; n = 15
            for i in range(n):
                m = q + np.array([x0 * .07 + r.normal(0, .045), r.normal(0, .045), H / n]); R = lambda j: .1 * (1 - j / (n + 1)); p.limb(q, m, R(i), R(i + 1), (.62, .6, .55) if i < 11 else (.3, .24, .2), 7)
                # Риска обходить лише частину стовбура; унизу кора темна й потріскана.
                for _ in range(26 if i == 0 else 9 if i == 1 else 5):
                    c = q + (m - q) * r.random() * (.75 if i == 0 else 1); x = r.uniform(-.8, .8) * R(i); L = R(i) * r.uniform(.2, .62); H2 = r.uniform(.006, .022) * (2.6 if i == 0 else 1); y = -R(i) * 1.04; tone = r.uniform(.8, 1.9)
                    p.quad([c + np.array([x - L, y, 0]), c + np.array([x, y, -H2]), c + np.array([min(x + L, R(i) * 1.02), y, 0]), c + np.array([x, y, H2])], np.array((.07, .06, .055)) * tone)
                q = m
                if i > 2:
                    for _ in range(5 if not gold else 4):
                        a = r.uniform(0, 6.28); L = 2.5 * math.sin(min(1, (16 - i) / 9) * 1.57) * r.uniform(.6, 1.1)
                        p.grow(q, np.array([math.cos(a) * .8, math.sin(a) * .8, .85]), L, .02, 1, dict(wander=.13, lift=-.04, bark=(.2, .14, .11) if not gold else (.12, .09, .07), split=3, angle=.5, leaves=0 if not gold else 9, spread=.22, droop=.3, leaf=.05, palette=GOLD))
    elif kind == 'poplargold':
        q = np.zeros(3)
        for i in range(17):
            n = q + np.array([*r.normal(0, .03, 2), h * .055]); p.limb(q, n, .2 * (1 - i / 18), .2 * (1 - (i + 1) / 18), BARK, 7); q = n
            if i > 1:
                for _ in range(5): a = r.uniform(0, 6.28); p.grow(q, np.array([math.cos(a) * .3, math.sin(a) * .3, 1]), 2.3 * math.sin(min(1, (18 - i) / 11) * 1.57) * r.uniform(.8, 1.15), .035, 1, dict(wander=.08, lift=.06, bark=BARK, split=2, angle=.34, leaves=11, spread=.17, leaf=.065, palette=GOLD + [(.66, .42, .06)]))
    elif kind == 'youngpine':
        p.limb(np.zeros(3), UP * h * .97, .09, .015, (.16, .11, .07), 7)
        # Гілки сидять ярусами, по ярусу на рік: між ними просвіти, а кінчики дивляться вгору.
        def brush(q, m, count, size, tone):
            for _ in range(count):
                c = q + (m - q) * r.random(); t = (m - q) / (np.linalg.norm(m - q) + 1e-9); d = t * .7 + r.normal(0, .62, 3); d /= np.linalg.norm(d); e = c + d * size * r.uniform(.6, 1.15); s = np.cross(d, r.normal(size=3)); s *= .0115 / (np.linalg.norm(s) + 1e-9)
                p.quad([c - s, c + s, e + s * .4, e - s * .4], np.array(NEEDLES[r.integers(4)]) * tone * r.uniform(.7, 1.25))
        tiers = 12
        for i in range(tiers * 2):
            k = i / (tiers * 2); main = i % 2 == 0; z = h * (.05 + .88 * k ** .92); reach = (2.45 * (1 - k) ** .8 + .2) * (1 if main else .5)
            for b in range(7 if main else 4):
                a = b * 6.283 / 7 + i * .7 + r.normal(0, .2); LL = reach * r.uniform(.72, 1.1); n = max(4, int(LL / .2)); t = np.array([math.cos(a), math.sin(a), .12 + .5 * k]); q = UP * z
                for j in range(n):
                    t = t + UP * .55 * (j / n) ** 2 / n * 3; t /= np.linalg.norm(t); m = q + t * LL / n; p.limb(q, m, .016 * (1 - j / n) + .004, .016 * (1 - (j + 1) / n) + .004, (.17, .1, .055), 4); u = (j + 1) / n; tone = .5 + .75 * u
                    if u > .12: brush(q, m, 30, .15, tone)
                    if u > .3 and j < n - 1:
                        for sg in (-1, 1):
                            side = np.cross(t, UP) * sg * .75 + t * .7 + UP * .28; side /= np.linalg.norm(side); e = m + side * (.16 + .42 * (1 - u) * LL * .45) * r.uniform(.7, 1.15); p.limb(m, e, .006, .003, (.17, .1, .055), 3); brush(m, e, 34, .13, tone * 1.05)
                    q = m
        brush(UP * h * .9, UP * h * .99, 70, .13, 1.2)
    elif kind in ('brush', 'rowan'):
        o = dict(leaves=0, spread=.1, leaf=.04, palette=GOLD) if kind == 'brush' else dict(leaves=7, spread=.17, leaf=.055, palette=GOLD + [(.34, .3, .06), (.45, .1, .03)])
        for _ in range(17 if kind == 'brush' else 10): a = r.uniform(0, 6.28); s = r.uniform(.1, .7); p.grow(np.array([r.normal(0, w * .06), r.normal(0, .2), 0]), np.array([math.cos(a) * s, math.sin(a) * s, 1]), h * r.uniform(.42, .72), .024, 2, dict(wander=.12, lift=.02, bark=(.2, .13, .1) if kind == 'brush' else BARK, split=1 if kind == 'rowan' else 2, angle=.45, **o))
    elif kind == 'dock':
        # Торішній щавель і полин: темні стебла з насінням, найвиразніша риса цієї галявини.
        for _ in range(6):
            q = np.array([r.normal(0, w * .16), r.normal(0, .06), 0]); H = h * r.uniform(.5, .97); t = np.array([r.normal(0, .08), r.normal(0, .08), 1.0]); c = np.array([(.1, .045, .025), (.16, .09, .05), (.2, .13, .07)][r.integers(3)])
            for i in range(9):
                m = q + t * H / 9 + r.normal(0, .008, 3); p.limb(q, m, .006, .005, c, 4); q = m
                if i > 3:
                    for _ in range(16): p.leaf(q + r.normal(0, .03, 3) * np.array([1, 1, 1.8]), .013, c * r.uniform(.7, 1.5))
                    if r.random() < .6: a = r.uniform(0, 6.28); e = q + np.array([math.cos(a) * .12, math.sin(a) * .12, .16]); p.limb(q, e, .004, .003, c, 4); [p.leaf(q + (e - q) * r.random() + r.normal(0, .016, 3), .012, c * r.uniform(.7, 1.5)) for _ in range(22)]
    elif kind in ('straw', 'straw2', 'sedge'):
        # Торішня трава не стоїть, а лежить хвилями: стебло здіймається й падає набік.
        pal = [(.4, .29, .14), (.5, .38, .2), (.3, .21, .1), (.56, .45, .27), (.36, .22, .1)] if kind != 'sedge' else [(.1, .15, .035), (.14, .2, .05), (.08, .12, .03), (.2, .22, .07)]
        lean = dict(straw=.32, straw2=-.26, sedge=0)[kind]
        for _ in range(760 if kind != 'sedge' else 420):
            q = np.array([r.uniform(-.42, .42) * w, r.normal(0, .14), 0]); edge = 1 - (abs(q[0]) / w * 2.0) ** 2; L = r.uniform(.3, 1.0) * h * 1.15 * max(.25, edge); t = np.array([r.normal(lean, .34), r.normal(0, .3), 1.0]); g = np.array([t[0] * .42 + r.normal(0, .07), r.normal(0, .06), -r.uniform(.12, .5)]); c = np.array(pal[r.integers(len(pal))]) * r.uniform(.6, 1.15); wd = r.uniform(.003, .0065)
            for i in range(6):
                m = q + t / np.linalg.norm(t) * L / 6; m[2] = max(m[2], .012); t = t + g; s = np.array([0, 0, wd]) if abs(t[0]) > abs(t[2]) else np.array([wd, 0, 0]); p.quad([q - s, q + s, m + s * .8, m - s * .8], c * (.55 + .5 * min(1, m[2] / h * 1.6))); q = m
    elif kind == 'fern':
        # Віяло з кореня: кожен листок — довге перо, дрібні пір'їни по обидва боки.
        for i in range(17):
            u = i / 16 * 2 - 1; t = np.array([u * 1.25 + r.normal(0, .06), r.normal(0, .3), 1.15 - abs(u) * .5]); q = np.array([u * .05, 0, 0]); L = r.uniform(.8, 1.05) * h * 1.2; tone = r.uniform(.75, 1.2); n = 26
            for j in range(n):
                m = q + t / np.linalg.norm(t) * L / n; t = t + np.array([u * .035, 0, -.062]); along = (m - q) / np.linalg.norm(m - q); side = np.array([-along[2], 0, along[0]]); k = j / n; W = .15 * math.sin(min(1, k * 2.6 + .1) * 1.57) * (1 - k) ** .7
                p.quad([q - side * .003, q + side * .003, m + side * .003, m - side * .003], (.12, .16, .04))
                if j > 2:
                    for sg in (-1, 1): e = q + side * sg * W + along * W * .45; p.quad([q, q + along * L / n * .8, e + along * .006, e], np.array(SUMMER[r.integers(4)]) * tone * (.65 + .5 * k) * r.uniform(.85, 1.15))
                q = m
    elif kind in ('berry', 'heather'):
        for _ in range(110 if kind == 'berry' else 95):
            q = np.array([r.uniform(-.42, .42) * w, r.normal(0, .08), 0]); H = h * r.uniform(.45, .95) * (1 - (abs(q[0]) / w * 1.7) ** 2); t = np.array([r.normal(0, .3), r.normal(0, .3), 1.0])
            for i in range(7):
                m = q + t / np.linalg.norm(t) * H / 7; t = t + r.normal(0, .16, 3) * np.array([1, 1, 0]); p.limb(q, m, .0025, .002, (.12, .1, .05), 4); q = m
                if kind == 'berry':
                    if i > 0:
                        for _ in range(5): p.leaf(q + r.normal(0, .018, 3), .014 * r.uniform(.8, 1.2), np.array([(.09, .19, .05), (.13, .25, .06), (.07, .14, .04)][r.integers(3)]) * r.uniform(.7, 1.2))
                        if r.random() < .16: c = q + r.normal(0, .01, 3); [p.leaf(c + r.normal(0, .003, 3), .009, (.03, .04, .11)) for _ in range(7)]
                else:
                    for _ in range(9): p.leaf(q + r.normal(0, .012, 3), .011, np.array((.1, .16, .05) if i < 3 else [(.5, .16, .38), (.62, .26, .48), (.4, .1, .3)][r.integers(3)]) * r.uniform(.7, 1.15))
    elif kind == 'chanterelle':
        for x0, H, R in ((-.09, .16, .062), (.02, .22, .08), (.11, .13, .055), (-.02, .09, .04), (-.14, .08, .035)):
            c = np.array([x0, r.normal(0, .03), 0]); N = 18; prof = [(.16, 0), (.17, .3), (.24, .55), (.6, .8), (1, .97), (.86, 1.0), (.3, .9)]
            for (ra, za), (rb, zb) in zip(prof, prof[1:]):
                for k in range(N):
                    f = lambda j, rr, zz: c + np.array([math.cos(j / N * math.tau), math.sin(j / N * math.tau), 0]) * rr * R * (1 + (.12 * math.sin(j / N * math.tau * 3 + x0 * 40) if rr > .5 else 0)) + UP * (zz + (.09 * math.sin(j / N * math.tau * 4 + x0 * 60) if rr > .5 else 0)) * H
                    p.quad([f(k, ra, za), f(k + 1, ra, za), f(k + 1, rb, zb), f(k, rb, zb)], np.array((.85, .38, .03)) * r.uniform(.85, 1.1) * (.8 if .3 < zb < .97 else 1))


def heart(p, at, d, L, wide, color):
    """Широкий листок: дві половини вздовж жилки, кінчик звисає. Кожен — на своїй глибині, інакше сусіди мерехтять чорним."""
    r = p.r; at = at + np.array([0, r.uniform(-.09, .02), 0]); d = d / np.linalg.norm(d); e = np.array([-d[2], 0, d[0]]); drop = np.array([0, 0, -L]); y = np.array([0, 1.0, 0])
    mid = [at, at + d * L * .4 + drop * .04, at + d * L * .75 + drop * .16, at + d * L + drop * .4]
    for sg, tone in ((-1, .82), (1, 1.12)):
        rim = [at, at + d * L * .12 + e * sg * L * wide * .8 - y * .015, at + d * L * .42 + e * sg * L * wide + drop * .06 - y * .025, at + d * L * .78 + e * sg * L * wide * .52 + drop * .2 - y * .02, mid[3]]
        for q in ([mid[0], rim[1], rim[2], mid[1]], [mid[1], rim[2], rim[3], mid[2]], [mid[2], rim[3], mid[3]]): p.quad(q, np.array(color) * tone)


def sunflower(p, x0, h, size, face=0.0):
    """Сонях: стебло, серцеподібне листя, голівка з пелюстками навколо темного кошика."""
    r = p.r; q = np.array([x0, r.normal(0, .05), 0]); lean = r.normal(0, .05); n = 9
    for i in range(n):
        m = q + np.array([lean / n, 0, h / n]); p.limb(q, m, .02 * size, .016 * size, (.16, .26, .07), 6)
        if 0 < i < n - 1:
            for sg in (-1, 1): heart(p, m, np.array([sg, 0, r.uniform(-.1, .5)]), size * r.uniform(.24, .36) * (1.15 - .4 * i / n), .42, np.array(SUMMER[r.integers(4)]) * r.uniform(.75, 1.35))
        q = m
    c = q + np.array([face * .1 * size, -.06, 0]); R1, R2 = .1 * size, .21 * size
    for ring, tone in ((0, .8), (1, 1.05)):
        for i in range(21): a = (i + ring * .5) / 21 * math.tau + r.normal(0, .05); d = np.array([math.cos(a), 0, math.sin(a)]); e = np.array([-d[2], 0, d[0]]); L = R2 * r.uniform(.9, 1.1); y = np.array([0, -.012 * ring - .0011 * (i % 5), 0]); p.quad([c + d * R1 * .8 + y, c + d * (R1 + L) * .55 + e * L * .2 + y, c + d * L + y, c + d * (R1 + L) * .55 - e * L * .2 + y], np.array((.95, .56, .03)) * tone * r.uniform(.88, 1.08))
    for i in range(260): a = r.uniform(0, 6.28); d = R1 * math.sqrt(r.random()); u = np.array([c[0] + math.cos(a) * d, c[1] - .02 - i * .0002, c[2] + math.sin(a) * d]); s = .011 * size; tone = np.array((.1, .05, .02) if d < R1 * .6 else (.24, .12, .03)) * r.uniform(.7, 1.4); p.quad([u + [-s, 0, 0], u + [0, 0, -s], u + [s, 0, 0], u + [0, 0, s]], tone)


def village(p, kind, w, h):
    """Рослини Дитяток, яких немає в лісі."""
    r = p.r
    if kind in ('linden', 'lindengold'):  # одне дерево у дві пори: зерно те саме, інакше лише листя
        pal, n = (SUMMER, 19) if kind == 'linden' else ([(.42, .33, .06), (.52, .36, .05), (.3, .28, .06), (.58, .32, .04), (.22, .24, .06)], 13); q = np.zeros(3)
        for i in range(12):
            m = q + np.array([*r.normal(0, .04, 2), h * .068]); p.limb(q, m, .2 * (1 - i / 14), .2 * (1 - (i + 1) / 14), BARK, 7); q = m
            if i > 2:
                for _ in range(5): a = r.uniform(0, 6.28); p.grow(q, np.array([math.cos(a) * .85, math.sin(a) * .85, .7]), 3.5 * math.sin(min(1, (13 - i) / 7) * 1.57) * r.uniform(.75, 1.1), .045, 1, dict(wander=.12, lift=.03, bark=BARK, split=3, angle=.6, leaves=n, spread=.27, leaf=.085, palette=pal))
    elif kind == 'poplargreen':
        q = np.zeros(3)
        for i in range(17):
            n = q + np.array([*r.normal(0, .03, 2), h * .055]); p.limb(q, n, .2 * (1 - i / 18), .2 * (1 - (i + 1) / 18), BARK, 7); q = n
            if i > 1:
                for _ in range(5): a = r.uniform(0, 6.28); p.grow(q, np.array([math.cos(a) * .3, math.sin(a) * .3, 1]), 2.3 * math.sin(min(1, (18 - i) / 11) * 1.57) * r.uniform(.8, 1.15), .035, 1, dict(wander=.08, lift=.06, bark=BARK, split=2, angle=.34, leaves=15, spread=.17, leaf=.065, palette=SUMMER))
    elif kind == 'spruce':
        p.limb(np.zeros(3), UP * h * .97, .13, .015, (.13, .09, .06), 7); pal = [(.035, .075, .04), (.05, .095, .05), (.03, .06, .035), (.065, .11, .065)]
        for i in range(46):
            z = h * (.05 + .92 * i / 46); L = (w * .47) * (1 - i / 47) ** .9 + .12
            for _ in range(6): a = r.uniform(0, 6.28); p.grow(UP * z, np.array([math.cos(a), math.sin(a), -.12]), L * r.uniform(.8, 1.05), .018, 0, dict(wander=.05, lift=.05, bark=(.12, .08, .05), split=0, angle=.4, leaves=46, spread=.1, droop=.1, leaf=.04, palette=pal))
    elif kind in ('apple', 'lilac'):
        o = dict(wander=.16, lift=.0, bark=(.15, .12, .1), split=2, angle=.7, leaves=17, spread=.17, leaf=.05, palette=SUMMER)
        if kind == 'apple': p.limb(np.zeros(3), UP * h * .26, .12, .1, (.17, .14, .11), 7)
        for i in range(7 if kind == 'apple' else 13): a = i / 7 * math.tau + r.uniform(0, .5); k = .75 if kind == 'apple' else r.uniform(.12, .7); p.grow(UP * h * .24 if kind == 'apple' else np.array([r.normal(0, .25), r.normal(0, .2), 0]), np.array([math.cos(a) * k, math.sin(a) * k, 1]), h * r.uniform(.5, .66), .05, 2 if kind == 'apple' else 1, o)
        if kind == 'apple':
            for _ in range(46): a = r.uniform(0, 6.28); d = w * .4 * math.sqrt(r.random()); c = np.array([math.cos(a) * d, -w * .3, h * r.uniform(.36, .9)]); [p.leaf(c + r.normal(0, .012, 3), .042, np.array((.75, .07, .04) if r.random() < .75 else (.8, .5, .08)) * r.uniform(.8, 1.15)) for _ in range(14)]
    elif kind == 'wheat':
        for _ in range(420):
            q = np.array([r.uniform(-.48, .48) * w, r.normal(0, .12), 0]); L = h * r.uniform(.62, .95); lean = r.normal(.06, .06); c = np.array([(.62, .42, .13), (.72, .52, .2), (.52, .34, .1)][r.integers(3)]) * r.uniform(.8, 1.1); wd = .0035
            for i in range(4): m = q + np.array([lean * (i + 1) * .4, 0, L / 4]); s = np.array([wd, 0, 0]); p.quad([q - s, q + s, m + s, m - s], c * (.55 + .13 * i)); q = m
            for j in range(9): e = q + np.array([lean * j * .05, r.normal(0, .004), j * .011]); [p.leaf(e + np.array([sg * .006, 0, 0]), .011, c * r.uniform(.95, 1.25)) for sg in (-1, 1)]; p.quad([e, e + [.001, 0, 0], e + [.02 * r.choice([-1, 1]), 0, .05], e + [.018, 0, .05]], c * 1.1)
    elif kind in ('meadow', 'daisies'):
        for _ in range(520 if kind == 'meadow' else 330):
            q = np.array([r.uniform(-.44, .44) * w, r.normal(0, .12), 0]); L = h * r.uniform(.35, .95) * (1 - (abs(q[0]) / w * 1.7) ** 2); t = np.array([r.normal(0, .26), 0, 1.0]); g = np.array([r.normal(0, .07), 0, -.1]); c = np.array([(.14, .24, .05), (.2, .31, .07), (.1, .19, .04), (.3, .36, .1)][r.integers(4)]) * r.uniform(.7, 1.2); wd = r.uniform(.003, .0065)
            for i in range(5): m = q + t / np.linalg.norm(t) * L / 5; t = t + g; s = np.array([wd * (1 - i / 6), 0, 0]); p.quad([q - s, q + s, m + s * .8, m - s * .8], c * (.6 + .12 * i)); q = m
            if kind == 'daisies' and r.random() < .3:
                kd = r.integers(3); col = [(.92, .9, .84), (.75, .1, .04), (.2, .3, .75)][kd]; R1 = [.03, .034, .022][kd]
                for i in range(11): a = i / 11 * math.tau; d = np.array([math.cos(a), -.2, math.sin(a)]); e = np.array([-d[2], 0, d[0]]); p.quad([q, q + d * R1 * .6 + e * R1 * .3, q + d * R1, q + d * R1 * .6 - e * R1 * .3], np.array(col) * r.uniform(.85, 1.08))
                [p.leaf(q + r.normal(0, .003, 3) - [0, .012, 0], .009, (.85, .55, .05) if kd == 0 else (.06, .05, .05)) for _ in range(6)]
    elif kind == 'sunflower': sunflower(p, 0, h * .84, 1.25)
    elif kind == 'sunrow':
        for i, x0 in enumerate(np.linspace(-.43, .43, 8)): sunflower(p, x0 * w + r.normal(0, .04), h * r.uniform(.68, .86), r.uniform(.85, 1.05), r.normal(0, .5))
    elif kind == 'mallow':
        for x0, H, col in ((-.2, .8, (.78, .12, .26)), (.0, .97, (.88, .5, .56)), (.2, .7, (.5, .04, .1))):
            q = np.array([x0, r.normal(0, .03), 0]); n = 16
            for i in range(n):
                m = q + np.array([r.normal(0, .006), 0, h * H / n]); p.limb(q, m, .009, .007, (.16, .25, .08), 5); k = i / n
                if k < .55:
                    for sg in (-1, 1): heart(p, m, np.array([sg, 0, r.uniform(-.1, .7)]), .2 * (1.1 - k), .55, np.array(SUMMER[r.integers(4)]) * r.uniform(.8, 1.4))
                if k > .22:
                    c = m + np.array([r.choice([-1, 1]) * .035, -.03, 0]); R1 = .078 * (1.12 - k)
                    for j in range(7): a = j / 7 * math.tau; d = np.array([math.cos(a), 0, math.sin(a)]); e = np.array([-d[2], 0, d[0]]); z = np.array([0, -.0015 * j, 0]); p.quad([c + z, c + d * R1 * .8 + e * R1 * .5 + z, c + d * R1 + z, c + d * R1 * .8 - e * R1 * .5 + z], np.array(col) * r.uniform(.8, 1.12))
                    p.leaf(c - [0, .02, 0], .012, (.9, .75, .3))
                q = m


def tree(kind):
    if ATLAS != 'city': p = Plant(SEEDS[kind]); (wild if ATLAS == 'lis' else village)(p, kind, *CELLS[kind][4:]); return fit(p, *CELLS[kind][4:])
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
    return fit(p, w, h)


def fit(p, w, h):
    """Уся рослина мусить уміститись у клітинку: зрізана крона одразу видає картку."""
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


SHEET = 'leaves' if ATLAS == 'city' else f'leaves-{ATLAS}'
if NAMES:
    for kind in NAMES: shoot(kind)
else:
    atlas = np.zeros((SIZE, SIZE, 4))
    for kind, (x, y, w, h, *_) in CELLS.items():
        a = np.asarray(Image.open(OUT / f'plant-{kind}.png').convert('RGBA'), float); a[:, [0, -1], 3] = 0; a[0, :, 3] = 0; atlas[y:y + h, x:x + w] = a
        # Колір під прозорим беремо з найближчого листка, інакше по краях темна облямівка.
        solid = a[..., 3] > 90; i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); atlas[y:y + h, x:x + w, :3] = a[..., :3][i[0], i[1]]
    Image.fromarray(atlas.astype('uint8')).save(OUT / f'{SHEET}.webp', quality=74, method=6, exact=True, alpha_quality=70); json.dump({k: [v / SIZE for v in c[:4]] + list(c[4:]) for k, c in CELLS.items()}, open(OUT / f'{SHEET}.json', 'w'))
    print((OUT / f'{SHEET}.webp').stat().st_size >> 10, 'KB')
