"""Дві картини для рами в коридорі: портрет і далека постать. Кадри знімає `scripts/live/zone-portrait.mjs`.

python portrait.py <тека з кадрами> <тека assets секретів>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SHOTS, OUT = Path(sys.argv[1]), Path(sys.argv[2])
SIZE = (420, 546)


def oil(image, radius=3):
    """Мазок: кожна точка бере середнє з найспокійнішого зі своїх чотирьох кутів (фільтр Кувахари)."""
    a = np.asarray(image, float); pad = np.pad(a, ((radius,) * 2, (radius,) * 2, (0, 0)), 'edge'); h, w, _ = a.shape
    best, calm = np.zeros_like(a), np.full((h, w), np.inf)
    for oy in (0, radius):
        for ox in (0, radius):
            tiles = np.stack([pad[oy + y:oy + y + h, ox + x:ox + x + w] for y in range(radius + 1) for x in range(radius + 1)])
            spread = tiles.var(0).sum(-1); take = spread < calm; best[take] = tiles.mean(0)[take]; calm[take] = spread[take]
    return best


empty = np.asarray(Image.open(SHOTS / 'empty.png').convert('RGB').resize(SIZE), float)
yy, xx = np.mgrid[0:SIZE[1], 0:SIZE[0]]
weave = 1 + .035 * np.sin(xx * 2.1) * np.sin(yy * 2.1)
for name, foot, tall, dim in (('bust', None, 505, .42), ('full', 455, 270, .85)):
    # Тло кадру зовсім чорне, а найтемніша ряса — ні: межу дає сама яскравість.
    shot = Image.open(SHOTS / f'{name}.png').convert('RGB'); key = Image.fromarray(((np.asarray(shot).max(-1) > 3) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(11)); shot.putalpha(key); shot = shot.crop(key.getbbox())
    shot = shot.resize((round(shot.width * tall / shot.height), tall), Image.LANCZOS)
    layer = Image.new('RGBA', SIZE); layer.paste(shot, ((SIZE[0] - shot.width) // 2, SIZE[1] - tall if foot is None else foot - tall))
    figure, mask = np.asarray(layer.convert('RGB'), float), np.asarray(layer.getchannel('A').filter(ImageFilter.GaussianBlur(1.2)), float)[..., None] / 255
    # Світло на портреті збоку: ліва половина лиця йде в тінь.
    side = np.clip(.62 + (xx - SIZE[0] * .42) / 170, .42, 1.12)[..., None] if foot is None else 1.0
    both = empty * dim * (1 - mask) + figure * side * mask
    both = oil(Image.fromarray(np.clip(both, 0, 255).astype('uint8')), 2 if foot is None else 1)
    # Старий лак: жовтить світле, густить кути.
    both = both * np.array([1.04, .93, .68]) + np.array([5, 3, 0]); fade = np.hypot((xx / SIZE[0] - .5) * 1.5, (yy / SIZE[1] - .45) * 1.35); both *= (1.08 - .75 * np.clip(fade - .25, 0, 1))[..., None] * weave[..., None]
    paw = (xx > 366) & (yy > 498) & (empty[..., 0] > 90); both[paw] = np.maximum(both, empty)[paw]
    target = OUT / {'bust': 'portrait.webp', 'full': 'distant.webp'}[name]; Image.fromarray(np.clip(both, 0, 255).astype('uint8')).save(target, quality=84, method=6); print(target.name, target.stat().st_size // 1024, 'КБ')
