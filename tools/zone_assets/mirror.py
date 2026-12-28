"""Відбитки для дзеркал трюмо: зі знімків гри — у дві картинки, тиху й цілу.

    node scripts/live/zone-mirror.mjs <тека знімків>
    python tools/zone_assets/mirror.py <тека знімків> <тека гри>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

SRC, GAME = Path(sys.argv[1]), Path(sys.argv[2]); r = np.random.default_rng(17)


def cloud(h, w, s): a = nd.gaussian_filter(r.normal(size=(h, w)), s, mode='wrap'); return a / a.std()


for epoch in ('now', 'then'):
    out = []
    for i in range(3):
        a = np.mean([np.asarray(Image.open(SRC / f'{epoch}-{i}-{k}.png').convert('RGB'), float) for k in range(12)], 0) / 255; h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]
        if epoch == 'now':
            # У тихому проході гра затемнює краї кадру; у дзеркалі їм не місце.
            q = ((xx + .5) / w - .5) ** 2 + ((yy + .5) / h - .5) ** 2; a = a / (1 - q * .55)[..., None]
        a = a[:, ::-1]
        if epoch == 'now':
            # Порох осів знизу, амальгама відійшла від країв чорними плямами, пара доріжок від крапель.
            dust = np.clip(.30 + .16 * cloud(h, w, 40) + .07 * cloud(h, w, 6) + .30 * (yy / h) ** 2, .08, .78)[..., None]; a = a * (1 - dust) + np.array((.36, .35, .31)) * dust
            edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / 42; rot = np.clip(.75 - edge + .55 * cloud(h, w, 9) + .3 * cloud(h, w, 3), 0, 1)[..., None]; a = a * (1 - rot) + np.array((.10, .085, .07)) * rot
            for _ in range(5): x = r.integers(20, w - 20); y = r.integers(0, h // 2); L = r.integers(h // 6, h // 2); m = np.exp(-((xx - x - 2 * np.sin(yy / 23)) / 2.2) ** 2) * ((yy > y) & (yy < y + L)); a = a * (1 - .28 * m[..., None])
        else: a = a * .94 + .012
        out.append(a)
    im = Image.fromarray((np.clip(np.concatenate(out, 1), 0, 1) * 255).astype('uint8')); im.save(GAME / f'mirror-{epoch}.webp', quality=80, method=6); print(epoch, im.size, (GAME / f'mirror-{epoch}.webp').stat().st_size >> 10, 'KB')
