// ============================================================
// Гірське озеро навколо кристала й дерева (ADR-0282): форма.
// ------------------------------------------------------------
// Скелястий острів посеред води; гори й ліс довкола — у `lakeRange.ts` і
// `lakeForest.ts`. Усе — оздоблення з хешу дати початку: правил росту
// (ADR-0217, ADR-0218) воно не чіпає.
//
// Модуль чистий: лише масиви, без three. Острів — в одиницях сцени від
// землі на y = 0.
// ============================================================
import { unit } from '@/engine/species/crystalV2/hash';
import type { Season } from '@/engine/species/grammar/season';
import { treeIslandGround } from '@/features/home/crystal3d/treeV2/treeIsland';
import { Painter, chunk, flower, polar, type IslandMesh, type V3 } from '@/features/home/crystal3d/v2/sanctuary/brushes';
import { spruce } from './lakeForest';
import { LAKE_PAINT } from './lakePalette';

export type LakeSpecies = 'crystal' | 'tree';

const TAU = Math.PI * 2;

/** Рівень води під землею острова, у його радіусах. */
export const LAKE_DEPTH = 0.2;

/** Ближче за це до осі — лише острів і вода: тут ходить камера на зумі ×5. */
export const LAKE_CLEAR = 60;

/**
 * Скільки місця під землею острова кадр лишає берегові й початку
 * відбиття, у радіусах острова (`portalPoseUnderHeader`).
 */
export const LAKE_SHORE_ROOM = 1.26;

/**
 * Ціна кадру озера без самого героя, як її бачить телефон на головній: небо,
 * вода, острів, друзи, тінь і частинки — і по кілька клинів хребта, гір та
 * лісу (ADR-0292). Довкола стоїть уп'ятеро більше, але відеочип бере лише
 * те, що в кадрі. Дзеркало малює те саме (без води) вдруге.
 */
export const LAKE_DRAW_CALLS = 14;
export const LAKE_TRIANGLES = 48_000;

/** Кільця острова, у радіусах: рівна земля, злам, скеля, підводна частина. */
const RINGS = [0, 0.3, 0.6, 0.78, 0.9, 1.0, 1.08, 1.18, 1.32, 1.6];
const SEGMENTS = 40;

/**
 * Скелястий острів під героєм. Верх — рівно та земля, на якій герой стоїть:
 * купол трави дерева (`treeIslandGround`) або нуль кристала.
 */
export function buildLakeIsle(species: LakeSpecies, seed: string, radius: number, season: Season = 'summer'): IslandMesh {
  const R = radius;
  const p = new Painter();
  const crystal = species === 'crystal';
  const winter = crystal && season === 'winter';
  const phase = (tag: string) => unit(seed, `isle:${tag}`) * TAU;
  const [p1, p2, p3, p4] = [phase('p1'), phase('p2'), phase('p3'), phase('p4')];
  /** Де скеля підступає до води пізніше: миси й затоки. */
  const cape = (a: number) => 0.5 + 0.28 * Math.sin(a * 3 + p1) + 0.22 * Math.sin(a * 5 + p2);
  /** Плавне поле латок −1…1: трава, осип і сніг лежать плямами. */
  const patch = (x: number, z: number, scale: number, shift: number) =>
    0.5 * Math.sin((x / R) * scale + p1 + shift) * Math.cos((z / R) * scale * 0.9 + p2 - shift) + 0.5 * Math.sin(((x + z) / R) * scale * 0.7 + p3 * 2 + shift);
  const top = (t: number) => (crystal ? 0 : treeIslandGround(R, Math.min(t, 1) * R));
  const height = (t: number, a: number, key: string): number => {
    const q = unit(seed, `isle:${key}:y`);
    // Нерівність лише донизу: земля не піднімається над підошвою героя.
    if (t <= 0.82) return top(t) - (crystal && t > 0.3 ? q * 0.045 * R : 0);
    const d = Math.max(0, t - 0.84 - 0.16 * cape(a));
    const drop = d < 0.04 ? d : 0.04 + Math.min(d - 0.04, 0.1) * 1.9 + Math.max(0, d - 0.14) * 0.9;
    return top(0.86) - R * drop + (q - 0.6) * R * 0.07;
  };
  const rows = RINGS.map((t, i) => Array.from({ length: SEGMENTS }, (_, j): V3 => {
    const a = ((j + (i % 2) * 0.5 + 0.5 * (unit(seed, `isle:${i}:${j}:a`) - 0.5)) / SEGMENTS) * TAU;
    const rough = i > 2 ? 1 + 0.1 * (unit(seed, `isle:${i}:${j}:r`) - 0.5) : 1;
    // Обрис не коло: острів витягнутий і порізаний, земля героя — кругла.
    const shape = t > 0.82 ? 1 + 0.05 * Math.sin(a * 2 + p3) + 0.035 * Math.sin(a * 5 + p4) : 1;
    return polar(t * rough * shape * R, a, height(t * rough, a, `${i}:${j}`));
  }));

  const face = (a: V3, b: V3, c: V3, tag: string) => {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const ny = u[2] * v[0] - u[0] * v[2];
    const flat = Math.abs(ny) / (Math.hypot(u[1] * v[2] - u[2] * v[1], ny, u[0] * v[1] - u[1] * v[0]) || 1);
    const y = (a[1] + b[1] + c[1]) / 3;
    const x = (a[0] + b[0] + c[0]) / 3;
    const z = (a[2] + b[2] + c[2]) / 3;
    const r = Math.hypot(x, z) / R;
    const q = unit(seed, `isle:f${tag}`);
    const meadow = crystal ? flat > 0.8 && y > -0.12 * R && r > 0.44 + 0.14 * patch(x, z, 5, 1) : r < 1.02 && flat > 0.55;
    let paint: number = flat > 0.75 ? LAKE_PAINT.scree : flat > 0.35 + 0.2 * q ? LAKE_PAINT.stone : LAKE_PAINT.cliff;
    if (meadow) paint = winter && patch(x, z, 5, 4) > 0.12 ? LAKE_PAINT.snow : LAKE_PAINT.grass;
    if (y < -(LAKE_DEPTH - 0.025) * R) paint = LAKE_PAINT.wet;
    p.tri(a, c, b, paint, 0.9 + 0.2 * q);
  };
  for (let i = 0; i + 1 < rows.length; i += 1) {
    for (let j = 0; j < SEGMENTS; j += 1) {
      const k = (j + 1) % SEGMENTS;
      const [a, b, c, d] = [rows[i]![j]!, rows[i]![k]!, rows[i + 1]![j]!, rows[i + 1]![k]!];
      if (i % 2 === 0) {
        // Перше кільце — одна точка: у ньому лише один трикутник на сегмент.
        if (i > 0) face(a, b, c, `${i}:${j}a`);
        face(b, d, c, `${i}:${j}b`);
      } else {
        face(a, d, c, `${i}:${j}a`);
        face(a, b, d, `${i}:${j}b`);
      }
    }
  }

  // ── Валуни на березі й у воді ───────────────────────────────
  for (let k = 0; k < 26; k += 1) {
    const key = `isle:rock${k}`;
    const a = unit(seed, `${key}:a`) * TAU;
    const t = 0.98 + 0.24 * unit(seed, `${key}:r`);
    const size = R * (0.03 + 0.085 * unit(seed, `${key}:s`) ** 2);
    const c = polar(t * R, a, height(t, a, key) + size * 0.1);
    chunk(p, seed, key, c, size, k % 3 === 0 ? LAKE_PAINT.cliff : LAKE_PAINT.stone, 0, 0.75);
    if (winter && c[1] > -LAKE_DEPTH * R) chunk(p, seed, `${key}:cap`, [c[0], c[1] + size * 0.5, c[2]], size * 0.7, LAKE_PAINT.snow, 0, 0.4);
  }

  // ── Каміння й сухі трави на землі (ADR-0289): без них острів — тарілка ──
  // Не ближче 0.62 радіуса: там стоїть герой, і земля мусить лишатись рівною.
  for (let k = 0; k < (crystal ? 30 : 9); k += 1) {
    const key = `isle:scatter${k}`;
    // Купками: перший камінь купи більший, решта сиплеться біля нього.
    const heap = `isle:heap${Math.floor(k / 3)}`;
    const a = unit(seed, `${heap}:a`) * TAU + (unit(seed, `${key}:a`) - 0.5) * 0.28;
    const t = 0.66 + 0.18 * unit(seed, `${heap}:r`) + 0.06 * (unit(seed, `${key}:r`) - 0.5);
    const size = R * (k % 3 === 0 ? 0.045 + 0.04 * unit(seed, `${key}:s`) : 0.018 + 0.02 * unit(seed, `${key}:s`));
    const c = polar(t * R, a, height(t, a, key) + size * 0.15);
    chunk(p, seed, key, c, size, k % 2 === 0 ? LAKE_PAINT.stone : LAKE_PAINT.scree, 0, 0.7);
    if (winter && k % 3 === 0) chunk(p, seed, `${key}:cap`, [c[0], c[1] + size * 0.5, c[2]], size * 0.72, LAKE_PAINT.snow, 0, 0.35);
  }
  if (!crystal) return p.build();

  for (let k = 0; k < 90; k += 1) {
    const key = `isle:tuft${k}`;
    const a = unit(seed, `isle:sedge${Math.floor(k / 6)}`) * TAU + (unit(seed, `${key}:a`) - 0.5) * 0.4;
    const t = 0.64 + 0.24 * unit(seed, `${key}:r`);
    const root = polar(t * R, a, height(t, a, key) - 0.01 * R);
    const h = R * (0.035 + 0.045 * unit(seed, `${key}:h`));
    for (let i = 0; i < 4; i += 1) {
      const turn = unit(seed, `${key}:t`) * TAU + (i / 4) * Math.PI;
      const [dx, dz] = [Math.cos(turn) * h * 0.11, Math.sin(turn) * h * 0.11];
      const bend = (unit(seed, `${key}:b${i}`) - 0.5) * h * 0.9;
      p.tri([root[0] - dx, root[1], root[2] - dz], [root[0] + dx, root[1], root[2] + dz], [root[0] + bend, root[1] + h * (0.7 + 0.3 * unit(seed, `${key}:u${i}`)), root[2] + bend * 0.6],
        i === 0 ? LAKE_PAINT.scree : LAKE_PAINT.grass, 1.05 + 0.25 * unit(seed, `${key}:q${i}`));
    }
  }

  // ── Гайок за кристалом: дрібний, тож кристал поруч велетенський ──
  for (let k = 0; k < 34; k += 1) {
    const key = `isle:pine${k}`;
    const a = Math.PI * (1.02 + 0.96 * unit(seed, `isle:grove${Math.floor(k / 5)}`)) + 0.5 * (unit(seed, `${key}:a`) - 0.5);
    const t = 0.86 + 0.1 * unit(seed, `${key}:r`);
    spruce(p, (k) => unit(seed, `${key}:d${k}`), polar(t * R, a, height(t, a, key)), R * (0.14 + 0.24 * unit(seed, `${key}:h`)), 6, 5, winter ? 4 : 0);
  }
  if (season === 'spring') {
    for (let k = 0; k < 24; k += 1) {
      const key = `isle:bloom${k}`;
      const t = 0.6 + 0.24 * unit(seed, `${key}:r`);
      flower(p, seed, key, polar(R * t, unit(seed, `${key}:a`) * TAU, R * 0.012), R * (0.018 + 0.01 * unit(seed, `${key}:s`)));
    }
  }
  return p.build();
}
