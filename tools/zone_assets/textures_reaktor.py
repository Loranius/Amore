"""Фактури реактора: опалубка саркофага, облицювання арки, панелі блока — цілі й старі, бетонна підлога.

    python tools/zone_assets/textures_reaktor.py <тека виходу>

Кольори опалубки знято на око з фотографії «Укриття» (у репозиторії її нема).
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from fabric import N, flat, grain, mix, noise, plates, save, smooth, x, y  # noqa: E402
from textures_noha import bent, spots  # noqa: E402


def seam(v, n, half):
    """Шов кожну n-ну частку плитки; `half` — півширини в частках плитки."""
    d = np.minimum((v * n) % 1, 1 - (v * n) % 1) / n; return 1 - smooth(d, half * .4, half)


def bolts(n, places, r):
    """Кружки в кожній з n×n клітинок: (u, v) у частках клітинки, радіус — у частках плитки."""
    u, v = (x * n) % 1, (y * n) % 1; d = np.min([np.hypot(u - a, v - b) for a, b in places], axis=0) / n; return smooth(d, r * 1.1, r * .8)


def drips(c, runs):
    for sy, sx, seed, color, lo, hi, k in runs: c = mix(c, color, k * smooth(bent(spots(sy, sx, seed), 3, seed + 40), lo, hi))
    return c


def form():
    """Опалубка, 6 м: сталеві щити по 3 м, болти, вапняні патьоки, іржа зі швів."""
    r = np.random.default_rng(4); cell = (np.floor(x * 2).astype(int) + 2 * np.floor(y * 2).astype(int)); c = flat((128, 139, 144)) + r.uniform(-9, 9, 4)[cell][..., None] + noise(1.8)[..., None] * 6 + noise(1.1)[..., None] * 3
    c = drips(c, ((120, 10, 51, (84, 93, 97), .5, 2.4, .6), (150, 6, 52, (176, 182, 182), .8, 2.4, .55), (90, 4, 53, (122, 74, 48), 1.3, 2.7, .7), (60, 2.2, 54, (62, 66, 68), 1.2, 2.8, .45)))
    edge = np.maximum(seam(x, 2, .0055), seam(y, 2, .0055)); lip = np.maximum(seam(x, 2, .013), seam(y, 2, .013)); c = mix(c, (158, 166, 168), .35 * lip); c = mix(c, (110, 66, 42), .5 * lip * smooth(spots(26, 26, 55), .5, 1.6)); c = mix(c, (40, 43, 45), .85 * edge)
    for i in (.33, .67): c = mix(c, (102, 111, 115), .45 * (1 - smooth(np.abs((y * 2) % 1 - i) / 2, .002, .006)))
    dots = [(a, b) for a in (.17, .5, .83) for b in (.17, .5, .83)]; c = mix(c, (70, 76, 79), .6 * bolts(2, dots, .0125)); c = mix(c, (30, 32, 34), .9 * bolts(2, dots, .0065)); return c


def skin():
    """Облицювання арки зсередини, 8 м: нержавні листи по 2×4 м, матові, трохи різні."""
    r = np.random.default_rng(6); cell = np.floor(x * 4).astype(int) + 4 * np.floor(y * 2).astype(int); c = flat((176, 180, 183)) + r.uniform(-7, 7, 8)[cell][..., None] + noise(1.9)[..., None] * 3
    c = c + (spots(1.2, 60, 61) * 2.2)[..., None]; c = mix(c, (206, 210, 213), .4 * np.maximum(seam(x, 4, .0045), seam(y, 2, .0045))); c = mix(c, (92, 97, 102), .8 * np.maximum(seam(x, 4, .0016), seam(y, 2, .0016)))
    edge = np.minimum((x * 4) % 1, 1 - (x * 4) % 1) / 4; row = np.abs((y * 16) % 1 - .5) / 16; return mix(c, (120, 124, 128), .55 * smooth(np.hypot(edge - .009, row), .0032, .002))


def face(old):
    """Стіна блока, 6 м: довгі панелі по 1.5 м заввишки."""
    r = np.random.default_rng(8); c = flat((168, 166, 158) if old else (196, 197, 193)) + r.uniform(-1, 1, 4)[np.floor(y * 4).astype(int)][..., None] * (6 if old else 6) + noise(1.8)[..., None] * (7 if old else 2.5)
    if old: c = drips(c, ((130, 9, 71, (104, 101, 93), .3, 2.2, .7), (80, 4, 72, (72, 70, 66), .9, 2.6, .6), (70, 3.5, 73, (128, 88, 60), 1.4, 2.8, .6))); c = mix(c, (58, 56, 52), .7 * plates(18, 2.0, 8) * smooth(noise(2.6), .3, 1.1)); c = mix(c, (118, 104, 88), .8 * smooth(spots(9, 13, 74) + 2.2 * seam(y, 4, .02), 2.7, 2.9))
    c = mix(c, (240, 239, 233) if not old else (184, 182, 174), .5 * (seam(y + .004, 4, .003))); return mix(c, (74, 72, 68) if old else (112, 113, 111), .85 * np.maximum(seam(y, 4, .0036), seam(x, 1, .0028)))


def floor():
    """Підлога під аркою, 6 м: шліфований бетон, шви на 3 м, сліди коліс і вологі плями."""
    c = flat((140, 140, 137)) + noise(1.8)[..., None] * 6 + noise(1.0)[..., None] * 3; c = mix(c, (104, 104, 102), .5 * smooth(noise(2.4), .1, 1.8)); c = mix(c, (166, 165, 160), .4 * smooth(noise(2.2), .4, 1.9))
    c = mix(c, (90, 90, 88), .4 * smooth(bent(spots(7, 190, 81), 3, 120), .9, 2.6)); c = mix(c, (84, 82, 78), .35 * smooth(bent(spots(26, 30, 82), 9, 124), 1.7, 2.1)); return mix(c, (52, 52, 51), .85 * np.maximum(seam(x, 2, .0026), seam(y, 2, .0026)))


if __name__ == '__main__':
    OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
    for name, c, size, q in (('form', grain(form(), 4), N, 74), ('skin', grain(skin(), 1.5), 512, 78), ('face', grain(face(False), 1.5), 512, 80), ('faceold', grain(face(True), 4), N, 70), ('floor', grain(floor(), 4), N, 70)): save(c, OUT / f'{name}.webp', size, q)
    print({p.name: p.stat().st_size >> 10 for p in OUT.iterdir()})
