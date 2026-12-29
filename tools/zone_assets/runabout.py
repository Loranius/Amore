"""Червоне відкрите авто агента: довгий капот із двома ребрами, чотири круглі фари, роздільний бампер,
заглибина за переднім колесом, хромований поріг. Власна форма, без жодної марки. Дивиться в +x, метри.

Кузов — поле, описане перерізами вздовж довжини: півширина, верх крил, верх капота й низ.
Колеса окремо від власних осей: гра складає їх пласко під днище.
"""
import math

import numpy as np
from scipy.interpolate import PchipInterpolator

from folk import Model, V, ball, block, capsule, cut, limb, melt, mix, ring, rod, spin, step, union

RED, CHROME, BLACK, RUBBER = V(.50, .010, .012), V(.62, .64, .66), V(.020, .020, .022), V(.022, .022, .024)
FRONT, REAR, AXLE, TRACK, RADIUS = 1.34, -1.26, .335, .74, .335


def curve(*points): x, y = zip(*sorted(points)); f = PchipInterpolator(x, y); return lambda q: f(np.clip(q, x[0], x[-1]))


WIDE = curve((-2.28, .66), (-2.0, .80), (-1.35, .885), (-.6, .865), (0, .85), (.7, .865), (1.4, .89), (1.9, .875), (2.24, .83))
WING = curve((-2.28, .66), (-2.05, .74), (-1.7, .83), (-1.25, .905), (-.75, .875), (-.3, .825), (.4, .845), (1.2, .885), (1.8, .875), (2.1, .845), (2.24, .80))
LID = curve((-2.28, .66), (-2.0, .76), (-1.5, .87), (-.95, .935), (-.5, .90), (.5, .915), (1.2, .885), (1.7, .83), (2.05, .755), (2.24, .69))
LOW = curve((-2.28, .44), (-1.8, .33), (-1.2, .25), (1.0, .23), (1.7, .27), (2.24, .34))


def hull(p):
    x, y, z = p[..., 0], p[..., 1], abs(p[..., 2]); w = WIDE(x); f = np.clip((z - .18) / .42, 0, 1); f = f * f * (3 - 2 * f)
    top, low = LID(x) * (1 - f) + WING(x) * f, LOW(x); r = .13
    side = w - .10 * ((y - .60) / .40) ** 2 * (1 + (y < .60)); nose, tail = 2.24 - .16 * (z / .85) ** 3 - .10 * np.clip(.62 - y, 0, 1), -2.30 + .20 * (z / .85) ** 2.5 + .25 * np.clip(.60 - y, 0, 1)
    mid, half = (nose + tail) / 2, (nose - tail) / 2; q = np.stack([abs(x - mid) - half + r, abs(y - (top + low) / 2) - (top - low) / 2 + r, z - side + r], -1)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def cove(p):
    """Заглибина: від навскісної кромки за колесом звужується до дверей."""
    x, y = p[..., 0], p[..., 1]; edge = .885 - .28 * (.72 - y); t = np.clip((edge - x) / 1.45, 0, 1); high = .19 * (1 - t) ** .75; c = .585 + .06 * t
    return step(edge - x, .0, .03) * (1 - step(abs(y - c), high - .035, high + .002)) * (1 - t) ** .6 * step(abs(p[..., 2]), .6, .7)


def cabin(p): return melt([block((-.20, 1.0, 0), (.62, .52, .64), .14)], .01)(p)
def wells(p): return np.min([rod((x, AXLE, s * .50), (x, AXLE, s * 1.2), .385, .02)(p) for x in (FRONT, REAR) for s in (-1, 1)], 0)
def mouth(p): return np.maximum(np.hypot(p[..., 2] / 5.2, p[..., 1] - .505) - .092, 2.06 - p[..., 0])


def seams(p):
    x, y, z = p[..., 0], p[..., 1], abs(p[..., 2]); d = np.full(x.shape, 9.0)
    door = np.minimum(abs(x - .36), abs(x + .66)); d = np.where((y > .36) & (z > .6), np.minimum(d, door), d)
    d = np.where((x > .62) & (x < 1.98) & (y > .6), np.minimum(d, abs(z - .53)), d); d = np.where((z < .53) & (y > .6), np.minimum(d, abs(x - 1.98)), d)
    d = np.where((x < -.98) & (x > -1.95) & (y > .6), np.minimum(d, abs(z - .46)), d); return np.where((z < .46) & (y > .55), np.minimum(d, np.minimum(abs(x + .98), abs(x + 1.95))), d)


def shell(p):
    x, y, z = p[..., 0], p[..., 1], abs(p[..., 2]); arch = np.minimum(np.hypot(x - FRONT, y - AXLE), np.hypot(x - REAR, y - AXLE))
    d = hull(p) + .062 * cove(p); d = d - .014 * np.exp(-((arch - .405) / .018) ** 2) * (z > .6)
    crest = step(x, .50, .75) * (1 - step(x, 1.85, 2.05)) * (y > .6); d = d - .020 * np.exp(-((z - .30 - .03 * (2 - x)) / .030) ** 2) * crest
    d = d - .030 * np.exp(-((z - .33) / .16) ** 2) * step(-x, .80, 1.0) * (1 - step(-x, 1.4, 1.9)) * (y > .6)
    d = np.maximum(np.maximum(np.maximum(d, -wells(p)), -cabin(p)), -mouth(p)); return d + .008 * np.exp(-(seams(p) / .008) ** 2)


def at_front(y, z, back=0.0):
    """x кузова спереду над точкою (y, z)."""
    a, b = 1.2, 2.5
    for _ in range(26): m = (a + b) / 2; a, b = (m, b) if hull(V(m, y, z)[None])[0] < 0 else (a, m)
    return V(a - back, y, z)


def at_side(x, y, out=0.0):
    a, b = .3, 1.2
    for _ in range(26): m = (a + b) / 2; a, b = (m, b) if (hull(V(x, y, m)[None]) + .062 * cove(V(x, y, m)[None]))[0] < 0 else (a, m)
    return V(x, y, a + out)


def on_top(x, z, up=0.0):
    a, b = .5, 1.3
    for _ in range(26): m = (a + b) / 2; a, b = (m, b) if hull(V(x, m, z)[None])[0] < 0 else (a, m)
    return V(x, a + up, z)


def runabout(pack):
    flip = V(1, 1, -1)
    # ── Фарба ──
    def paint(p):
        c = np.tile(RED, (len(p), 1)); c = mix(c, c * .45, cove(p)); inner = (cabin(p) < .015) | (wells(p) < .015) | (mouth(p) < .010); c = mix(c, BLACK * .6, inner.astype(float)); c = mix(c, BLACK * .5, step(-p[:, 1], -.29, -.26)); return mix(c, c * .22, np.exp(-(seams(p) / .007) ** 2))
    m = Model(shell, 2); m.add(shell, (-2.4, .18, -.95), (2.32, 1.0, .95), 13500, paint, .0135); m.write(pack, 'car/paint')

    # ── Хром ──
    m = Model()
    tube = lambda points, radii, tri, cell=.008, pad=.06, k=.02: m.add(limb(points, radii, k), np.min(points, 0) - pad, np.max(points, 0) + pad, tri, CHROME, cell)
    for s in (V(1, 1, 1), flip):
        # Половина бампера: ікло біля решітки, а далі дуга під фарами й за ріг.
        horn = [V(*q) * s for q in ((2.255, .355, .165), (2.315, .43, .185), (2.325, .535, .235), (2.320, .570, .36), (2.285, .580, .54), (2.215, .580, .72), (2.08, .575, .868), (1.90, .570, .925))]; tube(horn, (.026, .036, .040, .036, .034, .034, .032, .022), 1000, .0085)
        tube([V(*q) * s for q in ((-2.18, .40, .26), (-2.30, .48, .30), (-2.29, .53, .46), (-2.19, .55, .68), (-1.98, .55, .845))], (.026, .036, .036, .034, .022), 560, .0085)
        for z, y in ((.535, .705), (.715, .715)):
            q = at_front(y, z) * s; m.add(union(ring(q + V(.004, 0, 0), (1, 0, .10 * s[2]), .078, .0125), ring(q + V(-.02, 0, 0), (1, 0, .10 * s[2]), .082, .012)), q - .12, q + .12, 340, CHROME, .0065)
        # Ребра капота, навскісний «зябровий» отвір, поріг із жолобками, ручка.
        tube([on_top(x, .30 + .03 * (2 - x), .018) * s for x in (.72, 1.1, 1.5, 1.9)], (.0055,) * 4, 190, .0045, .03, .004)
        for i in range(4): a, b = at_side(.765 - i * .036, .690 - i * .010, .002) * s, at_side(.690 - i * .036, .475 + i * .012, .002) * s; m.add(capsule(a, b, .0085, .0085), np.min([a, b], 0) - .03, np.max([a, b], 0) + .03, 70, CHROME, .006)
        def sill(p, sign=s[2]):
            x, y, z = p[..., 0], p[..., 1], p[..., 2] * sign; d = hull(p) - .010 - .0045 * np.cos((y - .262) / .024 * math.tau)
            return np.max([d, abs(y - .310) - .060, x - .92 + .35 * (y - .25), -.84 - x - .2 * (y - .25), .5 - z], 0)
        m.add(sill, np.minimum(V(-.9, .23, .72) * s, V(.97, .39, .96) * s), np.maximum(V(-.9, .23, .72) * s, V(.97, .39, .96) * s), 1500, CHROME, .0065)
        a = at_side(-.56, .755, .014) * s; tube([a, a + V(.075, .002, 0), a + V(.125, -.006, 0)], (.009, .008, .006), 90, .005, .03)
    grille = [rod((2.16, .435 + i * .028, -.40 + abs(i - 2.5) * .045), (2.16, .435 + i * .028, .40 - abs(i - 2.5) * .045), .0052) for i in range(6)]; m.add(union(*grille), (2.12, .41, -.45), (2.20, .60, .45), 620, CHROME, .006)
    lip = lambda p: np.hypot(np.hypot(p[..., 2] / 5.2, p[..., 1] - .505) - .096, (p[..., 0] - 2.215 + .05 * (p[..., 2] / .5) ** 2) * .8) - .009; m.add(lip, (2.10, .38, -.56), (2.27, .63, .56), 620, CHROME, .0062)
    # Панорамне вітрове скло: рамка обіймає салон, стійки падають уперед.
    base = [(.73, .30 * 0), (.70, .28), (.60, .50), (.44, .635), (.33, .675)]; crown = [(.40, 0), (.375, .28), (.285, .49), (.150, .605), (.055, .640)]
    foot = [V(x, .925 - .045 * (z / .675) ** 2, z) for x, z in base]; head = [V(x, 1.295 - .035 * (z / .64) ** 2, z) for x, z in crown]; whole = lambda half: [q * flip for q in half[:0:-1]] + half
    tube(whole(head), (.0165,) * 9, 900, .0075, .04, .006); tube(whole(foot), (.011,) * 9, 560, .007, .04, .006)
    for s in (V(1, 1, 1), flip): tube([foot[-1] * s, (foot[-1] * .5 + head[-1] * .5 + V(.012, 0, .012)) * s, head[-1] * s], (.021, .018, .017), 220, .0075, .04, .006)
    q = V(.12, .93, -.77); m.add(melt([capsule(on_top(.16, -.72), q, .010, .010), ball(q + V(-.005, .045, 0), (.022, .050, .064))], .012), q - V(.1, .14, .1), q + V(.1, .12, .1), 260, CHROME, .0065)
    m.add(ring(on_top(1.99, 0, .010) + V(.0, 0, 0), (.35, 1, 0), .042, .007), (1.90, .66, -.07), (2.08, .84, .07), 200, CHROME, .0055); m.add(limb([on_top(1.97, -.10, .012), on_top(2.02, 0, .014), on_top(1.97, .10, .012)], (.004, .011, .004), .004), (1.9, .66, -.13), (2.09, .84, .13), 160, CHROME, .0055)
    m.write(pack, 'car/chrome')

    # Скло лежить на тій самій рамці: полотно між низом і верхом.
    m = Model(); a, b = np.array(whole(foot)), np.array(whole(head)); grid = np.stack([a * (1 - t) + b * t for t in np.linspace(0, 1, 5)]); m.sheet(grid, V(.8, .9, .92)); m.write(pack, 'car/pane')

    # ── Салон, решта чорного, ліхтарі ──
    m = Model(); HIDE = V(.030, .030, .033)
    for s in (-1, 1):
        q = V(-.22, .52, s * .30); pleat = lambda p, q=q: HIDE * (1 + .5 * np.sin((p[:, 2] - q[2]) * 88))[:, None]
        m.add(melt([block(q, (.27, .10, .225), .07), block(q + V(-.27, .27, 0), (.075, .27, .225), .07, spin('z', .22)), ball(q + V(-.37, .52, 0), (.055, .075, .15))], .05), q + V(-.60, -.14, -.30), q + V(.34, .66, .30), 760, pleat, .015)
        for z in (.535, .715): c = at_front(.708, z) * V(1, 1, s); m.add(ball(c - V(.012, 0, 0), (.020, .072, .072)), c - .1, c + .1, 160, V(.30, .33, .36), .008)
        c = at_front(.415, .60) * V(1, 1, s); m.add(ball(c, (.028, .042, .042)), c - .07, c + .07, 110, V(.75, .60, .42), .007)
        for z in (.40, .57): c = V(-2.265 + .12 * (z / .85) ** 2, .655, s * z); m.add(ball(c, (.035, .046, .046)), c - .08, c + .08, 110, V(.60, .012, .010), .007)
    dash = melt([block((.40, .835, 0), (.10, .075, .60), .045), ball((.36, .895, -.32), (.10, .045, .17))], .03); m.add(dash, (.2, .7, -.66), (.56, .98, .66), 420, HIDE, .015)
    for i, (y, z, r) in enumerate(((.865, -.32, .058), (.850, -.17, .030), (.850, -.47, .030))): m.add(rod((.285, y, z), (.272, y, z), r), (.24, y - .08, z - .08), (.32, y + .08, z + .08), 100, V(.55, .57, .55), .007)
    hub, axis = V(.115, .945, -.32), V(-.88, .47, 0); m.add(ring(hub, axis, .190, .0125), hub - .23, hub + .23, 420, V(.012, .030, .075), .0085)
    m.add(union(*[capsule(hub, hub + .185 * (V(.47, .88, 0) * math.sin(a) + V(0, 0, 1) * math.cos(a)), .012, .010) for a in (0.15, math.pi - .15, -math.pi / 2)], ball(hub, (.03, .04, .04))), hub - .22, hub + .22, 240, V(.40, .41, .42), .008); m.add(capsule(hub, (.36, .84, -.32), .020, .024), (.06, .76, -.38), (.42, 1.0, -.26), 60, BLACK, .011)
    m.add(block((.02, .50, 0), (.42, .10, .06), .03), (-.45, .36, -.1), (.48, .64, .1), 90, BLACK, .016); m.add(capsule((.06, .60, 0), (.02, .76, 0), .008, .008), (-.02, .57, -.04), (.1, .80, .04), 40, CHROME, .008); m.add(ball((.02, .775, 0), (.024,) * 3), (-.03, .73, -.05), (.07, .82, .05), 60, V(.75, .75, .72), .008)
    m.add(block((0, .245, 0), (1.55, .055, .50), .04), (-1.7, .16, -.6), (1.7, .34, .6), 200, BLACK, .03); m.add(melt([capsule((.34, 1.235, 0), (.30, 1.17, 0), .010, .010), ball((.285, 1.155, 0), (.018, .032, .085))], .01), (.2, 1.09, -.12), (.42, 1.27, .12), 120, BLACK, .008)
    m.write(pack, 'car/trim')

    # ── Колесо ── вісь z, зовнішній бік +z.
    m = Model(); solid = cut(rod((0, 0, -.085), (0, 0, .085), RADIUS, .045), rod((0, 0, .055), (0, 0, .2), .205, .01)); m.add(solid, (-.36, -.36, -.12), (.36, .36, .12), 900, RUBBER, .0115)
    white = lambda p: np.maximum(np.maximum(abs(np.hypot(p[..., 0], p[..., 1]) - .246) - .0195, p[..., 2] - .0885), .06 - p[..., 2]); m.add(white, (-.29, -.29, .05), (.29, .29, .10), 420, V(.82, .80, .75), .007); m.write(pack, 'car/tyre')
    def cover(p):
        r, a = np.hypot(p[..., 0], p[..., 1]), np.arctan2(p[..., 1], p[..., 0]); band = step(r, .128, .134) * (1 - step(r, .160, .166)); face = .072 + .016 * np.clip(1 - (r / .07) ** 2, 0, 1) ** .5 + .010 * np.exp(-((r - .188) / .012) ** 2) - .010 * band * (np.cos(a * 14) > .35)
        return np.maximum(np.maximum(r - .208, p[..., 2] - face), .03 - p[..., 2])
    m = Model(); m.add(cover, (-.23, -.23, .01), (.23, .23, .11), 1500, lambda p: mix(np.tile(V(.70, .72, .74), (len(p), 1)), BLACK * 4, step(np.hypot(p[:, 0], p[:, 1]), .130, .136) * (1 - step(np.hypot(p[:, 0], p[:, 1]), .158, .164)) * (np.cos(np.arctan2(p[:, 1], p[:, 0]) * 14) > .35) * .75), .0062); m.write(pack, 'car/cover')

    # Увімкнені фари — окремо: гра засвічує їх на мить.
    m = Model()
    for s in (-1, 1):
        for z in (.535, .715): c = at_front(.708, z) * V(1, 1, s); m.add(ball(c - V(.006, 0, 0), (.020, .070, .070)), c - .1, c + .1, 120, V(1, 1, 1), .009)
    m.write(pack, 'car/beams')
