// ============================================================
// Листки, що зриваються з крони (ADR-0289).
// ------------------------------------------------------------
// Прикраса, а не дані: жодного числа пари вони не несуть, тож їх небагато, і
// зі зменшеним рухом їх немає зовсім. Місце зриву — справжній листок крони.
// ============================================================
import { unit } from '@/engine/species/crystalV2/hash';
import type { CrystalMaterialQuality } from '@/engine/material/types';
import type { LeafCards } from './leafCards';

const COUNT: Record<CrystalMaterialQuality, number> = { high: 22, balanced: 16, low: 10, fallback: 0 };

export interface FallingLeaves {
  count: number;
  /** Звідки: точка крони в одиницях моделі. */
  from: Float32Array;
  /** Фаза, швидкість, розмах, поворот — усе 0…1. */
  fall: Float32Array;
}

export function buildFallingLeaves(seed: string, cards: Pick<LeafCards, 'count' | 'centre'>, quality: CrystalMaterialQuality): FallingLeaves {
  const count = cards.count === 0 ? 0 : COUNT[quality];
  const from = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  for (let k = 0; k < count; k += 1) {
    const leaf = Math.min(cards.count - 1, Math.floor(unit(seed, `fall${k}`) * cards.count));
    from.set(cards.centre.subarray(leaf * 3, leaf * 3 + 3), k * 3);
    for (let j = 0; j < 4; j += 1) fall[k * 4 + j] = unit(seed, `fall${k}:${j}`);
  }
  return { count, from, fall };
}
