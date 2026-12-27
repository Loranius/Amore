"""Докази й артефакт першої справи: афіша, квитанція, пелюстки, букет півоній.

    python tools/zone_assets/props.py <робоча тека>   →  props.npz
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from kit import Frame, Kit  # noqa: E402

OUT = Path(sys.argv[1]); PLACES = json.loads((Path(__file__).parent / '../../src/features/zone/locations/pripyat/places.json').read_text())
r = np.random.default_rng(21); V, F, C = [], [], []


def sheet(points, color):
    """Вигнута пелюстка: сітка точок, нормалі згладжено."""
    n, m, _ = points.shape; du = np.gradient(points, axis=0); dv = np.gradient(points, axis=1); nor = np.cross(du, dv); nor /= np.linalg.norm(nor, axis=2)[..., None] + 1e-9
    for i in range(n - 1):
        for j in range(m - 1):
            for tri in (((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1))):
                V.extend(points[q] for q in tri); F.extend(nor[q] for q in tri); C.extend(color[q] for q in tri)


def petal(center, axis, turn, open_, size, tint, glow):
    x = np.cross(axis, [.3, .2, 1.0]); x /= np.linalg.norm(x); y = np.cross(axis, x); out = x * math.cos(turn) + y * math.sin(turn); side = np.cross(axis, out)
    n, m = 5, 5; pts, col = np.zeros((n, m, 3)), np.zeros((n, m, 4)); wave = r.uniform(0, 6.28)
    for i in range(n):
        t = i / (n - 1); a = open_ * (.25 + .75 * t) ; along = axis * math.cos(a) + out * math.sin(a); base = center + along * size * t
        for j in range(m):
            s = (j / (m - 1) - .5) * 2; w = size * .62 * math.sin(.35 + t * 2.1); cup = -.32 * s * s * size * (1 - t * .3)
            ruffle = .07 * size * t * math.sin(s * 5 + wave)
            pts[i, j] = base + side * s * w + out * cup * math.cos(a) + axis * (ruffle + abs(cup) * math.sin(a) * .8)
            shade = .34 + .66 * t ** .8; col[i, j] = (*(np.array(tint) * shade * (1 - .1 * s * s)), glow * (.25 + .75 * t))
    sheet(pts, col)


def peony(center, axis, size, tint, glow=.5):
    axis = np.array(axis, float); axis /= np.linalg.norm(axis)
    for k, (count, op, sc) in enumerate(((5, .12, .62), (7, .42, .8), (8, .78, .95), (9, 1.12, 1.08), (8, 1.45, 1.15))):
        for i in range(count): petal(np.array(center) - axis * size * .3, axis, i / count * math.tau + k * .7 + r.normal(0, .1), op * r.uniform(.88, 1.12), size * sc * r.uniform(.92, 1.08), np.array(tint) * r.uniform(.88, 1.08) * (1.08 - k * .05), glow)


def tube(a, b, ra, rb, color, sides=9, bend=None):
    path = [np.array(a, float), *( [np.array(bend, float)] if bend is not None else []), np.array(b, float)]; rows = []
    for i, p in enumerate(path):
        t = path[min(i + 1, len(path) - 1)] - path[max(0, i - 1)]; t /= np.linalg.norm(t); x = np.cross(t, [.9, .1, .2]); x /= np.linalg.norm(x); y = np.cross(t, x); rad = ra + (rb - ra) * i / (len(path) - 1)
        rows.append([p + (x * math.cos(k / sides * math.tau) + y * math.sin(k / sides * math.tau)) * rad for k in range(sides + 1)])
    p = np.array(rows); sheet(p, np.broadcast_to(np.array([*color, 0]), (*p.shape[:2], 4)))


def leaf(at, d, size, tint):
    d = np.array(d, float); d /= np.linalg.norm(d); s = np.cross(d, [0, 0, 1.0]); s /= np.linalg.norm(s) + 1e-9; u = np.cross(s, d); n, m = 5, 3; p, c = np.zeros((n, m, 3)), np.zeros((n, m, 4))
    for i in range(n):
        t = i / (n - 1)
        for j in range(m): w = (j - 1) * size * .24 * math.sin(t * math.pi * .92 + .12); p[i, j] = np.array(at) + d * size * t + s * w + u * (-.3 * t * t * size + abs(j - 1) * .05 * size); c[i, j] = (*(np.array(tint) * (.6 + .4 * t)), .06)
    sheet(p, c)


bx, by, bz = PLACES['bouquet']; LEAD = (.36, .39, .42)
# Свинцеве відро: товсті стінки, два обручі
def turned(profile, color):
    k = 24; p = np.array([[(bx + rad * math.cos(i / k * math.tau), by + rad * math.sin(i / k * math.tau), bz + z) for i in range(k + 1)] for rad, z in profile]); c = np.zeros((*p.shape[:2], 4)); c[..., :3] = np.array(color); c[..., :3] *= (.7 + .3 * np.array([z / .42 for _, z in profile]))[:, None, None]; sheet(p, c)
turned([(.0, .01), (.17, .01), (.178, .03), (.2, .16), (.212, .17), (.212, .2), (.203, .21), (.222, .36), (.24, .375), (.24, .405), (.212, .405), (.2, .3), (0, .3)], LEAD)
# Трилисник на боці, зверненому до гостей
face = np.array([.534, -.845, 0]); side = np.array([.845, .534, 0]); mid = np.array([bx, by, bz + .105])
def disc(a0, a1, r0, r1, lift, color, n=9):
    p = np.zeros((2, n, 3)); c = np.zeros((2, n, 4)); c[..., :3] = color
    for i, rad in enumerate((r0, r1)):
        for j in range(n):
            t = a0 + (a1 - a0) * j / (n - 1); x, z = rad * math.cos(t), rad * math.sin(t); R = .19 + (z + .105) * .12 + lift; ang = x / R; p[i, j] = mid + (face * math.cos(ang) + side * math.sin(ang)) * R + np.array([0, 0, z])
    sheet(p, c)
disc(0, math.tau, 0, .082, .010, (.86, .66, .08), 25); disc(0, math.tau, 0, .015, .013, (.05, .05, .05), 13)
for i in range(3): a = math.pi / 6 + i * math.tau / 3; disc(a - math.pi / 6 + math.pi / 3, a + math.pi / 6 + math.pi / 3, .024, .07, .013, (.05, .05, .05))
PINKS = [(.82, .10, .26), (.88, .26, .40), (.70, .05, .16), (.92, .50, .54), (.84, .16, .34)]
heads = [(0, 0, .74, .125)] + [(.17 * math.cos(t), .17 * math.sin(t), .66, .115) for t in np.arange(5) / 5 * math.tau + .3] + [(.27 * math.cos(t), .27 * math.sin(t), .52, .1) for t in np.arange(5) / 5 * math.tau + .95]
for i, (x, y, z, s) in enumerate(heads):
    p = np.array([bx + x, by + y, bz + z]); tube([bx + x * .3, by + y * .3, bz + .28], p - np.array([0, 0, .03]), .008, .007, (.16, .26, .08), 6); peony(p, (x * 1.9, y * 1.9, .55), s, PINKS[i % 5])
for i in range(26): t = r.uniform(0, 6.28); d = r.uniform(.06, .16); leaf((bx + d * math.cos(t), by + d * math.sin(t), bz + r.uniform(.36, .5)), (math.cos(t), math.sin(t), r.uniform(.05, .8)), r.uniform(.15, .24), np.array((.14, .27, .07)) * r.uniform(.8, 1.3))
bouquet = len(V)
# Пелюстки: стежка від афіші та від машинки до колеса
def trail(a, b, n, spread):
    a, b = np.array(a, float), np.array(b, float)
    for i in range(n):
        q = a + (b - a) * (i / n) ** 1.0 + r.normal(0, spread, 2); petal(np.array([*q, .02]), np.array([r.normal(0, .3), r.normal(0, .3), 1]), r.uniform(0, 6.28), 1.3, r.uniform(.05, .075), PINKS[r.integers(5)], .85)
px, py = PLACES['poster']; cx, cy = PLACES['car']
trail((px + .3, py - .8), (PLACES['points']['terrace'][0] + 5, PLACES['points']['terrace'][1] + 5), 26, .5); trail((cx + 1, cy + .8), (-13, -52), 30, .5); trail((-13, -52), (9, -12), 34, .6); trail((9, -12), (3.2, -4.6), 26, .4)
for _ in range(30): t = r.uniform(0, 6.28); d = r.uniform(.28, .8); petal(np.array([bx + d * math.cos(t), by + d * math.sin(t), bz + .015]), np.array([0, 0, 1.0]), t, 1.35, .06, PINKS[r.integers(5)], .8)
# Дерев'яна рама афіші й папір квитанції — звичайні грані
k = Kit(5); along = np.array([.8255, .5646]); f = Frame((px - along[0] * .55, py - along[1] * .55), along)
for a in (0, 1.1): k.tube([f(a, 0, 0), f(a, .16, 1.95)], .03, 'metal', 5, (.5, .36, .24)); k.tube([f(a, .72, 0), f(a, .16, 1.9)], .025, 'metal', 5, (.42, .3, .2))
for z in (.62, 1.86): k.tube([f(0, .05 + (z - .6) * .07, z), f(1.1, .05 + (z - .6) * .07, z)], .028, 'metal', 5, (.5, .36, .24))
data = {'treasure/pos': np.array(V), 'treasure/nor': np.array(F), 'treasure/tint': np.array(C)}
P, N, T, U = [], [], [], []
for _, p, n, uv, c, g in k.faces:
    for j in range(1, len(p) - 1):
        for i in (0, j, j + 1): P.append(p[i]); N.append(n); T.append((*c, g)); U.append(uv[i])
data.update({'stand/pos': np.array(P), 'stand/nor': np.array(N), 'stand/tint': np.array(T), 'stand/uv': np.array(U)}); np.savez(OUT / 'props.npz', **data); print('букет', bouquet // 3, 'усього', len(V) // 3, 'трикутників')
