// Оглядове колесо: жовті кабіни, дві щогли-літери «А», лампи по ободу.
// Уся рухома частина — одна сітка: обертає її шейдер (`WHEEL_VERTEX`).
import type { Halo } from '../../render/builder';
import { Builder, haloGeometry } from '../../render/builder';
import type { BufferGeometry } from 'three';
import { WHEEL } from './layout';

const STEEL = 0xc9c5b4;
const STEEL_DARK = 0x8d9391;
const YELLOW = 0xf2b51d;
const YELLOW_DEEP = 0xd9930f;
const CREAM = 0xf4ead2;
const BULBS = [0xffd28a, 0xffb35c, 0xffe2b0, 0xff8f5a] as const;

const RIM_SEGMENTS = 40;
const HALF_DEPTH = 1.05;

export function buildWheel(): { readonly body: BufferGeometry; readonly halos: BufferGeometry } {
  const w = new Builder({ spin: true });
  const halos: Halo[] = [];
  const { x, y, z, radius, cabins } = WHEEL;
  const ring = (r: number, angle: number, depth: number) =>
    [x + Math.cos(angle) * r, y + Math.sin(angle) * r, z + depth] as const;

  // ── Обід і спиці ────────────────────────────────────────
  w.spin = [0, 1];
  for (const side of [-HALF_DEPTH, HALF_DEPTH]) {
    for (let i = 0; i < RIM_SEGMENTS; i += 1) {
      const a0 = (i / RIM_SEGMENTS) * Math.PI * 2;
      const a1 = ((i + 1) / RIM_SEGMENTS) * Math.PI * 2;
      w.beam(ring(radius, a0, side), ring(radius, a1, side), 0.085, 4, STEEL, { wear: 0.9 });
      w.beam(ring(radius - 1.05, a0, side), ring(radius - 1.05, a1, side), 0.05, 3, STEEL_DARK, { wear: 1 });
      // Зигзаг між двома обідками тримає форму — і саме він робить силует.
      w.beam(ring(i % 2 ? radius : radius - 1.05, a0, side), ring(i % 2 ? radius - 1.05 : radius, a1, side), 0.03, 3, STEEL_DARK, { wear: 1 });
    }
    for (let i = 0; i < cabins; i += 1) {
      const angle = (i / cabins) * Math.PI * 2;
      w.beam(ring(0.5, angle, side * 0.72), ring(radius, angle, side), 0.034, 3, STEEL, { wear: 0.8 });
    }
  }
  for (let i = 0; i < cabins; i += 1) {
    const angle = (i / cabins) * Math.PI * 2;
    w.beam(ring(radius, angle, -HALF_DEPTH), ring(radius, angle, HALF_DEPTH), 0.055, 4, STEEL, { wear: 0.8 });
    w.beam(ring(radius * 0.55, angle, -HALF_DEPTH * 0.86), ring(radius * 0.55, angle, HALF_DEPTH * 0.86), 0.03, 3, STEEL_DARK, { wear: 1 });
  }
  w.beam([x, y, z - HALF_DEPTH - 0.35], [x, y, z + HALF_DEPTH + 0.35], 0.62, 10, YELLOW_DEEP, { wear: 0.6 });

  // ── Лампи по ободу ──────────────────────────────────────
  const bulbs = 60;
  for (let i = 0; i < bulbs; i += 1) {
    const angle = ((i + 0.5) / bulbs) * Math.PI * 2;
    const color = BULBS[i % BULBS.length]!;
    const phase = i * 0.42;
    for (const side of [-HALF_DEPTH - 0.13, HALF_DEPTH + 0.13]) {
      const p = ring(radius, angle, side);
      w.beam([p[0], p[1], p[2] - 0.075], [p[0], p[1], p[2] + 0.075], 0.085, 5, color, { glow: 5, phase });
    }
    halos.push({ at: ring(radius, angle, HALF_DEPTH + 0.3), color, size: 1.5, power: 0.42, phase, spin: [0, 1] });
  }

  // ── Кабіни: висять, а не крутяться ──────────────────────
  for (let i = 0; i < cabins; i += 1) {
    w.spin = [(i / cabins) * Math.PI * 2, 2];
    const paint = { wear: 0.62 };
    const sides = 8;
    w.at(0, 0, z, 0, () => {
      w.beam([0, 0.02, 0], [0, -0.42, 0], 0.05, 4, STEEL_DARK, { wear: 1 });
      // Дах-парасолька й чаша.
      w.beam([0, -0.72, 0], [0, -0.36, 0], 1.12, sides, i % 2 ? YELLOW : YELLOW_DEEP, paint, 0.12);
      w.beam([0, -0.80, 0], [0, -0.72, 0], 1.16, sides, CREAM, paint);
      for (let post = 0; post < 4; post += 1) {
        const angle = (post / 4) * Math.PI * 2 + Math.PI / 4;
        const px = Math.cos(angle) * 0.86, pz = Math.sin(angle) * 0.86;
        w.beam([px, -0.78, pz], [px, -1.72, pz], 0.028, 3, STEEL, { wear: 0.8 });
      }
      w.beam([0, -2.42, 0], [0, -1.68, 0], 0.74, sides, YELLOW, paint, 0.98);
      w.beam([0, -1.70, 0], [0, -1.62, 0], 1.02, sides, CREAM, paint);
      w.beam([0, -2.52, 0], [0, -2.42, 0], 0.6, sides, STEEL_DARK, { wear: 1 });
    });
  }

  // ── Опори стоять ────────────────────────────────────────
  w.spin = [0, 0];
  for (const side of [-1, 1]) {
    const hubZ = z + side * (HALF_DEPTH + 0.55);
    const footZ = z + side * 3.1;
    for (const lean of [-1, 1]) {
      w.beam([x, y, hubZ], [x + lean * 5.6, 0.3, footZ], 0.2, 6, STEEL, { wear: 0.8 }, 0.26);
      w.box(x + lean * 5.6, 0, footZ, 1.3, 0.42, 1.3, 0x9a9c92);
    }
    // Поперечини: дві на різній висоті й хрест між ними.
    const mix = (t: number, lean: number) => [x + lean * 5.6 * t, y + (0.3 - y) * t, hubZ + (footZ - hubZ) * t] as const;
    w.beam(mix(0.42, -1), mix(0.42, 1), 0.08, 4, STEEL_DARK, { wear: 1 });
    w.beam(mix(0.74, -1), mix(0.74, 1), 0.09, 4, STEEL_DARK, { wear: 1 });
    w.beam(mix(0.42, -1), mix(0.74, 1), 0.045, 3, STEEL_DARK, { wear: 1 });
    w.beam(mix(0.42, 1), mix(0.74, -1), 0.045, 3, STEEL_DARK, { wear: 1 });
    w.beam([x, y, hubZ - side * 0.12], [x, y, hubZ + side * 0.16], 0.5, 8, YELLOW_DEEP, { wear: 0.5 });
  }

  // ── Поміст, огорожа й будка ─────────────────────────────
  w.box(x, 0, z, 8.6, 0.34, 4.6, 0xa7a598);
  w.box(x, 0, z + 2.9, 3.4, 0.17, 1.2, 0xa7a598);
  for (let i = 0; i <= 8; i += 1) {
    const px = x - 4.2 + i * 1.05;
    if (Math.abs(px - x) < 1.4) continue;
    w.beam([px, 0.34, z + 2.2], [px, 1.32, z + 2.2], 0.035, 4, YELLOW, { wear: 0.8 });
  }
  for (const lean of [-1, 1]) {
    w.beam([x + lean * 1.55, 1.3, z + 2.2], [x + lean * 4.2, 1.3, z + 2.2], 0.04, 4, YELLOW, { wear: 0.8 });
    w.beam([x + lean * 1.55, 0.85, z + 2.2], [x + lean * 4.2, 0.85, z + 2.2], 0.025, 4, YELLOW, { wear: 0.8 });
  }
  w.at(8.4, 0, z + 5.4, -0.35, () => {
    w.box(0, 0, 0, 2.1, 2.35, 1.9, 0x5fa9a2, { wear: 0.35 });
    w.box(0, 2.35, 0, 2.6, 0.16, 2.4, CREAM, { wear: 0.4 });
    w.box(0, 1.05, 0.96, 1.25, 0.82, 0.05, 0xffd08a, { glow: 1.7, phase: 1 });
    w.box(0, 0.96, 1.08, 1.5, 0.07, 0.34, CREAM);
    w.box(0, 1.98, 1.16, 1.9, 0.09, 0.62, 0xe4603c, { wear: 0.3 });
  });
  halos.push({ at: [8.7, 1.5, z + 6.6], color: 0xffc070, size: 3.4, power: 0.34, phase: 1 });

  return { body: w.build(), halos: haloGeometry(halos, true) };
}
