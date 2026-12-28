"""Безшовні текстури Рудого лісу: кора, торішня трава, глиця, щебінь, дорога.

    python tools/zone_assets/textures_lis.py <тека виходу>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).parent))
import fabric  # noqa: E402
from fabric import N, R, flat, grain, mix, noise, plates, smooth, x, y  # noqa: E402

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)


def save(c, name, size=N, quality=80): fabric.save(c, OUT / f'{name}.webp', size, quality)


def blades(c, count, colors, length, spread, field, width=2):
    """Стебла за полем напрямку; що пізніше кинуте, то вище лежить."""
    im = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
    for i in range(count):
        px, py = R.random(2) * N; a = field[int(py), int(px)] + R.normal(0, spread); L = R.uniform(*length); bend = R.normal(0, .35); lift = .55 + .55 * i / count
        col = tuple(int(min(255, v)) for v in np.array(colors[R.integers(len(colors))]) * R.uniform(.72, 1.12) * lift)
        q = [(0, 0), (np.cos(a) * L * .5, np.sin(a) * L * .5), (np.cos(a) * L * .5 + np.cos(a + bend) * L * .5, np.sin(a) * L * .5 + np.sin(a + bend) * L * .5)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -L < px + ox < N + L and -L < py + oy < N + L: d.line([(px + ox + u, py + oy + v) for u, v in q], fill=col, width=width)
    return np.asarray(im, float)


# straw — 5 м: злежана торішня трава, крізь неї де-не-де зелене
swirl = noise(3.0) * 1.5
c = flat((96, 78, 52)) + noise(1.6)[..., None] * 10
c = blades(c, 21000, [(170, 144, 100), (190, 164, 118), (146, 118, 78), (206, 184, 140), (124, 96, 62)], (26, 74), .5, swirl)
c = mix(c, (92, 100, 48), .34 * smooth(noise(2.2), .9, 1.9)); c = mix(c, (74, 58, 40), .45 * smooth(noise(2.0), .8, 2.0))
save(grain(c, 5), 'straw', quality=74)

# needles — 5 м: бурий опад глиці, поверх нього мох подушками
c = flat((92, 66, 46)) + noise(1.5)[..., None] * 9
c = blades(c, 26000, [(140, 96, 60), (116, 76, 48), (160, 116, 74), (92, 62, 42)], (10, 22), 2.0, swirl)
moss = smooth(noise(2.3) + .25 * noise(1.2), .15, .6); green = flat((78, 100, 38)) + noise(1.2)[..., None] * 13 + noise(.3)[..., None] * 9
c = c * (1 - moss[..., None] * .9) + green * moss[..., None] * .9
c = blades(c, 1500, [(150, 108, 68), (110, 76, 50)], (10, 22), 2.0, swirl)
save(grain(c, 5), 'needles', quality=74)

# road — 9 м: старий сірий асфальт, латані тріщини; road2 — поки його щороку латали
c = flat((132, 131, 127)) + noise(1.5)[..., None] * 6 + noise(.2)[..., None] * 7
c = mix(c, (104, 102, 97), .5 * smooth(noise(2.4), .2, 1.6)); c = mix(c, (156, 148, 130), .4 * smooth(noise(2.3), 1.0, 2.0))
c = mix(c, (62, 61, 56), .8 * plates(16, 2.6, 16) * smooth(noise(2.6), -.6, .5))
save(grain(c, 10), 'road')
c = flat((94, 94, 96)) + noise(1.5)[..., None] * 4 + noise(.2)[..., None] * 7
save(grain(c, 9), 'road2', 512)


def cells(count, sx=1.0, sy=1.0, warp=0.0):
    """Комірки: відстань до найближчого краю та номер."""
    p = R.random((count, 2)) * N; tiled = np.concatenate([p + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)]); yy, xx = np.mgrid[0:N, 0:N]
    q = np.stack([(xx + noise(3.2) * warp) * sx, (yy + noise(3.2) * warp) * sy], -1).reshape(-1, 2); d, i = cKDTree(tiled * [sx, sy]).query(q, k=2)
    return (d[:, 1] - d[:, 0]).reshape(N, N), (i[:, 0] % count).reshape(N, N)


# gravel — 2 м: гранітний щебінь насипу, кожен камінь зі своїм світлим боком
gap, who = cells(1500); tone = R.normal(size=1500)[who]; high = nd.gaussian_filter(np.minimum(gap, 16), 1.2, mode='wrap'); lit = np.roll(high, 3, 0) - np.roll(high, -3, 0)
c = flat((142, 136, 128)) + (tone * 17)[..., None] + (high * 2.2 - lit * 4)[..., None] + np.array([5, 0, -5]) * (R.normal(size=1500)[who])[..., None]
c = mix(c, (52, 46, 40), .85 * (1 - smooth(gap, 1, 7))); c = mix(c, (112, 80, 56), .4 * smooth(noise(2.2), .3, 1.6))
save(grain(c, 5), 'gravel', 512)

# bark — 1.2 м: сосна — руді пластини, між ними глибокі поздовжні щілини
gap, who = cells(150, 1.0, .34, 12); tone = R.normal(size=150)[who]; flake, _ = cells(1100, 1.0, .5, 10)
c = flat((142, 104, 80)) + (tone * 13)[..., None] + noise(1.4, 1.6, .5)[..., None] * 9
c = mix(c, (112, 100, 90), .5 * smooth(noise(2.0), .1, 1.4)); c = mix(c, (100, 68, 50), .45 * (1 - smooth(flake, 1, 5)))
c = mix(c, (44, 30, 24), .92 * (1 - smooth(gap, 3, 15)))
save(grain(c, 6), 'bark', 512)

# birch — 1 м: біла кора, темні риски, чорні ромби старих гілок
c = flat((222, 217, 206)) + noise(1.8, .5, 2.0)[..., None] * 7; c = mix(c, (188, 168, 146), .5 * smooth(noise(2.0, .5, 2.4), .7, 2.0))
im = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
for _ in range(330):
    px, py, L, w = R.random() * N, R.random() * N, R.uniform(12, 88), R.uniform(2, 6); tone = int(R.uniform(40, 108))
    for ox in (-N, 0, N): d.ellipse((px + ox - L / 2, py - w / 2, px + ox + L / 2, py + w / 2), fill=(tone, int(tone * .92), int(tone * .85)))
for _ in range(9):
    px, py, s = R.uniform(120, N - 120), R.uniform(80, N - 80), R.uniform(26, 58)
    d.polygon([(px - s * 1.5, py + s * .34), (px, py - s * .6), (px + s * 1.5, py + s * .34), (px, py + s * .5)], fill=(40, 34, 32))
c = nd.gaussian_filter(np.asarray(im, float), (1.0, 1.4, 0), mode='wrap'); save(grain(c, 5), 'birch', 512)

# wood — 2 м: шпали, пень, лісові таблиці: волокна вздовж U
c = flat((150, 128, 104)) + noise(1.6, 3.2, .16)[..., None] * 13 + noise(1.0, 4.0, .1)[..., None] * 6
c = mix(c, (70, 54, 42), .75 * smooth(noise(1.9, 5.0, .12), 1.0, 1.8)); c = mix(c, (112, 104, 92), .45 * smooth(noise(2.2), .3, 1.5))
save(grain(c, 5), 'wood', 512)
print('ok', sum((OUT / f'{n}.webp').stat().st_size for n in ('straw', 'needles', 'road', 'road2', 'gravel', 'bark', 'birch', 'wood')) >> 10, 'KB')
