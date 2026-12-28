"""Фактури фотоательє: намальоване тло (`backdrop`, сьогодні `backdrop2`) і аркуш кадрів для відбитків (`shots`).

    python tools/zone_assets/textures_labor.py <тека виходу> <тека кадрів>

Кадри для `shots` знімає сама гра: `node scripts/live/zone-frames.mjs <тека кадрів>`.
Комірки 4×4: дев'ять артефактів, п'ять краєвидів, чистий папір і засвічений.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, str(Path(__file__).parent))
from fabric import N, flat, grain, mix, noise, plates, save, smooth  # noqa: E402

YY, XX = np.mgrid[0:N, 0:N] / N
SHOTS = 'dyt-kit lis-cream kiv-laser pripyat-bouquet kva-dresser laz-mask shc-remote noh-cream rea-perfume gate rails clock north buttress'.split()
W, H = 240, 300


def drawn(paint, soft):
    im = Image.new('L', (N * 2, N * 2), 0); paint(ImageDraw.Draw(im), 2 * N); return nd.gaussian_filter(np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255, soft)


def wheel(d, s):
    """Силует колеса огляду далеко на обрії — впізнаваний, але мальований."""
    x, y, r = .30 * s, .40 * s, .145 * s; w = int(.0042 * s)
    d.ellipse((x - r, y - r, x + r, y + r), outline=255, width=w); d.ellipse((x - r * .86, y - r * .86, x + r * .86, y + r * .86), outline=255, width=w)
    for i in range(20):
        a = i / 20 * np.pi * 2; c, q = np.cos(a), np.sin(a); d.line((x, y, x + c * r, y + q * r), fill=255, width=max(1, w // 2)); b = .012 * s; d.pieslice((x + c * r - b, y + q * r - b * .4, x + c * r + b, y + q * r + b * 1.6), 180, 360, fill=255); d.rectangle((x + c * r - b, y + q * r + b * .7, x + c * r + b, y + q * r + b * 1.3), fill=255)
    for q in (-.62, .62): d.line((x, y, x + q * r, y + r * 1.42), fill=255, width=w * 2)


def backdrop():
    """Полотно, 3 м завширшки: вечірнє небо пензлем, далекі дерева, колесо й світла підлога, якою полотно сходить униз."""
    sky = np.stack([np.interp(YY, (0, .30, .52), v) for v in ((86, 196, 246), (128, 166, 206), (168, 142, 160))], 2); cloud = smooth(nd.gaussian_filter(noise(2.5, 2.2, 1), 2) + .4 * np.sin(YY * 9 + 1), .2, 1.7) * smooth(YY, .56, .40)
    c = mix(sky, (252, 226, 200), .72 * cloud); c = mix(c, (150, 122, 150), .30 * np.roll(cloud, 14, 0) * (1 - cloud)); c = mix(c, (118, 98, 120), .55 * drawn(wheel, 1.4))
    line = .485 + .012 * nd.gaussian_filter1d(noise(2.0)[7], 4) - .030 * np.abs(np.sin(XX[0] * 41 + 3 * np.sin(XX[0] * 13))) ** .5 * (.4 + .6 * np.abs(np.sin(XX[0] * 9 + 1))); trees = smooth(YY, line - .005, line + .012); c = mix(c, (92, 108, 88), .92 * trees); c = mix(c, (134, 142, 98), .5 * trees * smooth(noise(2.0, 1, 2), .2, 1.5))
    ground = smooth(YY, .565, .60); c = c * (1 - ground[..., None]) + np.stack([np.interp(YY, (.56, .75, 1), v) for v in ((196, 206, 188), (178, 184, 166), (152, 154, 138))], 2) * ground[..., None]
    c = c + (noise(1.2, 1, 5)[..., None] * 3 + noise(1.6)[..., None] * 4); edge = np.minimum(XX, 1 - XX); return c * (.80 + .20 * smooth(edge, 0, .3))[..., None]


def old(c):
    """Те саме полотно сьогодні: вигоріло, стекли патьоки, фарба пішла дрібною сіткою."""
    grey = c.mean(2, keepdims=True); c = (c * .40 + grey * .60) * .74 + np.array((26, 22, 14)); run = smooth(noise(2.2, 1, .10), .5, 2.0) * smooth(YY, 1.0, .1); c = mix(c, (88, 74, 52), .60 * run); c = mix(c, (70, 60, 46), .75 * smooth(noise(2.4), .7, 1.9))
    c = mix(c, (196, 190, 172), .70 * smooth(noise(1.6), 1.7, 1.95)); return mix(c, (58, 50, 40), .5 * plates(120, 2.2, 5))


def shots(folder):
    im = Image.new('RGB', (W * 4, H * 4), (238, 234, 222)); r = np.random.default_rng(4)
    for i, name in enumerate(SHOTS): im.paste(Image.open(folder / f'{name}.png').convert('RGB').resize((W, H), Image.LANCZOS), (i % 4 * W, i // 4 * H))
    fog = np.clip(np.array((206, 196, 172)) + nd.gaussian_filter(r.normal(size=(H, W)), 24)[..., None] * 700 + r.normal(size=(H, W, 1)) * 3, 60, 236); im.paste(Image.fromarray(fog.astype('uint8')), (3 * W, 3 * H)); return im


if __name__ == '__main__':
    OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True); c = backdrop(); save(grain(c, 2), OUT / 'backdrop.webp', N, 80); save(grain(old(c), 4), OUT / 'backdrop2.webp', N, 72); shots(Path(sys.argv[2])).save(OUT / 'shots.webp', quality=82, method=6)
    print({p.name: p.stat().st_size >> 10 for p in OUT.iterdir()})
