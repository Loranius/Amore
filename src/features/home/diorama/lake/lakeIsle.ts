// ============================================================
// Острів героя (ADR-0294, ADR-0296): скеля з уступами, дерен, берег.
// ------------------------------------------------------------
// Власник: «острів … виглядає незавершено». Острів був однією сіткою, де
// фарбу мав кожен трикутник: сніг і трава рвались клинами від центру, а
// скеля була одним поясом випадкових граней. Тепер це п'ять речей, кожна
// зі своєю будовою:
//   * земля — межі снігу, трави й каменю йдуть лінією поля, а не ребрами
//     сітки (`cut`), і сніг має товщину;
//   * дерен — звисає над краєм нерівними язиками;
//   * скеля — тріщинуваті стовпи брил, кожен з уступами на своїй висоті;
//   * берег — мокра смуга, каміння, узимку крига;
//   * зарості й камені — купами, біля країв, ніколи перед героєм.
//
// Кристал і дерево стоять на тій самій скелі. Різниться земля: під
// кристалом вона рівна й не вища за нуль, взимку в снігу, а за ним росте
// гайок; під деревом — купол лугу (`treeIslandGround`), на якому стоять
// трава й квіти, без ялинок, зате з очеретом і корчем при березі.
//
// Модуль чистий (лише масиви), одиниці — сцени, усе з хешу дати початку.
// ============================================================
import { unit } from '@/engine/species/crystalV2/hash';
import type { Season } from '@/engine/species/grammar/season';
import { treeIslandGround } from '@/features/home/crystal3d/treeV2/treeIsland';
import { Painter, chunk, flower, polar, type IslandMesh, type V3 } from '@/features/home/crystal3d/v2/sanctuary/brushes';
import { spruce } from './lakeForest';
import { LAKE_DEPTH } from './lakeLevel';
import { LAKE_PAINT } from './lakePalette';

export type LakeSpecies = 'crystal' | 'tree';

const TAU = Math.PI * 2;

/** Кільця землі, частка відстані до краю: густіше там, де лежать латки. */
const GROUND_RINGS = [0, 0.16, 0.3, 0.4, 0.49, 0.57, 0.65, 0.73, 0.81, 0.88, 0.94, 1];
const GROUND_SEGMENTS = 48;
/** Доти земля рівна: тут стоїть колонія й лежать тріщини від неї. */
const LEVEL = 0.62;

/** Скеля: стовпи брил різної ширини, кожен зі своїми уступами. */
const COLUMNS = 34;
/** Підошва скелі — під водою, куди камера не бачить. */
const SEABED = -0.34;
const SNOW_DEPTH = 0.034;
const SNOW_LIP = 0.009;

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Точка землі з полем, за яким її ріжуть. */
interface Spot { at: V3; field: number }

/** Ділить опуклий многокутник лінією `field = 0`: де більше нуля, де менше, і сам розріз. */
export function cut(poly: readonly Spot[]): { over: Spot[]; under: Spot[]; seam: Spot[] } {
  const over: Spot[] = [];
  const under: Spot[] = [];
  const seam: Spot[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    (a.field > 0 ? over : under).push(a);
    if (a.field > 0 === b.field > 0) return;
    const t = a.field / (a.field - b.field);
    const mid: Spot = { at: [a.at[0] + (b.at[0] - a.at[0]) * t, a.at[1] + (b.at[1] - a.at[1]) * t, a.at[2] + (b.at[2] - a.at[2]) * t], field: 0 };
    over.push(mid);
    under.push(mid);
    seam.push(mid);
  });
  return { over, under, seam };
}

/**
 * Острів під героєм. Верх — рівно та земля, на якій герой стоїть: нуль
 * кристала або купол трави дерева. Пору року має лише кристал: крона дерева
 * зелена цілий рік, і сніг під нею був би чужим.
 */
export function buildLakeIsle(species: LakeSpecies, seed: string, R: number, season: Season = 'summer'): IslandMesh {
  const p = new Painter();
  const tree = species === 'tree';
  const winter = !tree && season === 'winter';
  const u = (key: string) => unit(seed, `isle:${key}`);
  const dice = (key: string) => 2 * u(key) - 1;

  /** Плавний шум 0…1 на сітці з хешу; `x`, `z` — у радіусах. */
  const noise = (tag: string, x: number, z: number) => {
    const [ix, iz] = [Math.floor(x), Math.floor(z)];
    const [fx, fz] = [smooth(0, 1, x - ix), smooth(0, 1, z - iz)];
    const at = (i: number, j: number) => u(`${tag}:${ix + i}:${iz + j}`);
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fz) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fz;
  };
  const field = (tag: string, x: number, z: number, scale: number) =>
    0.68 * noise(tag, x * scale, z * scale) + 0.32 * noise(`${tag}+`, x * scale * 2.3, z * scale * 2.3);

  const [p1, p2, p3] = [u('p1') * TAU, u('p2') * TAU, u('p3') * TAU];
  /**
   * Край землі, у радіусах: миси й затоки, та ніколи не ближче рівного кола
   * героя. Луг дерева сягає 0.92 радіуса, тож його берег лежить далі.
   */
  const edge = (a: number) => (tree ? 1.02 : 0.955) + (tree ? 0.7 : 1) * (0.05 * Math.sin(a * 2 + p1) + 0.034 * Math.sin(a * 5 + p2) + 0.022 * Math.sin(a * 9 + p3));
  const height = (r: number, a: number): number => {
    // Луг дерева — гладкий купол: на ньому стоять трава й квіти.
    if (tree) return treeIslandGround(R, r * R) / R - 0.022 * smooth(0.94, 1, r / edge(a));
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const hollow = smooth(LEVEL, 0.8, r) * 0.03 * noise('dip', x * 5, z * 5);
    return -(hollow + 0.022 * smooth(0.86, 1, r / edge(a)));
  };

  // ── Поля латок ──────────────────────────────────────────────
  /** Біля теплого кристала сніг розтанув: там його немає ніколи. */
  const snowAt = (x: number, z: number) =>
    (winter ? field('snow', x + 7, z + 7, 2.7) - 0.45 - 0.42 * Math.exp(-((Math.hypot(x, z) / 0.46) ** 4)) : -1);
  /** Голий камінь: рваний комір довкола кореня й кілька плям ближче до краю. */
  const bareAt = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    // Під деревом — трава до самого кореня; камінь визирає лише ближче до краю.
    if (tree) return 0.5 * (field('slab', x + 11, z + 11, 3.4) - 0.6) - 0.6 * (1 - smooth(0.6, 0.8, r));
    const collar = 0.42 + 0.34 * (field('bare', x + 3, z + 3, 4.6) - 0.5) - r;
    return Math.max(collar, 0.5 * (field('slab', x + 11, z + 11, 3.4) - 0.68));
  };
  const lifted = ({ at, field: f }: Spot): V3 => [at[0], at[1] + R * (SNOW_LIP + (SNOW_DEPTH - SNOW_LIP) * smooth(0, 0.14, f)), at[2]];

  // ── Земля ───────────────────────────────────────────────────
  const rows = GROUND_RINGS.map((s, i) => Array.from({ length: GROUND_SEGMENTS }, (_, j): V3 => {
    const rim = s === 1;
    const a = ((j + (i % 2) * 0.5 + (rim ? 0 : 0.3 * dice(`g${i}:${j}:a`))) / GROUND_SEGMENTS) * TAU;
    const r = s * edge(a) * (rim || s === 0 ? 1 : 1 + 0.03 * dice(`g${i}:${j}:r`));
    return polar(r * R, a, R * height(r, a));
  }));
  const ground = (a: V3, b: V3, c: V3, tag: string) => {
    const spots = [a, b, c].map((at): Spot => ({ at, field: snowAt(at[0] / R, at[2] / R) }));
    const [x, z] = [(a[0] + b[0] + c[0]) / 3 / R, (a[2] + b[2] + c[2]) / 3 / R];
    const { over: snow, under: rest, seam } = cut(spots);
    const own = 0.05 * dice(`g${tag}:tone`);
    if (snow.length > 2) p.poly(snow.map(lifted), LAKE_PAINT.snow, 0.88 + 0.16 * noise('drift', x * 6, z * 6) + own * 0.4);
    if (seam.length === 2) {
      const [m, n] = seam as [Spot, Spot];
      p.poly([m.at, n.at, lifted(n), lifted(m)], LAKE_PAINT.snow, 0.84);
    }
    if (rest.length < 3) return;
    const { over: bare, under: grass } = cut(rest.map(({ at }) => ({ at, field: bareAt(at[0] / R, at[2] / R) })));
    if (bare.length > 2) p.poly(bare.map((s) => s.at), LAKE_PAINT.scree, 0.7 + 0.34 * noise('dust', x * 7, z * 7) + own);
    if (grass.length > 2) p.poly(grass.map((s) => s.at), LAKE_PAINT.grass, 0.8 + 0.36 * field('lawn', x + 5, z + 5, 3.2) + own);
  };
  for (let i = 0; i + 1 < rows.length; i += 1) {
    for (let j = 0; j < GROUND_SEGMENTS; j += 1) {
      const k = (j + 1) % GROUND_SEGMENTS;
      const [a, b, c, d] = [rows[i]![j]!, rows[i]![k]!, rows[i + 1]![j]!, rows[i + 1]![k]!];
      if (i % 2 === 0) {
        if (i > 0) ground(a, b, c, `${i}:${j}a`);
        ground(b, d, c, `${i}:${j}b`);
      } else {
        ground(a, d, c, `${i}:${j}a`);
        ground(a, b, d, `${i}:${j}b`);
      }
    }
  }

  // ── Дерен над краєм: земля має товщину й звисає язиками ─────
  const rim = rows[rows.length - 1]!;
  const LIP = GROUND_SEGMENTS * 2;
  const crest = Array.from({ length: LIP }, (_, j): V3 => {
    const a = rim[Math.floor(j / 2)]!;
    const b = rim[(Math.floor(j / 2) + 1) % GROUND_SEGMENTS]!;
    return j % 2 === 0 ? a : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  });
  const snowy = crest.map(([x, , z]) => snowAt(x / R, z / R) > 0);
  const hem = crest.map(([x, y, z], j): V3 => {
    const out = 1 + 0.012 + 0.014 * u(`lip${j}:o`);
    const drop = 0.014 + 0.05 * u(`lip${j}:d`) ** 2 + (j % 2) * 0.012;
    return [x * out, y - drop * R, z * out];
  });
  for (let j = 0; j < LIP; j += 1) {
    const k = (j + 1) % LIP;
    const white = snowy[j]! && snowy[k]!;
    const top = (q: number): V3 => [crest[q]![0], crest[q]![1] + (white ? SNOW_DEPTH * R : 0), crest[q]![2]];
    p.poly([top(j), top(k), hem[k]!, hem[j]!], white ? LAKE_PAINT.snow : LAKE_PAINT.grass, (white ? 0.86 : 0.72) + 0.14 * u(`lip${j}:t`));
    // Бурульки під сніговим карнизом.
    if (white && u(`ice${j}`) > 0.45) {
      const [x, y, z] = hem[j]!;
      const w = R * 0.007;
      const tip: V3 = [x, y - R * (0.02 + 0.045 * u(`ice${j}:l`)), z];
      const foot = [0, 1, 2].map((i): V3 => { const [dx, , dz] = polar(w, (i / 3) * TAU, 0); return [x + dx, y + w, z + dz]; });
      for (let i = 0; i < 3; i += 1) p.tri(foot[i]!, foot[(i + 1) % 3]!, tip, LAKE_PAINT.snow, 0.9 + 0.12 * i);
    }
  }

  // ── Скеля: стовпи тріщинуватих брил ─────────────────────────
  // Рівні яруси по колу читались кладкою, тож уступи кожного стовпа — на своїй
  // висоті, а ширина й виступ різні: одні стовпи стоять стіною, інші осіли.
  const water = -LAKE_DEPTH * R;
  const widths = Array.from({ length: COLUMNS }, (_, i) => 0.45 + 1.25 * u(`col${i}:w`) ** 1.4);
  const around = widths.reduce((sum, w) => sum + w, 0);
  let from = u('col:turn') * TAU;
  widths.forEach((w, i) => {
    const key = `col${i}`;
    const span = (w / around) * TAU;
    const [a0, a1] = [from + 0.005, from + span - 0.005];
    from += span;
    const am = a0 + (a1 - a0) * (0.3 + 0.4 * u(`${key}:m`));
    const angles = [a0, am, a1];
    const steps = 1 + Math.floor(2.6 * u(`${key}:n`));
    const stone = u(`${key}:c`) < 0.62 ? LAKE_PAINT.stone : LAKE_PAINT.cliff;
    const tone = 0.84 + 0.26 * u(`${key}:t`);
    /** Нахил верхньої площини вбік і назовні. */
    const tilt = 0.03 * dice(`${key}:tilt`);
    let out = -0.018 + 0.045 * u(`${key}:o`);
    let top = -0.024 - 0.022 * u(`${key}:h`);
    for (let k = 0; k <= steps; k += 1) {
      const own = `${key}:${k}`;
      const last = k === steps;
      const foot = last ? SEABED : top - (0.035 + 0.085 * u(`${own}:d`));
      const lean = 0.008 + 0.03 * u(`${own}:l`);
      const bevel = 0.008 + 0.01 * u(`${own}:b`);
      const face = angles.map((a, q) => edge(a) + out + 0.018 * dice(`${own}:f${q}`) + (q === 1 ? 0.018 : 0));
      const roof = angles.map((_, q) => top + tilt * (q - 1) - 0.008 * u(`${own}:y${q}`));
      const at = (q: number, r: number, y: number) => polar(r * R, angles[q]!, y * R);
      const ends = [0, 1, 2] as const;
      const back = ends.map((q) => at(q, 0.74, roof[q]! + 0.006));
      const shelf = ends.map((q) => at(q, face[q]! - bevel, roof[q]!));
      const brow = ends.map((q) => at(q, face[q]!, roof[q]! - bevel));
      const line = Math.max(foot, -LAKE_DEPTH + 0.02 + 0.008 * u(`${own}:wet`));
      const wet = ends.map((q) => at(q, face[q]! + lean * Math.min(1, (top - line) / 0.12), Math.min(line, roof[q]! - bevel)));
      const base = ends.map((q) => at(q, face[q]! + lean * 1.3, foot));
      const [mx, mz] = [Math.cos(am) * edge(am), Math.sin(am) * edge(am)];
      // Сніг і мох тримаються лише на справжній полиці, не на кожному уступі.
      const wide = k > 0 && u(`${own}:cover`) < 0.62;
      const cover = !wide ? stone : winter ? (snowAt(mx, mz) > -0.1 ? LAKE_PAINT.snow : LAKE_PAINT.scree) : u(`${own}:moss`) < 0.7 ? LAKE_PAINT.grass : LAKE_PAINT.scree;
      p.poly([back[0]!, back[1]!, back[2]!, shelf[2]!, shelf[1]!, shelf[0]!], cover, (wide ? 0.9 : 1.02) + 0.1 * u(`${own}:v`));
      for (const q of [0, 1] as const) {
        const side = tone * (1 - 0.05 * k) * (q === 0 ? 1 : 0.88);
        p.poly([shelf[q]!, shelf[q + 1]!, brow[q + 1]!, brow[q]!], stone, side * 1.2);
        p.poly([brow[q]!, brow[q + 1]!, wet[q + 1]!, wet[q]!], stone, side);
        if (last) p.poly([wet[q]!, wet[q + 1]!, base[q + 1]!, base[q]!], LAKE_PAINT.wet, side);
      }
      // Боки брили — темні стінки тріщин.
      for (const q of [0, 2] as const) p.poly([back[q]!, shelf[q]!, brow[q]!, wet[q]!, base[q]!, at(q, 0.74, foot)], LAKE_PAINT.cliff, 0.66);
      top = foot + 0.012;
      out += 0.012 + 0.055 * u(`${own}:step`);
    }
  });
  // Осердя за стовпами: крізь тріщину видно темний камінь, а не воду.
  const core = (y: number) => Array.from({ length: 24 }, (_, i) => polar(0.8 * R, (i / 24) * TAU, y * R));
  p.band(core(SEABED), core(-0.06), LAKE_PAINT.cliff, () => 0.4);

  // ── Скельні брили обабіч за кристалом: край має силует ──────
  for (let k = 0; k < (tree ? 6 : 9); k += 1) {
    const key = `isle:crag${k}`;
    const a = Math.PI * (k % 2 === 0 ? 1.02 : 1.9) + (0.11 * Math.floor(k / 2) + 0.05 * dice(`${key}:a`)) * (k % 2 === 0 ? 1 : -1);
    const size = R * (0.045 + 0.05 * u(`crag${k}:s`));
    const r = edge(a) - 0.05 - 0.03 * u(`crag${k}:r`);
    const c = polar(r * R, a, R * height(r, a) + size * 0.35);
    chunk(p, seed, key, c, size, k % 3 === 0 ? LAKE_PAINT.cliff : LAKE_PAINT.stone, 0, 1.25);
    if (winter) chunk(p, seed, `${key}:cap`, [c[0], c[1] + size * 0.85, c[2]], size * 0.66, LAKE_PAINT.snow, 0, 0.4);
  }

  // ── Каміння: на березі у воді й купами на землі ─────────────
  for (let k = 0; k < 20; k += 1) {
    const key = `rock${k}`;
    const a = (Math.floor(k / 2) / 10) * TAU + 0.5 * u(`${key}:a`);
    const size = R * (0.024 + 0.05 * u(`${key}:s`) ** 2);
    const c = polar(R * (edge(a) + 0.13 + 0.1 * u(`${key}:r`)), a, water + size * 0.15);
    chunk(p, seed, `isle:${key}`, c, size, k % 3 === 0 ? LAKE_PAINT.cliff : LAKE_PAINT.stone, 0, 0.7);
    if (winter && size > R * 0.034) chunk(p, seed, `isle:${key}:cap`, [c[0], c[1] + size * 0.46, c[2]], size * 0.68, LAKE_PAINT.snow, 0, 0.36);
  }
  for (let k = 0; k < 24; k += 1) {
    const key = `scatter${k}`;
    const heap = `heap${Math.floor(k / 4)}`;
    const a = u(`${heap}:a`) * TAU + 0.13 * dice(`${key}:a`);
    const r = Math.max(0.69, edge(a) - 0.09 - 0.14 * u(`${heap}:r`) + 0.05 * dice(`${key}:r`));
    const size = R * (k % 4 === 0 ? 0.042 + 0.03 * u(`${key}:s`) : 0.013 + 0.016 * u(`${key}:s`));
    const c = polar(r * R, a, R * height(r, a) + size * 0.2);
    chunk(p, seed, `isle:${key}`, c, size, k % 5 === 0 ? LAKE_PAINT.cliff : LAKE_PAINT.stone, 0, 0.75);
    if (winter && k % 4 === 0) chunk(p, seed, `isle:${key}:cap`, [c[0], c[1] + size * 0.46, c[2]], size * 0.7, LAKE_PAINT.snow, 0, 0.36);
  }

  // ── Крига при березі: зимова вода не впирається в скелю різко ──
  if (winter) {
    const ICE = 72;
    const level = water + 0.004 * R;
    const shelf = Array.from({ length: ICE }, (_, j) => {
      const a = (j / ICE) * TAU;
      return { a, wide: 0.2 * (field('frost', Math.cos(a) * 1.5 + 9, Math.sin(a) * 1.5 + 9, 2.4) - 0.36) + 0.014 * dice(`ice:${j}`) };
    });
    shelf.forEach(({ a, wide }, j) => {
      const next = shelf[(j + 1) % ICE]!;
      if (wide <= 0 || next.wide <= 0) return;
      const outer = (s: { a: number; wide: number }) => (edge(s.a) + 0.16 + s.wide) * R;
      const [i0, i1] = [polar(edge(a) * R, a, level), polar(edge(next.a) * R, next.a, level)];
      const [o0, o1] = [polar(outer(shelf[j]!), a, level), polar(outer(next), next.a, level)];
      p.poly([i0, i1, o1, o0], LAKE_PAINT.snow, 0.7 + 0.1 * u(`ice:${j}:t`));
      p.poly([o0, o1, [o1[0], level - 0.012 * R, o1[2]], [o0[0], level - 0.012 * R, o0[2]]], LAKE_PAINT.snow, 0.6);
    });
    for (let k = 0; k < 9; k += 1) {
      const a = u(`floe${k}:a`) * TAU;
      const c = polar(R * (edge(a) + 0.3 + 0.12 * u(`floe${k}:r`)), a, level);
      const size = R * (0.02 + 0.03 * u(`floe${k}:s`));
      p.poly(Array.from({ length: 6 }, (_, i): V3 => {
        const [dx, , dz] = polar(size * (0.7 + 0.5 * u(`floe${k}:${i}`)), (i / 6) * TAU, 0);
        return [c[0] + dx, level, c[2] + dz];
      }), LAKE_PAINT.snow, 0.84);
    }
  }

  // ── Трави купинами ──────────────────────────────────────────
  // Дерево має свій луг (`meadow.ts`): тут лише висока трава при краї.
  for (let k = 0; k < (tree ? 110 : 84); k += 1) {
    const key = `tuft${k}`;
    const a = tree ? ((k + u(`${key}:a`)) / 110) * TAU : u(`sedge${Math.floor(k / 6)}`) * TAU + 0.24 * dice(`${key}:a`);
    const inner = tree ? 0.86 : 0.69;
    const r = inner + (edge(a) - 0.03 - inner) * Math.sqrt(u(`${key}:r`));
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (bareAt(x, z) > 0) continue;
    const [rx, ry, rz] = polar(r * R, a, R * (height(r, a) - 0.006));
    const h = R * (0.04 + 0.045 * u(`${key}:h`));
    // Узимку торішня трава суха, влітку зелена.
    const dry = winter ? u(`${key}:c`) < 0.55 : u(`${key}:c`) < 0.15;
    for (let i = 0; i < 6; i += 1) {
      const turn = (i / 6) * TAU + u(`${key}:t`) * TAU;
      const [dx, dz] = [-Math.sin(turn) * h * 0.13, Math.cos(turn) * h * 0.13];
      const bend = h * (0.25 + 0.5 * u(`${key}:b${i}`));
      p.tri([rx - dx, ry, rz - dz], [rx + dx, ry, rz + dz], [rx + Math.cos(turn) * bend, ry + h * (0.7 + 0.4 * u(`${key}:u${i}`)), rz + Math.sin(turn) * bend],
        dry ? LAKE_PAINT.scree : LAKE_PAINT.grass, 1.05 + 0.3 * u(`${key}:q${i}`));
    }
  }

  if (tree) {
    // ── Очерет при березі: стоїть у воді купами, спереду нижчий ──
    for (let k = 0; k < 14; k += 1) {
      const a = u(`reed${k}:a`) * TAU;
      const front = Math.sin(a) > 0.3;
      const h = R * (front ? 0.08 : 0.15) * (0.8 + 0.5 * u(`reed${k}:h`));
      for (let i = 0; i < 9; i += 1) {
        const key = `reed${k}:${i}`;
        const [x, , z] = polar(R * (edge(a) + 0.1 + 0.09 * u(`${key}:r`)), a + 0.055 * dice(`${key}:a`), 0);
        const turn = u(`${key}:t`) * TAU;
        const w = R * 0.0085;
        const [dx, dz] = [Math.cos(turn) * w, Math.sin(turn) * w];
        const tall = h * (0.6 + 0.5 * u(`${key}:u`));
        const bend = tall * 0.22 * dice(`${key}:b`);
        const mid: V3 = [x + bend * 0.3, water + tall * 0.6, z + bend * 0.2];
        const tip: V3 = [x + bend, water + tall, z + bend * 0.7];
        const tone = 0.85 + 0.4 * u(`${key}:c`);
        p.poly([[x - dx, water - 0.01 * R, z - dz], [x + dx, water - 0.01 * R, z + dz], [mid[0] + dx, mid[1], mid[2] + dz], [mid[0] - dx, mid[1], mid[2] - dz]], LAKE_PAINT.grass, tone * 0.85);
        p.tri([mid[0] - dx, mid[1], mid[2] - dz], [mid[0] + dx, mid[1], mid[2] + dz], tip, LAKE_PAINT.grass, tone);
      }
    }
    return p.build();
  }

  // ── Гайок за кристалом: дрібний, тож кристал поруч велетенський ──
  for (let k = 0; k < 32; k += 1) {
    const key = `isle:pine${k}`;
    const a = Math.PI * (1.02 + 0.96 * unit(seed, `isle:grove${Math.floor(k / 5)}`)) + 0.5 * (unit(seed, `${key}:a`) - 0.5);
    // Не ближче 0.88: до 0.82 стоять друзи спільних вихідних.
    const r = Math.min(edge(a) - 0.02, Math.max(0.88, edge(a) - 0.035 - 0.12 * unit(seed, `${key}:r`)));
    spruce(p, (n) => unit(seed, `${key}:d${n}`), polar(r * R, a, R * height(r, a)), R * (0.14 + 0.24 * unit(seed, `${key}:h`)), 6, 5, winter ? 4 : 0);
  }
  if (season === 'spring') {
    for (let k = 0; k < 24; k += 1) {
      const key = `isle:bloom${k}`;
      const a = unit(seed, `${key}:a`) * TAU;
      const r = 0.6 + 0.24 * unit(seed, `${key}:r`);
      flower(p, seed, key, polar(R * r, a, R * (height(r, a) + 0.012)), R * (0.018 + 0.01 * unit(seed, `${key}:s`)));
    }
  }
  return p.build();
}
