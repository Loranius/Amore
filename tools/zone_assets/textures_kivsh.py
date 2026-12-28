"""Безшовні текстури ківша: лісова підстилка з торішнім листям і облізла жовта фарба грейфера.

    python tools/zone_assets/textures_kivsh.py <тека виходу>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, str(Path(__file__).parent))
import fabric  # noqa: E402
from fabric import N, R, flat, grain, mix, noise, smooth  # noqa: E402

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)


def scatter(c, count, draw, reach):
    """Кидає дрібне на плитку так, щоб через край воно переходило на другий бік."""
    im = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
    for i in range(count):
        px, py = R.random(2) * N; put = draw(i / count)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -reach < px + ox < N + reach and -reach < py + oy < N + reach: put(d, px + ox, py + oy)
    return np.asarray(im, float)


def leaf(k):
    """Березовий чи осиковий листок: темний край, світла жилка."""
    size = R.uniform(4, 8.5); a = R.uniform(0, 6.28); wide = R.uniform(.3, .85); lobes = R.uniform(.72, 1.12, 8); tone = np.array([(142, 112, 90), (118, 88, 70), (160, 134, 112), (100, 78, 64), (134, 118, 104), (156, 116, 82)][R.integers(6)]) * R.uniform(.7, 1.08) * (.62 + .42 * k)
    ca, sa = np.cos(a), np.sin(a); ring = [(np.cos(t) * size * q * (1 - .16 * np.cos(t)), np.sin(t) * size * wide * q * (1 - .35 * np.cos(t))) for t, q in zip(np.linspace(0, 6.28, 9)[:-1], lobes)]
    def put(d, x, y):
        q = [(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in ring]; d.polygon([(u + 1.5, v + 2) for u, v in q], fill=(38, 31, 26)); d.polygon(q, fill=tuple(int(v) for v in np.clip(tone, 0, 255))); d.line([(x - ca * size, y - sa * size), (x + ca * size, y + sa * size)], fill=tuple(int(v) for v in np.clip(tone * 1.12, 0, 255)), width=1)
    return put


def needle(k):
    a, L = R.uniform(0, 6.28), R.uniform(8, 20); tone = tuple(int(v) for v in np.array([(122, 84, 54), (96, 66, 44), (142, 104, 68)][R.integers(3)]) * R.uniform(.7, 1.1))
    return lambda d, x, y: d.line([(x, y), (x + np.cos(a) * L, y + np.sin(a) * L)], fill=tone, width=1)


# litter — 5 м: темний ґрунт, глиця, торішнє листя, мох лише острівцями
c = flat((66, 53, 43)) + noise(1.7)[..., None] * 11 + noise(.5)[..., None] * 6
c = scatter(c, 9000, needle, 24)
moss = smooth(noise(2.4) + .3 * noise(1.3), 1.0, 1.7); c = c * (1 - moss[..., None] * .85) + (flat((84, 96, 38)) + noise(1.1)[..., None] * 15) * moss[..., None] * .85
c = scatter(c, 4600, leaf, 18)
c = mix(c, (52, 42, 35), .5 * smooth(noise(2.5), .5, 1.8))
c = c * 1.28 + 4
fabric.save(grain(c, 5), OUT / 'litter.webp', quality=72)

# grab — 1.6 м: жовта емаль, під нею біла ґрунтовка, під нею іржа; патьоки вниз
rust = flat((112, 62, 38)) + noise(1.8)[..., None] * 16 + noise(.6)[..., None] * 12; rust = mix(rust, (58, 34, 26), .6 * smooth(noise(2.0), .3, 1.6)); rust = mix(rust, (160, 92, 48), .5 * smooth(noise(1.6), .7, 1.8))
white = flat((206, 198, 180)) + noise(1.8)[..., None] * 8; white = mix(white, (156, 128, 100), .55 * smooth(noise(1.9, .5, 2.4), .4, 1.7))
yellow = flat((204, 158, 66)) + noise(1.9)[..., None] * 10; yellow = mix(yellow, (182, 128, 56), .5 * smooth(noise(2.0, .5, 2.2), .2, 1.6))
wear = noise(2.0) + .42 * noise(1.1) + .16 * noise(.4); primer = noise(2.1) + .4 * noise(1.0)
bare = smooth(wear, 1.0, 1.12); chipped = smooth(primer, -.42, -.32)
c = yellow * (1 - chipped[..., None]) + white * chipped[..., None]
# Край кожної латки фарби відстав і кидає тоненьку тінь.
edge = np.clip(np.roll(chipped, 2, 0) - chipped, 0, 1); c = mix(c, (92, 66, 40), .6 * edge)
c = c * (1 - bare[..., None]) + rust * bare[..., None]; edge = np.clip(np.roll(bare, -2, 0) - bare, 0, 1); c = mix(c, (60, 36, 24), .7 * edge)
drip = nd.gaussian_filter1d(np.maximum(0, smooth(wear, .78, 1.15)), 46, axis=0, mode='wrap'); drip *= .5 + .5 * np.clip(noise(1.2, 3.4, .12), -1, 1); c = mix(c, (132, 74, 40), np.clip(drip * 1.5, 0, .62))
c = mix(c, (150, 156, 140), .6 * smooth(noise(1.0) + .5 * noise(2.2), 1.7, 2.3))
fabric.save(grain(c, 5), OUT / 'grab.webp', quality=78)
