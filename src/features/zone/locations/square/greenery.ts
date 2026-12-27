// Рослини: у тихому місті малі й сірі, у живому — ростуть разом із хвилею.
import type { BufferGeometry } from 'three';
import { between, createRng, type Rng } from '../../core/rng';
import { Builder } from '../../render/builder';
import { TREES } from './layout';

const LEAF = [0x7f9a35, 0x93a83d, 0x6b8a34, 0xa9ad42, 0xc09a3a] as const;
const PINE = [0x3f5b41, 0x4a6847, 0x385240] as const;
const PETAL = [0xf0573c, 0xffc93d, 0xf58fa8, 0xfaf0dc, 0xf07b2e] as const;

function tree(b: Builder, rng: Rng, x: number, z: number, size: number): void {
  b.at(x, 0, z, rng() * 6, () => {
    const birch = rng() < 0.45;
    const bark = birch ? 0xd9d5c8 : 0x6a5644;
    const height = between(rng, 4.4, 5.8);
    // Стовбур не росте: півот унизу й розмір 1.
    b.pivot = [0, 0, 0];
    const lean = between(rng, -0.35, 0.35);
    b.beam([0, 0, 0], [lean * 0.4, height * 0.55, 0], 0.2, 6, bark, { wear: 1 }, 0.14);
    b.beam([lean * 0.4, height * 0.55, 0], [lean, height, 0.1], 0.14, 5, bark, { wear: 1 }, 0.05);
    if (birch) {
      for (let i = 0; i < 5; i += 1) b.box(lean * 0.2, 0.6 + i * 0.55, 0.15, 0.2, 0.06, 0.12, 0x3b3a37, { wear: 1 });
    }
    const clumps = 7;
    for (let i = 0; i < clumps; i += 1) {
      const angle = (i / clumps) * Math.PI * 2 + rng();
      const spread = i === 0 ? 0 : between(rng, 0.8, 1.7);
      const cy = i === 0 ? height + 0.7 : between(rng, height * 0.58, height * 1.02);
      const cx = lean + Math.cos(angle) * spread, cz = Math.sin(angle) * spread;
      if (i > 0) b.beam([lean * 0.6, cy - 0.7, 0], [cx, cy, cz], 0.055, 4, bark, { wear: 1 }, 0.025);
      const r = between(rng, 0.85, 1.35);
      b.pivot = [cx, cy, cz];
      b.blob(cx, cy, cz, r, r * 0.82, r, LEAF[Math.floor(rng() * LEAF.length)]!, { sway: 0.07, wear: 0.66, phase: i }, rng, 0.42);
      b.pivot = [0, 0, 0];
    }
  }, size);
}

function pine(b: Builder, rng: Rng, x: number, z: number, height: number): void {
  b.pivot = [x, 0, z];
  const color = PINE[Math.floor(rng() * PINE.length)]!;
  const paint = { sway: 0.06, wear: 0.92, phase: rng() * 6 };
  for (let i = 0; i < 3; i += 1) {
    const base = height * (0.16 + i * 0.25);
    b.beam([x, base, z], [x, base + height * 0.38, z], height * (0.23 - i * 0.055), 6, color, paint, 0.01);
  }
}

function tuft(b: Builder, rng: Rng, x: number, z: number, size: number): void {
  b.pivot = [x, 0, z];
  const color = LEAF[Math.floor(rng() * 3)]!;
  for (let i = 0; i < 5; i += 1) {
    const angle = rng() * Math.PI * 2;
    const reach = between(rng, 0.10, 0.26) * size, h = between(rng, 0.2, 0.46) * size;
    const w = 0.026 * size;
    b.tri(
      [x + Math.cos(angle + 1.57) * w, 0, z + Math.sin(angle + 1.57) * w],
      [x - Math.cos(angle + 1.57) * w, 0, z - Math.sin(angle + 1.57) * w],
      [x + Math.cos(angle) * reach, h, z + Math.sin(angle) * reach],
      color, { sway: 0.025, wear: 0.62, phase: x },
    );
  }
}

/** Квітка виростає з нічого: у тихому місті її просто ще нема. */
function flower(b: Builder, rng: Rng, x: number, y: number, z: number): void {
  b.pivot = [x, y, z];
  const h = between(rng, 0.22, 0.44), r = between(rng, 0.07, 0.115);
  const paint = { sway: 0.02, wear: 0, phase: x * 3 };
  const petal = PETAL[Math.floor(rng() * PETAL.length)]!;
  b.beam([x, y, z], [x, y + h, z], 0.012, 3, 0x5d8433, paint);
  b.beam([x, y + h, z], [x, y + h + 0.07, z], r * 0.4, 6, petal, paint, r);
  b.beam([x, y + h + 0.05, z], [x, y + h + 0.095, z], r * 0.4, 5, 0xffe08a, paint, r * 0.25);
}

export function buildGreenery(): BufferGeometry {
  const rng = createRng(20260);
  const b = new Builder({ grow: true });
  for (const { x, z, size } of TREES) tree(b, rng, x, z, size);
  // Ліс за містом: зубчастий обрій у тумані.
  for (let i = 0; i < 150; i += 1) {
    const angle = (i / 150) * Math.PI * 2;
    const r = between(rng, 98, 128);
    pine(b, rng, Math.cos(angle) * r, Math.sin(angle) * r - 12, between(rng, 10, 18));
  }
  for (let i = 0; i < 420; i += 1) {
    const x = between(rng, -20, 20), z = between(rng, -40, 32);
    const onPath = Math.abs(x) < 3.2;
    if (onPath && rng() < 0.82) continue;
    tuft(b, rng, x, z, onPath ? 0.6 : between(rng, 0.8, 1.5));
  }
  for (const z of [16.5, 5.5, -5.5, -16.5]) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 16; i += 1) {
        flower(b, rng, side * 4.15 + between(rng, -0.62, 0.62), 0.48, z + 2.6 + between(rng, -0.62, 0.62));
      }
      for (let i = 0; i < 9; i += 1) flower(b, rng, side * between(rng, 8, 12), 0, z + between(rng, -4, 4));
    }
  }
  return b.build();
}

/** Ластівки: три трикутники на птаха, рух — у шейдері. */
export function birdShapes(): { readonly position: number[]; readonly orbit: number[] } {
  const rng = createRng(77);
  const position: number[] = [];
  const orbit: number[] = [];
  for (let i = 0; i < 16; i += 1) {
    const data = [between(rng, 9, 26), between(rng, -4, 9), rng() * Math.PI * 2, between(rng, 0.16, 0.34)] as const;
    const shape = [
      [0, 0, 0.16], [0, 0, -0.12], [0.55, 0.02, -0.16],
      [0, 0, 0.16], [-0.55, 0.02, -0.16], [0, 0, -0.12],
      [0, 0, 0.26], [0.05, 0, -0.3], [-0.05, 0, -0.3],
    ] as const;
    for (const [x, y, z] of shape) {
      position.push(x, y, z);
      orbit.push(...data);
    }
  }
  return { position, orbit };
}
