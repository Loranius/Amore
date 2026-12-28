"""Вечір на площі: де стоять точки, мотузки з кадрами, гірлянди й лампи.

    python tools/zone_assets/evening.py <тека> plan
    python tools/zone_assets/evening.py <тека> pack <тека гри>

Місто те саме, що й у локації «Прип'ять» (ціле), своє тут лише світло. `plan`
пише `final/places.json` — з нього беруть місця і гра, і запікання
(`scene.py <тека> bake near|ground <зразків> dusk`). План: x — схід, y — північ.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = Path(sys.argv[1]); HERE = Path(__file__).parent; PLACES = HERE / '../../src/features/zone/locations/final/places.json'
START, WHEEL = np.array([36., -60.]), np.array([9.5, -31.])
AHEAD = (WHEEL - START) / np.linalg.norm(WHEEL - START); RIGHT = np.array([AHEAD[1], -AHEAD[0]]); LENGTH = float(np.linalg.norm(WHEEL - START))
RADIUS, PITCH, COLUMNS = 2.75, .76, 5


def at(along, side): return START + AHEAD * along + RIGHT * side
def near(p, digits=2): return [round(float(v), digits) for v in p]


def turned(center, turn, far): return center + (AHEAD * math.cos(turn) - RIGHT * math.sin(turn)) * far


def arc(center):
    """Мотузка дугою ліворуч від дороги, від ближчого краю до дальшого: з точки видно кожен кадр прямо. Праворуч попереду — колесо, його ніщо не затуляє."""
    out = []
    for i in range(-1, COLUMNS + 1):
        out.append(near(turned(center, math.radians(42) + (i + .5) * PITCH / RADIUS, RADIUS if 0 <= i < COLUMNS else RADIUS + .1), 3))
    return out


def lanterns():
    """Кольорові ліхтарики, що вже висять у цілому місті: їм бракує лише ореолів. [x, y, z, колір]."""
    paint = np.load(OUT / 'city-then.npz'); p, t = paint['near/paint/pos'], paint['near/paint/tint']; tones = ((.95, .86, .50), (.30, .62, .80), (1.0, .62, .20), (.95, .30, .20)); out = []
    for i, tone in enumerate(tones):
        q = p[(np.abs(t[:, :3] - tone).max(1) < .02) & (np.abs(t[:, 3] - .9) < .02)]
        while len(q): m = np.linalg.norm(q - q[0], axis=1) < .4; out.append([*near(q[m].mean(0)), i]); q = q[~m]
    return out


def plan():
    early, late = at(13.5, .0), at(26.5, .0); city = json.loads((OUT / 'city.json').read_text()); wheel = np.load(OUT / 'wheel.npz'); hub, rim = float(wheel['hub']), float(wheel['radius'])
    points = dict(evening=at(1.5, 0), early=early, late=late, glow=WHEEL)
    posts = dict(evening=at(5.4, .2), early=turned(early, math.radians(97), 2.25), late=turned(late, math.radians(97), 2.25), glow=WHEEL + AHEAD * 4.5 + RIGHT * .9)
    ropes = [arc(early), arc(late)]; poles = [[near(at(t, s)) for t in (-.5, 8, 16.5, 25, 33.5)] for s in (-3.9, 3.9)]
    lights = [[x + math.cos(yaw) * 1.8, y + math.sin(yaw) * 1.8, 7.5, 1100] for x, y, yaw in city['lamps']]
    for row in poles:
        for a, b in zip(row, row[1:]): lights += [[*(np.array(a) * (1 - t) + np.array(b) * t), 3.1, 34] for t in (.25, .75)]
    for rope in ropes: lights += [[*(np.array(rope[i]) * .9 + np.array(c) * .1), 2.75, 16] for c, i in zip([early if rope is ropes[0] else late] * 3, (1, 3, 5))]
    yaw = math.radians(32.3); lights += [[math.cos(a) * rim * math.cos(yaw), math.cos(a) * rim * math.sin(yaw), hub + math.sin(a) * rim, 620] for a in np.arange(12) / 12 * math.tau]
    PLACES.write_text(json.dumps(dict(points={k: near(v) for k, v in points.items()}, posts={k: near(v) for k, v in posts.items()}, ropes=ropes, poles=poles, lanterns=(hung := lanterns()), lights=[near(v) for v in lights]), indent=2) + '\n'); print(len(lights), 'ламп', len(hung), 'ліхтариків', near(points['early']), near(points['late']))


def pack(game):
    """Карта світла в тих самих каналах: червоний — небо, зелений — лампи, синій — відбите від них."""
    for target, size in (('near', 2048), ('ground', 2048)):
        a = np.load(OUT / f'light-{target}-dusk.npy'); lamp = nd.median_filter(a[..., 1], 3); soft = nd.gaussian_filter(nd.median_filter(a[..., 2], 3), .8)
        a = np.stack([nd.median_filter(a[..., 0], 3), lamp, soft * 2], 2); im = Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255).astype('uint8'))
        im.save(Path(game) / f'light-{target}.webp', quality=82, method=6); print(target, [tuple(np.round((a[..., i].mean(), a[..., i].max()), 3)) for i in range(3)], (Path(game) / f'light-{target}.webp').stat().st_size >> 10, 'KB')


if sys.argv[2] == 'plan': plan()
else: pack(sys.argv[3])
