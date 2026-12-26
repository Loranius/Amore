// ============================================================
// Земля кристала (ADR-0242): звідки він росте.
// ------------------------------------------------------------
// Кристал виглядав поставленим на підлогу. Тепер він її прорвав: плити
// серця підняті (`platform.ts`), а тут — те, що прорвалось разом із ним:
//   * тріщини в камені від кореня — світяться біля кристала й гаснуть
//     далі (ADR-0294; до того була суцільна світла пляма);
//   * друзи спільних вихідних (ADR-0237) — тепер того самого кольору, що й
//     колонія, а не сталого рожевого.
// Окрема сітка, бо світиться: сам острів не світиться (ADR-0227), світло —
// лише від кристала пари, тож і колір тут — колір колонії (фарба `gem`
// матеріалу землі кристала).
// Уламків-шпилів біля колонії більше немає (ADR-0293): корінь закриває вінчик
// самоцвітів, а шпилі поруч лише вдавали спільні вихідні.
// ============================================================
import { unit } from '@/engine/species/crystalV2/hash';
import { PAINT, Painter, polar, type IslandMesh, type V3 } from './brushes';

/**
 * Наскільки друза темніша за чистий колір каменю. Колонія поглинає світло
 * товщею, а матова фарба землі — ні, і той самий колір виходив на ній блідим:
 * поруч із червоним кристалом друзи були рожеві (ADR-0293).
 */
const GEM_DEPTH = 0.5;

/**
 * Шпиль-друза: два-три шестигранні шпилі, що виходять із щілини між
 * плитами. Вершина гостра, як у кварцу; кожен шпиль у свій бік.
 */
function druse(p: Painter, seed: string, key: string, c: V3, size: number, glow = 0.06) {
  const spikes = 2 + Math.floor(unit(seed, `${key}:n`) * 2);
  for (let s = 0; s < spikes; s += 1) {
    const k = `${key}:s${s}`;
    const h = size * (s === 0 ? 1 : 0.55 + 0.3 * unit(seed, `${k}:h`));
    const w = h * 0.22;
    const lean = s === 0 ? 0.12 : 0.35 + 0.25 * unit(seed, `${k}:l`);
    const dir = unit(seed, `${k}:d`) * Math.PI * 2;
    const base: V3 = s === 0 ? c : [c[0] + Math.cos(dir) * w * 1.4, c[1], c[2] + Math.sin(dir) * w * 1.4];
    const axis: V3 = [Math.cos(dir) * lean, 1, Math.sin(dir) * lean];
    const ring = (t: number, r: number) => Array.from({ length: 6 }, (_, i): V3 => {
      const a = (i / 6) * Math.PI * 2 + dir;
      return [base[0] + axis[0] * h * t + Math.cos(a) * r, base[1] + axis[1] * h * t, base[2] + axis[2] * h * t + Math.sin(a) * r];
    });
    const low = ring(0, w);
    const high = ring(0.7, w);
    const tip: V3 = [base[0] + axis[0] * h, base[1] + axis[1] * h, base[2] + axis[2] * h];
    p.band(low, high, PAINT.gem, (i) => GEM_DEPTH * (0.8 + 0.4 * unit(seed, `${k}:f${i}`)), false, false, glow);
    for (let i = 0; i < 6; i += 1) p.tri(high[i]!, high[(i + 1) % 6]!, tip, PAINT.gem, GEM_DEPTH * (1.1 + 0.3 * unit(seed, `${k}:t${i}`)), glow);
  }
}

/** Щілин небагато: це слід удару, а не візерунок. */
const CRACKS = 7;
const CRACK_STEPS = 6;

/** Друз менше (власник, 2026-10-06): одна на три спільні вихідні, не більше восьми. */
const DAYS_PER_DRUSE = 3;
const MAX_DRUSES = 8;
function druseCount(days: number): number {
  return Math.min(MAX_DRUSES, Math.ceil(Math.max(0, days) / DAYS_PER_DRUSE));
}
export function druseOfDay(k: number): number {
  return Math.min(MAX_DRUSES - 1, Math.floor(Math.max(0, k) / DAYS_PER_DRUSE));
}

/**
 * Де стоїть друза `k` на острові радіуса `R` (ADR-0237): одна формула на
 * острів і хроніку росту (ADR-0238), щоб камера летіла саме до неї.
 */
export function druseAt(seed: string, R: number, k: number): V3 {
  const key = `isle:druse${k}`;
  const turn = unit(seed, 'isle:turn') * Math.PI * 2;
  const a = turn + k * 2.399963 + (unit(seed, `${key}:a`) - 0.5) * 0.3;
  return polar(R * (0.58 + 0.24 * unit(seed, `${key}:r`)), a, R * 0.01);
}

export function buildCrystalGround(seed: string, R: number, druses: number): IslandMesh {
  const p = new Painter();
  // ── Тріщини від кореня (ADR-0294) ──────────────────────────
  // Кристал пробив камінь: від нього розходяться ламані щілини, світні біля
  // кореня й темні на кінці. Земля тут рівна (`LEVEL` у `crystalIsle.ts`), тож
  // вони лежать на ній впритул.
  const turn = unit(seed, 'ground:turn') * Math.PI * 2;
  for (let k = 0; k < CRACKS; k += 1) {
    const key = `ground:crack${k}`;
    const end = 0.48 + 0.14 * unit(seed, `${key}:l`);
    let a = turn + ((k + 0.5 * unit(seed, `${key}:a`)) / CRACKS) * Math.PI * 2;
    const path = Array.from({ length: CRACK_STEPS + 1 }, (_, i) => {
      if (i > 0) a += (unit(seed, `${key}:${i}`) - 0.5) * 0.3;
      const t = i / CRACK_STEPS;
      return { t, a, r: 0.1 + (end - 0.1) * t, half: 0.019 * (1 - t) * (0.7 + 0.6 * unit(seed, `${key}:${i}:w`)) };
    });
    for (let i = 0; i < CRACK_STEPS; i += 1) {
      const [m, n] = [path[i]!, path[i + 1]!];
      const at = (s: typeof m, side: number) => polar(R * s.r, s.a + (side * s.half) / s.r, R * 0.003);
      const shine = 0.9 * (1 - m.t) ** 1.5;
      p.poly([at(m, -1), at(n, -1), at(n, 1), at(m, 1)], PAINT.gem, 0.16 + 0.5 * (1 - m.t), shine);
    }
  }

  // ── Друзи — спільні вихідні (ADR-0237) ─────────────────────
  for (let k = 0; k < druseCount(druses); k += 1) {
    const key = `isle:druse${k}`;
    druse(p, seed, key, druseAt(seed, R, k), R * (0.07 + 0.05 * unit(seed, `${key}:s`)));
  }
  return p.build();
}
