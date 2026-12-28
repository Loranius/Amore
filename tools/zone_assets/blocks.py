"""Панельні будинки, на які дивляться з вікон: здалеку, без запеченого світла."""
from kit import Frame


def block(k, g, x, y, along, length, floors, deep, boxes):
    """Лице — праворуч від напрямку `along`; `g` — висота землі, `boxes` — надбудов на даху."""
    f = Frame((x, y), along, g); h = floors * 2.9 + .9
    for q, L in ((f, length), (f.turn(length, 0, True), deep), (f.turn(length, deep, True).turn(0, 0, False).turn(0, 0, True), length), (f.turn(0, 0, True), 0)):
        if L: k.quad(q, 0, L, .9, h, 0, 'facade' if L == length else 'panel', 1.0); k.quad(q, 0, L, 0, .9, -.02, 'panel', .7)
    k.poly([f(0, 0, h), f(length, 0, h), f(length, deep, h), f(0, deep, h)], 'roof'); k.box(f, -.1, length + .1, -.12, .2, h - .1, h + .45, 'panel', .9, skip='b'); k.quad(f.turn(length, 0, True), 0, deep, 0, h, 0, 'panel')
    end = Frame(f(0, deep, 0)[:2], -f.d[:2], g); k.quad(end, 0, deep, 0, h, 0, 'panel')
    for i in range(boxes): a = length * (i + .5) / boxes; k.box(f, a - 2.2, a + 2.2, 3, 8, h, h + 2.6, 'panel', .95, skip='b')
    for i in range(int(length // 12.8)):
        for fl in range(1, floors): a = i * 12.8 + 6.4; z = .9 + fl * 2.9; k.box(f, a - 1.5, a + 1.5, -1.05, 0, z - .16, z + .92, 'panel', (1.0, .98, .95) if fl % 2 else (.86, .9, .92), skip='k')
