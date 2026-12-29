"""Секрети ранку: двоє біля фургона; хата-пень, осел, вовк і блідий; громовержець, авто й дві пасажирки.

    python tools/zone_assets/eggs.py <вихідна тека> [van|agent|forest|yard|city|flat|pool|board|corridor|wall|studio]

Кожна рухома частина — окрема сітка від свого суглоба; рухає їх `locations/secrets/*.ts`.
Образи власні: спільна з відомими героями лише тема (масть, костюм, професія), не обличчя й не вбрання.
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from folk import (HIP, ORIGINS, SHOULDER, SKIN, Model, V, arm, ball, block, capsule, cut, dress, face, flat_sole, folds, hand, leg, limb, melt, mix, noise, ring, rod, rough, shoe, spin, step, surface, trunk, union)  # noqa: E402
from packing import Packer  # noqa: E402
from runabout import runabout  # noqa: E402

import bpy  # noqa: E402

bpy.ops.wm.read_factory_settings(use_empty=True)
OUT = Path(sys.argv[1]); ONLY = sys.argv[2:]
flat = lambda *c: (lambda p: np.tile(V(*c), (len(p), 1)))
down = lambda p: np.tile(V(0, -1, .05), (len(p), 1))


def person(pack, name, torso, paint_torso, arms, legs, paint_arm, paint_leg, shoes, extras, head=None, bare=0, tri=(3000, 1000, 800), low=.70, glove=None, room=(.44, 1.62)):
    """Збірка: корпус із головою, дві руки, дві ноги. `extras(model)` — волосся, окуляри, гудзики."""
    solid = union(*[f for f, *_ in torso]) if isinstance(torso, list) else torso
    everything = union(solid, *[f if callable(f) else union(*[g for g, *_ in f]) for _, f, _ in arms], *[f for _, f in legs]); m = Model(everything); total = 0
    
    for f, paint, n in (torso if isinstance(torso, list) else [(torso, paint_torso, tri[0])]): m.add(f, (-room[0], low, -.34), (room[0], room[1], .36), n, paint, .010)
    extras(m); total += m.write(pack, f'{name}/body')
    for (origin, sleeve, fist), side in zip(arms, 'rl'):
        a = Model(everything)
        for f, paint, n in (sleeve if isinstance(sleeve, list) else [(sleeve, paint_arm, tri[1])]): lo, hi = bounds(f, origin, .75); a.add(f, lo, hi, n, paint, .009)
       
        lo, hi = bounds(fist, origin, .95); a.add(fist, lo, hi, 520, glove or flat(*SKIN), .0055); total += a.write(pack, f'{name}/arm-{side}', origin)
    for (origin, f), side, s in zip(legs, 'rl', (-1, 1)):
        a = Model(everything); a.add(f, (s * .1 - .2, .04, -.22), (s * .1 + .2, 1.10, .24), tri[2], paint_leg, .010); foot, color = shoes(s); a.add(flat_sole(foot), (s * .1 - .12, -.02, -.16), (s * .1 + .12, .42, .24), 420, color, .008); total += a.write(pack, f'{name}/leg-{side}', origin)
    print(name, total)


def bounds(f, near, reach):
    """Коробка довкола форми, знайдена грубою сіткою."""
    g = np.stack(np.meshgrid(*[np.linspace(c - reach, c + reach, 44) for c in near], indexing='ij'), -1).reshape(-1, 3); q = g[f(g) < .035]; return q.min(0) - .035, q.max(0) + .035


# ═══ Двоє в жовтому ═══
def cooks(pack):
    YELLOW, SEAM, GLOVE, BOOT = V(.86, .56, .035), V(.62, .37, .02), V(.045, .13, .30), V(.035, .034, .038)
    def suit(p): c = np.tile(YELLOW, (len(p), 1)); c = mix(c, SEAM, np.exp(-(p[:, 0] / .007) ** 2) * step(p[:, 2], .03, .06)); return mix(c, V(.42, .27, .06), .55 * step(noise(p, 7) + (0.5 - p[:, 1]) * .8, .45, .95))
    def boots(s): return melt([shoe(s, .15, .07), capsule((s * .1, .08, -.02), (s * .1, .20, -.01), .062, .060)], .03), BOOT
    zip_ = lambda m, f: m.add(limb([V(0, y, surface(f, 0, y) + .006) for y in np.linspace(.86, 1.47, 22)], (.0085,) * 22, .004), (-.05, .8, .02), (.05, 1.52, .32), 220, (.10, .085, .05), .005)
    for name, tall in (('elder', True), ('junior', False)):
        body = folds(melt([trunk(broad=1.0 if tall else .93, puff=.030), *[capsule((s * .05, .97, 0), (s * .098, .80, 0), .115, .105) for s in (-1, 1)], ring((0, 1.500, -.02), (0, 1, .25), .078, .026), ball((0, 1.475, -.115), (.105, .075, .055))], .05), .016, 7)
        # Старший тримає колбу перед собою, молодший — лопатку-мішалку вниз, у діжку.
        ways = [((-.345, 1.235, .06), (-.175, 1.215, .285)), ((.33, 1.21, .05), (.215, 1.10, .29))] if tall else [((-.315, 1.215, .07), (-.225, 1.05, .285)), ((.315, 1.215, .06), (.13, 1.10, .30))]
        arms = []
        for s, (e, w) in zip((-1, 1), ways): S, f = arm(s, e, w, (.074, .066, .058), 1, .98); arms.append((S, folds(f, .014, 9), hand(w, V(*w) - V(*e) + V(0, .05, .1), .002, 1.06)))
        legs = [(HIP * V(s, 1, 1), folds(leg(s, (.115, .092, .082))[1], .016, 8)) for s in (-1, 1)]
        def extras(m, tall=tall):
            C = V(0, 1.675, .012); zip_(m, body)
            if tall:
                h, (p, n, t) = face(m, V(.60, .385, .28), brow=(.13, .085, .05), stern=.8, stubble=.22)
                hair = lambda q: mix(np.tile(V(.17, .105, .06), (len(q), 1)), V(.38, .33, .28), step(noise(q, 60), .1, .7) * .7)
                # Борідка довкола рота: вуса, дужки донизу й клинець на підборідді.
                lip, chin = C + V(0, -.041, .089), C + V(0, -.094, .066); shape = melt([capsule(lip + V(-.026, -.006, -.010), lip, .0062, .0080), capsule(lip + V(.026, -.006, -.010), lip, .0062, .0080), *[capsule(lip + V(s * .028, -.010, -.012), chin + V(s * .020, .006, .002), .0060, .0105) for s in (-1, 1)], ball(chin, (.025, .021, .018)), ball(chin + V(0, -.018, .004), (.014, .017, .013))], .008)
                q, k, i = m.add(shape, C + V(-.06, -.15, .02), C + V(.06, -.01, .13), 420, hair, .0032); m.hair(q, k, i, hair, 380, .013, lambda q: np.tile(V(0, -1, .25), (len(q), 1)), lift=.3, width=.0016)
                DARK = V(.03, .028, .03)
                for s in (-1, 1): e = C + V(s * .031, .008, .098); m.add(cut(block(e, (.0265, .0205, .0045), .004, spin('y', -s * .12)), block(e, (.0215, .0155, .02), .004)), e - .04, e + .04, 260, DARK, .0024); m.add(capsule(C + V(s * .056, .013, .092), C + V(s * .084, .010, -.012), .0024, .0024), C + V(s * .07 - .03, -.01, -.03), C + V(s * .07 + .03, .03, .11), 60, DARK, .003)
                m.add(capsule(C + V(-.008, .012, .104), C + V(.008, .012, .104), .0026, .0026), C + V(-.02, 0, .09), C + V(.02, .025, .115), 40, DARK, .002)
            else:
                h, _ = face(m, V(.64, .41, .30), brow=(.10, .06, .035), stern=-.35, stubble=.42, iris=(.05, .12, .17))
                BANDS = [V(.62, .06, .045), V(.90, .52, .05), V(.05, .30, .30), V(.80, .72, .55), V(.09, .33, .10), V(.86, .28, .05), V(.05, .14, .36)]
                def knit(q): k = np.floor((q[:, 1] - 1.68 + .004 * np.sin(np.arctan2(q[:, 0], q[:, 2]) * 60)) / .0205).astype(int) % 7; return np.array(BANDS)[k] * (.82 + .18 * np.sin(np.arctan2(q[:, 0], q[:, 2]) * 60))[:, None]
                cap = cut(melt([ball(C + V(0, .052, -.016), (.094, .098, .112)), ball(C + V(0, .125, -.050), (.045, .036, .045))], .04), block((0, 1.60, 0), (.3, .102, .3), .0)); rim = lambda q: np.maximum(ball(C + V(0, .046, -.016), (.099, .10, .117))(q), abs(q[:, 1] - 1.716) - .018)
                m.add(cap, C + V(-.12, -.02, -.16), C + V(.12, .20, .13), 900, knit, .006); m.add(rim, C + V(-.12, -.02, -.16), C + V(.12, .09, .13), 500, lambda q: np.tile(V(.62, .06, .045), (len(q), 1)) * (.75 + .25 * np.sin(np.arctan2(q[:, 0], q[:, 2]) * 70))[:, None], .005)
        person(pack, name, body, suit, arms, legs, suit, suit, boots, extras, glove=flat(*GLOVE), low=.66)


# ═══ Рудий ліс ═══
def beast(pack, name, scale, coat, body, neck, head, legs, tail, strands, extras, floor=None, flow=None, length=.09, width=.010, thick=1.0):
    """Звір: корпус, шия з головою, чотири ноги, хвіст. Кожна частина — у своїй шерсті."""
    K = scale; every = union(body[1], neck[1], *[f for _, f in legs], tail[1]); total = 0; flow = flow or (lambda p: np.stack([p[:, 0] * .4, np.full(len(p), -.55), np.full(len(p), -1.0)], 1))
    def part(key, origin, f, tri, count, long, way, near=None, detail=None):
        nonlocal total
        m = Model(every if near is None else near); lo, hi = bounds(f, origin if near is None else near_center[key], 1.05); p, n, t = m.add(f, lo, hi, tri, lambda q: coat(q, key) * .72, .013 if key != 'neck' else .0095); m.hair(p, n, t, lambda q: coat(q, key), count, long, way, lift=.34, width=width)
        if detail: detail(m)
        total += m.write(pack, f'{name}/{key}', (0, 0, 0) if key == 'body' else origin)
    near_center = {}
    part('body', *body, 2200, strands[0], length, flow); part('neck', *neck, 3000, strands[1], head, flow, None, extras); part('tail', *tail, 260, strands[3], length * 1.25, lambda p: np.tile(V(0, -.8, -.7), (len(p), 1)))
    for key, (o, f) in zip(('fr', 'fl', 'br', 'bl'), legs): part(key, o, f, 620, strands[2], length * .55, down)
    print(name, total)


def wolf(pack):
    """Величезний, рудо-бурий: у холці вищий за людський пояс."""
    RUST, DARK, PALE = V(.098, .050, .030), V(.030, .019, .015), V(.200, .140, .098)
    neck, H = V(0, 1.06, .52), V(0, 1.30, 1.02)
    body = melt([ball((0, .98, .32), (.29, .34, .40)), ball((0, 1.00, -.20), (.235, .255, .42)), ball((0, .98, -.55), (.235, .28, .30)), ball((0, 1.17, .30), (.18, .16, .30)), ball((0, 1.10, .50), (.21, .23, .20))], .12)
    ruff = [capsule(neck + V(0, .0, -.06), H + V(0, -.05, -.17), .235, .175)]
    snout = [ball(H, (.135, .125, .150)), capsule(H + V(0, -.012, .07), H + V(0, -.035, .275), .078, .050), ball(H + V(0, .055, .07), (.085, .045, .085)), *[ball(H + V(s * .085, -.045, .02), (.055, .065, .085)) for s in (-1, 1)]]
    jaw = capsule(H + V(0, -.085, .05), H + V(0, -.135, .215), .050, .032); ears = [cut(capsule(H + V(s * .085, .085, -.045), H + V(s * .122, .235, -.075), .052, .010), ball(H + V(s * .108, .150, -.005), (.028, .065, .030))) for s in (-1, 1)]
    gap = capsule(H + V(0, -.078, .16), H + V(0, -.100, .33), .016, .020); skull = cut(melt([*snout, jaw], .035), gap); headf = melt([*ruff, melt([skull, *ears], .022)], .06)
    def coat(p, key):
        c = np.tile(RUST, (len(p), 1)) * (1 + .22 * noise(p, 9))[:, None]
        if key == 'neck': q = p - H; c = mix(c, DARK, step(q[:, 1] - abs(q[:, 0]) * .4, .03, .13) * .6); c = mix(c, PALE, step(-q[:, 1] + .3 * abs(q[:, 0]), .03, .11) * .75); return mix(c, DARK, step(q[:, 2], .17, .27) * step(q[:, 1], -.06, -.02) * .8)
        c = mix(c, DARK, step(p[:, 1], 1.10, 1.32) * .72); c = mix(c, PALE, step(-p[:, 1], -.86, -.70) * (key == 'body') * .6)
        if key[0] in 'fb' and len(key) == 2: c = mix(c, DARK, step(-p[:, 1], -.42, -.12) * .75)
        return c
    def legf(s, front):
        if front: o = V(s * .17, .90, .42); return o, melt([capsule(o + V(0, .06, -.02), (s * .175, .52, .36), .125, .075), capsule((s * .175, .52, .36), (s * .175, .14, .43), .066, .050), ball((s * .175, .065, .475), (.074, .062, .108))], .035)
        o = V(s * .16, .93, -.52); return o, melt([ball(o + V(0, -.06, -.02), (.12, .23, .18)), capsule(o + V(0, -.16, .05), (s * .165, .50, -.40), .115, .075), capsule((s * .165, .50, -.40), (s * .165, .30, -.68), .066, .048), capsule((s * .165, .30, -.68), (s * .165, .10, -.60), .046, .046), ball((s * .165, .062, -.545), (.070, .058, .105))], .035)
    tail_o = V(0, 1.05, -.80); tail = limb([tail_o, tail_o + V(0, -.12, -.24), tail_o + V(0, -.36, -.40), tail_o + V(0, -.56, -.44)], (.07, .11, .10, .03), .05)
    def extras(m):
        for s in (-1, 1):
            e = H + V(s * .066, .042, .108); m.add(ball(e, (.0185, .0165, .015)), e - .03, e + .03, 90, (.95, .52, .06), .0035, .35); m.add(ball(e + V(s * .003, 0, .0115), (.0065, .0105, .006)), e - .03, e + .03, 40, (.01, .008, .006), .0026); m.add(capsule(e + V(-s * .028, .008, .012), e + V(s * .020, .026, -.002), .009, .006), e - .05, e + .05, 60, DARK * .5, .004)
        nose = H + V(0, -.010, .318); m.add(ball(nose, (.032, .024, .022)), nose - .045, nose + .045, 120, (.018, .015, .016), .0045); m.add(capsule(H + V(0, -.088, .10), H + V(0, -.108, .245), .030, .024), H + V(-.06, -.15, .05), H + V(.06, -.04, .30), 160, (.36, .06, .055), .006)
        for s in (-1, 1):
            for up, z, y, k in ((1, .290, -.066, 1.5), (1, .255, -.070, .8), (1, .225, -.068, .8), (1, .195, -.064, .7), (-1, .222, -.128, 1.25), (-1, .190, -.121, .7), (-1, .160, -.113, .7)): a = H + V(s * (.027 if z > .22 else .036), y, z); m.add(capsule(a, a + V(0, -up * .030 * k, .002), .0072, .0014), a - .06, a + .06, 34, (.86, .80, .66), .0034)
    beast(pack, 'wolf', 1, coat, (V(0, 1.0, 0), body), (neck, headf), .055, [legf(s, f) for f in (True, False) for s in (-1, 1)], (tail_o, tail), (5200, 3600, 900, 900), extras, length=.115, width=.0105)


def donkey(pack):
    GREY, PALE, DARK = V(.235, .205, .185), V(.60, .55, .48), V(.055, .045, .042); neck, H = V(0, .98, .42), V(0, 1.24, .86)
    body = melt([ball((0, .82, .26), (.235, .26, .30)), ball((0, .79, -.08), (.255, .27, .40)), ball((0, .85, -.40), (.225, .25, .26))], .12)
    headf = melt([capsule(neck, H + V(0, .0, -.10), .155, .100), melt([ball(H, (.092, .115, .125)), capsule(H + V(0, -.02, .05), H + V(0, -.155, .265), .078, .058), ball(H + V(0, -.180, .285), (.064, .060, .060)), *[ball(H + V(s * .040, .030, .045), (.050, .040, .05)) for s in (-1, 1)]], .035), *[cut(limb([H + V(s * .052, .085, -.04), H + V(s * .092, .235, -.05), H + V(s * .118, .385, -.030)], (.034, .046, .012), .02), capsule(H + V(s * .080, .13, .0), H + V(s * .115, .33, .008), .022, .012)) for s in (-1, 1)]], .03)
    def coat(p, key):
        c = np.tile(GREY, (len(p), 1)) * (1 + .15 * noise(p, 8))[:, None]
        if key == 'neck': q = p - H; nose = step(-q[:, 1] * .5 + q[:, 2], .24, .31); c = mix(c, PALE, nose); ring_ = np.min([np.linalg.norm(q - V(s * .070, .030, .062), axis=1) for s in (-1, 1)], 0); c = mix(c, PALE, 1 - step(ring_, .030, .048)); return mix(c, DARK, step(q[:, 1], .32, .40) * .9)
        c = mix(c, PALE, step(-p[:, 1], -.70, -.56) * (key == 'body') * .9); cross = np.exp(-(p[:, 0] / .022) ** 2) * step(p[:, 1], .95, 1.02); c = mix(c, DARK, cross * .8); return mix(c, DARK, step(-p[:, 1], -.11, -.08) * .9) if len(key) == 2 else c
    def legf(s, front): o = V(s * .135, .72, .34 if front else -.42); z = o[2]; return o, melt([capsule(o + V(0, .06, 0), (s * .135, .40, z + (.0 if front else .05)), .105 if front else .125, .056), capsule((s * .135, .40, z + (0 if front else .05)), (s * .135, .11, z - (0 if front else .03)), .046, .036), capsule((s * .135, .10, z), (s * .135, .035, z + .02), .044, .058)], .03)
    o = V(0, .93, -.64); tail = limb([o, o + V(0, -.16, -.10), o + V(0, -.42, -.12)], (.030, .020, .040), .02)
    def extras(m):
        mane = lambda p: np.tile(V(0, 1, -.35), (len(p), 1)); ridge = capsule(neck + V(0, .15, -.03), H + V(0, .11, -.05), .028, .030); p, n, t = m.add(ridge, neck - .15, H + .22, 160, DARK, .009); m.hair(p, n, t, flat(*DARK), 420, .085, mane, lift=.5, width=.006); m.hair(p[p[:, 2] > .74] if False else p, n, t, flat(*(DARK * 1.5)), 200, .07, lambda q: np.tile(V(0, .4, 1), (len(q), 1)), lift=.5, width=.005)
        for s in (-1, 1): e = H + V(s * .078, .028, .072); m.add(ball(e, (.018, .021, .021)), e - .035, e + .035, 90, (.022, .014, .010), .004); g = e + V(s * .0125, .008, .008); m.add(ball(g, (.005, .005, .005)), g - .01, g + .01, 24, (.9, .9, .9), .0018); k = H + V(s * .030, -.165, .335); m.add(ball(k, (.013, .009, .010)), k - .025, k + .025, 40, (.10, .07, .065), .003)
        jaw = H + V(0, -.222, .300); m.add(capsule(jaw + V(-.028, .004, 0), jaw + V(.028, .004, 0), .006, .006), jaw - .05, jaw + .05, 40, (.20, .13, .12), .004)
        for i, (x, y) in enumerate(((.016, -.215), (-.016, -.215))): q = H + V(x, y, .338); m.add(block(q, (.0115, .011, .005), .003), q - .02, q + .02, 40, (.86, .82, .70), .003)
    beast(pack, 'donkey', 1, coat, (V(0, .8, 0), body), (neck, headf), .026, [legf(s, f) for f in (True, False) for s in (-1, 1)], (o, tail), (2600, 1600, 420, 260), extras, length=.036, width=.0075)


def pale(pack):
    """Блідий: скуйовджене бронзове волосся, коротке сіре пальто, комір угору."""
    COAT, SHIRT, JEANS, HAIR, WHITE = V(.115, .135, .165), V(.045, .06, .085), V(.030, .042, .075), V(.20, .092, .035), V(.80, .69, .62)
    coat = folds(melt([trunk(broad=.98, puff=.012), *[capsule((s * .055, 1.0, 0), (s * .088, .845, 0), .118, .118) for s in (-1, 1)]], .06), .010, 7)
    gapw = lambda y: .030 + .062 * step(y, 1.12, 1.46); inner = trunk(broad=.98); lapel = lambda p: np.where(p[..., 2] > .0, gapw(p[..., 1]) - abs(p[..., 0]), -1.0); torso = [(inner, flat(*SHIRT), 700), (lambda p: np.maximum(coat(p), lapel(p)), lambda p: np.tile(COAT, (len(p), 1)), 3200)]
    ways = [((-.36, 1.26, .10), (-.27, 1.20, .355)), ((.36, 1.25, .10), (.29, 1.23, .36))]; arms = []
    for s, (e, w) in zip((-1, 1), ways): S, f = arm(s, e, w, (.070, .056, .046)); arms.append((S, folds(f, .010, 9), hand(w, V(*w) - V(*e) + V(0, .02, .05), .010)))
    legs = [(HIP * V(s, 1, 1), folds(leg(s, (.098, .068, .058))[1], .009, 9)) for s in (-1, 1)]
    def extras(m):
        C = V(0, 1.675, .012); face(m, WHITE, brow=(.10, .05, .025), iris=(.62, .32, .04), lips=(.46, .20, .17), stern=.9)
        cap = cut(cut(melt([ball(C + V(0, .046, -.020), (.090, .092, .108)), ball(C + V(.012, .100, .035), (.060, .040, .055))], .03), ball(C + V(0, -.045, .098), (.082, .098, .075))), block(C + V(0, -.16, 0), (.2, .10, .2), 0)); hair = lambda q: np.tile(HAIR, (len(q), 1)) * (1 + .45 * noise(q, 45))[:, None]
        p, n, t = m.add(cap, C + V(-.13, -.12, -.16), C + V(.13, .18, .14), 700, hair, .0065)
        def way(q): d = q - C - V(.02, .02, -.02); return np.stack([d[:, 0] * 7 + .35, np.full(len(q), .45) + noise(q, 30) * .5, d[:, 2] * 3 - .55], 1)
        m.hair(p, n, t, hair, 1300, .046, way, lift=.10, width=.0042)
        collar = lambda p: np.maximum(np.maximum(abs(np.hypot(p[..., 0], p[..., 2] + .012) - .082 - (p[..., 1] - 1.50) * .28) - .0065, abs(p[..., 1] - 1.530) - .048 + .12 * np.maximum(p[..., 2], 0)), np.where(p[..., 2] > 0, .034 - abs(p[..., 0]), -1.0)); m.add(collar, V(-.16, 1.44, -.16), V(.16, 1.62, .14), 420, COAT * 1.2, .0055)
        for s in (-1, 1): q = V(s * .088, 1.33, .118); m.add(block(q, (.030, .105, .006), .004, spin('z', s * -.30) @ spin('y', s * .45)), q - .14, q + .14, 120, COAT * 1.35, .007)
        for y in (1.02, 1.12, 1.22): b = V(.040, y, .108); m.add(ball(b, (.010, .010, .006)), b - .02, b + .02, 30, (.02, .02, .022), .003)
    person(pack, 'pale', torso, None, arms, legs, flat(*COAT), flat(*JEANS), lambda s: (shoe(s, .15, .06), V(.022, .020, .022)), extras, glove=flat(*WHITE), low=.68)
    # Іскри на обличчі й руках: дрібні ромби, три жмені, кожна спалахує у свій час.
    C = V(0, 1.675, .012); g = np.random.default_rng(5)
    for i in range(3):
        m = Model()
        for _ in range(26): a, b = g.uniform(-1.1, 1.1), g.uniform(-1.1, .8); d = V(math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)); q = C + V(0, -.02, .0) + d * V(.088, .118, .112); k = g.uniform(.0025, .0055); P = np.array([q + V(0, k * 2, 0), q + V(-k * .5, 0, 0), q + V(0, -k * 2, 0), q + V(k * .5, 0, 0), q + V(-k * 2, 0, 0), q + V(0, -k * .5, 0), q + V(k * 2, 0, 0), q + V(0, k * .5, 0)]); m.raw(P, np.tile(d, (8, 1)), [(0, 1, 2), (0, 2, 3), (4, 5, 6), (4, 6, 7)], (1, .97, .9), None, 1.0)
        m.write(pack, f'pale/spark-{i}')


def stump(pack):
    """Хата у величезному пні: корені-лапи, округлі двері, кругле віконце, порослий мохом дах, комин-гілка."""
    BARK, HEART, MOSS = V(1.30, 1.05, .80), V(.95, .66, .36), V(.155, .215, .055)
    roots = []
    for i, a in enumerate((.10, 1.12, 1.75, 2.4, 3.05, 3.7, 4.35, 5.05)):
        d, r1 = V(math.sin(a), 0, math.cos(a)), 2.75 + .5 * noise(V(i * 1.7, 3, 1)[None], 1)[0]
        if i == 0: r1 = 1.95
        roots.append(limb([d * 1.25 + V(0, 1.35, 0), d * min(1.95, r1 - .1) + V(0, .45, 0), d * r1 + V(0, .02, 0)], (.55, .40, .13) if i else (.40, .22, .10), .3))
    shell = melt([capsule((0, -.2, 0), (.06, 2.05, -.05), 1.80, 1.52), *roots], .35)
    shell = cut(shell, block((0, 4.05, 0), (4, 1.75, 4), .0, spin('z', .05)))
    ribbed = lambda p: shell(p) + .055 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 23 + 2.2 * noise(p * V(1, .35, 1), 1.3)) + .05 * noise(p * V(1, .3, 1), 4)
    door, window = V(-.52, .92, 1.6), V(.72, 1.32, 1.45)
    nook = union(capsule(door + V(0, -.75, 0), door + V(0, .35, 0), .50, .50), capsule(window - V(0, 0, .2), window + V(0, 0, .6), .33, .33)); body = cut(ribbed, nook)
    def paint(p): c = np.tile(BARK, (len(p), 1)) * (1 + .18 * noise(p, 1.6))[:, None]; return mix(c, V(.42, .62, .16), step(noise(p, 1.9) + (1 - step(p[:, 1], .0, .9)) * .7, .42, .75) * .8)
    m = Model(body, 5); m.add(body, (-3.5, -.05, -3.4), (3.5, 2.6, 3.4), 5200, paint, .055); m.write(pack, 'hut/bark', uv='round', scale=1.0)
    # Дах — кошлата мохова шапка, з-під неї стирчить солома; комин — порожниста гілка, що пустила листя.
    crown = lambda p: melt([ball((.05, 2.28, -.05), (2.02, 1.12, 2.0)), ball((-.6, 2.65, .1), (1.0, .72, 1.0)), ball((.75, 2.45, -.4), (.9, .75, .9))], .3)(p) + .09 * noise(p, 2.3) + .04 * noise(p, 6)
    roof = cut(crown, lambda p: p[..., 1] - 2.02 - .10 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 7)); green = lambda p: mix(np.tile(MOSS, (len(p), 1)), V(.30, .27, .075), step(noise(p, 1.5), .0, .6)) * (1 + .3 * noise(p, 7))[:, None]
    m = Model(union(roof, body), 4); p, n, t = m.add(roof, (-2.4, 1.7, -2.4), (2.4, 3.8, 2.4), 2600, green, .045); m.hair(p, n, t, green, 3600, .15, lambda q: np.stack([q[:, 0] * .5, np.full(len(q), -.5), q[:, 2] * .5], 1), lift=.55, width=.014)
    e = np.linspace(0, math.tau, 300); eaves = np.stack([1.96 * np.sin(e), np.full(300, 2.10), 1.94 * np.cos(e)], 1); straw = V(.95, .70, .28)
    for i, q in enumerate(eaves): d = V(math.sin(e[i]), 0, math.cos(e[i])); L = rng_(.26, .50); s = np.cross(d, V(0, 1, 0)) * rng_(.012, .028); tip = q + V(0, -L, 0) + d * rng_(-.02, .10) + s * rng_(-3, 3); m.raw(np.array([q - s, q + s, tip]), np.tile(d + V(0, .3, 0), (3, 1)) / 1.05, [(0, 1, 2), (2, 1, 0)], straw * rng_(.6, 1.2))
    m.write(pack, 'hut/roof', scale=1.4)
    pipe = cut(limb([(.95, 2.55, -.55), (1.05, 3.35, -.62), (1.32, 3.85, -.60), (1.36, 4.35, -.58)], (.30, .23, .20, .23), .10), capsule((1.36, 4.2, -.58), (1.36, 4.8, -.58), .15, .16)); twig = limb([(1.22, 3.72, -.60), (1.62, 4.00, -.50), (1.80, 4.28, -.52)], (.06, .04, .02), .02)
    m = Model(None, 3); m.add(rough(melt([pipe, twig], .05), .03, 5), (.5, 2.3, -1.1), (2.0, 4.6, .1), 900, BARK, .028); m.write(pack, 'hut/pipe', uv='round', scale=.5)
    # Двері з трьох дощок і одвірок, ґанок, будиночок із півмісяцем, лавка, огорожа-гілки.
    m = Model(None, 2); round_top = lambda p: capsule(door + V(0, -.75, -.03), door + V(0, .35, -.03), .455, .455)(p * V(1, 1, 1) * 1.0)
    for i in range(4): x = door[0] - .345 + i * .23; plank = lambda p, x=x: np.maximum(np.maximum(np.linalg.norm(np.stack([p[..., 0] - door[0], np.maximum(p[..., 1] - door[1] - .35, 0)], -1), axis=-1) - .47, abs(p[..., 0] - x) - .108), np.maximum(abs(p[..., 2] - 1.42) - .045, .08 - p[..., 1])); m.add(plank, (x - .15, .0, 1.33), (x + .15, 1.82, 1.52), 130, V(.85, .52, .30) * rng_(.75, 1.1), .02)
    arch = [door + V(.55 * math.cos(a), .35 + .55 * math.sin(a), .03) for a in np.linspace(0, math.pi, 9)]; m.add(rough(limb([door + V(.57, -.92, .03), *arch, door + V(-.57, -.92, .03)], [.105] + [.09] * 9 + [.115], .03), .02, 5), (-1.3, -.08, 1.35), (.3, 2.05, 1.95), 700, V(.95, .70, .46), .028)
    m.add(rough(ring(window + V(0, 0, .06), (0, 0, 1), .37, .070), .02, 6), window - .5, window + .5, 420, V(.95, .70, .46), .024); m.add(union(rod(window + V(-.33, 0, -.03), window + V(.33, 0, -.03), .022), rod(window + V(0, -.33, -.03), window + V(0, .33, -.03), .022)), window - .4, window + .4, 120, V(.7, .48, .30), .014)
    for y in (.48, 1.18): m.add(block((door[0] - .02, y, 1.475), (.38, .055, .022), .008, spin('z', .05)), (-1.0, y - .12, 1.4), (-.05, y + .12, 1.55), 60, V(.55, .36, .22), .014)
    m.add(ball((-.21, .88, 1.51), (.035, .035, .035)), (-.3, .8, 1.42), (-.1, .96, 1.6), 60, (.75, .48, .12), .008)
    for i in range(3): m.add(block((-.52, .10 - i * .035, 1.95 + i * .30), (.62 - i * .03, .035, .135), .012, spin('y', rng_(-.06, .06))), (-1.35, -.1, 1.7 + i * .3), (.3, .25, 2.2 + i * .3), 60, V(.9, .68, .45) * rng_(.8, 1.1), .02)
    shed = V(-3.35, 0, .15); tilt = spin('z', -.07)
    for i in range(5): m.add(block(shed + V(-.42 + i * .21, .98, .46), (.098, .95 + rng_(-.03, .05), .025), .006, tilt), shed + V(-.8, -.1, .3), shed + V(.8, 2.2, .6), 60, V(.88, .66, .44) * rng_(.7, 1.1), .022)
    for s in (-1, 1): m.add(block(shed + V(s * .52, .98, 0), (.025, .95, .46), .006, tilt), shed + V(s * .52 - .25, -.1, -.6), shed + V(s * .52 + .25, 2.2, .6), 60, V(.70, .52, .35), .025)
    m.add(block(shed + V(.05, 2.06, .02), (.72, .045, .66), .01, spin('z', .10)), shed + V(-.9, 1.7, -.8), shed + V(1.0, 2.4, .8), 80, V(.55, .60, .30), .025)
    m.write(pack, 'hut/wood', scale=.55)
    m = Model(); moon = lambda p: np.maximum(np.maximum(np.linalg.norm(p - shed - V(.06, 1.55, .49), axis=-1) - .10, .092 - np.linalg.norm(p - shed - V(.115, 1.58, .49), axis=-1)), abs(p[..., 2] - shed[2] - .49) - .012); m.add(moon, shed + V(-.1, 1.4, .44), shed + V(.2, 1.7, .54), 120, (.012, .010, .008), .006); m.write(pack, 'hut/moon')
    # За шибкою хтось є: велика голова з вухами-ріжками, самий силует.
    m = Model(); W = window + V(0, .035, -.10); shape = union(melt([ball(W + V(0, -.02, 0), (.150, .172, .03)), ball(W + V(0, -.27, 0), (.27, .13, .03))], .05), *[melt([capsule(W + V(s * .12, .075, 0), W + V(s * .235, .135, 0), .017, .022), ball(W + V(s * .245, .140, 0), (.034, .032, .02))], .012) for s in (-1, 1)]); m.add(shape, W - V(.42, .45, .05), W + V(.42, .30, .05), 420, (.028, .040, .012), .010); m.write(pack, 'hut/shade')
    m = Model()
    for s in (-1, 1): e = W + V(s * .056, .030, .030); m.add(ball(e, (.030, .021, .010)), e - .04, e + .04, 60, (.95, .92, .78), .005, .55); m.add(ball(e + V(0, 0, .009), (.010, .012, .006)), e - .03, e + .03, 30, (.02, .015, .01), .003)
    m.write(pack, 'hut/eyes'); 
    m = Model(); m.add(ball(window + V(0, 0, -.30), (.36, .36, .03)), window - V(.45, .45, .4), window + V(.45, .45, -.2), 160, (1.0, .62, .22), .025, .62); m.write(pack, 'hut/pane')


_r = np.random.default_rng(12)
def rng_(a, b): return float(_r.uniform(a, b))


# ═══ Двір біля ківша ═══
def thunder(pack):
    """Громовержець із саг: руда борода в косі, кольчуга, залізні рукавиці, пояс сили, вовняний плащ."""
    MAIL, IRON, GOLD, HAIR, HIDE, CAPE = V(.105, .125, .155), V(.30, .33, .37), V(.62, .38, .09), V(.56, .25, .065), V(.115, .062, .034), V(.44, .030, .026)
    body = melt([trunk(broad=1.22, puff=.022), *[capsule((s * .06, .98, 0), (s * .10, .72, 0), .135, .145) for s in (-1, 1)]], .06)
    def scale(p, HIDE=HIDE, GOLD=GOLD):
        a = np.arctan2(p[:, 0], p[:, 2] + 1e-6) * 9; row = np.floor(p[:, 1] / .046); k = (p[:, 1] / .046 - row); arc = abs(((a + (row % 2) * .5) % 1) - .5); c = np.tile(MAIL, (len(p), 1)) * (1.0 + 1.1 * step(k - arc * 1.1, .15, .5))[:, None]
        return c
    S = 1.24; ways = [((-.40, 1.25, .04), (-.40, 1.05, .20)), ((.42, 1.25, .02), (.43, .99, .10))]; arms = []
    for s, (e, w) in zip((-1, 1), ways): o, f = arm(s, e, w, (.092, .078, .058), 1.0, S); E_, W_ = V(*e), V(*w); along = lambda p, a=W_, d=(E_ - W_) / np.linalg.norm(E_ - W_): (p - a) @ d; arms.append((o, [(f, flat(*SKIN), 700), (dress(f, .012, lambda p: 1.335 - p[..., 1]), scale, 700), (dress(f, .012, lambda p, a=along: a(p) - .155), flat(*(IRON * .62)), 420), (dress(f, .020, lambda p, a=along: abs(a(p) - .145) - .012), flat(*GOLD), 200)], hand(w, W_ - E_, 0, 1.22)))
    legs = [(HIP * V(s, 1, 1), leg(s, (.115, .080, .064))[1]) for s in (-1, 1)]
    def boots(s): f = melt([shoe(s, .16, .07), capsule((s * .1, .08, -.02), (s * .1, .40, 0), .066, .082)], .03); return f, lambda p: mix(np.tile(HIDE, (len(p), 1)), V(.40, .30, .19), step(np.sin(p[:, 1] * 95 + p[:, 0] * 40), .55, .8))
    def extras(m):
        C = V(0, 1.675, .012); face(m, V(.62, .36, .25), brow=HAIR * .5, iris=(.07, .22, .42), stern=.55, ears=False); tone = lambda q: np.tile(HAIR, (len(q), 1)) * (1 + .5 * noise(q * V(3, 1, 3), 16))[:, None]
        locks = melt([cut(ball(C + V(0, .036, -.022), (.094, .098, .110)), ball(C + V(0, -.045, .105), (.078, .108, .085))), *[limb([C + V(s * .078, .03, -.01), C + V(s * .100, -.09, -.012), C + V(s * .118, -.215, .022)], (.028, .036, .020), .02) for s in (-1, 1)], limb([C + V(0, 0, -.09), C + V(0, -.12, -.105), C + V(0, -.27, -.125)], (.075, .095, .070), .03)], .03)
        p, n, t = m.add(locks, C + V(-.20, -.36, -.24), C + V(.20, .16, .13), 1300, tone, .0085); m.hair(p, n, t, tone, 1700, .062, lambda q: np.stack([np.where(q[:, 1] > C[1] + .05, q[:, 0] * 9 + np.sign(q[:, 0]) * .5, q[:, 0]), np.full(len(q), -1.0), np.where(q[:, 1] > C[1] + .05, (q[:, 2] - C[2]) * 5 - .5, .05)], 1), lift=-.10, width=.0048)
        beard = melt([ball(C + V(0, -.088, .058), (.060, .050, .046)), *[capsule(C + V(s * .060, -.035, .030), C + V(s * .030, -.100, .060), .020, .028) for s in (-1, 1)], *[capsule(C + V(s * .030, -.044, .088), C + V(0, -.038, .096), .007, .009) for s in (-1, 1)], ball(C + V(0, -.150, .062), (.036, .050, .030))], .018); beard = cut(beard, ball(C + V(0, -.060, .100), (.019, .0085, .03)))
        p, n, t = m.add(beard, C + V(-.10, -.23, -.02), C + V(.10, .0, .14), 900, tone, .006); m.hair(p, n, t, tone, 1000, .045, lambda q: np.stack([q[:, 0] * 1.5, np.full(len(q), -1.0), np.full(len(q), .25)], 1), lift=.08, width=.0036)
        for s in (-1, 1):
            braid = [C + V(s * .026, -.15 - i * .026, .078 - i * .002) for i in range(6)]
            for i, q in enumerate(braid): m.add(ball(q, (.0135 - i * .0008, .0165, .0125)), q - .03, q + .03, 44, tone, .0045)
            q = braid[-1] + V(0, -.018, 0); m.add(rod(q, q + V(0, -.018, 0), .0135), q - .04, q + .04, 50, GOLD, .004)
        belt = lambda p: np.maximum(abs(body(p) - .010) - .010, abs(p[..., 1] - 1.005) - .034); m.add(belt, (-.3, .94, -.25), (.3, 1.07, .25), 700, lambda p: mix(np.tile(HIDE * .8, (len(p), 1)), GOLD, np.exp(-((abs(p[:, 1] - 1.005) - .025) / .006) ** 2)), .008); b = V(0, 1.005, .168); m.add(melt([rod(b - V(0, 0, .02), b + V(0, 0, .018), .056)], .002), b - .08, b + .08, 200, GOLD, .005); m.add(union(ring(b + V(0, 0, .018), (0, 0, 1), .036, .006), capsule(b + V(-.025, -.02, .02), b + V(.025, .02, .02), .006, .006), capsule(b + V(-.025, .02, .02), b + V(.025, -.02, .02), .006, .006)), b - .08, b + .08, 260, GOLD * 1.6, .004)
        fur_ = melt([capsule((-.20, 1.500, -.02), (.20, 1.500, -.02), .070, .070), ball((0, 1.50, -.09), (.17, .07, .07))], .04); wool = lambda q: mix(np.tile(V(.13, .085, .055), (len(q), 1)), V(.42, .32, .22), step(noise(q, 28), .0, .6)); p, n, t = m.add(fur_, (-.32, 1.38, -.22), (.32, 1.62, .12), 420, wool, .012); m.hair(p, n, t, wool, 1500, .055, lambda q: np.stack([q[:, 0] * 3, np.full(len(q), -.7), q[:, 2] * 4], 1), lift=.55, width=.0055)
        for s in (-1, 1): q = V(s * .125, 1.475, .085); m.add(rod(q, q + V(s * .004, .002, .022), .034), q - .06, q + .06, 200, GOLD, .004)
    layers = [(lambda p: np.maximum(body(p), .985 - p[..., 1]), scale, 5200), (lambda p: np.maximum(body(p) - .006, p[..., 1] - 1.01), lambda p: V(.115, .062, .034) * (.75 + .5 * step(np.sin(np.arctan2(p[:, 0], p[:, 2]) * 16), -.6, .2))[:, None], 1100), (dress(body, .016, lambda p: abs(p[..., 1] - .770) - .016), flat(*GOLD), 300)]
    person(pack, 'thunder', layers, None, arms, legs, None, flat(*HIDE), boots, extras, glove=flat(*(IRON * .62)), low=.60, tri=(6200, 1300, 900))
    u, v = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(0, 1, 15), indexing='xy'); wide = .235 + .20 * v; fold = .040 * v ** .7 * np.sin(u * 14) ; cloak = np.stack([u * wide, 1.50 - 1.30 * v, -.115 - .20 * v - .06 * (1 - u ** 2) + fold], -1)
    m = Model(); m.sheet(cloak, lambda p: np.tile(CAPE, (len(p), 1)) * (1 + 3.0 * np.interp(p[:, 2] + .115 + .2 * (1.5 - p[:, 1]) / 1.3, [-.09, .03], [-.18, .10]))[:, None]); m.write(pack, 'thunder/cape', (0, 1.50, -.115))
    # Молот: сплюснутий брус зі скошеними кутами, на обусі соняшник, коротке руків'я.
    slab = cut(cut(block((0, 0, 0), (.26, .125, .135), .012), lambda p: -(abs(p[..., 0]) * .72 + abs(p[..., 1]) - .275)), lambda p: -(abs(p[..., 0]) * .72 + abs(p[..., 2]) - .285)); lines = lambda p: np.minimum(abs(abs(p[..., 0]) - .165), abs(np.hypot(p[..., 0], p[..., 1]) - .098)) - .0065
    head = lambda p: np.maximum(slab(p), -np.maximum(lines(p), -slab(p) - .007)); petals = [ball((.052 * math.cos(a), .052 * math.sin(a), .1335), (.026, .026, .010)) for a in np.linspace(0, math.tau, 12)[:-1]]
    def iron(p): e = step(abs(p[:, 0]) * .72 + np.maximum(abs(p[:, 1]), abs(p[:, 2])), .255, .272); c = mix(np.tile(V(.17, .185, .205), (len(p), 1)) * (1 + .2 * noise(p, 14))[:, None], V(.46, .48, .50), e * .7); return mix(c, GOLD * 1.1, 1 - step(lines(p), -.002, .003))
    m = Model(head, .6); m.add(head, (-.30, -.17, -.17), (.30, .17, .17), 2600, iron, .0065); m.add(union(*petals), (-.1, -.1, .11), (.1, .1, .16), 700, GOLD * 1.5, .0045); m.add(ball((0, 0, .137), (.030, .030, .011)), (-.05, -.05, .11), (.05, .05, .16), 100, (.09, .045, .02), .004)
    grip = lambda p: rod((0, .11, 0), (0, .52, 0), .026, .006)(p) - .004 * np.sin(p[..., 1] * 210 + np.arctan2(p[..., 0], p[..., 2])); m.add(grip, (-.06, .08, -.06), (.06, .55, .06), 700, lambda p: V(.17, .085, .040) * (1 + .5 * np.sin(p[:, 1] * 210 + np.arctan2(p[:, 0], p[:, 2])))[:, None], .005); m.add(union(rod((0, .505, 0), (0, .555, 0), .036), ring((0, .59, 0), (0, 0, 1), .030, .0085)), (-.06, .48, -.06), (.06, .65, .06), 520, GOLD, .0035); m.add(rod((0, .115, 0), (0, .155, 0), .038), (-.06, .1, -.06), (.06, .17, .06), 100, GOLD, .006); m.write(pack, 'hammer')
    crag = lambda p: melt([ball((0, .18, 0), (.88, .40, .74)), ball((.35, .12, .28), (.52, .30, .46)), ball((-.42, .10, -.2), (.5, .30, .5))], .12)(p) + .10 * abs(noise(p, 2.4)) + .035 * noise(p, 6) ; rock = cut(cut(crag, block((0, 1.0, 0), (3, .53, 3), 0)), block((0, -.5, 0), (3, .5, 3), 0)); m = Model(rock, 2); m.add(rock, (-1.2, -.02, -1.1), (1.2, .7, 1.1), 1500, lambda p: mix(np.tile(V(.86, .84, .80), (len(p), 1)), V(.45, .55, .22), step(noise(p, 3.5) - p[:, 1] * .6, .25, .6) * .7), .024); m.write(pack, 'rock', scale=.7)


def riders(pack):
    """Дві пасажирки з пакетами: одна голосує, друга махає."""
    for name in ('rose', 'mint'):
        rose = name == 'rose'; tone = V(.64, .41, .29) if rose else V(.56, .34, .225); TOP, SKIRT, HAIR, SHOE = (V(.72, .115, .085), V(.13, .20, .36), V(.105, .048, .024), V(.80, .70, .55)) if rose else (V(.80, .74, .60), V(.055, .33, .30), V(.62, .40, .16), V(.55, .09, .06))
        base = trunk(True); body = folds(melt([base, *[capsule((s * .055, .95, -.004), (s * .076, .76, 0), .108, .082) for s in (-1, 1)]], .05), .002, 11) if rose else folds(cut(melt([base, lambda p: np.linalg.norm(p * V(1, 0, 1.15), axis=-1) - (.135 + (1.04 - p[..., 1]) * .46 + .016 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 13)) * (p[..., 1] < 1.05) + (p[..., 1] > 1.05) * 1.0], .02), block((0, .36, 0), (1, .33, 1), 0)), .004, 11)
        def cloth(p, rose=rose, tone=tone): c = np.tile(tone, (len(p), 1)); top = step(p[:, 1] + abs(p[:, 0]) * .25 * (p[:, 2] > 0), 1.022, 1.028); neck = step(p[:, 1] + (0.0 if rose else .06) - 1.6 * np.maximum(.07 - abs(p[:, 0]), 0) * (p[:, 2] < 0) + 1.1 * np.maximum(.085 - abs(p[:, 0]), 0) * (p[:, 2] > 0), 1.462, 1.470); c = mix(np.tile(SKIRT, (len(p), 1)), TOP, top); c = mix(c, V(.42, .22, .10), np.exp(-((p[:, 1] - 1.022) / .013) ** 4)); return mix(c, tone, neck)
        yoke = (lambda p: np.where(p[..., 2] > 0, p[..., 1] - 1.455 + .55 * np.maximum(.10 - abs(p[..., 0]), 0), p[..., 1] - 1.485)) if rose else (lambda p: np.where(p[..., 2] > 0, p[..., 1] - 1.395 - .55 * np.maximum(abs(p[..., 0]) - .055, 0), p[..., 1] - 1.400 - .5 * np.maximum(abs(p[..., 0]) - .07, 0)))
        hem = 1.000 if rose else 1.035; torso = [(lambda p: np.maximum(base(p), p[..., 1] - 1.70), flat(*tone), 1500), (dress(base, .007, lambda p: np.maximum(yoke(p), hem - p[..., 1])), flat(*TOP), 1700), (lambda p: np.maximum(body(p) - .003, p[..., 1] - 1.035), lambda p: np.tile(SKIRT, (len(p), 1)) * (1 + .15 * noise(p, 40))[:, None], 1700), (dress(base, .016, lambda p: abs(p[..., 1] - 1.028) - .014), flat(.42, .20, .08), 300)]
        ways = [((-.30, 1.27, .08), (-.36, 1.45, .28)), ((.245, 1.21, -.03), (.262, .985, .05))] if rose else [((-.235, 1.21, -.03), (-.250, .985, .05)), ((.33, 1.40, .05), (.36, 1.66, .10))]; arms = []
        for s, (e, w) in zip((-1, 1), ways): o, f = arm(s, e, w, (.046, .037, .027), 1, .84); arms.append((o, [(f, flat(*tone), 800)] + ([(dress(f, .007, lambda p, S=o: np.linalg.norm(p - S, axis=-1) - .135), flat(*TOP), 260)] if rose else []), hand(w, V(*w) - V(*e), .006, .84)))
        legs = [(HIP * V(s * .84, 1, 1), limb([(s * .077, .93, 0), (s * .082, .50, .015), (s * .086, .10, -.012)], (.090, .055, .036), .03)) for s in (-1, 1)]
        def extras(m, rose=rose, tone=tone):
            C = V(0, 1.675, .012); face(m, tone, brow=HAIR * .8, iris=(.07, .16, .10) if rose else (.08, .20, .32), lips=(.62, .07, .07) if rose else (.60, .16, .14), female=True); hue = lambda q: np.tile(HAIR, (len(q), 1)) * (1 + .45 * noise(q * V(3, .8, 3), 18))[:, None]
            crown = cut(ball(C + V(0, .036, -.018), (.090, .098, .110)), ball(C + V(0, -.045, .100), (.066, .100, .076)))
            tress = [*[limb([C + V(s * .072, .03, .005), C + V(s * .094, -.09, .000), C + V(s * .105, -.22, .045)], (.028, .036, .018), .02) for s in (-1, 1)], limb([C + V(0, .0, -.085), C + V(0, -.14, -.105), C + V(0, -.34, -.110)], (.078, .090, .050), .03)] if rose else [limb([C + V(0, .075, -.105), C + V(0, .070, -.165), C + V(.0, -.06, -.195), C + V(.02, -.22, -.170)], (.036, .044, .042, .014), .02)]
            p, n, t = m.add(melt([crown, *tress], .025), C + V(-.18, -.44, -.28), C + V(.18, .16, .13), 1300, hue, .0085); m.hair(p, n, t, hue, 1500, .050, (lambda q: np.stack([np.where(q[:, 1] > C[1] + .05, q[:, 0] * 9 + np.sign(q[:, 0]) * .5, q[:, 0]), np.full(len(q), -1.0), np.where(q[:, 1] > C[1] + .05, (q[:, 2] - C[2]) * 5 - .5, .03)], 1)) if rose else (lambda q: np.stack([q[:, 0] * -3, np.where(q[:, 2] < -.13, -1.0, (C[1] + .07 - q[:, 1]) * 6), np.where(q[:, 2] < -.13, -.1, -1.4)], 1)), lift=-.12, width=.0042)
            # Сонячні окуляри: в однієї на очах, у другої на волоссі.
            g = C + (V(0, .010, .092) if rose else V(0, .098, .052)); lean = spin('x', 0 if rose else -.75)
            for s in (-1, 1): e = g + V(s * .031, 0, 0); m.add(ball(e, (.027, .023, .010)) if rose else block(e, (.024, .018, .006), .006, lean), e - .045, e + .045, 160, (.030, .022, .026) if rose else (.09, .045, .025), .004); m.add(capsule(g + V(s * .055, .004, -.008), g + V(s * .082, .0, -.100 if rose else -.06), .0026, .0026), g + V(s * .068 - .03, -.03, -.13), g + V(s * .068 + .03, .03, .02), 40, (.03, .022, .026), .0035)
            m.add(capsule(g + V(-.008, .004, .004), g + V(.008, .004, .004), .003, .003), g - .02, g + .02, 30, (.03, .022, .026), .003)
        def shoes(s, rose=rose): return (melt([shoe(s, .115, .030), capsule((s * .098, .06, -.01), (s * .095, .10, -.010), .042, .038)], .02), SHOE)
        person(pack, name, torso, None, arms, legs, None, (lambda p: np.tile(V(.10, .165, .31), (len(p), 1)) * (1 + .2 * noise(p, 40))[:, None]) if rose else flat(*tone), shoes, extras, glove=flat(*tone), low=.66)
        w = V(*ways[1 if rose else 0][1]); m = Model()
        for i, (hue, hand_) in enumerate(((V(.85, .52, .07), V(.9, .85, .7)), (V(.05, .30, .32), V(.9, .85, .7)))): q = w + V(.0, -.36 - i * .02, .02 + (i - .5) * .10); m.add(cut(block(q, (.115 - i * .02, .135, .040), .004, spin('x', .05 - i * .1)), block(q + V(0, .10, 0), (.100 - i * .02, .10, .030), .002)), q - .17, q + .17, 260, hue, .009); m.add(limb([q + V(-.05, .13, 0), w + V(0, -.085, .02), q + V(.05, .13, 0)], (.004,) * 3, .003), q + V(-.1, .08, -.08), w + V(.1, .02, .12), 90, hand_, .005); m.add(ball(q + V(0, -.01, .040), (.032, .032, .006)), q + V(-.05, -.06, .01), q + V(.05, .05, .07), 50, hand_, .006)
        m.write(pack, f'{name}/bags', SHOULDER * V(-.84 if not rose else .84, 1, 1))


def roadster(pack):
    """Відкрите авто з довгим капотом: дуги крил, хромовані дрібниці, шкіряний салон. Дивиться в +x."""
    RED, CHROME, HIDE, DARK, CREAM = V(.56, .034, .026), V(.52, .55, .57), V(.40, .185, .080), V(.022, .022, .025), V(.80, .72, .56); X = (1.22, -1.18)
    hull = melt([block((0, .56, 0), (1.92, .21, .70), .17), ball((1.05, .70, 0), (.95, .22, .56)), ball((-1.35, .74, 0), (.62, .20, .60)), *[ball((x, .60, s * .60), (.56, .34, .22)) for x in X for s in (-1, 1)]], .12)
    wells = union(*[rod((x, .32, s * .47), (x, .32, s * 1.2), .395, .02) for x in X for s in (-1, 1)]); tub = melt([block((-.22, 1.02, 0), (.62, .42, .52), .10)], .01); shell = cut(cut(cut(hull, wells), tub), block((0, -.25, 0), (4, .50, 4), 0)); seam = lambda p: np.minimum(np.where(p[..., 1] < .82, abs(p[..., 0] - .44), 9), np.where(p[..., 1] < .82, abs(p[..., 0] + .62), 9)); lid = lambda p: np.where((p[..., 0] > .55) & (p[..., 1] > .70), abs(abs(p[..., 2]) - .44), 9)
    skin_ = lambda p: shell(p) + .010 * np.exp(-(np.minimum(seam(p), lid(p)) / .010) ** 2)
    def paint(p): c = np.tile(RED, (len(p), 1)); c = mix(c, HIDE * .55, (tub(p) < .02).astype(float)); c = mix(c, DARK, (wells(p) < .02).astype(float)); c = mix(c, DARK, step(-p[:, 1], -.30, -.27)); return mix(c, c * .35, np.exp(-(np.minimum(seam(p), lid(p)) / .010) ** 2))
    m = Model(skin_, 2); m.add(skin_, (-2.1, .2, -.9), (2.1, 1.1, .9), 6400, paint, .021)
    for s in (-1, 1):
        for x, dz in ((-.42, .0),): b = V(x, .70, s * .275); m.add(melt([block(b, (.24, .085, .215), .06), block(b + V(-.27, .26, 0), (.075, .27, .215), .06, spin('z', .20)), ball(b + V(-.36, .56, 0), (.055, .085, .12))], .05), b + V(-.55, -.12, -.27), b + V(.30, .72, .27), 620, lambda p, b=b: HIDE * (1 + .28 * np.sin((p[:, 2] - b[2]) * 95))[:, None], .014)
        q = V(1.845, .665, s * .505); m.add(rod(q - V(.06, 0, 0), q + V(.045, 0, 0), .100), q - .14, q + .14, 200, CHROME, .009); m.add(ball(q + V(.042, 0, 0), (.030, .083, .083)), q - .12, q + .12, 160, (1.0, .82, .50), .008, .55); q = V(-1.885, .66, s * .50); m.add(ball(q, (.045, .055, .085)), q - .11, q + .11, 120, (.75, .06, .035), .008, .22); m.add(melt([capsule((.40, .90, s * .665), (.40, .97, s * .70), .010, .010), ball((.40, .995, s * .725), (.018, .038, .055))], .01), (.3, .85, s * .7 - .12), (.5, 1.06, s * .7 + .12), 110, CHROME, .008); m.add(capsule((-.36, .70, s * .795), (-.24, .70, s * .795), .012, .012), (-.45, .64, s * .8 - .05), (-.15, .76, s * .8 + .05), 50, CHROME, .007)
        for x in (2.02, -2.02): m.add(limb([(x * .955, .46, 0), (x * .945, .46, s * .45), (x * .87, .47, s * .74)], (.050, .048, .036), .02), (x - .32, .38, min(0, s * .82)), (x + .2, .55, max(0, s * .82)), 200, CHROME, .012)
    m.add(ring((.02, 1.00, -.275), (-.88, .47, 0), .165, .014), (-.2, .8, -.5), (.25, 1.2, -.05), 260, V(.16, .07, .03), .008); m.add(union(*[capsule((.02, 1.00, -.275), (.02 + .155 * math.sin(a) * .47, 1.00 + .155 * math.sin(a) * .88, -.275 + .155 * math.cos(a)), .010, .008) for a in (.0, math.pi, -math.pi / 2)]), (-.2, .8, -.5), (.25, 1.2, -.05), 150, CHROME, .007); m.add(capsule((.02, 1.0, -.275), (.30, .85, -.275), .018, .022), (-.05, .78, -.35), (.4, 1.06, -.2), 50, DARK, .01)
    m.add(block((.36, .905, 0), (.075, .055, .50), .03), (.2, .8, -.6), (.5, 1.0, .6), 160, HIDE * .8, .014)
    frame = [V(.52, .90, -.60), V(.34, 1.27, -.55), V(.31, 1.31, -.45), V(.31, 1.31, .45), V(.34, 1.27, .55), V(.52, .90, .60)]; m.add(limb(frame, (.016,) * 6, .01), (.2, .85, -.7), (.62, 1.36, .7), 360, CHROME, .009)
    fold = melt([capsule((-1.02, .95, -.52), (-1.02, .95, .52), .105, .105), capsule((-1.20, .93, -.46), (-1.20, .93, .46), .085, .085)], .04); m.add(folds(fold, .02, 9), (-1.4, .78, -.7), (-.8, 1.12, .7), 420, CREAM, .016)
    m.add(rod((1.90, .56, 0), (1.945, .56, 0), .15, .01), (1.85, .38, -.2), (1.99, .74, .2), 160, DARK, .01); m.add(union(*[rod((1.93, .47 + i * .045, -.13), (1.93, .47 + i * .045, .13), .008) for i in range(5)]), (1.88, .42, -.18), (1.98, .70, .18), 240, CHROME, .007)
    m.write(pack, 'car/body', scale=1.5)
    m = Model(); m.add(melt([rod((0, 0, -.095), (0, 0, .095), .325, .05)], .01), (-.36, -.36, -.13), (.36, .36, .13), 560, lambda p: mix(np.tile(V(.030, .030, .032), (len(p), 1)), CREAM, np.exp(-((np.hypot(p[:, 0], p[:, 1]) - .238) / .020) ** 4)), .014); m.add(union(rod((0, 0, -.100), (0, 0, .100), .195, .02), rod((0, 0, -.118), (0, 0, .118), .060, .015)), (-.22, -.22, -.14), (.22, .22, .14), 420, lambda p: mix(np.tile(CHROME, (len(p), 1)), DARK, step(np.cos(np.arctan2(p[:, 1], p[:, 0]) * 7), .3, .6) * step(np.hypot(p[:, 0], p[:, 1]), .065, .075) * (1 - step(np.hypot(p[:, 0], p[:, 1]), .160, .172))), .0095); m.write(pack, 'car/wheel')
    m = Model()
    for s in (-1, 1): m.add(ball((0, .0, s * .15), (.055, .085, .15)), (-.1, -.12, s * .15 - .2), (.1, .12, s * .15 + .2), 260, V(.92, .70, .10), .012); m.add(limb([(0, 0, s * .03), (.05, -.05, s * .16), (.12, -.10, s * .26)], (.022, .032, .026), .01), (-.05, -.16, min(0, s * .33)), (.18, .06, max(0, s * .33)), 120, V(.80, .56, .06), .011)
    m.add(ball((0, .01, 0), (.05, .055, .05)), (-.08, -.08, -.08), (.08, .1, .08), 90, V(.80, .56, .06), .01); m.write(pack, 'car/bow')


# ═══ Прип'ять ═══
def jester(pack):
    """Клоун зі старої афіші: біле лице, руді пасма вгору, гофрований комір, помпони."""
    SILK, SHADE, RED, WHITE, HAIR = V(.66, .60, .47), V(.40, .34, .25), V(.62, .035, .025), V(.80, .78, .73), V(.50, .070, .012)
    suit = lambda p: mix(np.tile(SILK, (len(p), 1)), SHADE, step(np.sin(np.arctan2(p[:, 0], p[:, 2]) * 13), .80, .98) * .75)
    body = folds(melt([trunk(broad=.94, puff=.040), *[capsule((s * .05, .98, 0), (s * .105, .74, 0), .150, .160) for s in (-1, 1)]], .06), .020, 6)
    # Права з мотузками перед собою, ліва вільна: нею він помахає.
    ways = [((-.345, 1.235, .05), (-.245, 1.330, .275)), ((.350, 1.200, .02), (.345, .965, .130))]; arms = []
    for s, (e, w) in zip((-1, 1), ways):
        S, f = arm(s, e, w, (.082, .088, .070), 1, .97); W_, d = V(*w), (V(*w) - V(*e)) / np.linalg.norm(V(*w) - V(*e))
        frill = lambda p, a=W_, d=d: np.maximum(abs((p - a) @ d + .004 - .010 * np.sin(np.arctan2(p[..., 0] - a[0], p[..., 2] - a[2]) * 9)) - .007, np.linalg.norm(p - a - ((p - a) @ d)[..., None] * d, axis=-1) - .075)
        arms.append((S, [(folds(f, .018, 8), suit, 1300), (frill, flat(*(SILK * 1.15)), 420)], hand(W_ + d * .012, d + V(0, .05, .1), .006, 1.10)))
    legs = [(HIP * V(s, 1, 1), folds(leg(s, (.120, .105, .062))[1], .018, 7)) for s in (-1, 1)]
    def boots(s): return melt([shoe(s, .20, .075), ball((s * .112, .062, .175), (.066, .052, .075)), capsule((s * .1, .08, -.02), (s * .1, .17, -.01), .055, .056)], .03), RED
    def extras(m):
        C = V(0, 1.675, .012); h, (p, n, t) = face(m, WHITE, brow=(.30, .055, .015), iris=(.62, .33, .03), lips=RED, stern=.7)
        dome = ball(C + V(0, .072, -.020), (.081, .078, .094)); m.add(dome, C - V(.1, .02, .13), C + V(.1, .17, .1), 700, WHITE, .006)
        on = lambda x, y, z=.0012: V(x, C[1] + y, surface(h, x, C[1] + y) + z)
        # Намальована усмішка: від губів угору вилицями, до самих очей.
        for s in (-1, 1): line = [on(s * x, y) for x, y in ((.020, -.0565), (.036, -.047), (.047, -.030), (.049, -.012))]; m.add(limb(line, (.0050, .0040, .0030, .0014), .003), np.min(line, 0) - .012, np.max(line, 0) + .012, 160, RED, .0022)
        m.add(ball(C + V(0, -.026, .112), (.0175, .0165, .0150)), C + V(-.03, -.05, .08), C + V(.03, 0, .14), 160, RED, .0032)
        tufts = [limb([C + V(s * .066, .030, -.030), C + V(s * .104, .060, -.030), C + V(s * .118, .115, -.020), C + V(s * .108, .160, -.004)], (.042, .046, .034, .008), .03) for s in (-1, 1)] + [limb([C + V(0, .120, -.060), C + V(0, .158, -.050), C + V(.010, .190, -.015)], (.046, .030, .006), .03), ball(C + V(0, .010, -.078), (.070, .080, .040))]
        crown = melt(tufts, .03); tone = lambda q: np.tile(HAIR, (len(q), 1)) * (1 + .45 * noise(q * V(3, 1, 3), 18))[:, None]
        p, n, t = m.add(crown, C + V(-.21, -.10, -.15), C + V(.21, .26, .08), 900, tone, .0080); m.hair(p, n, t, tone, 2600, .034, lambda q: np.stack([np.sign(q[:, 0]) * .45, np.full(len(q), 1.0), np.full(len(q), .1)], 1), lift=.18, width=.0036)
        # Гофрований комір у два ряди.
        for y, R in ((1.520, .205), (1.492, .235)):
            a = lambda p: np.arctan2(p[..., 0], p[..., 2]); r_ = lambda p: np.hypot(p[..., 0], p[..., 2])
            ruff = lambda p, y=y, R=R: np.maximum(np.maximum(abs(p[..., 1] - y - .030 * np.sin(a(p) * 15) * np.clip((r_(p) - .06) / .14, 0, 1)) - .0055, r_(p) - R), .050 - r_(p))
            m.add(ruff, (-.27, y - .06, -.27), (.27, y + .06, .27), 2000, V(.84, .80, .70), .0065)
        for y in (1.385, 1.230, 1.075): q = V(0, y, surface(body, 0, y, far=.4) + .018); p, n, t = m.add(ball(q, (.034, .034, .030)), q - .06, q + .06, 120, RED, .009); m.hair(p, n, t, flat(*RED), 520, .008, lambda k, q=q: k - q, lift=1.6, width=.0048)
    person(pack, 'jester', body, suit, arms, legs, suit, suit, boots, extras, glove=flat(.80, .78, .72), low=.60, tri=(3600, 1300, 1000))


def squad(pack):
    """Боєць у в'язаній масці: піщані штани в плямах, жилет із кишенями, наколінники."""
    SAND, SPOT, OLIVE, KNIT, STRAP = V(.44, .34, .20), V(.20, .15, .085), V(.105, .125, .065), V(.030, .030, .034), V(.055, .060, .038)
    camo = lambda p: mix(mix(np.tile(SAND, (len(p), 1)), SPOT, step(noise(p, 11), .10, .20)), V(.115, .125, .060), step(-noise(p + 3, 9), .28, .38))
    shirt = lambda p: mix(camo(p), V(.150, .165, .125), step(p[:, 1], .985, 1.0)); sleeve = flat(.150, .165, .125)
    body = folds(melt([trunk(broad=1.04, puff=.012), *[capsule((s * .05, .97, 0), (s * .098, .80, 0), .112, .106) for s in (-1, 1)]], .05), .012, 8)
    vest = dress(body, .026, lambda p: np.maximum(np.maximum(1.075 - p[..., 1], p[..., 1] - 1.470), .070 * step(p[..., 1], 1.36, 1.47) - abs(p[..., 0]) + .0))
    # Лікті зігнуті: він завжди або біжить, або от-от побіжить.
    ways = [((-.315, 1.215, -.085), (-.265, 1.245, .165)), ((.315, 1.215, -.085), (.265, 1.245, .165))]; arms = []
    for s, (e, w) in zip((-1, 1), ways): S, f = arm(s, e, w, (.070, .058, .046), 1, 1.03); arms.append((S, folds(f, .010, 9), hand(w, V(*w) - V(*e), -.002, 1.04)))
    legs = [(HIP * V(s, 1, 1), folds(leg(s, (.112, .084, .066))[1], .013, 8)) for s in (-1, 1)]
    def boots(s): return melt([shoe(s, .14, .065), capsule((s * .1, .08, -.02), (s * .1, .20, -.01), .057, .058)], .03), V(.035, .028, .022)
    def extras(m):
        C = V(0, 1.675, .012); h, _ = face(m, V(.52, .33, .22), brow=(.05, .03, .02), stern=.8, ears=False)
        slit = block(C + V(0, .013, .09), (.054, .0175, .07), .012); mask = dress(h, .0075, lambda p: -slit(p)); ribs = lambda p: np.tile(KNIT, (len(p), 1)) * (1 + .45 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 52))[:, None]
        m.add(lambda p: np.maximum(mask(p), -h(p) - .004), C - V(.12, .19, .14), C + V(.12, .15, .15), 2600, ribs, .0058)
        m.add(vest, (-.30, 1.05, -.24), (.30, 1.50, .26), 1500, OLIVE, .009)
        for x, y, w in ((-.105, 1.150, .042), (0, 1.145, .046), (.105, 1.150, .042), (-.085, 1.300, .036)): z = surface(body, x, y, far=.4) + .034; q = V(x, y, z); m.add(union(block(q, (w, .055, .022), .010), block(q + V(0, .036, .010), (w + .003, .018, .018), .006)), q - .09, q + .09, 160, OLIVE * .8, .007)
        belt = lambda p: np.maximum(abs(body(p) - .012) - .011, abs(p[..., 1] - 1.030) - .024); m.add(belt, (-.3, .98, -.25), (.3, 1.08, .25), 420, STRAP, .009)
        r_ = V(.105, 1.330, surface(body, .105, 1.330, far=.4) + .036); m.add(union(block(r_, (.022, .042, .015), .006), capsule(r_ + V(.012, .04, 0), r_ + V(.012, .135, 0), .0045, .0035)), r_ - .08, r_ + V(.06, .16, .06), 160, KNIT, .005)
    person(pack, 'squad', body, shirt, arms, legs, sleeve, camo, boots, extras, glove=flat(*KNIT), low=.70, tri=(5200, 1500, 1900))
    for s, side in zip((-1, 1), 'rl'): q = V(s * .099, .50, .062); m = Model(); m.add(ball(q, (.058, .074, .040)), q - .10, q + .10, 180, KNIT * 1.8, .009); m.write(pack, f'squad/knee-{side}', HIP * V(s, 1, 1))


# ═══ Квартира ═══
def crew(pack):
    """Троє з-під плінтуса: малий, опецькуватий і довготелесий. Зріст — чотирнадцять сантиметрів."""
    for name, shell, belly, long, wide, iris, grin in (('imp', V(.62, .115, .085), V(.86, .52, .36), .80, 1.00, V(.10, .30, .05), 1.0), ('tub', V(.030, .20, .22), V(.62, .66, .40), .92, 1.45, V(.42, .10, .03), .8), ('pole', V(.245, .235, .055), V(.70, .62, .34), 1.35, .82, V(.05, .13, .34), 1.1)):
        # Ліплено вдесятеро більшим: інакше вії й вуса губляться в сітці.
        H = .42 * long + .42; mid = .42 + .16 * long; W = .165 * wide; C = V(0, H + .20, .02); body = melt([ball((0, mid, 0), (W, .205 * long + .02, W * .86)), capsule((0, mid, 0), (0, H, 0), W * .55, .055)], .06)
        head = melt([ball(C, (.205, .175, .165)), ball(C + V(0, -.085, .050), (.175, .095, .130))], .06)
        def paint(p, mid=mid, belly=belly, shell=shell, W=W): front = step(p[:, 2], W * .30, W * .55) * step(-abs(p[:, 0]), -W * .72, -W * .5); c = mix(np.tile(shell, (len(p), 1)), belly, front); return c * (1 - .30 * front * step(np.sin(p[:, 1] * 62), .72, .95))[:, None]
        m = Model(melt([body, head], .03)); m.add(body, (-.35, .15, -.32), (.35, H + .1, .32), 700, paint, .020)
        def mug(p, C=C, shell=shell, belly=belly): q = p - C; return mix(np.tile(shell, (len(p), 1)), belly, step(-q[:, 1], .045, .075) * step(q[:, 2], .02, .07))
        jaw = C + V(0, -.100, .150); bow = lambda p, k=grin: np.maximum(np.maximum(np.hypot(p[..., 0] - jaw[0], (p[..., 1] - jaw[1] - .055) * 1.15) - .118 * k, jaw[1] + .004 - p[..., 1] - 1), jaw[1] - .0 - .075 - p[..., 1]); mouth = lambda p: np.maximum(np.maximum(bow(p), p[..., 1] - jaw[1] - .006), .06 - (p[..., 2] - C[2]))
        m.add(cut(head, mouth), C - V(.28, .26, .26), C + V(.28, .24, .26), 2800, mug, .0085)
        gum = lambda p: np.maximum(np.maximum(head(p) + .030, bow(p) - .01), p[..., 1] - jaw[1] - .012); m.add(gum, C - V(.2, .24, .02), C + V(.2, 0, .24), 260, V(.17, .020, .020), .010)
        row = lambda p: np.maximum(np.maximum(abs(head(p) + .016) - .007, bow(p) - .004), abs(p[..., 1] - jaw[1] + .012) - .020); m.add(row, C - V(.2, .20, .0), C + V(.2, 0, .24), 900, lambda p: mix(np.tile(V(.86, .82, .66), (len(p), 1)), V(.25, .14, .07), step(np.cos(p[:, 0] * 2 * math.pi / .036), .86, .97)), .0055)
        for s in (-1, 1):
            e = C + V(s * .083, .098, .095); R = .098 if s > 0 or name != 'imp' else .078; m.add(ball(e, (R, R * 1.12, R * .82)), e - .14, e + .14, 420, (.92, .86, .50), .011); i = e + V(-s * .018, -.008, R * .72); m.add(ball(i, (.036, .044, .020)), i - .06, i + .06, 120, iris, .006); m.add(ball(i + V(0, 0, .014), (.018, .024, .012)), i - .05, i + .05, 60, (.012, .010, .010), .005); g = i + V(.014, .018, .022); m.add(ball(g, (.008, .008, .006)), g - .02, g + .02, 24, (1.4, 1.4, 1.3), .003)
            feeler = [C + V(s * .055, .175, -.02), C + V(s * .100, .330, -.04), C + V(s * .215, .400, .01), C + V(s * .250, .345, .05)]; m.add(limb(feeler, (.013, .010, .009, .015), .01), C + V(min(0, s * .30), .10, -.10), C + V(max(0, s * .30), .46, .12), 160, shell * .6, .008)
        m.write(pack, f'{name}/body')
        for s, side in ((-1, 'r'), (1, 'l')):
            o = V(s * W * .62, H - .10, .0); el, w = o + V(s * .13, -.12, -.01), o + V(s * .19, .015, .10); a = Model(); a.add(limb([o, el, w], (.026, .021, .019), .01), np.minimum(np.minimum(o, el), w) - .06, np.maximum(np.maximum(o, el), w) + .06, 200, shell * .75, .011)
            fist = melt([ball(w, (.042, .040, .038)), *[capsule(w, w + V(s * x, .052, .030), .015, .012) for x in (-.028, 0, .028)]], .012); a.add(fist, w - .10, w + .10, 260, V(.86, .80, .64), .008); a.write(pack, f'{name}/arm-{side}', o)
            h = V(s * W * .45, .30, 0); k, f = V(s * (W * .5 + .03), .16, .02), V(s * (W * .5 + .02), .035, 0); a = Model(); a.add(limb([h, k, f], (.030, .022, .020), .01), np.minimum(h, f) - .07, np.maximum(h, f) + .07, 160, shell * .75, .011); foot = flat_sole(ball(f + V(0, -.005, .045), (.045, .040, .085))); a.add(foot, f - .13, f + .16, 160, V(.13, .055, .030), .011); a.write(pack, f'{name}/leg-{side}', h)


def tabby(pack):
    """Той самий рудий із підвіконня, що вже прокинувся. Ліплено вчетверо більшим."""
    GINGER, STRIPE, CREAM, PINK = V(.56, .235, .075), V(.30, .095, .025), V(.80, .66, .48), V(.72, .34, .30); neck, H = V(0, .86, .46), V(0, 1.12, .78)
    body = melt([ball((0, .78, .28), (.190, .235, .29)), ball((0, .78, -.10), (.185, .205, .40)), ball((0, .80, -.46), (.205, .235, .25))], .12)
    skull = melt([ball(H, (.200, .172, .185)), *[ball(H + V(s * .096, -.050, .080), (.096, .080, .088)) for s in (-1, 1)], ball(H + V(0, -.055, .160), (.068, .052, .064))], .055); ears = [cut(capsule(H + V(s * .110, .110, -.02), H + V(s * .160, .285, -.015), .068, .012), ball(H + V(s * .140, .200, .045), (.036, .080, .034))) for s in (-1, 1)]
    headf = melt([capsule(neck, H + V(0, -.03, -.08), .165, .130), melt([skull, *ears], .03)], .07)
    def coat(p, key):
        c = np.tile(GINGER, (len(p), 1)); a = np.sin((p[:, 2] if key != 'tail' else p[:, 1] + p[:, 2]) * 24 + noise(p, 4) * 1.6)
        if key == 'neck':
            q = p - H; x, y = abs(q[:, 0]), q[:, 1]; c = mix(c, STRIPE, step(np.sin(x * 82 + 1.2), .35, .8) * step(y, .06, .09) * .9); c = mix(c, STRIPE, step(np.sin(y * 100 + x * 22), .5, .9) * step(x, .115, .145) * .8); return mix(c, CREAM, (1 - step(y + x * .25, -.040, .005)) * step(q[:, 2], .04, .11))
        c = mix(c, STRIPE, step(a, .20, .72) * step(p[:, 1], .10, .30)); low = -p[:, 1] if len(key) == 2 else -p[:, 1] + .55; return mix(c, CREAM, step(low, -.17, -.07) if len(key) == 2 else (step(-p[:, 1], -.68, -.58) * .9 if key == 'body' else 0 * a))
    def legf(s, front):
        o = V(s * .115, .74, .34 if front else -.46); z = o[2]
        if front: return o, melt([capsule(o + V(0, .04, 0), (s * .118, .40, z - .02), .098, .062), capsule((s * .118, .40, z - .02), (s * .118, .10, z + .02), .058, .050), ball((s * .118, .052, z + .060), (.064, .052, .084))], .03)
        return o, melt([ball(o + V(0, -.05, .02), (.10, .19, .17)), capsule(o + V(0, -.12, .07), (s * .125, .36, z + .06), .10, .060), capsule((s * .125, .36, z + .06), (s * .125, .22, z - .12), .052, .042), capsule((s * .125, .22, z - .12), (s * .125, .08, z - .04), .042, .044), ball((s * .125, .050, z + .02), (.062, .050, .090))], .03)
    o = V(0, .90, -.66); tail = limb([o, o + V(0, .16, -.20), o + V(0, .44, -.26), o + V(0, .70, -.16)], (.058, .060, .058, .046), .04)
    def extras(m):
        for s in (-1, 1):
            e = H + V(s * .082, .032, .142); m.add(ball(e, (.050, .056, .036)), e - .08, e + .08, 220, (.56, .62, .10), .008); i = e + V(-s * .004, 0, .029); m.add(ball(i, (.017, .040, .012)), i - .05, i + .05, 60, (.010, .010, .012), .005); g = i + V(.012, .018, .010); m.add(ball(g, (.009, .009, .006)), g - .02, g + .02, 24, (1.3, 1.3, 1.25), .003)
            for i in range(4): a = H + V(s * .058, -.052 - .012 * i, .200); d = V(s, -.10 + .12 * i, .22); d /= np.linalg.norm(d); w = V(0, .0022, 0); m.raw(np.array([a - w, a + w, a + d * .23]), np.tile(V(0, 1, 0), (3, 1)), np.array([(0, 1, 2), (2, 1, 0)]), V(.9, .88, .8))
        q = H + V(0, -.030, .222); m.add(ball(q, (.024, .016, .014)), q - .04, q + .04, 60, PINK, .006)
    beast(pack, 'tabby', 1, coat, (V(0, .8, 0), body), (neck, headf), .026, [legf(s, f) for f in (True, False) for s in (-1, 1)], (o, tail), (5600, 4600, 700, 1500), extras, length=.044, width=.0062)


def caller(pack):
    """Гість за вікном: капелюх, метелик, жилет і усмішка, на пів обличчя ширша, ніж слід."""
    SHIRT, VEST, TIE, SKIN_, FELT = V(.70, .68, .60), V(.170, .125, .080), V(.42, .035, .035), V(.58, .47, .39), V(.200, .150, .100)
    coat = folds(melt([trunk(broad=.98, puff=.010), *[capsule((s * .055, 1.0, 0), (s * .092, .80, 0), .112, .104) for s in (-1, 1)]], .05), .008, 8); gap = lambda y: .018 + .085 * step(y, 1.20, 1.46)
    vest = dress(coat, .012, lambda p: np.maximum(np.maximum(np.where(p[..., 2] > 0, gap(p[..., 1]) - abs(p[..., 0]), -1.0), abs(p[..., 0]) - .175), 1.02 - p[..., 1]))
    ways = [((-.325, 1.215, -.01), (-.315, .985, .10)), ((.325, 1.215, .02), (.300, 1.330, .225))]; arms = []
    for s, (e, w) in zip((-1, 1), ways): S, f = arm(s, e, w, (.064, .054, .042)); arms.append((S, folds(f, .009, 9), hand(w, V(*w) - V(*e) + V(0, .05, .02), .008, 1.02)))
    legs = [(HIP * V(s, 1, 1), folds(leg(s, (.100, .074, .060))[1], .008, 9)) for s in (-1, 1)]; trousers = flat(.085, .080, .082)
    paint = lambda p: mix(np.tile(SHIRT, (len(p), 1)), V(.085, .080, .082), step(-p[:, 1], -1.01, -1.0))
    def boots(s): return shoe(s, .14, .055), V(.045, .025, .018)
    def extras(m):
        C = V(0, 1.675, .012); h, _ = face(m, SKIN_, brow=(.07, .045, .03), iris=(.02, .02, .022), lips=(.34, .10, .09), stern=-.7); on = lambda x, y, z=0.0: V(x, C[1] + y, surface(h, x, C[1] + y) + z)
        # Усмішка від вуха до вуха: зуби лежать по обличчю, губи їх обводять.
        U = np.linspace(-1, 1, 13); top, low = [on(u * .054, -.0555 + .030 * abs(u) ** 1.8, .0010) for u in U], [on(u * .052, -.0790 + .050 * abs(u) ** 1.9, .0010) for u in U]
        rows = [(a, b) for a, b in zip(top, low)]; band = melt([capsule(a, b, .0042, .0042) for a, b in rows] + [capsule(rows[i][k], rows[i + 1][k], .0042, .0042) for i in range(12) for k in (0, 1)] + [capsule((rows[i][0] + rows[i][1]) / 2, (rows[i + 1][0] + rows[i + 1][1]) / 2, .0052, .0052) for i in range(12)], .003)
        lo, hi = np.min(top + low, 0) - .012, np.max(top + low, 0) + .012; mid = lambda p: (p[:, 1] - C[1]) - (-.0672 + .040 * (abs(p[:, 0]) / .053) ** 1.85)
        m.add(band, lo, hi, 2200, lambda p: mix(np.tile(V(.90, .87, .76), (len(p), 1)), V(.16, .09, .07), np.maximum(step(np.cos(p[:, 0] * 2 * math.pi / .0125), .80, .97), 1 - step(abs(mid(p)), .0004, .0016)) * .92), .0017)
        for line in (top, low): m.add(limb([q + V(0, (.0045 if line is top else -.0045), .0015) for q in line], tuple(.0030 - .0012 * abs(u) for u in U), .002), lo, hi, 360, V(.36, .10, .09), .0022)
        for s in (-1, 1): crease = [on(s * x, y, .0004) for x, y in ((.026, -.030), (.052, -.034), (.062, -.055))]; m.add(limb(crease, (.0012, .0022, .0010), .002), np.min(crease, 0) - .008, np.max(crease, 0) + .008, 70, SKIN_ * .55, .0020)
        hair = cut(melt([ball(C + V(0, .036, -.022), (.084, .092, .102))], .02), ball(C + V(0, -.040, .095), (.082, .112, .085))); m.add(cut(hair, block(C + V(0, -.16, 0), (.2, .10, .2), 0)), C + V(-.12, -.10, -.15), C + V(.12, .14, .10), 420, (.060, .038, .024), .008)
        brim = lambda p: np.maximum(np.hypot(p[..., 0] / .150, (p[..., 2] - C[2] + .012) / .175) * .16 - .16, abs(p[..., 1] - C[1] - .082 - .10 * p[..., 0] ** 2 / .15 + .02 * step(p[..., 2], .05, .18)) - .0045); crown = cut(melt([ball(C + V(0, .115, -.014), (.096, .098, .112)), ball(C + V(0, .160, -.02), (.080, .062, .095))], .02), capsule(C + V(0, .262, .10), C + V(0, .262, -.12), .050, .050)); crown = cut(crown, lambda p: p[..., 1] - C[1] - .078)
        m.add(brim, C + V(-.19, .03, -.22), C + V(.19, .13, .20), 700, FELT, .0062); m.add(crown, C + V(-.13, .06, -.16), C + V(.13, .25, .13), 700, lambda p: mix(np.tile(FELT, (len(p), 1)), TIE * .7, 1 - step(p[:, 1] - C[1], .112, .116)), .0070)
        m.add(vest, (-.26, .98, -.22), (.26, 1.52, .22), 1500, VEST, .0085)
        t = V(0, 1.487, surface(coat, 0, 1.487) + .016); m.add(union(*[capsule(t + V(s * .010, 0, 0), t + V(s * .050, k * .014, -.004), .008, .013) for s in (-1, 1) for k in (-1, 0, 1)], ball(t + V(0, 0, .004), (.012, .014, .012))), t - .08, t + .08, 260, TIE, .005)
        for y in (1.10, 1.17): q = V(0, y, surface(coat, 0, y) + .015); m.add(ball(q, (.009, .009, .006)), q - .02, q + .02, 30, (.30, .22, .12), .004)
    person(pack, 'caller', coat, paint, arms, legs, flat(*SHIRT), trousers, boots, extras, glove=flat(*SKIN_), low=.70, tri=(2400, 800, 500))


# ═══ «Лазурний» ═══
def ooze(pack):
    """Клякса на весь зріст: ні шиї, ні пальців на ногах, зате очі й посмішка."""
    INK, PALE, MAW = V(.016, .017, .024), V(.88, .90, .86), V(.20, .012, .022); ink = flat(*INK)
    drip = lambda f, a=.012: lambda p: f(p) - a * np.maximum(0, noise(p * V(1, .35, 1), 9))
    body = melt([ball((0, 1.42, -.02), (.330, .240, .200)), ball((0, 1.14, 0), (.215, .230, .150)), ball((0, .94, 0), (.185, .140, .140)), *[ball((s * .30, 1.50, -.01), (.155, .150, .150)) for s in (-1, 1)], capsule((0, 1.55, 0), (0, 1.68, .03), .140, .115), *[ball((s * .105, 1.37, .125), (.120, .085, .070)) for s in (-1, 1)]], .09)
    C = V(0, 1.790, .055); skull = melt([ball(C, (.128, .158, .150)), ball(C + V(0, -.080, .040), (.112, .090, .115))], .05); jaw = C + V(0, -.074, .10)
    arc = lambda p: p[..., 1] - jaw[1] - 2.6 * p[..., 0] ** 2; mouth = lambda p: np.maximum(np.maximum(abs(arc(p)) - .036 * np.clip(1 - (p[..., 0] / .118) ** 2, 0, 1) ** .5, abs(p[..., 0]) - .118), .03 - (p[..., 2] - C[2])); headf = cut(skull, mouth); whole = drip(melt([body, skull], .05))
    solid = cut(whole, mouth)
    arms = []
    for s in (-1, 1): e, w = V(s * .520, 1.150, .01), V(s * .500, .830, .150); S, f = arm(s, e, w, (.135, .110, .088), 1.0, 2.0); arms.append((S, drip(f, .014), melt([hand(w, w - e, .010, 1.75), *[capsule(w + V(x * .5, -.16, .06), w + V(x * .62, -.215, .085), .013, .002) for x in (-.09, -.03, .03, .09)]], .010)))
    legs = [(HIP * V(s * 1.15, 1, 1), drip(leg(s, (.150, .105, .085))[1], .014)) for s in (-1, 1)]
    def feet(s): return melt([shoe(s, .17, .08), capsule((s * .1, .08, -.02), (s * .1, .22, -.01), .078, .080)], .04), INK
    def extras(m):
        inner = lambda p: np.maximum(np.maximum(skull(p) + .040, abs(p[..., 0]) - .125), abs(arc(p)) - .060); m.add(inner, C - V(.16, .20, .0), C + V(.16, .08, .20), 420, MAW, .010)
        tongue = limb([jaw + V(0, -.012, -.02), jaw + V(.006, -.020, .055), jaw + V(.018, -.058, .100)], (.030, .026, .014), .02); m.add(tongue, jaw - V(.07, .12, .06), jaw + V(.07, .05, .15), 200, V(.62, .10, .13), .007)
        for i in range(-5, 6):
            x = i * .0195; edge = .034 * (1 - (x / .118) ** 2) ** .5; mid = jaw[1] + 2.6 * x * x; z = surface(skull, x, mid, far=.4) - .012
            for k in (1, -1): a = V(x + (.0 if k > 0 else .0095), mid + k * (edge + .004), z); m.add(capsule(a, a + V(0, -k * (.024 if i % 2 else .019), .004), .0090, .0040), a - .05, a + .05, 34, PALE, .0042)
        # Очі — дві великі світлі краплі: лякати вони не вміють.
        for s in (-1, 1):
            pts = [(.050, .012), (.056, .030), (.060, .048)]; spots = [V(s * x, C[1] + y, surface(skull, s * x, C[1] + y, far=.4) - .004) for x, y in pts]; m.add(limb(spots, (.026, .030, .022), .012), np.min(spots, 0) - .045, np.max(spots, 0) + .045, 320, PALE, .005)
    person(pack, 'ooze', solid, ink, arms, legs, ink, ink, feet, extras, glove=ink, low=.70, tri=(4600, 1000, 800), room=(.50, 2.05))
    cap = lambda p: np.maximum(abs(skull(p) - .010) - .006, C[1] + .066 - p[..., 1] + .20 * np.maximum(0, p[..., 2] - C[2])); m = Model(); m.add(cap, C - V(.18, .02, .20), C + V(.18, .20, .20), 1100, lambda p: mix(np.tile(V(.88, .52, .04), (len(p), 1)), V(.90, .86, .74), step(np.cos((p[:, 1] - C[1]) * 150), .70, .9)), .008); m.write(pack, 'ooze/cap', C + V(0, .066, 0))


C_ = V(0, 1.675, .012)


def posed(pack, key, s, elbow, wrist, r, paint, glove, way, k=1.0, broad=1.0, fold=.008):
    """Та сама рука, але вже зігнута: лікоть у грі не гнеться, тож на жест її підміняють."""
    o, f = arm(s, elbow, wrist, r, 1, broad); f = folds(f, fold, 9); a = Model(); lo, hi = bounds(f, o, .8); a.add(f, lo, hi, 900, paint, .009); h = hand(wrist, way, .004, k); lo, hi = bounds(h, V(*wrist), .4); a.add(h, lo, hi, 460, glove, .006); a.write(pack, key, o)


# ═══ Щит керування ═══
def android(pack):
    """Домашній робот сімдесятих: телевізор замість голови, руки-гофри, спідниця на роликах. Вилка — в руці, не в стіні."""
    CREAM, CORAL, STEEL, DARK, AMBER = V(.70, .62, .46), V(.60, .125, .055), V(.36, .37, .38), V(.045, .045, .05), V(.95, .50, .08); r_ = lambda p: np.hypot(p[..., 0], p[..., 2])
    # Тулуб — тіло обертання: спідниця, талія, груди.
    H = np.array([.10, .16, .40, .72, .80, .95, 1.18, 1.30, 1.36]); W = np.array([.300, .315, .268, .200, .178, .215, .250, .232, .150]); prof = lambda y: np.interp(y, H, W)
    shell = lambda p: np.maximum((r_(p) - prof(p[..., 1])) * .93, np.maximum(.10 - p[..., 1], p[..., 1] - 1.36)); ribs = lambda p: shell(p) + .0055 * (1 - np.cos(np.arctan2(p[..., 0], p[..., 2]) * 14)) * step(p[..., 1], .18, .24) * (1 - step(p[..., 1], .60, .70))
    chest = block((0, 1.09, .215), (.135, .115, .05), .022); hull = melt([ribs, chest], .018); m = Model(hull)
    def coat(p): c = np.tile(CREAM, (len(p), 1)); c = mix(c, CORAL, (1 - step(p[:, 1], .728, .734)) * step(p[:, 1], .170, .176)); c = mix(c, STEEL, 1 - step(p[:, 1], .168, .172)); c = mix(c, STEEL * 1.2, np.exp(-((p[:, 1] - .765) / .026) ** 8)); return mix(c, c * .62, step(noise(p, 6) + noise(p, 19) * .4, .55, .95) * .5)
    m.add(hull, (-.36, .06, -.36), (.36, 1.40, .36), 5200, coat, .0095)
    m.add(block((0, 1.09, .262), (.118, .098, .008), .006), (-.15, .97, .24), (.15, 1.21, .29), 200, DARK * 1.4, .007)
    for i in range(6): m.add(block((-.040, 1.045 + i * .019, .272), (.060, .0045, .005), .003), (-.12, 1.03 + i * .019, .25), (.03, 1.06 + i * .019, .29), 40, STEEL, .005)
    for i, hue in enumerate((V(.75, .10, .06), AMBER, V(.14, .52, .24))): q = V(.070, 1.045 + i * .046, .272); m.add(ball(q, (.0155, .0155, .013)), q - .03, q + .03, 80, hue, .0045, .55)
    q = V(-.040, 1.172, .272); m.add(rod(q, q + V(0, 0, .020), .020), q - .05, q + .05, 100, CREAM, .005)
    for a in range(5): o = V(math.sin(a / 5 * math.tau) * .215, .058, math.cos(a / 5 * math.tau) * .215); m.add(rod(o - V(.024, 0, 0), o + V(.024, 0, 0), .056), o - .09, o + .09, 110, DARK, .010)
    for i in range(5): m.add(ring((0, 1.375 + i * .022, 0), (0, 1, 0), .088 - .004 * abs(i - 2), .013), (-.12, 1.34 + i * .022, -.12), (.12, 1.41 + i * .022, .12), 130, DARK * 1.5, .008)
    m.write(pack, 'android/body')
    # Голова: корпус телевізора, рама екрана, ручки, вуса антени. Сам екран малює гра.
    C = V(0, 1.655, 0); O = (0, 1.47, 0); box = block(C, (.235, .165, .150), .055); face_ = cut(box, block(C + V(0, .006, .165), (.178, .122, .045), .045)); m = Model(box)
    m.add(face_, C - V(.27, .20, .19), C + V(.27, .20, .19), 1900, lambda p: mix(mix(np.tile(CREAM, (len(p), 1)), DARK, step(p[:, 2], .06, .10) * (block(C + V(0, .006, .15), (.190, .134, .08), .05)(p) < .002)), CREAM * .6, step(noise(p, 7), .5, .9) * .5), .0095)
    for s in (-1, 1):
        a = C + V(s * .232, 0, 0); m.add(rod(a, a + V(s * .050, 0, 0), .062), a - .10, a + .10, 220, CORAL, .009); m.add(ball(a + V(s * .052, 0, 0), (.016, .040, .040)), a - .11, a + .11, 90, STEEL, .008)
        t = C + V(s * .215, .400, -.05); b = C + V(s * .035, .160, -.02); m.add(capsule(b, t, .0062, .0048), np.minimum(b, t) - .03, np.maximum(b, t) + .03, 70, STEEL * 1.3, .008); m.add(ball(t, (.017,) * 3), t - .03, t + .03, 60, CORAL, .007)
    m.add(ball(C + V(0, .160, -.02), (.070, .030, .050)), C + V(-.1, .10, -.1), C + V(.1, .22, .06), 160, DARK * 1.4, .008); m.write(pack, 'android/head', O)
    for s, side in ((-1, 'r'), (1, 'l')):
        o = V(s * .262, 1.255, 0); e, w = o + V(s * .070, -.235, .02), o + V(s * .055, -.440, .13); line = [o, o + V(s * .05, -.09, 0), e, w]; m = Model(); m.add(ball(o, (.070, .078, .070)), o - .11, o + .11, 260, CORAL, .009)
        pts = np.concatenate([a + (b - a) * np.linspace(0, 1, 7)[:-1, None] for a, b in zip(line[1:], line[2:])] + [w[None]]); m.add(limb(line[1:], (.034, .034, .034), .02), np.min(pts, 0) - .07, np.max(pts, 0) + .07, 260, DARK * 1.3, .010)
        for a, b in zip(pts, pts[1:]): d = (b - a) / np.linalg.norm(b - a); m.add(ring(a, d, .034, .0095), a - .06, a + .06, 90, STEEL, .009)
        cuff = rod(w, w + V(0, -.045, .030), .046); m.add(cuff, w - .09, w + .09, 180, CORAL, .008); g = w + V(0, -.055, .037)
        for t in (-1, 1): m.add(limb([g + V(t * .020, 0, 0), g + V(t * .056, -.040, .028), g + V(t * .030, -.092, .066)], (.017, .016, .012), .01), g - V(.10, .13, .04), g + V(.10, .04, .11), 170, STEEL, .008)
        if s > 0:
            # Вилка на пів метра шнура: усе видно без пояснень.
            q = g + V(0, -.090, .066); m.add(rod(q, q + V(0, .072, 0), .027), q - .08, q + .10, 140, DARK, .007); [m.add(rod(q + V(x, .070, 0), q + V(x, .118, 0), .0062), q + V(x - .02, .05, -.02), q + V(x + .02, .14, .02), 40, STEEL * 1.4, .005) for x in (-.012, .012)]
            c = [q, q + V(.02, -.10, .02), q + V(-.05, -.26, -.02), q + V(.04, -.40, -.06)]; m.add(limb(c, (.0085,) * 4, .01), np.min(c, 0) - .04, np.max(c, 0) + .04, 150, DARK, .009)
        m.write(pack, f'android/arm-{side}', o)


# ═══ Коридор ═══
def sister(pack):
    """Черниця: ряса до підлоги, біле покривало довкола лиця, намітка. Лице бліде, очі горять."""
    BLACK, WHITE, PALE = V(.017, .019, .026), V(.60, .585, .535), V(1.02, .97, .84); C = V(0, 1.675, .012)
    robe = lambda p: (np.hypot(p[..., 0], p[..., 2] * 1.12) - (.135 + (1.15 - p[..., 1]) * .150 + .020 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 13 + .7 * noise(p * V(1, .2, 1), 3)) * np.clip((1.05 - p[..., 1]) * 1.4, 0, 1))) * .82
    skirt = lambda p: np.maximum(np.maximum(robe(p), p[..., 1] - 1.12), .004 - p[..., 1]); sleeves = [limb([SHOULDER * V(s, 1, 1), (s * .275, 1.20, .02), (s * .06, 1.12, .20)], (.072, .080, .095), .03) for s in (-1, 1)]
    body = folds(melt([trunk(True, puff=0), skirt, *sleeves], .05), .004, 6); m = Model(body); weave = lambda p: np.tile(BLACK, (len(p), 1)) * (1 + .35 * noise(p, 30))[:, None]; m.add(body, (-.46, -.01, -.46), (.46, 1.56, .46), 3800, weave, .013)
    # Білий нагрудник і хрест на шнурі.
    m.add(dress(body, .010, lambda p: np.maximum(.02 - p[..., 2], np.hypot(p[..., 0] / .125, (p[..., 1] - 1.475) / .115) * .12 - .12)), (-.16, 1.33, .0), (.16, 1.56, .22), 420, WHITE, .008)
    x = V(0, 1.245, surface(body, 0, 1.245) + .016); cross = union(block(x, (.0075, .048, .005), .002), block(x + V(0, .016, 0), (.028, .0075, .005), .002)); m.add(cross, x - .07, x + .07, 90, (.42, .34, .17), .004); m.write(pack, 'sister/body')
    # Лице: запалі щоки, довге підборіддя, провалля очниць.
    skull = [ball(C + V(0, .030, -.014), (.078, .098, .098)), ball(C + V(0, -.040, .022), (.054, .074, .066)), ball(C + V(0, -.100, .050), (.026, .026, .028)), capsule((0, 1.48, -.015), (0, 1.60, -.012), .056, .050)]
    bones = [ball(C + V(s * .048, -.012, .052), (.022, .013, .022)) for s in (-1, 1)]; ridge = [capsule(C + V(s * .006, .024, .087), C + V(s * .047, .036, .064), .0125, .009) for s in (-1, 1)]; nose = [capsule(C + V(0, .012, .090), C + V(0, -.032, .110), .0085, .0125), *[ball(C + V(s * .011, -.034, .096), (.008, .008, .010)) for s in (-1, 1)]]
    whole = melt([melt([*skull, *bones, *ridge], .020), melt(nose, .010)], .008); pits = lambda p: np.min([np.linalg.norm((p - C - V(s * .032, .006, .092)) / V(1.35, 1.0, 1), axis=-1) for s in (-1, 1)], 0); hollows = lambda p: np.min([np.linalg.norm((p - C - V(s * .050, -.055, .055)) / V(.8, 1.5, 1), axis=-1) for s in (-1, 1)], 0)
    face_ = lambda p: whole(p) + .0115 * np.exp(-pits(p) ** 2 / .00030) + .007 * np.exp(-hollows(p) ** 2 / .0004)
    def skin_(p):
        q = p - C; c = np.tile(PALE, (len(p), 1)) * (1 + .10 * noise(p, 60))[:, None]; dark = np.exp(-((np.maximum(abs(abs(q[:, 0]) - .032) - .008, 0)) ** 2 / .00022 + (q[:, 1] - .004) ** 2 / .00030)) * step(q[:, 2], .03, .06)
        c = mix(c, V(.030, .022, .026), np.clip(dark * 1.25, 0, 1)); c = mix(c, c * V(.40, .37, .40), np.exp(-hollows(p) ** 2 / .0005) * .75)
        # Тонкі тіні від очей до щік і зморшка між бровами.
        streak = np.exp(-((abs(q[:, 0]) - .034 - .10 * np.maximum(-q[:, 1] - .02, 0)) / .0045) ** 2) * step(-q[:, 1], .005, .02) * (1 - step(-q[:, 1], .045, .075)); return mix(c, c * V(.35, .32, .34), np.clip(streak * .8 + .7 * np.exp(-(q[:, 0] / .004) ** 2) * step(q[:, 1], .022, .03) * (1 - step(q[:, 1], .045, .06)), 0, 1) * step(q[:, 2], .03, .06))
    m = Model(); m.near = melt([body, face_], .01); m.add(face_, C - V(.10, .19, .10), C + V(.10, .135, .135), 2600, skin_, .0050)
    for s in (-1, 1):
        e = C + V(s * .032, .006, .0725); m.add(ball(e, (.0150, .0092, .0120)), e - .02, e + .02, 70, (.36, .27, .10), .0024, glow=.10); i = e + V(-s * .001, 0, .0088); m.add(ball(i, (.0074, .0078, .0048)), i - .014, i + .014, 60, (1.35, .92, .16), .0018, glow=.85); m.add(ball(i + V(0, 0, .0036), (.0024, .0040, .0022)), i - .012, i + .012, 24, (.02, .01, .01), .0013)
        brow = [C + V(s * a, y, z) for a, y, z in ((.010, .021, .0985), (.032, .036, .090), (.054, .044, .068))]; m.add(limb(brow, (.0046, .0050, .0022), .003), C + V(-.07, -.01, .04), C + V(.07, .07, .13), 90, (.045, .035, .035), .003)
    on = lambda x, y, z=0.0: V(x, C[1] + y, surface(face_, x, C[1] + y) + z); up, low = [on(x, y, .0006) for x, y in ((-.033, -.0690), (-.010, -.0615), (.010, -.0615), (.033, -.0690))], [on(x, y, .0006) for x, y in ((-.025, -.0715), (0, -.0735), (.025, -.0715))]
    m.add(melt([limb(up, (.0020, .0046, .0046, .0020), .003), limb(low, (.0026, .0062, .0026), .003)], .0012), np.min(up + low, 0) - .012, np.max(up + low, 0) + .012, 260, (.030, .016, .020), .0022)
    # Покривало: облягає лоб, щоки й шию; намітка — поверх і до пояса.
    head = melt([face_, ball(C + V(0, .030, -.014), (.086, .106, .108)), capsule(C + V(0, -.095, .010), (0, 1.455, -.002), .066, .118)], .03); oval = lambda p: np.where(p[..., 2] > .02, .072 - np.hypot(p[..., 0] / .062, (p[..., 1] - C[1] + .024) / (np.where(p[..., 1] > C[1] - .024, .080, .100))) * .072, -1.0)
    m.add(dress(head, .007, lambda p: np.maximum(np.maximum(oval(p), 1.438 + 1.5 * p[..., 0] ** 2 - p[..., 1]), -.018 - p[..., 2])), C - V(.17, .25, .15), C + V(.17, .17, .16), 2400, WHITE, .0050)
    drape = lambda p: (np.hypot(p[..., 0] / 1.22, (p[..., 2] + .030) * 1.05) - np.interp(p[..., 1], [.80, 1.25, 1.45, 1.56, 1.66, 1.78], [.245, .222, .200, .150, .125, .02]) - .012 * np.sin(np.arctan2(p[..., 0], -p[..., 2]) * 13) * np.clip((1.60 - p[..., 1]) * 2.4, 0, 1)) * .85
    veil = lambda p: np.maximum(np.maximum(melt([lambda q: head(q) - .026, lambda q: np.maximum(np.maximum(drape(q), q[..., 1] - 1.79), .80 + .10 * abs(q[..., 0]) - q[..., 1])], .04)(p), p[..., 2] - .062 + .10 * np.clip(1.64 - p[..., 1], 0, .5) + .5 * np.clip(p[..., 1] - 1.77, 0, .1)), -(head(p) - .011))
    m.add(veil, (-.34, .77, -.36), (.34, 1.88, .22), 3000, weave, .010); m.write(pack, 'sister/head', (0, 1.55, 0))


# ═══ Реактор ═══
def reader(pack):
    """Той, хто все про тебе знає: кучерявий, у жилетці, з чашкою чаю на шкіряному дивані."""
    SHIRT, VEST, TROUSER, HAIR, SKIN_ = V(.52, .60, .70), V(.105, .125, .170), V(.115, .135, .180), V(.50, .335, .125), V(.66, .43, .32)
    base = trunk(broad=.98); coat = folds(melt([base], .02), .005, 9); vest = dress(coat, .011, lambda p: np.maximum(np.maximum(np.where(p[..., 2] > 0, .012 + .115 * step(p[..., 1], 1.24, 1.47) - abs(p[..., 0]), -1.0), abs(p[..., 0]) - .172), .985 - p[..., 1])); vest2 = dress(coat, .010, lambda p: np.maximum(np.maximum(abs(p[..., 0]) - .172, .985 - p[..., 1]), p[..., 1] - 1.235))
    thighs = folds(melt([ball((0, .945, -.01), (.170, .105, .125)), *[limb([(s * .092, .94, .02), (s * .135, .960, .50), (s * .128, .545, .525)], (.098, .070, .052), .03) for s in (-1, 1)]], .04), .008, 9)
    ways = [((-.305, 1.205, .10), (-.150, 1.215, .285)), ((.36, 1.235, -.06), (.52, 1.175, .08))]; arms = []
    for s, (e, w) in zip((-1, 1), ways): S, f = arm(s, e, w, (.062, .052, .042)); arms.append((s, S, folds(f, .008, 9), hand(w, V(*w) - V(*e) + V(0, .03, .03), .004, 1.0)))
    everything = union(coat, thighs, vest, *[f for _, _, f, _ in arms]); m = Model(everything); m.add(coat, (-.26, .90, -.2), (.26, 1.58, .22), 1500, SHIRT, .010); m.add(union(vest, vest2), (-.26, .95, -.2), (.26, 1.54, .22), 1500, lambda p: np.tile(VEST, (len(p), 1)) * (1 + .18 * np.sin(p[:, 0] * 420) * (p[:, 2] > 0))[:, None], .0085); m.add(thighs, (-.26, .46, -.18), (.26, 1.08, .64), 1900, TROUSER, .011)
    for s in (-1, 1): foot = lambda p, s=s: shoe(s, .15, .05)(p - V(s * .028, .400, .535)); m.add(foot, V(s * .128 - .12, .36, .40), V(s * .128 + .12, .64, .80), 420, V(.075, .035, .018), .008)
    for y in (1.04, 1.10, 1.16, 1.22): q = V(0, y, surface(coat, 0, y) + .014); m.add(ball(q, (.008, .008, .005)), q - .02, q + .02, 30, (.05, .045, .05), .004)
    h, _ = face(m, SKIN_, brow=HAIR * .7, iris=(.10, .30, .36), stern=-.55); hue = lambda q: np.tile(HAIR, (len(q), 1)) * (1 + .55 * noise(q, 34))[:, None]
    crown = cut(melt([ball(C_ + V(0, .040, -.022), (.092, .098, .108)), *[ball(C_ + V(math.sin(a) * .078, .085 + .028 * math.sin(a * 3), math.cos(a) * .080 - .012), (.036, .032, .036)) for a in np.linspace(0, math.tau, 12)[:-1]], *[ball(C_ + V(math.sin(a) * .045, .128, math.cos(a) * .050 - .01), (.034, .026, .034)) for a in np.linspace(0, math.tau, 7)[:-1]]], .016), ball(C_ + V(0, -.040, .100), (.070, .098, .072)))
    p, n, t = m.add(crown, C_ + V(-.14, -.09, -.15), C_ + V(.14, .18, .11), 1700, hue, .0075); m.hair(p, n, t, hue, 1300, .030, lambda q: np.stack([np.sin(q[:, 1] * 90), np.full(len(q), -.3), np.cos(q[:, 0] * 90)], 1), lift=.35, width=.0055)
    # Комір розстебнуто: краватку він лишив удома.
    for s in (-1, 1): a, b = V(s * .058, 1.535, .030), V(s * .022, 1.490, surface(coat, 0, 1.49) + .010); m.add(limb([a, b, V(s * .062, 1.468, surface(coat, .05, 1.468) + .008)], (.013, .012, .006), .008), np.minimum(a, b) - .05, np.maximum(a, b) + .06, 140, SHIRT * 1.1, .007)
    m.write(pack, 'reader/body')
    for (s, S, f, fist), side in zip(arms, 'rl'):
        a = Model(everything); lo, hi = bounds(f, S, .75); a.add(f, lo, hi, 900, SHIRT, .009); lo, hi = bounds(fist, V(*ways[0 if s < 0 else 1][1]), .4); a.add(fist, lo, hi, 520, flat(*SKIN_), .0055)
        if s < 0:
            q = V(*ways[0][1]) + V(.075, .070, .045); TEAL = V(.055, .42, .44); bowl = cut(lambda p: np.maximum(ball(q, (.046, .046, .046))(p), p[..., 1] - q[1] - .016), ball(q + V(0, .008, 0), (.040, .042, .040)))
            a.add(bowl, q - .07, q + .07, 420, TEAL, .0045); a.add(rod(q + V(0, .0, 0), q + V(0, .006, 0), .039), q - .06, q + .06, 90, (.32, .13, .03), .006); a.add(ring(q + V(.052, -.006, 0), (0, 0, 1), .017, .005), q + V(.01, -.05, -.03), q + V(.09, .04, .03), 100, TEAL, .0045); a.add(ball(q + V(0, -.052, 0), (.070, .007, .070)), q + V(-.09, -.08, -.09), q + V(.09, -.03, .09), 160, TEAL, .006)
        a.write(pack, f'reader/arm-{side}', S)
    posed(pack, 'reader/tap', 1, (.41, 1.285, .15), (.155, 1.625, .075), (.062, .052, .042), SHIRT, flat(*SKIN_), (-.55, .60, -.02))
    LEATHER = V(.205, .085, .032); couch = melt([block((0, .30, .02), (1.02, .115, .43), .06)], .01); back = block((0, .60, -.36), (1.02, .30, .13), .08, spin('x', .16)); sides = [block((s * 1.06, .40, .02), (.13, .26, .46), .10) for s in (-1, 1)]; pads = [folds(block((s * .485, .44, .06), (.465, .085, .39), .06), .010, 5) for s in (-1, 1)]
    whole = union(couch, back, *sides, *pads); m = Model(whole); worn = lambda p: mix(np.tile(LEATHER, (len(p), 1)), V(.40, .21, .10), step(noise(p, 5) + .5 * noise(p, 21), .35, 1.0) * .7)
    for f, lo, hi, n in ((couch, (-1.1, .14, -.5), (1.1, .46, .5), 500), (cut(back, union(*[ball((x, y, -.235), (.018, .018, .03)) for x in np.linspace(-.85, .85, 8) for y in (.62, .76)])), (-1.1, .24, -.6), (1.1, .98, -.1), 1700), (sides[0], (-1.25, .1, -.5), (-.9, .72, .54), 500), (sides[1], (.9, .1, -.5), (1.25, .72, .54), 500), (pads[0], (-1.0, .3, -.4), (0, .58, .5), 700), (pads[1], (0, .3, -.4), (1.0, .58, .5), 700)): m.add(f, lo, hi, n, worn, .016)
    for sx in (-1, 1):
        for z in (-.34, .36): m.add(rod((sx * .98, 0, z), (sx * .98, .20, z), .030), (sx * .98 - .05, -.01, z - .05), (sx * .98 + .05, .22, z + .05), 50, V(.05, .03, .02), .012)
    m.write(pack, 'couch')


# ═══ Ательє ═══
def sleuths(pack):
    """Двоє бурундуків-детективів. Ліплено вчетверо більшими: малий серйозний у плащі й капелюсі, довгий — у квітчастій сорочці."""
    FUR, DARK, CREAM = V(.36, .165, .062), V(.060, .030, .018), V(.80, .64, .42)
    for name, grave in (('grave', True), ('merry', False)):
        tall = 1.0 if grave else 1.10; H = V(0, .92 * tall, .02); tone = FUR * (.88 if grave else 1.12); body = melt([ball((0, .40 * tall, 0), (.205, .230, .180)), ball((0, .62 * tall, 0), (.150, .170, .135))], .08)
        cheeks = [ball(H + V(s * .115, -.062, .075), (.108, .092, .100)) for s in (-1, 1)]; muzzle = ball(H + V(0, -.040, .165), (.070, .056, .066)); skull = melt([ball(H, (.190, .178, .170)), *cheeks, muzzle], .05); ears = [cut(ball(H + V(s * .135, .175, -.03), (.062, .078, .034)), ball(H + V(s * .138, .180, .005), (.038, .052, .024))) for s in (-1, 1)]; head = melt([skull, *ears], .025)
        def coat(p, H=H, tone=tone):
            q = p - H; c = np.tile(tone, (len(p), 1)); x = abs(q[:, 0]); up = q[:, 1]
            stripe = np.exp(-(x / .022) ** 2) * step(up, .06, .10) + np.exp(-((x - .100 - .25 * np.maximum(up, 0)) / .017) ** 2) * step(up, -.02, .02); pale = np.exp(-((x - .062 - .20 * np.maximum(up, 0)) / .022) ** 2) * step(up, .055, .10)
            c = mix(c, CREAM, np.clip(pale, 0, 1) * .85); c = mix(c, DARK, np.clip(stripe, 0, 1)); c = mix(c, CREAM, (1 - step(up + x * .15, -.075, -.030)) * step(q[:, 2], .02, .09)); return mix(c, V(.62, .30, .24), step(up, .15, .18) * step(q[:, 2], -.03, -.02) * (np.min([ball(H + V(s * .138, .180, .0), (.042, .056, .034))(p) for s in (-1, 1)], 0) < .004) * .8)
        def fur(p, tone=tone, tall=tall): c = np.tile(tone, (len(p), 1)); c = mix(c, DARK, np.exp(-((abs(p[:, 0]) - .07) / .024) ** 2) * (p[:, 2] < -.04)); return mix(c, CREAM, step(p[:, 2], .06, .12))
        # Голова.
        m = Model(head); grin = H + V(0, -.098, .168); mouth = ball(grin, (.052, .030 if grave else .042, .05)); p, n, t = m.add(cut(head, mouth), H - V(.28, .22, .24), H + V(.28, .30, .28), 3000, lambda q: coat(q) * .8, .0095); m.hair(p, n, t, coat, 4200, .030, lambda q, H=H: np.stack([(q[:, 0] - H[0]) * 4, -.5 + (q[:, 1] - H[1]) * 2, np.full(len(q), -.9)], 1), lift=.28, width=.0062); m.add(ball(grin + V(0, 0, -.018), (.050, .032, .045)), grin - .08, grin + .08, 90, V(.24, .03, .03), .009)
        for s in (-1, 1):
            e = H + V(s * .070, .048, .138); m.add(ball(e, (.046, .058, .034)), e - .08, e + .08, 240, (.92, .90, .84), .008); i = e + V(-s * .012, -.004 if grave else .008, .026); m.add(ball(i, (.024, .032, .014)), i - .05, i + .05, 90, (.030, .015, .010), .005); g = i + V(.008, .012, .010); m.add(ball(g, (.0075, .0085, .006)), g - .02, g + .02, 24, (1.4, 1.4, 1.3), .003)
            b = [e + V(-s * .035, .044 if grave else .085, .034), e + V(s * .035, .060 if grave else .092, .016)]; m.add(capsule(*b, .0125, .008), np.minimum(*b) - .03, np.maximum(*b) + .03, 60, DARK, .007); gap = .0125 if grave else .017; q = grin + V(s * gap, .018, .038); m.add(block(q, (.0115, .023, .006), .004), q - .04, q + .04, 60, (.90, .87, .74), .005)
        nose = H + V(0, -.012, .232); size = .026 if grave else .030; m.add(ball(nose, (size, size * .78, size * .8)), nose - .06, nose + .06, 140, (.028, .018, .018) if grave else (.27, .105, .070), .007)
        if grave:
            FELT, BAND = V(.17, .115, .070), V(.045, .030, .025); y = H[1] + .135; brim = lambda p, y=y: np.maximum(np.hypot(p[..., 0] / .245, (p[..., 2] - .02) / .260) * .25 - .25, abs(p[..., 1] - y + .05 * step(p[..., 2], .05, .24) - .30 * p[..., 0] ** 2) - .011); crown = cut(cut(melt([ball((0, y + .055, .0), (.160, .150, .165)), ball((0, y + .13, -.01), (.118, .075, .135))], .04), capsule((0, y + .235, .13), (0, y + .235, -.14), .058, .058)), lambda p, y=y: p[..., 1] - y); m.add(brim, (-.29, y - .1, -.29), (.29, y + .08, .33), 700, FELT, .0105); m.add(crown, (-.2, y - .02, -.2), (.2, y + .24, .2), 800, lambda p, y=y: mix(np.tile(FELT, (len(p), 1)), BAND, 1 - step(p[:, 1] - y, .055, .062)), .011)
        else:
            for a in (-.35, 0, .4): q = [H + V(a * .10, .165, .03), H + V(a * .16, .255, .05), H + V(a * .26, .285, .10)]; m.add(limb(q, (.020, .013, .003), .008), np.min(q, 0) - .03, np.max(q, 0) + .03, 90, DARK * 2.2, .007)
        m.write(pack, f'{name}/head', (0, .74 * tall, 0))
        # Тулуб і вбрання.
        neck = .725 * tall; m = Model(melt([body, head], .02)); p, n, t = m.add(body, (-.27, .12, -.27), (.27, neck + .05, .27), 1500, lambda q: fur(q) * .8, .011); m.hair(p, n, t, fur, 1400, .030, lambda q: np.tile(V(0, -1, -.1), (len(q), 1)), lift=.2, width=.0065)
        if grave:
            TAN = V(.52, .36, .17); flare = lambda p: (np.hypot(p[..., 0], p[..., 2] * 1.1) - (.215 + .13 * np.clip(.42 - p[..., 1], 0, 1) + .010 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 9))) * .9; shape = melt([body, lambda p: np.maximum(np.maximum(flare(p), p[..., 1] - .44), .13 - p[..., 1])], .06); trench = folds(dress(shape, .022, lambda p: np.maximum(np.where(p[..., 2] > 0, .008 + .30 * np.maximum(p[..., 1] - .56, 0) - abs(p[..., 0] - .02), -1.0), np.maximum(p[..., 1] - neck + .01, .14 - p[..., 1]))), .010, 5); m.add(trench, (-.36, .10, -.34), (.36, neck + .04, .34), 2300, TAN, .0115); m.add(dress(shape, .034, lambda p: abs(p[..., 1] - .455) - .020), (-.3, .40, -.3), (.3, .51, .3), 500, TAN * .55, .011); q = V(.02, .455, surface(shape, .02, .455, far=.4) + .036); m.add(cut(block(q, (.034, .030, .008), .006), block(q, (.018, .015, .02), .003)), q - .06, q + .06, 120, (.62, .42, .12), .007)
            for s in (-1, 1): m.add(limb([V(s * .125, neck - .01, -.03), V(s * .115, neck + .035, .06), V(s * .055, neck - .10, .165)], (.034, .034, .012), .02), V(min(0, s * .2), neck - .16, -.1), V(max(0, s * .2), neck + .1, .23), 260, TAN * 1.08, .010)
        else:
            def bloom(p):
                c = np.tile(V(.025, .30, .245), (len(p), 1)); a = np.arctan2(p[:, 0], p[:, 2]); u, v = a / .78, p[:, 1] / .145; row = np.floor(v); u = u + .5 * (row % 2); du, dv = (u - np.floor(u) - .5) * .78 * .19, (v - row - .5) * .145; r = np.hypot(du, dv); w = np.arctan2(dv, du); petal = r - .046 * (.72 + .28 * np.cos(w * 5)); c = mix(c, V(.88, .72, .42), 1 - step(petal, -.003, .002)); return mix(c, V(.85, .22, .05), 1 - step(r, .013, .018))
            shirt = folds(dress(body, .020, lambda p: np.maximum(np.where(p[..., 2] > 0, .026 + .22 * abs(p[..., 1] - .46) - abs(p[..., 0]), -1.0), np.maximum(p[..., 1] - neck + .02, .30 - p[..., 1]))), .008, 5); m.add(shirt, (-.29, .27, -.27), (.29, neck + .02, .27), 4200, bloom, .0085)
        m.write(pack, f'{name}/body')
        o = V(0, .28, -.15); tail = limb([o, o + V(0, .05, -.18), o + V(0, .30, -.27), o + V(0, .56, -.17)], (.050, .085, .098, .040), .05); m = Model(); lo, hi = bounds(tail, o + V(0, .28, -.15), .5); p, n, t = m.add(tail, lo, hi, 500, lambda q: tone * .7, .015); m.hair(p, n, t, lambda q, o=o: mix(np.tile(tone, (len(q), 1)), DARK, step(np.cos(q[:, 0] * 46), .45, .85)), 2200, .070, lambda q: np.stack([q[:, 0] * 6, np.full(len(q), .8), np.full(len(q), -.5)], 1), lift=.35, width=.010); m.write(pack, f'{name}/tail', o)
        SLEEVE = V(.52, .36, .17) if grave else None
        for s, side in ((-1, 'r'), (1, 'l')):
            o = V(s * .150, .635 * tall, .01); e, w = o + V(s * .105, -.115, .05), o + V(s * .070, -.150, .200); f = limb([o, e, w], (.048, .040, .034), .02); a = Model(); a.add(f, np.min([o, e, w], 0) - .08, np.max([o, e, w], 0) + .08, 300, tone, .011)
            cloth = dress(f, .016, lambda p, o=o, k=.27 if grave else .115: np.linalg.norm(p - o, axis=-1) - k); a.add(cloth, np.min([o, e, w], 0) - .1, np.max([o, e, w], 0) + .1, 340, SLEEVE if grave else (lambda p: np.tile(V(.025, .30, .245), (len(p), 1))), .010)
            fist = melt([ball(w, (.045, .043, .045)), *[capsule(w, w + V(s * x, .01, .062), .017, .013) for x in (-.026, 0, .026)]], .012); a.add(fist, w - .1, w + .12, 240, tone * .7, .009)
            if grave and s < 0:
                c = w + V(-.02, .165, .055); a.add(rod(w + V(0, -.05, .03), w + V(-.012, .075, .045), .014), w - .1, w + V(.06, .1, .1), 90, DARK * 1.4, .008); a.add(ring(c, (0, .15, 1), .086, .012), c - .12, c + .12, 320, (.62, .42, .12), .008); a.add(ball(c, (.080, .080, .009)), c - .1, c + .1, 160, (.62, .82, .86), .009, .18)
            a.write(pack, f'{name}/arm-{side}', o)
            h = V(s * .100, .26, .01); f = melt([ball(h + V(s * .01, -.04, .01), (.090, .125, .105)), capsule(h + V(s * .01, -.10, .02), (s * .118, .075, .02), .060, .044)], .03); a = Model(); a.add(f, h - V(.14, .24, .15), h + V(.14, .14, .16), 320, tone, .012); foot = flat_sole(melt([ball((s * .125, .035, .085), (.058, .044, .115))], .01)); a.add(foot, V(s * .125 - .08, -.01, -.05), V(s * .125 + .08, .10, .22), 220, tone * .7, .010); a.write(pack, f'{name}/leg-{side}', h)


def vows(pack):
    """Двоє з листівки: військовий у береті й лікарка в білому халаті. Права рука в кожного — та, що до другого."""
    # ── Він ──
    SAND, OLIVE, BROWN, BERET, S_ = V(.44, .37, .24), V(.185, .195, .095), V(.115, .075, .042), V(.035, .055, .040), V(.62, .40, .285)
    def camo(p): a, b = noise(p, 8), noise(p[:, [2, 0, 1]], 10); c = np.tile(SAND, (len(p), 1)); c = mix(c, OLIVE, step(a, .05, .14)); c = mix(c, BROWN, step(b, .25, .33)); return mix(c, V(.62, .55, .40), step(noise(p, 15), .50, .58))
    body = folds(melt([trunk(broad=1.07, puff=.010), *[capsule((s * .055, .97, 0), (s * .094, .80, 0), .112, .102) for s in (-1, 1)]], .05), .010, 8); arms = []
    for s, e, w in ((-1, (-.300, 1.205, -.02), (-.295, .975, .075)), (1, (.300, 1.205, -.02), (.295, .975, .075))): S, f = arm(s, e, w, (.070, .060, .050)); arms.append((S, folds(f, .010, 9), hand(w, V(*w) - V(*e), .002, 1.05)))
    legs = [(HIP * V(s, 1, 1), folds(leg(s, (.104, .080, .070))[1], .011, 8)) for s in (-1, 1)]
    def boots(s): return melt([shoe(s, .15, .07), capsule((s * .1, .08, -.02), (s * .1, .24, -.01), .060, .064)], .03), V(.26, .17, .09)
    def extras(m):
        h, _ = face(m, S_, brow=(.022, .017, .015), iris=(.045, .025, .015), lips=(.46, .19, .15), stern=-.1); hue = lambda q: np.tile(V(.018, .015, .015), (len(q), 1)); C = C_
        hair = cut(ball(C + V(0, .030, -.018), (.086, .094, .104)), ball(C + V(0, -.05, .085), (.074, .105, .075))); p, n, t = m.add(hair, C + V(-.11, -.09, -.14), C + V(.11, .14, .10), 700, hue, .008); m.hair(p, n, t, hue, 900, .018, lambda q: np.tile(V(0, -1, -.1), (len(q), 1)), lift=.1, width=.003)
        band = lambda p: np.maximum(ball(C + V(0, .036, -.016), (.092, .099, .110))(p), abs(p[..., 1] - C[1] - .072) - .012); disk = melt([ball(C + V(.018, .110, -.012), (.108, .036, .118)), ball(C + V(.085, .078, .0), (.052, .040, .070))], .035); m.add(band, C + V(-.13, .04, -.15), C + V(.13, .11, .13), 420, V(.015, .015, .016), .007); m.add(disk, C + V(-.15, .02, -.17), C + V(.18, .17, .15), 800, BERET, .008); q = C + V(-.030, .105, .092); m.add(ball(q, (.016, .018, .006)), q - .03, q + .03, 60, (.75, .55, .18), .005)
        # Кишені, комір, ремінь, нашивка на рукаві — без жодного напису.
        for s in (-1, 1): q = V(s * .085, 1.300, surface(body, s * .085, 1.30) + .004); m.add(block(q, (.046, .054, .010), .008), q - .08, q + .08, 150, camo, .009); m.add(block(q + V(0, .040, .008), (.048, .016, .006), .005), q + V(-.07, .0, -.03), q + V(.07, .08, .05), 80, OLIVE, .008); a, b = V(s * .066, 1.535, .03), V(s * .022, 1.475, surface(body, 0, 1.475) + .012); m.add(limb([a, b, V(s * .070, 1.462, surface(body, .05, 1.462) + .008)], (.017, .015, .008), .01), np.minimum(a, b) - .06, np.maximum(a, b) + .07, 160, camo, .008)
        m.add(dress(body, .010, lambda p: abs(p[..., 1] - .985) - .022), (-.26, .94, -.22), (.26, 1.03, .22), 420, V(.095, .075, .045), .009); q = V(0, .985, surface(body, 0, .985) + .014); m.add(block(q, (.028, .020, .006), .005), q - .04, q + .04, 60, (.10, .095, .085), .006)
    person(pack, 'soldier', body, camo, arms, legs, camo, camo, boots, extras, glove=flat(*S_), low=.70, tri=(3400, 1000, 900))
    posed(pack, 'soldier/salute', -1, (-.440, 1.500, .085), (-.215, 1.675, .125), (.070, .060, .050), camo, flat(*S_), (.62, .32, .02), 1.05)
    for s, side in ((-1, 'r'), (1, 'l')): posed(pack, f'soldier/hold-{side}', s, (s * .345, 1.235, .150), (s * .135, 1.13 + s * .05, .345), (.070, .060, .050), camo, flat(*S_), (-s, .05, .25), 1.05)
    # ── Вона ──
    WHITE, BLOUSE, JEANS, HAIR, F_ = V(.84, .84, .80), V(.18, .30, .42), V(.055, .085, .155), V(.090, .042, .022), V(.70, .47, .36); base = trunk(True); hips = melt([base, *[capsule((s * .050, .95, -.004), (s * .076, .78, 0), .104, .082) for s in (-1, 1)]], .05)
    gown = folds(melt([base, lambda p: np.maximum(np.maximum((np.hypot(p[..., 0], p[..., 2] * 1.15) - (.150 + .10 * np.clip(1.05 - p[..., 1], 0, 1) + .006 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 7))) * .9, p[..., 1] - 1.06), .60 - p[..., 1])], .05), .005, 9)
    coat = dress(gown, .012, lambda p: np.maximum(np.maximum(np.where(p[..., 2] > 0, .016 + .19 * np.maximum(p[..., 1] - 1.18, 0) + .10 * np.maximum(1.02 - p[..., 1], 0) - abs(p[..., 0]), -1.0), p[..., 1] - 1.485), .61 - p[..., 1])); neckline = lambda p: step(p[:, 1] + abs(p[:, 0]) * .2, 1.445, 1.452)
    torso = [(hips, lambda p: mix(mix(np.tile(JEANS, (len(p), 1)), BLOUSE, step(p[:, 1], 1.00, 1.005)), F_, neckline(p)), 2200), (coat, flat(*WHITE), 2600)]; arms = []
    for s, e, w in ((-1, (-.250, 1.205, -.02), (-.245, .985, .065)), (1, (.250, 1.205, -.02), (.245, .985, .065))): S, f = arm(s, e, w, (.056, .047, .040), 1, .84); arms.append((S, folds(f, .006, 9), hand(w, V(*w) - V(*e), .004, .84)))
    legs = [(HIP * V(s * .84, 1, 1), limb([(s * .077, .93, 0), (s * .082, .50, .015), (s * .086, .10, -.012)], (.092, .060, .046), .03)) for s in (-1, 1)]
    def sneakers(s): return melt([shoe(s, .115, .040), capsule((s * .098, .06, -.01), (s * .095, .11, -.010), .044, .040)], .02), V(.86, .85, .80)
    def extras(m):
        C = C_; face(m, F_, brow=HAIR * .8, iris=(.05, .028, .016), lips=(.62, .15, .13), female=True); hue = lambda q: np.tile(HAIR, (len(q), 1)) * (1 + .4 * noise(q * V(3, .7, 3), 16))[:, None]; crown = cut(ball(C + V(0, .034, -.018), (.089, .098, .110)), ball(C + V(0, -.050, .100), (.064, .104, .076)))
        tress = [*[limb([C + V(s * .073, .03, .0), C + V(s * .092, -.10, -.01), C + V(s * .098, -.25, .035), C + V(s * .092, -.33, .060)], (.026, .034, .030, .010), .02) for s in (-1, 1)], limb([C + V(0, .0, -.085), C + V(0, -.16, -.108), C + V(0, -.38, -.118)], (.078, .092, .055), .03)]; p, n, t = m.add(melt([crown, *tress], .025), C + V(-.18, -.48, -.28), C + V(.18, .16, .14), 1500, hue, .0085); m.hair(p, n, t, hue, 1700, .055, lambda q: np.stack([np.where(q[:, 1] > C[1] + .05, q[:, 0] * 9 + np.sign(q[:, 0]) * .5, q[:, 0]), np.full(len(q), -1.0), np.where(q[:, 1] > C[1] + .05, (q[:, 2] - C[2]) * 5 - .5, .03)], 1), lift=-.12, width=.0042)
        for s in (-1, 1): a, b, c = V(s * .066, 1.505, .02), V(s * .078, 1.40, surface(gown, s * .078, 1.40) + .016), V(s * .024, 1.225, surface(gown, 0, 1.225) + .016); m.add(limb([a, b, c], (.013, .024, .008), .01), np.min([a, b, c], 0) - .04, np.max([a, b, c], 0) + .04, 220, WHITE * 1.05, .008)
        # Стетоскоп на шиї, кишені.
        loop = [V(-.062, 1.515, .0), V(-.080, 1.40, surface(gown, .08, 1.40) + .034), V(-.045, 1.245, surface(gown, .045, 1.245) + .030), V(.0, 1.205, surface(gown, 0, 1.205) + .030), V(.045, 1.245, surface(gown, .045, 1.245) + .030), V(.080, 1.40, surface(gown, .08, 1.40) + .034), V(.062, 1.515, .0)]; m.add(limb(loop, (.0062,) * 7, .003), (-.12, 1.17, -.04), (.12, 1.55, .20), 420, (.03, .045, .055), .0055); q = V(.0, 1.165, surface(gown, 0, 1.165) + .030); m.add(capsule(loop[3], q, .0055, .0055), q - .06, q + .07, 60, (.03, .045, .055), .0055); m.add(rod(q - V(0, 0, .008), q + V(0, 0, .008), .021), q - .04, q + .04, 90, (.55, .56, .57), .005)
        for s in (-1, 1): q = V(s * .115, .90, surface(gown, s * .115, .90) + .012); m.add(block(q, (.050, .055, .006), .005), q - .08, q + .08, 100, WHITE * .93, .009)
    person(pack, 'doctor', torso, None, arms, legs, flat(*WHITE), lambda p: np.tile(JEANS, (len(p), 1)) * (1 + .2 * noise(p, 40))[:, None], sneakers, extras, glove=flat(*F_), low=.62)
    for s, side in ((-1, 'r'), (1, 'l')): posed(pack, f'doctor/hold-{side}', s, (s * .290, 1.475, .200), (s * .125, 1.555 + s * .02, .395), (.056, .047, .040), WHITE, flat(*F_), (-s, .05, .35), .84, .84, .006)


SCENES = {'van': (cooks,), 'agent': (runabout,), 'forest': (stump, donkey, wolf, pale), 'yard': (thunder, riders, roadster),
          'city': (jester, squad), 'flat': (crew, tabby, caller), 'pool': (ooze,),
          'board': (android,), 'corridor': (sister,), 'wall': (reader,), 'studio': (sleuths, vows)}
for scene, makers in SCENES.items():
    if ONLY and scene not in ONLY: continue
    pack = Packer(); ORIGINS.clear()
    for make in makers: make(pack)
    print(scene, pack.write(OUT / f'{scene}.bin', {'joints': dict(ORIGINS), 'plants': {'now': [], 'then': []}, 'kinds': {}}) // 1024, 'КБ')
