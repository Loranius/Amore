"""Рудий кіт, що спить клубком на підвіконні показової квартири. Живе лише в цілому часі.

    python tools/zone_assets/cat.py <робоча тека>

Осі як у грі: x — уздовж підвіконня, y — вгору, −z — у кімнату.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from sculpt import Part, V, ball, both, capsule, melt, mix, r, step  # noqa: E402

OUT = Path(sys.argv[1]); PLACES = json.loads((Path(__file__).parent / '../../src/features/zone/locations/kvartyra/places.json').read_text())
GINGER, STRIPE, CREAM, PINK, DARK = V(.56, .235, .075), V(.30, .095, .025), V(.80, .66, .48), V(.72, .34, .30), V(.05, .025, .018)
bpy.ops.wm.read_factory_settings(use_empty=True); wob = lambda p, k=1.0: (np.sin(p[:, 0] * 190 + p[:, 1] * 130) + np.sin(p[:, 2] * 170 - p[:, 1] * 210)) * .0025 * k
HEAD = V(-.118, .070, -.088)
tail = [V(.175, .040, .02), V(.200, .030, -.045), V(.155, .026, -.108), V(.075, .025, -.132), V(-.005, .024, -.134), V(-.060, .024, -.122)]
body = melt([ball((.02, .082, .025), (.155, .080, .105)), ball((.105, .078, .0), (.092, .076, .098)), ball((-.095, .070, .0), (.080, .066, .082)), ball((.0, .10, .045), (.12, .062, .075))], .04)
cord = melt([capsule(a, b, .021 - .0015 * i, .0195 - .0015 * i) for i, (a, b) in enumerate(zip(tail, tail[1:]))], .012)
head = melt([ball(HEAD, (.049, .042, .046)), *both(lambda s: ball(HEAD + V(s * .024, -.012, -.020), (.024, .020, .022))), ball(HEAD + V(0, -.012, -.040), (.017, .013, .016))], .014)
ears = [capsule(HEAD + V(s * .026, .030, -.004), HEAD + V(s * .036, .066, -.002), .0155, .003) for s in (-1, 1)]
paws = [capsule((-.050, .020, -.110), (-.098, .018, -.140), .018, .016)]
def stripes(p): a = np.sin(p[:, 0] * 78 + np.sin(p[:, 2] * 34 + p[:, 1] * 20) * 1.4 + wob(p, 40)); return step(a, .25, .75)
def coat(p): c = np.tile(GINGER, (len(p), 1)); c = mix(c, STRIPE, stripes(p) * step(p[:, 1], .02, .06)); return mix(c, CREAM, .8 * (1 - step(p[:, 1] + wob(p), .018, .040)))
def ringed(p): t = np.arctan2(p[:, 2] + .02, p[:, 0] - .05); return mix(mix(np.tile(GINGER, (len(p), 1)), STRIPE, step(np.sin(t * 17 + p[:, 0] * 40), .1, .6)), CREAM, 1 - step(p[:, 0], -.05, -.025))
def face(p):
    q = p - HEAD; x, y, z = abs(q[:, 0]), q[:, 1] + wob(p, .5), q[:, 2]; c = np.tile(GINGER, (len(p), 1)); c = mix(c, STRIPE, step(np.sin(x * 330 + 1.2), .35, .8) * step(y, .012, .02) * .9); c = mix(c, STRIPE, step(np.sin(y * 420 + x * 90), .5, .9) * step(x, .028, .036) * .8)
    return mix(c, CREAM, (1 - step(y + x * .25, -.008, .002)) * step(-z, .012, .028))
k = Part()
k.pelt(body, (-.21, -.02, -.13), (.23, .19, .16), 1100, coat, 5200, .017, lambda p: np.stack([np.full(len(p), .9), -.35 + 0 * p[:, 0], .1 + 0 * p[:, 0]], 1), lift=.24, width=.0034)
k.pelt(cord, (-.10, -.01, -.17), (.24, .08, .06), 420, ringed, 1700, .014, lambda p: np.stack([p[:, 2] + .03, 0 * p[:, 0], -(p[:, 0] - .05)], 1) * 6, lift=.35, width=.0032)
k.pelt(melt([head, *ears], .008), HEAD - V(.08, .07, .08), HEAD + V(.08, .09, .07), 900, face, 2600, .0085, lambda p: np.stack([(p - HEAD)[:, 0] * 14, np.full(len(p), .25), np.ones(len(p))], 1), lift=.2, width=.0022, only=lambda p: np.linalg.norm(p - HEAD - V(0, -.008, -.056), axis=1) > .010)
k.pelt(paws[0], (-.13, -.01, -.17), (-.02, .05, -.08), 160, lambda p: np.tile(CREAM, (len(p), 1)), 300, .008, (-1, 0, -.4), lift=.2, width=.0026)
k.solid(ball(HEAD + V(0, -.0065, -.0565), (.0062, .0042, .004)), HEAD + V(-.012, -.018, -.066), HEAD + V(.012, .004, -.046), 60, PINK, .3)
def shut(s):
    """Заплющене око: дужка по самій поверхні мордочки."""
    out = []
    for u in np.linspace(-.0095, .0095, 6):
        x, y = s * .021 + u, .0065 - .0042 * (1 - (u / .0095) ** 2) + s * u * .25; lo, hi = -.09, 0.0
        for _ in range(26): m = (lo + hi) / 2; lo, hi = (m, hi) if head(HEAD + V(x, y, m)[None])[0] > 0 else (lo, m)
        out.append(HEAD + V(x, y, lo - .0052))
    return out
for s in (-1, 1): line = shut(s); k.solid(melt([capsule(a, b, .0015, .0015) for a, b in zip(line, line[1:])], .001), np.min(line, 0) - .006, np.max(line, 0) + .006, 70, DARK, .2)
for s in (-1, 1):
    for i in range(4): a = HEAD + V(s * .014, -.012 - .003 * i, -.052); d = V(s, -.10 + .12 * i, -.25); d /= np.linalg.norm(d); w = V(0, .0004, 0); k.add(np.array([a - w, a + w, a + d * .050]), np.tile(V(0, 1, 0), (3, 1)), V(.9, .88, .8), [(0, 1, 2), (2, 1, 0)], np.array([.7, .7, 1.0]), .1)
p, n, c, u, t = k.done(); x, y, z = PLACES['cat']; sx, sy, sz = PLACES['sun']; sun = V(sx, sz, -sy); sun /= np.linalg.norm(sun)
# Сонце зі спини, з вікна; у кімнату дивиться тінь із теплим відбитим від підлоги.
deep = np.clip(p[:, 1] / .13, 0, 1); crease = np.clip(np.linalg.norm(p - HEAD - V(.055, -.02, .02), axis=1) / .05, .45, 1); light = np.stack([(.34 + .40 * deep) * crease * (.75 + .25 * n[:, 1]), np.clip(n @ sun, 0, 1) * (.35 + .65 * deep) * .7], 1) * np.where(u[:, 0] > .5, 1.0, .75)[:, None]
plan = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); np.savez(OUT / 'kva-cat.npz', pos=plan(p) + V(x, y, z + .002), nor=plan(n), tint=np.c_[c, np.zeros(len(c))], idx=t, light=light); print('кіт', len(t), 'трикутників', p.min(0).round(3), p.max(0).round(3))
