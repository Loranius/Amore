// ============================================================
// Швидкий детермінований хеш і шум для берега озера (ADR-0292).
// ------------------------------------------------------------
// `unit(seed, мітка)` складає рядок на кожне число; для десятків тисяч
// вершин гір це помітна затримка на телефоні. Тут дата пари хешується один
// раз, а далі — цілі числа: той самий результат на кожному пристрої.
// ============================================================
import { hash32 } from '@/engine/species/crystalV2/hash';

export interface Grain {
  /** Випадкове 0…1 для пари цілих. */
  at(a: number, b: number): number;
  /** Плавний шум 0…1 на площині; клітинка — одиниця. */
  plane(x: number, y: number): number;
  /** Те саме, але по колу: рівно `cells` клітинок на оберт, без шва. */
  ring(turn: number, cells: number, y: number): number;
}

const soft = (t: number) => t * t * (3 - 2 * t);

export function grainOf(seed: string, tag: string): Grain {
  const root = hash32(`${seed}|${tag}`);
  const at = (a: number, b: number) => {
    let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ root) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  };
  const blend = (a: number, b: number, c: number, d: number, u: number, v: number) => {
    const low = a + (b - a) * u;
    return low + (c + (d - c) * u - low) * v;
  };
  return {
    at,
    plane(x, y) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      return blend(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), soft(x - i), soft(y - j));
    },
    ring(turn, cells, y) {
      const x = (((turn % 1) + 1) % 1) * cells;
      const i = Math.floor(x);
      const j = Math.floor(y);
      const [a, b] = [i % cells, (i + 1) % cells];
      return blend(at(a, j), at(b, j), at(a, j + 1), at(b, j + 1), soft(x - i), soft(y - j));
    },
  };
}
