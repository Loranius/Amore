"""Безшовні текстури «Зони» — усе намальовано кодом, жодного чужого фото.

    python tools/zone_assets/textures.py <тека виходу>

Шум рахується через FFT, тому краї кожної плитки сходяться самі. Числа поруч
із назвами — скільки метрів світу накриває одна плитка (`SIZES` у city.py).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from scipy.spatial import cKDTree

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
N = 1024
R = np.random.default_rng(7)


def noise(power=2.0, ax=1.0, ay=1.0, n=N):
    f = np.fft.fftfreq(n) * n
    x, y = np.meshgrid(f * ax, f * ay)
    r = np.hypot(x, y); r[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(R.normal(size=(n, n))) * r ** (-power / 2)).real
    a -= a.mean()
    return a / a.std()


def smooth(a, low, high):
    t = np.clip((a - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def flat(c, n=N):
    return np.ones((n, n, 3)) * np.array(c, float)


def mix(c, color, mask):
    return c * (1 - mask[..., None]) + np.array(color, float) * mask[..., None]


def plates(count, width, warp):
    """Тріщини між шматками, на які розламалась поверхня."""
    p = R.random((count, 2)) * N
    tiled = np.concatenate([p + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    yy, xx = np.mgrid[0:N, 0:N]
    q = np.stack([xx + noise(2.4) * warp, yy + noise(2.4) * warp], -1).reshape(-1, 2)
    d, _ = cKDTree(tiled).query(q, k=2)
    return 1 - smooth((d[:, 1] - d[:, 0]).reshape(N, N), width * .3, width)


def save(c, name, size=N, quality=80):
    im = Image.fromarray(np.clip(c, 0, 255).astype('uint8'))
    if im.width != size: im = im.resize((size, size), Image.LANCZOS)
    im.save(OUT / f'{name}.webp', quality=quality, method=6)


def grain(c, amount): return c + R.normal(size=(N, N, 1)) * amount


y, x = np.mgrid[0:N, 0:N] / N

# panel — 4 м: світлі плити облицювання зі швами щометра й патьоками
c = flat((181, 178, 167)) + noise(1.6)[..., None] * 6 + noise(.6)[..., None] * 3
cell = np.floor(x * 4)
c += (np.array([3, -5, 5, -2])[cell.astype(int) % 4])[..., None]
c = mix(c, (112, 106, 92), .55 * smooth(noise(1.9, .16, 2.6), .45, 2.0))
c = mix(c, (140, 130, 106), .38 * smooth(noise(2.6), .4, 1.6))
c = mix(c, (84, 80, 70), .35 * smooth(noise(2.2, .1, 3.0), 1.3, 2.4))
seam = np.minimum((x * 4) % 1, 1 - (x * 4) % 1) / 4
c = mix(c, (92, 89, 81), .75 * (1 - smooth(seam, .0008, .0032)))
c = mix(c, (92, 88, 80), .7 * (1 - smooth(np.minimum(y, 1 - y), .0008, .0032)))
chip = smooth(noise(2.2) - seam * 34, 1.55, 1.75)
c = mix(c, (128, 112, 92), .85 * chip)
c = mix(c, (76, 72, 65), .5 * plates(26, 2.2, 8) * smooth(noise(2.6), .6, 1.2))
save(grain(c, 3), 'panel')

# concrete — 4 м: сирий бетон, темні потоки, трохи моху
c = flat((136, 133, 123)) + noise(1.8)[..., None] * 9 + noise(.4)[..., None] * 5
c = mix(c, (74, 73, 65), .62 * smooth(noise(1.9, .2, 2.4), .3, 1.9))
c = mix(c, (100, 106, 74), .34 * smooth(noise(2.4), 1.0, 2.0))
c = mix(c, (120, 80, 54), .35 * smooth(noise(2., .15, 2.8), 1.6, 2.5))
c = mix(c, (58, 56, 51), .7 * plates(40, 2.6, 9) * smooth(noise(2.6), .3, 1.0))
save(grain(c, 4), 'concrete')

# asphalt — 9 м: потрісканий, мох і земля в тріщинах
c = flat((143, 139, 132)) + noise(1.7)[..., None] * 7
c = mix(c, (92, 90, 84), .5 * smooth(noise(2.5), .2, 1.6))
c = mix(c, (146, 132, 106), .38 * smooth(noise(2.3), 1., 2))
big = plates(8, 6, 18) * smooth(noise(2.6), -1.5, -.5)
fine = plates(130, 3.6, 9) * smooth(noise(2.8), .3, 1.1)
moss = smooth(nd.gaussian_filter(big, 8, mode='wrap') * 2.3 + .24 * noise(1.5), .42, .95)
c = mix(c, (94, 102, 58), .75 * moss)
c = mix(c, (46, 47, 38), .88 * np.maximum(big, fine * .85))
save(grain(c, 9), 'asphalt')

# soil — 5 м: торішнє листя, мох, земля
c = flat((102, 98, 66)) + noise(1.5)[..., None] * 12
c = mix(c, (92, 108, 50), .82 * smooth(noise(2.1), -.8, .7))
c = mix(c, (70, 60, 46), .6 * smooth(noise(1.9), .7, 1.8))
im = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
for _ in range(3000):
    px, py, r, a = R.random() * N, R.random() * N, R.uniform(4, 9), R.uniform(0, 3.14)
    col = np.array([(142, 112, 70), (116, 86, 54), (160, 134, 88), (108, 116, 62), (90, 72, 50)][R.integers(5)]) * R.uniform(.75, 1.12)
    u = np.array([np.cos(a), np.sin(a)]) * r; v = np.array([-u[1], u[0]]) * .5
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            p = np.array([px + ox, py + oy])
            if -12 < p[0] < N + 12 and -12 < p[1] < N + 12:
                d.polygon([tuple(p - u), tuple(p + v), tuple(p + u), tuple(p - v)], fill=tuple(int(k) for k in col))
save(grain(np.asarray(im, float), 5), 'soil')

# brick — 2.4 м: світла цегла, з якої обвалилось облицювання
im = Image.new('RGB', (N, N), (118, 108, 94)); d = ImageDraw.Draw(im); h = N / 32; w = N / 10
for r in range(32):
    for k in range(-1, 11):
        bx = k * w + (r % 2) * w / 2; t = R.normal()
        base = (166, 146, 116) if R.random() < .82 else (146, 104, 80)
        for o in (0, N) if k < 0 else (0,):
            d.rectangle((bx + 2 + o, r * h + 2, bx + w - 2 + o, r * h + h - 3), fill=tuple(int(v + t * 10) for v in base))
c = np.asarray(im, float) + noise(1.2)[..., None] * 9
c = mix(c, (84, 80, 66), .6 * smooth(noise(2.4), .2, 1.6))
c = mix(c, (182, 176, 160), .8 * smooth(noise(2.5), .85, 1.05))
c = mix(c, (92, 100, 62), .4 * smooth(noise(2.3), .9, 1.8))
save(grain(c, 4), 'brick')

# metal — 2 м: облізла фарба (світла: колір дає вершина) й іржа
c = flat((206, 202, 194)) + noise(1.8)[..., None] * 7
rust = smooth(noise(2.1) + .35 * noise(1.2), .35, .75)
c = mix(c, (128, 74, 48), .92 * rust); c = mix(c, (76, 46, 34), .7 * rust * smooth(noise(1.6), .1, 1.2))
c = mix(c, (150, 104, 72), .55 * smooth(noise(1.9, .14, 2.8), 1.1, 2.0))
save(grain(c, 5), 'metal', 512)

# rust — 2 м: суцільна іржа ферм і колеса
c = flat((132, 78, 54)) + noise(1.8)[..., None] * 12 + noise(.5)[..., None] * 6
c = mix(c, (80, 48, 36), .65 * smooth(noise(2.), .2, 1.5)); c = mix(c, (176, 140, 112), .5 * smooth(noise(2.1), 1.1, 1.8))
save(grain(c, 5), 'rust', 512)

# stone — 1.6 м: граніт бордюрів
c = flat((152, 149, 142)) + noise(1.3)[..., None] * 13 + noise(.2)[..., None] * 8
c = mix(c, (100, 102, 82), .55 * smooth(noise(2.2), .5, 1.7)); c = mix(c, (84, 82, 76), .5 * plates(14, 3, 14))
save(grain(c, 6), 'stone', 512)

# plaster — 4 м: внутрішні стіни, фарба відлущилась до штукатурки
c = flat((168, 170, 158)) + noise(1.8)[..., None] * 6
peel = smooth(noise(2.3) + .3 * noise(1.4), .1, .22); edge = smooth(noise(2.3), .0, .1) * (1 - peel)
c = mix(c, (146, 132, 112), .85 * peel); c = mix(c, (92, 86, 74), .5 * smooth(noise(2.0, .3, 1.8), .8, 2.0))
save(grain(c, 4), 'plaster', 512)

# roof — 6 м: рубероїд
c = flat((82, 81, 76)) + noise(1.6)[..., None] * 9
c = mix(c, (106, 104, 74), .7 * smooth(noise(2.2), .5, 1.5)); c = mix(c, (50, 50, 47), .6 * plates(16, 4, 4))
save(grain(c, 5), 'roof', 512)

# facade — 12.8 × 11.6 м: чотири вікна на чотири поверхи панельного будинку.
# Прозорість — маска шибки: у живому місті там загоряється світло.
c = flat((172, 166, 150)) + noise(1.7)[..., None] * 7
c = mix(c, (112, 104, 90), .5 * smooth(noise(1.9, .16, 2.6), .5, 2.0)); c = mix(c, (138, 124, 98), .3 * smooth(noise(2.5), .5, 1.6))
gx, gy = (x * 4) % 1, (y * 4) % 1
c = mix(c, (96, 92, 84), .8 * (1 - smooth(np.minimum(gx, 1 - gx), .004, .013)))
c = mix(c, (96, 92, 84), .8 * (1 - smooth(np.minimum(gy, 1 - gy), .004, .013)))
im = Image.fromarray(np.clip(grain(c, 3), 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
mask = Image.new('L', (N, N), 0); md = ImageDraw.Draw(mask)
for i in range(4):
    for j in range(4):
        x0, y0 = i * 256 + 68, j * 256 + 62; x1, y1 = x0 + 122, y0 + 118
        d.rectangle((x0 - 7, y0 - 6, x1 + 7, y1 + 12), fill=(128, 121, 108))
        d.rectangle((x0, y0, x1, y1), fill=(34, 36, 36))
        md.rectangle((x0 + 5, y0 + 5, x1 - 5, y1 - 5), fill=255)
        state = R.integers(4)
        frame = tuple(int(v * R.uniform(.7, 1)) for v in (176, 172, 160))
        for k, (a, b) in enumerate(((x0, x0 + 74), (x0 + 74, x1))):
            if state == 3 and k == 0: continue
            tone = int(R.uniform(44, 92))
            if R.random() < .62: d.rectangle((a + 4, y0 + 4, b - 4, y1 - 4), fill=(tone, tone + 5, tone + 6))
            if R.random() < .5: d.polygon([(a + 4, y0 + 4), (b - 4, y0 + 4), (a + 4 + R.uniform(0, 40), y1 - R.uniform(20, 90))], fill=(tone + 34, tone + 40, tone + 42))
            d.rectangle((a, y0, b, y1), outline=frame, width=5)
        d.rectangle((x0 - 10, y1 + 6, x1 + 10, y1 + 13), fill=(110, 104, 94))
        for _ in range(5):
            sx = R.uniform(x0, x1); d.line((sx, y1 + 13, sx + R.normal() * 2, y1 + R.uniform(24, 62)), fill=(126, 116, 98), width=2)
rgba = im.convert('RGBA'); rgba.putalpha(Image.fromarray(255 - (np.asarray(mask) // 255 * 155).astype('uint8')))
rgba.save(OUT / 'facade.webp', quality=80, method=6, exact=True)

# sky — панорама щільності хмар: 0…1, колір дає шейдер
S = (512, 2048)
f = np.fft.fftfreq(S[1]) * S[1]; g = np.fft.fftfreq(S[0]) * S[0] * 4
gxx, gyy = np.meshgrid(f, g)
def sheet(power, ax, ay, cut=1e9):
    r = np.hypot(gxx * ax, gyy * ay); r[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(R.normal(size=S)) * r ** (-power / 2) * np.exp(-(r / cut) ** 2)).real
    a -= a.mean(); return a / a.std()
bed = sheet(3.4, 1, 1.5, 90) + .42 * sheet(2.6, 1, 1.5, 260)
shifted = np.roll(bed, 9, 0)
light = np.clip(.5 + .22 * bed + .5 * (bed - shifted), 0, 1)
im = Image.fromarray((light * 255).astype('uint8')).convert('RGB')
im.save(OUT / 'sky.webp', quality=82, method=6)

# ── Місто, яким воно було: ті самі матеріали, щойно вимиті ────
# panel2 — 4 м: біле облицювання плитами
c = flat((214, 211, 203)) + noise(1.5)[..., None] * 3
tone = R.normal(size=(4, 4)); ix, iy = np.floor(x * 4).astype(int) % 4, np.floor(y * 4).astype(int) % 4
c += (tone[iy, ix] * 3.2)[..., None]
sx = np.minimum((x * 4) % 1, 1 - (x * 4) % 1) / 4; sy = np.minimum((y * 4) % 1, 1 - (y * 4) % 1) / 4
c = mix(c, (150, 147, 139), .8 * (1 - smooth(np.minimum(sx, sy), .0012, .0036)))
c = mix(c, (190, 184, 172), .22 * smooth(noise(1.9, .16, 2.6), .6, 2.2))
save(grain(c, 2), 'panel2', 512)

# concrete2 — 4 м: рівний бетон без потьоків
c = flat((172, 169, 161)) + noise(1.7)[..., None] * 4 + noise(.4)[..., None] * 2.5
save(grain(c, 3), 'concrete2', 512)

# metal2 — 2 м: свіжа фарба, ледь видно пензель
c = flat((226, 224, 219)) + noise(1.6, .2, 2.2)[..., None] * 3
save(grain(c, 2), 'metal2', 512)

# paving — 6 м: бетонні плити 75 см, частина тепліша, шви рівні
c = flat((168, 164, 155)) + noise(1.2)[..., None] * 4
ix, iy = np.floor(x * 8).astype(int) % 8, np.floor(y * 8).astype(int) % 8
c += (R.normal(size=(8, 8))[iy, ix] * 5)[..., None]
c = mix(c, (176, 150, 128), .55 * ((ix % 4 == 0) | (iy % 4 == 0)))
sx = np.minimum((x * 8) % 1, 1 - (x * 8) % 1) / 8; sy = np.minimum((y * 8) % 1, 1 - (y * 8) % 1) / 8
c = mix(c, (108, 104, 96), .85 * (1 - smooth(np.minimum(sx, sy), .0010, .0030)))
c = mix(c, (140, 136, 128), .3 * smooth(noise(2.3), .6, 1.8))
save(grain(c, 5), 'paving')

# lawn — 5 м: стрижений газон: травинки купками, кульбаби
c = flat((74, 104, 40)) + noise(1.4)[..., None] * 10
c = mix(c, (104, 134, 52), .7 * smooth(noise(1.8), -.4, 1.2)); c = mix(c, (52, 80, 32), .6 * smooth(noise(1.6), .4, 1.6))
im = Image.fromarray(np.clip(c, 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
for _ in range(26000):
    px, py, r, a = R.random() * N, R.random() * N, R.uniform(5, 15), R.normal(-1.57, .55); col = np.array([(86, 122, 44), (120, 152, 62), (62, 94, 36), (142, 164, 78)][R.integers(4)]) * R.uniform(.8, 1.15)
    for ox in (0, N) if px < 20 else (0, -N) if px > N - 20 else (0,):
        for oy in (0, N) if py < 20 else (0, -N) if py > N - 20 else (0,): d.line((px + ox, py + oy, px + ox + np.cos(a) * r, py + oy + np.sin(a) * r), fill=tuple(int(v) for v in col), width=2)
for _ in range(60):
    px, py = R.uniform(8, N - 8, 2); d.ellipse((px - 3, py - 3, px + 3, py + 3), fill=(232, 200, 62))
save(grain(np.asarray(im, float), 4), 'lawn')

# facade2 — той самий будинок, обжитий: цілі шибки, штори, вазони на підвіконні
c = flat((206, 200, 186)) + noise(1.6)[..., None] * 3
c = mix(c, (138, 132, 122), .7 * (1 - smooth(np.minimum(gx, 1 - gx), .004, .011))); c = mix(c, (138, 132, 122), .7 * (1 - smooth(np.minimum(gy, 1 - gy), .004, .011)))
im = Image.fromarray(np.clip(grain(c, 2), 0, 255).astype('uint8')); d = ImageDraw.Draw(im); mask = Image.new('L', (N, N), 0); md = ImageDraw.Draw(mask)
CURTAIN = [(226, 214, 190), (204, 172, 126), (172, 196, 196), (214, 150, 128), (232, 226, 214), (180, 192, 142)]
for i in range(4):
    for j in range(4):
        x0, y0 = i * 256 + 68, j * 256 + 62; x1, y1 = x0 + 122, y0 + 118
        d.rectangle((x0 - 7, y0 - 6, x1 + 7, y1 + 10), fill=(222, 218, 208)); d.rectangle((x0, y0, x1, y1), fill=(58, 72, 84)); md.rectangle((x0 + 5, y0 + 5, x1 - 5, y1 - 5), fill=255)
        cur = np.array(CURTAIN[R.integers(6)], float); w = R.uniform(16, 40)
        for a, b in ((x0 + 4, x0 + 4 + w), (x1 - 4 - w, x1 - 4)):
            for q in np.arange(a, b, 5): d.rectangle((q, y0 + 4, min(b, q + 4), y1 - 4), fill=tuple(int(v) for v in cur * R.uniform(.62, .92)))
        if R.random() < .45:
            for q in range(3): fx = x0 + 20 + q * 34 + R.uniform(-6, 6); d.ellipse((fx - 9, y1 - 24, fx + 9, y1 - 6), fill=(74, 112, 52)); d.ellipse((fx - 4, y1 - 26, fx + 4, y1 - 18), fill=(206, 72, 66))
        for a, b in ((x0, x0 + 74), (x0 + 74, x1)): d.rectangle((a, y0, b, y1), outline=(236, 232, 222), width=6)
        d.rectangle((x0 - 10, y1 + 5, x1 + 10, y1 + 11), fill=(190, 186, 176))
rgba = im.convert('RGBA'); rgba.putalpha(Image.fromarray(255 - (np.asarray(mask) // 255 * 155).astype('uint8'))); rgba.save(OUT / 'facade2.webp', quality=80, method=6, exact=True)

print('ok', sum(p.stat().st_size for p in OUT.glob('*.webp')) >> 10, 'KB')
