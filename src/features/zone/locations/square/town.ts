// Місто навколо площі: дев'ятиповерхівки, палац культури, готель, ліхтарі з
// гірляндами, лавки. Впізнаваний обрис епохи, а не копія окремих будівель.
import type { BufferGeometry } from 'three';
import { between, createRng, type Rng } from '../../core/rng';
import { Builder, ContactBuilder, haloGeometry, type Halo } from '../../render/builder';
import { LAMPS, TREES, WHEEL } from './layout';

const PANEL = [0xd6d2c4, 0xcfcabb, 0xdcd8cc, 0xc9c6ba] as const;
const GLASS = 0x1f3a50;
/** Темніші, ніж здаються: до них додається власне світло. */
const WARM = [0xd98a2c, 0xc9742a, 0xe09a3c, 0xb9682c] as const;
const LOGGIA = [0xe9e2cd, 0x7fb3ad, 0xe0a95c, 0xe9e2cd, 0xd9d3c2] as const;
const GARLAND = [0xffc168, 0xff8a4c, 0xffe0a6, 0x7fd8c4, 0xffb347] as const;

interface Block {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly floors: number;
  readonly bays: number;
}

const FLOOR = 2.8;
const BAY = 3.1;

/** Фасад із панелей: шви, вікна, лоджії. Лицем до +Z. */
function facade(b: Builder, rng: Rng, floors: number, bays: number, depth: number, loggias: boolean, litShare: number): void {
  const width = bays * BAY;
  for (let floor = 0; floor < floors; floor += 1) {
    const y = 0.6 + floor * FLOOR;
    for (let bay = 0; bay < bays; bay += 1) {
      const x0 = -width / 2 + bay * BAY + 0.03, x1 = x0 + BAY - 0.06;
      const y0 = y + 0.03, y1 = y + FLOOR - 0.06;
      const panel = PANEL[Math.floor(rng() * PANEL.length)]!;
      b.quad([x0, y0, depth], [x1, y0, depth], [x1, y1, depth], [x0, y1, depth], panel, { wear: 0.12 }, 0.92 + rng() * 0.14);
      const lit = rng() < litShare;
      const paint = lit ? { glow: between(rng, 0.9, 1.9), phase: rng() * 40 } : {};
      const glass = lit ? WARM[Math.floor(rng() * WARM.length)]! : GLASS;
      const wx0 = x0 + 0.62, wx1 = x1 - 0.62, wy0 = y0 + 0.78, wy1 = y1 - 0.38;
      const zf = depth + 0.05;
      b.quad([wx0 - 0.1, wy0 - 0.1, zf], [wx1 + 0.1, wy0 - 0.1, zf], [wx1 + 0.1, wy1 + 0.1, zf], [wx0 - 0.1, wy1 + 0.1, zf], 0xeeeadd);
      b.quad([wx0, wy0, zf + 0.04], [wx1, wy0, zf + 0.04], [wx1, wy1, zf + 0.04], [wx0, wy1, zf + 0.04], glass, paint);
      if (loggias && bay % 3 === 1 && floor > 0) {
        b.box((x0 + x1) / 2, y0, depth + 0.55, BAY - 0.3, 1.05, 1.1, LOGGIA[Math.floor(rng() * LOGGIA.length)]!, { wear: 0.25 });
      }
    }
  }
}

function block(b: Builder, rng: Rng, spec: Block, litShare: number): void {
  b.at(spec.x, 0, spec.z, spec.turn, () => {
    const width = spec.bays * BAY, height = spec.floors * FLOOR + 0.6, depth = 11;
    b.box(0, 0, 0, width, height, depth, 0x9f9d92);
    facade(b, rng, spec.floors, spec.bays, depth / 2 + 0.04, true, litShare);
    // Торець: глухі панелі з одним рядом вікон.
    for (const side of [-1, 1]) {
      b.at(side * (width / 2), 0, 0, (side * Math.PI) / 2, () => facade(b, rng, spec.floors, 3, 0.04, false, litShare * 0.6));
    }
    b.box(0, height, 0, width + 0.4, 0.9, depth + 0.4, 0xb8b5a8);
    for (let i = 0; i < Math.max(1, Math.floor(spec.bays / 5)); i += 1) {
      b.box(-width / 2 + (i + 0.5) * (width / Math.max(1, Math.floor(spec.bays / 5))), height + 0.9, 0, 4, 2.2, 4.4, 0xaeab9f);
    }
    // Антени на даху — тонкий штрих, без якого панелька не панелька.
    for (let i = 0; i < 3; i += 1) {
      const ax = between(rng, -width / 2 + 2, width / 2 - 2);
      b.beam([ax, height + 0.9, 2], [ax, height + 4.4, 2], 0.05, 3, 0x6d716f);
      b.beam([ax - 0.8, height + 4, 2], [ax + 0.8, height + 4, 2], 0.03, 3, 0x6d716f);
    }
  });
}

/** Палац культури за спиною: скло, колони, широкі сходи. */
function palace(b: Builder, rng: Rng): void {
  b.at(0, 0, 62, Math.PI, () => {
    b.box(0, 0, -2, 46, 11.5, 16, 0xd9d5c6, { wear: 0.1 });
    b.box(0, 11.5, -1, 49, 1.5, 20, 0xe7e3d5, { wear: 0.15 });
    for (let i = 0; i < 14; i += 1) {
      const x0 = -20.3 + i * 2.9;
      for (let row = 0; row < 3; row += 1) {
        const y0 = 1.4 + row * 3.2;
        const lit = rng() < 0.75;
        b.quad([x0, y0, 6.06], [x0 + 2.6, y0, 6.06], [x0 + 2.6, y0 + 2.95, 6.06], [x0, y0 + 2.95, 6.06],
          lit ? WARM[2] : GLASS, lit ? { glow: between(rng, 0.8, 1.2), phase: rng() * 30 } : {});
        for (const mullion of [0.87, 1.73]) b.box(x0 + mullion, y0, 6.09, 0.07, 2.95, 0.06, 0xe9e5d8);
        b.box(x0 + 1.3, y0 + 2.05, 6.09, 2.6, 0.07, 0.06, 0xe9e5d8);
      }
    }
    for (let i = 0; i < 8; i += 1) b.box(-20.3 + i * 5.8, 0.9, 8.1, 0.75, 10.7, 0.75, 0xeae6d8, { wear: 0.12 });
    for (let step = 0; step < 5; step += 1) b.box(0, step * 0.18, 9.6 - step * 0.5, 44 - step * 0.8, 0.18, 4.6 - step * 0.4, 0xb3b0a3);
  });
}

function lamp(b: Builder, halos: Halo[], x: number, z: number, index: number): void {
  const inward = x < 0 ? 1 : -1;
  b.box(x, 0, z, 0.5, 0.35, 0.5, 0x9a9c92);
  b.beam([x, 0.3, z], [x, 5.6, z], 0.085, 6, 0x6e8583, { wear: 0.5 }, 0.055);
  for (const side of [inward, -inward]) {
    const reach = side === inward ? 1.5 : 0.9;
    b.beam([x, 5.5, z], [x + side * reach, 5.95, z], 0.04, 4, 0x6e8583, { wear: 0.5 });
    const at = [x + side * reach, 5.72, z] as const;
    b.beam([at[0], at[1] + 0.2, at[2]], [at[0], at[1] + 0.34, at[2]], 0.3, 7, 0x6e8583, { wear: 0.4 }, 0.08);
    b.beam([at[0], at[1] - 0.2, at[2]], [at[0], at[1] + 0.2, at[2]], 0.17, 7, 0xffd9a0, { glow: 3.4, phase: index }, 0.25);
    halos.push({ at, color: 0xffb765, size: 4.6, power: 0.38, phase: index * 1.7 });
  }
}

/** Гірлянда провисає між двома точками. */
function garland(b: Builder, halos: Halo[], from: readonly [number, number, number], to: readonly [number, number, number], sag: number, seed: number): void {
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const steps = Math.max(6, Math.round(length / 0.95));
  const at = (t: number) => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sag,
    from[2] + (to[2] - from[2]) * t,
  ] as const;
  for (let i = 0; i < steps; i += 1) {
    b.beam(at(i / steps), at((i + 1) / steps), 0.014, 3, 0x3f4644);
    if (i === 0) continue;
    const p = at(i / steps);
    const color = GARLAND[(i + seed) % GARLAND.length]!;
    const phase = i * 1.3 + seed;
    b.beam([p[0], p[1] - 0.24, p[2]], [p[0], p[1] - 0.04, p[2]], 0.085, 5, color, { glow: 4.2, phase }, 0.045);
    halos.push({ at: [p[0], p[1] - 0.15, p[2]], color, size: 1.0, power: 0.24, phase });
  }
}

function bench(b: Builder, x: number, z: number, turn: number): void {
  b.at(x, 0, z, turn, () => {
    for (const side of [-0.8, 0.8]) b.box(side, 0, 0, 0.14, 0.44, 0.5, 0x9a9c92);
    for (let i = 0; i < 3; i += 1) b.box(0, 0.44, -0.18 + i * 0.18, 2.05, 0.05, 0.14, 0xb06a35, { wear: 0.25 });
    for (let i = 0; i < 2; i += 1) b.box(0, 0.66 + i * 0.19, -0.31 - i * 0.03, 2.05, 0.13, 0.05, 0xb06a35, { wear: 0.25 });
    for (const side of [-0.8, 0.8]) b.beam([side, 0.44, -0.24], [side, 0.98, -0.36], 0.03, 4, 0x59605f);
  });
}

export function buildTown(): { readonly body: BufferGeometry; readonly halos: BufferGeometry; readonly contacts: BufferGeometry; readonly ground: BufferGeometry } {
  const rng = createRng(1986 * 7 + 3);
  const b = new Builder();
  const halos: Halo[] = [];
  const contacts = new ContactBuilder();

  const blocks: readonly Block[] = [
    { x: -27, z: -76, turn: 0.10, floors: 9, bays: 12 },
    { x: 21, z: -80, turn: -0.06, floors: 9, bays: 13 },
    { x: 58, z: -52, turn: -1.05, floors: 9, bays: 11 },
    { x: -62, z: -48, turn: 1.02, floors: 9, bays: 12 },
    { x: -40, z: 2, turn: Math.PI / 2, floors: 5, bays: 13 },
    { x: 66, z: 26, turn: -1.7, floors: 9, bays: 9 },
    { x: -58, z: 44, turn: 2.2, floors: 9, bays: 8 },
  ];
  for (const spec of blocks) block(b, rng, spec, 0.46);
  // Готель праворуч: вузька висока пластина.
  b.at(43, 0, -10, -Math.PI / 2, () => {
    const floors = 8, bays = 8;
    b.box(0, 0, 0, 34, 3.6, 15, 0xc4c0b2);
    b.at(0, 3.6, 0, 0, () => {
      b.box(0, 0, 0, bays * BAY, floors * FLOOR + 0.8, 9.5, 0xb9b5a7);
      facade(b, rng, floors, bays, 4.8, false, 0.55);
      b.box(0, floors * FLOOR + 0.8, 0, bays * BAY + 1.6, 0.5, 11.4, 0xe2ddce);
    });
    for (let i = 0; i < 10; i += 1) {
      const x0 = -16 + i * 3.25;
      b.quad([x0, 0.7, 7.56], [x0 + 2.8, 0.7, 7.56], [x0 + 2.8, 3, 7.56], [x0, 3, 7.56], WARM[i % 4]!, { glow: 1.1, phase: i });
    }
  });
  palace(b, rng);

  LAMPS.forEach(({ x, z }, index) => {
    lamp(b, halos, x, z, index);
    contacts.add(x, z, 0.8);
  });
  // Гірлянди вздовж алеї та впоперек — коридор світла до колеса.
  const lampAt = (i: number) => LAMPS[i]!;
  for (let row = 0; row < LAMPS.length / 2; row += 1) {
    const left = lampAt(row * 2), right = lampAt(row * 2 + 1);
    garland(b, halos, [left.x, 5.2, left.z], [right.x, 5.2, right.z], 1.0, row * 3);
    if (row === 0) continue;
    const pl = lampAt(row * 2 - 2), pr = lampAt(row * 2 - 1);
    garland(b, halos, [left.x, 5.3, left.z], [pl.x, 5.3, pl.z], 0.85, row);
    garland(b, halos, [right.x, 5.3, right.z], [pr.x, 5.3, pr.z], 0.85, row + 2);
  }

  for (const z of [16.5, 5.5, -5.5, -16.5]) {
    for (const side of [-1, 1]) {
      bench(b, side * 7.1, z, side < 0 ? Math.PI / 2 : -Math.PI / 2);
      contacts.add(side * 7.1, z, 0.75, 1.5);
      b.box(side * 7.2, 0, z + 2.4, 0.42, 0.72, 0.42, 0x7f8886, { wear: 0.5 }, 1.18);
      contacts.add(side * 7.2, z + 2.4, 0.5);
      // Вазон: бетон тут, квіти — у `greenery`.
      b.box(side * 4.15, 0, z + 2.6, 1.5, 0.5, 1.5, 0xb4b1a4, {}, 1.14);
      contacts.add(side * 4.15, z + 2.6, 1.35);
    }
  }
  for (const tree of TREES) contacts.add(tree.x, tree.z, 1.9 * tree.size);
  contacts.add(WHEEL.x, WHEEL.z, 7.5, 5.2);
  contacts.add(8.4, WHEEL.z + 5.4, 1.9);

  const ground = new Builder();
  const reach = 150, step = 15;
  for (let gx = -reach; gx < reach; gx += step) {
    for (let gz = -reach; gz < reach; gz += step) {
      ground.quad([gx, 0, gz + step], [gx + step, 0, gz + step], [gx + step, 0, gz], [gx, 0, gz], 0x808078);
    }
  }
  // Золотий пил, що підіймається разом зі світлом.
  for (let i = 0; i < 90; i += 1) {
    halos.push({
      at: [between(rng, -17, 17), between(rng, 0.4, 7), between(rng, -40, 30)],
      color: 0xffc879, size: between(rng, 0.10, 0.24), power: 0.9, phase: rng() * 20, drifting: true,
    });
  }
  return { body: b.build(), halos: haloGeometry(halos, false), contacts: contacts.build(), ground: ground.build() };
}
