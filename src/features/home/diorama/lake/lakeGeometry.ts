// ============================================================
// Гірське озеро навколо кристала й дерева (ADR-0282): форма.
// ------------------------------------------------------------
// Скелястий острів посеред води, ліс уздовж берега, два ряди гір — на всі
// 360°, бо пара крутить сцену пальцем. Усе — оздоблення з хешу дати
// початку: правил росту (ADR-0217, ADR-0218) воно не чіпає.
//
// Модуль чистий: лише масиви, без three. Острів — в одиницях сцени від
// землі на y = 0, гори й ліс — у світових координатах.
// ============================================================
import { unit } from '@/engine/species/crystalV2/hash';
import type { Season } from '@/engine/species/grammar/season';
import { treeIslandGround } from '@/features/home/crystal3d/treeV2/treeIsland';
import { Painter, chunk, flower, polar, type IslandMesh, type V3 } from '@/features/home/crystal3d/v2/sanctuary/brushes';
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
 * Ціна кадру озера без самого героя: небо, два ряди гір, ліс, вода, острів,
 * друзи, тінь і частинки. Дзеркало малює те саме (без води) вдруге.
 */
export const LAKE_DRAW_CALLS = 9;
export const LAKE_TRIANGLES = 36_000;

export interface MountainRange {
  positions: Float32Array;
  /** 1 — засніжена грань, 0 — камінь; однаковий на всі три вершини. */
  snow: Float32Array;
  tone: Float32Array;
  /** Внутрішній край гряди, її підошва й висота найвищої вершини. */
  radius: number;
  base: number;
  height: number;
}

interface RangeShape { radius: number; depth: number; height: number; peaks: number; snowLine: number }

/** Гряда кільцем: кожна вершина — конус із відрогами, грані великі. */
function buildRange(seed: string, key: string, base: number, shape: RangeShape): MountainRange {
  const { radius, depth, height, peaks, snowLine } = shape;
  const SEGMENTS = 300;
  const ROWS = 13;
  const list = Array.from({ length: peaks }, (_, k) => {
    const a = ((k + 0.7 * unit(seed, `${key}:a${k}`)) / peaks) * TAU;
    const r = radius + depth * (0.35 + 0.3 * unit(seed, `${key}:r${k}`));
    const s = unit(seed, `${key}:s${k}`);
    return {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      top: height * (0.34 + 0.56 * s * s + 0.1 * unit(seed, `${key}:h${k}`)),
      width: ((TAU * radius) / peaks) * (1.05 + 0.8 * s),
      phase: unit(seed, `${key}:p${k}`) * TAU,
      spurs: 5 + Math.floor(unit(seed, `${key}:n${k}`) * 4),
    };
  });
  const at = (i: number, j: number): V3 => {
    const jig = (tag: string) => unit(seed, `${key}:${tag}${i}:${j}`) - 0.5;
    const a = ((j + (i % 2) * 0.5 + 0.55 * jig('ja')) / SEGMENTS) * TAU;
    const r = radius + depth * ((i + (i === 0 ? 0 : 0.6 * jig('jr'))) / (ROWS - 1));
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    let y = 0;
    for (const p of list) {
      const dx = x - p.x;
      const dz = z - p.z;
      const d = Math.hypot(dx, dz) / p.width;
      if (d > 1.5) continue;
      const turn = Math.atan2(dz, dx);
      const spur = 1 + 0.24 * Math.sin(turn * p.spurs + p.phase + d * 2.5) + 0.12 * Math.sin(turn * (p.spurs * 2 + 1) + p.phase * 3);
      y = Math.max(y, p.top * Math.max(0, 1 - d * spur) ** 1.2);
    }
    // Край — рівно на підошві: під водою, без щілини.
    const rise = Math.min(1, (i / (ROWS - 1)) * 5);
    return [x, base + rise * (y + jig('jy') * height * 0.06), z];
  };
  const grid = Array.from({ length: ROWS }, (_, i) => Array.from({ length: SEGMENTS }, (_, j) => at(i, j)));
  const positions: number[] = [];
  const snow: number[] = [];
  const tone: number[] = [];
  const face = (a: V3, b: V3, c: V3, tag: string) => {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const ny = u[2] * v[0] - u[0] * v[2];
    const flat = Math.abs(ny) / (Math.hypot(u[1] * v[2] - u[2] * v[1], ny, u[0] * v[1] - u[1] * v[0]) || 1);
    const h = ((a[1] + b[1] + c[1]) / 3 - base) / height;
    const q = unit(seed, `${key}:f${tag}`);
    // Сніг тримається на положистому: стрімка грань лишається каменем.
    const white = h + (flat - 0.62) * 0.4 + (q - 0.5) * 0.12 > snowLine ? 1 : 0;
    positions.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k += 1) { snow.push(white); tone.push(0.9 + 0.2 * q); }
  };
  for (let i = 0; i + 1 < ROWS; i += 1) {
    for (let j = 0; j < SEGMENTS; j += 1) {
      const k = (j + 1) % SEGMENTS;
      const [a, b, c, d] = [grid[i]![j]!, grid[i]![k]!, grid[i + 1]![j]!, grid[i + 1]![k]!];
      if (i % 2 === 0) { face(a, b, c, `${i}:${j}a`); face(b, d, c, `${i}:${j}b`); }
      else { face(a, d, c, `${i}:${j}a`); face(a, b, d, `${i}:${j}b`); }
    }
  }
  return { positions: new Float32Array(positions), snow: new Float32Array(snow), tone: new Float32Array(tone), radius, base, height };
}

/** Два ряди гір: ближчий з лісом біля води й далекий хребет у серпанку. */
export function buildMountains(seed: string, water: number): { near: MountainRange; far: MountainRange } {
  const base = water - 0.5;
  return {
    near: buildRange(seed, 'near', base, { radius: 94, depth: 40, height: 14, peaks: 34, snowLine: 0.54 }),
    far: buildRange(seed, 'far', base, { radius: 150, depth: 60, height: 24, peaks: 30, snowLine: 0.46 }),
  };
}

/** Ялинка: чотири яруси шестигранних спідничок; `snowy` — скільки верхніх у снігу. */
function pine(p: Painter, seed: string, key: string, foot: V3, h: number, snowy = 0) {
  const turn = unit(seed, `${key}:t`) * TAU;
  const lean = (unit(seed, `${key}:l`) - 0.5) * 0.06 * h;
  const w = h * 0.2;
  const trunk = (r: number, y: number) => Array.from({ length: 4 }, (_, i) => {
    const [x, , z] = polar(r, (i / 4) * TAU, 0);
    return [foot[0] + x, y, foot[2] + z] as V3;
  });
  p.band(trunk(w * 0.16, foot[1] - h * 0.08), trunk(w * 0.12, foot[1] + h * 0.25), LAKE_PAINT.trunk, () => 1);
  const TIERS = 4;
  const SIDES = 6;
  for (let k = 0; k < TIERS; k += 1) {
    const y0 = foot[1] + h * (0.14 + 0.2 * k);
    const tip: V3 = [foot[0] + (lean * (k + 1)) / TIERS, foot[1] + h * Math.min(1, 0.46 + 0.19 * k), foot[2]];
    const skirt = (i: number): V3 => {
      const [x, , z] = polar(w * (1 - 0.23 * k) * (0.85 + 0.3 * unit(seed, `${key}:${k}:${i % SIDES}`)), turn + k * 0.5 + (i * TAU) / SIDES, 0);
      return [foot[0] + x, y0, foot[2] + z];
    };
    for (let i = 0; i < SIDES; i += 1) {
      const q = unit(seed, `${key}:f${k}:${i}`);
      const white = k >= TIERS - snowy && q > 0.35;
      p.tri(skirt(i), tip, skirt(i + 1), white ? LAKE_PAINT.snow : LAKE_PAINT.pine, (white ? 0.88 : 0.8 + 0.1 * k) + 0.2 * q);
    }
  }
}

/** Ліс уздовж берега: купками, з прогалинами, а не парканом. */
export function buildLakeShore(seed: string, water: number): IslandMesh {
  const p = new Painter();
  const COUNT = 420;
  for (let k = 0; k < COUNT; k += 1) {
    const grove = unit(seed, `shore:grove${Math.floor(k / 7)}`);
    if (grove < 0.22) continue;
    const key = `shore:${k}`;
    const a = ((k + unit(seed, `${key}:a`)) / COUNT) * TAU;
    pine(p, seed, key, polar(86 + 7 * unit(seed, `${key}:r`), a, water), 1.3 + 2.4 * unit(seed, `${key}:h`) * grove);
  }
  return p.build();
}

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
    pine(p, seed, key, polar(t * R, a, height(t, a, key)), R * (0.14 + 0.24 * unit(seed, `${key}:h`)), winter ? 3 : 0);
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
