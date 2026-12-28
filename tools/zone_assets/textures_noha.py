"""Фактури коридору 217/2: обгоріла стіна, підлога в білому пилу, застигла маса, плитка цілого коридору.

    python tools/zone_assets/textures_noha.py <тека виходу>

Кольори сьогоднішніх знято на око з фотографії ДСП «Чорнобильська АЕС» (у репозиторії її нема).
"""
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

sys.path.insert(0, str(Path(__file__).parent))
from fabric import N, flat, grain, mix, noise, plates, save, smooth  # noqa: E402

SPAN = np.mgrid[0:N, 0:N]


def spots(sy, sx, seed):
    """Плями сталого розміру (сигми в пікселях), без шва на краях: витягнуті вниз — патьоки, рівні — лусочки."""
    a = nd.gaussian_filter(np.random.default_rng(seed).normal(size=(N, N)), (sy, sx), mode='wrap'); return (a - a.mean()) / a.std()


def bent(a, amount, seed): return nd.map_coordinates(a, [SPAN[0] + spots(22, 22, seed) * amount, SPAN[1] + spots(22, 22, seed + 1) * amount], order=1, mode='grid-wrap')


def soot():
    """Стіна, 4 м: бетон у кіптяві, патьоки вапна й іржі згори, відлущення до світлого."""
    c = flat((132, 124, 114)) + noise(1.9)[..., None] * 11 + noise(1.1)[..., None] * 4; c = mix(c, (58, 53, 51), .75 * smooth(noise(2.5), -.1, 1.6))
    for sy, sx, seed, color, lo, hi, k in ((150, 9, 1, (48, 43, 42), .5, 2.6, .55), (120, 5, 2, (112, 78, 52), .9, 2.6, .5), (110, 6, 3, (164, 160, 155), .9, 2.8, .5), (60, 2.2, 4, (40, 36, 35), 1.2, 2.8, .4), (70, 2, 5, (150, 141, 128), 1.4, 2.9, .45)): c = mix(c, color, k * smooth(bent(spots(sy, sx, seed), 6, seed + 40), lo, hi))
    peel = smooth(bent(spots(16, 14, 8), 9, 60) + .25 * spots(3, 3, 9), 1.85, 1.95); c = mix(c, (22, 19, 18), .7 * smooth(np.roll(peel, (5, -4), (0, 1)) - peel, .1, .8)); c = mix(c, (150, 140, 124), .8 * peel); c = mix(c, (120, 104, 84), .5 * peel * smooth(spots(9, 9, 10), 0, 1.2)); return mix(c, (24, 21, 20), .7 * plates(14, 2.4, 9))


def ash():
    """Підлога, 3 м: бурий намул, крихти й білі лусочки з тінню."""
    c = flat((92, 82, 71)) + noise(1.7)[..., None] * 9 + noise(.9)[..., None] * 4; c = mix(c, (48, 42, 38), .75 * smooth(noise(2.3), .0, 1.5)); c = mix(c, (146, 139, 130), .5 * smooth(noise(2.2), .3, 1.8))
    for size, lo, seed, color in ((9, 2.35, 11, (196, 190, 181)), (5, 2.35, 12, (222, 218, 211)), (2.6, 2.3, 13, (206, 200, 190)), (6, 2.35, 14, (38, 33, 31)), (3, 2.5, 15, (120, 74, 48))):
        flake = smooth(bent(spots(size, size * 1.2, seed), 5, seed + 30), lo, lo + .1); c = mix(c, (24, 21, 19), .75 * np.clip(np.roll(flake, (4, 4), (0, 1)) - flake, 0, 1)); c = mix(c, color, .92 * flake)
    return c


def corium():
    """Маса, u — довкола, v — згори вниз: бура кора дрібними складками, скляні ребра, руді латки, порох і крихти."""
    v = SPAN[0] / N; warp = spots(70, 110, 21) * .30 + spots(20, 50, 22) * .10; fold = (v * 11 + warp) % 1; fibre = spots(2.2, 26, 23) + .6 * spots(1.2, 12, 26)
    c = flat((92, 78, 67)) + noise(1.7)[..., None] * 8 + noise(1.0)[..., None] * 4; c = mix(c, (46, 40, 38), .8 * smooth(noise(2.3), -.3, 1.3)); c = c * (.74 + .34 * smooth(fold, .0, .8))[..., None]; c = mix(c, (24, 20, 19), .6 * (1 - smooth(fold, .02, .14)) * smooth(spots(30, 60, 27), -.6, .8))
    c = mix(c, (30, 26, 25), .5 * smooth(fibre, .5, 2.0)); c = mix(c, (146, 128, 108), .38 * smooth(-fibre, .7, 2.2)); c = mix(c, (150, 104, 62), .5 * smooth(noise(2.4), .5, 1.7)); shine = np.exp(-((fold - .86) / .06) ** 2) * smooth(spots(14, 40, 24), .5, 1.6); c = mix(c, (196, 192, 190), .55 * shine); c = mix(c, (14, 12, 12), .75 * plates(26, 3.0, 20))
    for size, lo, seed in ((5, 1.9, 25), (2.4, 2.2, 28)): dust = smooth(bent(spots(size, size * 1.5, seed), 6, seed + 45), lo, lo + .12); c = mix(c, (20, 17, 16), .6 * np.clip(np.roll(dust, (3, 3), (0, 1)) - dust, 0, 1)); c = mix(c, (190, 182, 170), .85 * dust)
    return mix(c, (168, 158, 145), .5 * smooth(noise(2.1), .7, 2.1))


def metlakh():
    """Метласька плитка, 1.6 м: дванадцять рядів бежевих, що четверта навскоси — теракотова."""
    n = 16; yy, xx = SPAN; s = N / n; i, j = (xx // s).astype(int), (yy // s).astype(int); r = np.random.default_rng(8); shade = r.uniform(.94, 1.05, (n, n))[j, i]; red = (((i + j) % 4 == 0) & ((i - j) % 4 == 0)); c = np.where(red[..., None], (150, 84, 60), (205, 188, 152)) * shade[..., None]
    d = np.minimum(np.minimum(xx % s, s - xx % s), np.minimum(yy % s, s - yy % s)); return mix(c + noise(1.5)[..., None] * 2.5, (126, 112, 92), 1 - smooth(d, 1.0, 2.6))


if __name__ == '__main__':
    OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
    for name, c, q in (('soot', grain(soot(), 4), 74), ('ash', grain(ash(), 5), 72), ('corium', grain(corium(), 4), 78), ('metlakh', grain(metlakh(), 2), 80)): save(c, OUT / f'{name}.webp', N, q)
    print({p.name: p.stat().st_size >> 10 for p in OUT.iterdir()})
