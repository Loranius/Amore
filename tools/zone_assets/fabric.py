"""З чого виткано фактури «Зони»: шум, що сходиться на краях, плями, тріщини."""
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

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


def grain(c, amount): return c + R.normal(size=(N, N, 1)) * amount


def save(c, path, size=N, quality=80):
    im = Image.fromarray(np.clip(c, 0, 255).astype('uint8'))
    if im.width != size: im = im.resize((size, size), Image.LANCZOS)
    im.save(path, quality=quality, method=6)



y, x = np.mgrid[0:N, 0:N] / N
