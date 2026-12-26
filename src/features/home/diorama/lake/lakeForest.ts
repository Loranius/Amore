// ============================================================
// Ліс на березі озера (ADR-0292).
// ------------------------------------------------------------
// Три відстані: дерева біля води, між валунами, — з гілками; за ними гай; а
// вгору схилом, до межі лісу, — прості силуети. Кожне стоїть на землі гір
// (`lakeShoreLand`), тож ліс піднімається разом зі схилом, а не висить рядком
// над водою. Породи різні, бо однакові ялинки читаються візерунком.
//
// Це оздоблення з дати початку: воно нічого не каже про пару й не росте.
// ============================================================
import { Painter, polar, type IslandMesh, type V3 } from '@/features/home/crystal3d/v2/sanctuary/brushes';
import { grainOf } from './lakeGrain';
import { LAKE_PAINT } from './lakePalette';
import { LAKE_WEDGES, lakeShoreLand, wedgeOf } from './lakeRange';

const TAU = Math.PI * 2;
type Dice = (k: number) => number;

/**
 * Ялина: яруси гілок, а не конуси. Кінець гілки звисає, між гілками виїмка,
 * тож силует зубчастий; `snowy` — скільки верхніх ярусів у снігу.
 */
export function spruce(p: Painter, dice: Dice, foot: V3, h: number, tiers: number, boughs: number, snowy = 0) {
  const w = h * (0.17 + 0.07 * dice(0));
  const turn = dice(1) * TAU;
  const lean = (dice(2) - 0.5) * 0.06 * h;
  const stem = (r: number, y: number) => Array.from({ length: 3 }, (_, i): V3 => {
    const [x, , z] = polar(r, (i / 3) * TAU, 0);
    return [foot[0] + x, y, foot[2] + z];
  });
  p.band(stem(w * 0.17, foot[1] - h * 0.08), stem(w * 0.12, foot[1] + h * 0.22), LAKE_PAINT.trunk, () => 1);
  for (let k = 0; k < tiers; k += 1) {
    const t = k / tiers;
    const y = foot[1] + h * (0.1 + 0.84 * t);
    const reach = w * (1 - t) ** 0.8 * (0.82 + 0.36 * dice(10 + k));
    const tip: V3 = [foot[0] + lean * (t + 1 / tiers), Math.min(foot[1] + h, y + (h * 1.75) / tiers), foot[2]];
    const at = (i: number): V3 => {
      const out = i % 2 === 0;
      const own = 0.85 + 0.3 * dice(40 + k * 16 + (i % (boughs * 2)));
      const [x, , z] = polar(reach * own * (out ? 1 : 0.56), turn + k * 0.9 + (i / (boughs * 2)) * TAU, 0);
      return [foot[0] + lean * t + x, y + (out ? -0.028 : 0.03) * h, foot[2] + z];
    };
    for (let i = 0; i < boughs * 2; i += 1) {
      const q = dice(200 + k * 16 + i);
      const white = k >= tiers - snowy && q > 0.35;
      p.tri(at(i), tip, at(i + 1), white ? LAKE_PAINT.snow : LAKE_PAINT.pine, (white ? 0.88 : 0.68 + 0.34 * t) + 0.24 * q);
    }
  }
}

/** Подушка листя чи хвої: дві піраміди навколо неправильного кільця. */
function tuft(p: Painter, dice: Dice, id: number, at: V3, wide: number, tall: number, paint: number, tone: number) {
  const SIDES = 6;
  const ring = (i: number): V3 => {
    const k = i % SIDES;
    const [x, , z] = polar(wide * (0.78 + 0.4 * dice(id + k)), ((k + 0.5 * dice(id + 8 + k)) / SIDES) * TAU, 0);
    return [at[0] + x, at[1] + tall * 0.3 * (dice(id + 16 + k) - 0.5), at[2] + z];
  };
  const up: V3 = [at[0], at[1] + tall * 0.62, at[2]];
  const down: V3 = [at[0], at[1] - tall * 0.38, at[2]];
  for (let i = 0; i < SIDES; i += 1) {
    const q = 0.16 * dice(id + 24 + i);
    p.tri(ring(i), up, ring(i + 1), paint, tone + q);
    p.tri(ring(i + 1), down, ring(i), paint, tone * 0.72 + q);
  }
}

function trunk(p: Painter, foot: V3, top: V3, r: number, paint: number, tone: number) {
  const ring = (at: V3, w: number) => Array.from({ length: 3 }, (_, i): V3 => {
    const [x, , z] = polar(w, (i / 3) * TAU, 0);
    return [at[0] + x, at[1], at[2] + z];
  });
  p.band(ring([foot[0], foot[1] - r * 2, foot[2]], r), ring(top, r * 0.55), paint, () => tone);
}

/** Сосна: високий голий стовбур, крона подушками лише вгорі. */
function scotsPine(p: Painter, dice: Dice, foot: V3, h: number) {
  const top: V3 = [foot[0] + (dice(0) - 0.5) * 0.14 * h, foot[1] + h * 0.86, foot[2]];
  trunk(p, foot, top, h * 0.022, LAKE_PAINT.trunk, 1.25);
  for (let k = 0; k < 4; k += 1) {
    const a = dice(1 + k) * TAU;
    const [x, , z] = polar(h * (k === 0 ? 0 : 0.1), a, 0);
    tuft(p, dice, 20 + k * 40, [top[0] + x, foot[1] + h * (0.92 - 0.11 * k), top[2] + z], h * (0.11 + 0.035 * k), h * 0.13, LAKE_PAINT.pine, 0.96 - 0.07 * k);
  }
}

/** Береза чи вільха при воді: світліша кругла крона. */
function broadleaf(p: Painter, dice: Dice, foot: V3, h: number) {
  const top: V3 = [foot[0] + (dice(0) - 0.5) * 0.12 * h, foot[1] + h * 0.7, foot[2]];
  trunk(p, foot, top, h * 0.024, LAKE_PAINT.stone, 1.1);
  for (let k = 0; k < 4; k += 1) {
    const [x, , z] = polar(h * (k === 0 ? 0 : 0.13), (k / 3 + dice(1 + k) * 0.2) * TAU, 0);
    tuft(p, dice, 20 + k * 40, [foot[0] + x, foot[1] + h * (k === 0 ? 0.8 : 0.5 + 0.12 * dice(6 + k)), foot[2] + z], h * 0.19, h * 0.34, LAKE_PAINT.grass, k === 0 ? 0.92 : 0.72);
  }
}

/** Сухостій: стовбур і кілька сучків. */
function snag(p: Painter, dice: Dice, foot: V3, h: number) {
  const top: V3 = [foot[0] + (dice(0) - 0.5) * 0.1 * h, foot[1] + h, foot[2]];
  trunk(p, foot, top, h * 0.024, LAKE_PAINT.stone, 0.8);
  for (let k = 0; k < 4; k += 1) {
    const y = foot[1] + h * (0.4 + 0.14 * k);
    const [x, , z] = polar(h * (0.17 - 0.03 * k), dice(3 + k) * TAU, 0);
    p.tri([foot[0], y, foot[2]], [foot[0] + x, y + h * 0.05, foot[2] + z], [foot[0], y + h * 0.035, foot[2]], LAKE_PAINT.stone, 0.75);
  }
}

/** Скільки дерев шукають місце: частина потрапляє у воду чи на прогалину. */
const BANK_TREES = 900;
const SLOPE_TREES = 3600;
const BOULDERS = 420;
/** Вище за цю частку висоти гір дерева не ростуть. */
export const TREE_LINE = 0.42;

/** Ліс на всі 360°, клинами (`LAKE_WEDGES`). */
export function buildLakeShore(seed: string, water: number): IslandMesh[] {
  const land = lakeShoreLand(seed, water);
  const wedges = Array.from({ length: LAKE_WEDGES }, () => new Painter());
  const where = grainOf(seed, 'shore:where');
  const own = grainOf(seed, 'shore:own');
  const diceOf = (id: number): Dice => (k) => own.at(id, k);

  for (let k = 0; k < BANK_TREES; k += 1) {
    const turn = (k + where.at(k, 0)) / BANK_TREES;
    // Гаї й прогалини: широкий ритм, а в ньому дрібніші купки.
    const grove = 0.62 * where.ring(turn, 38, 500) + 0.38 * where.ring(turn, 120, 501);
    if (grove < 0.36) continue;
    const [x, , z] = polar(land.radius + 4 + 11 * where.at(k, 1), turn * TAU, 0);
    const { y } = land.at(x, z);
    if (y < water + 0.12) continue;
    const p = wedges[wedgeOf(x, z)]!;
    const dice = diceOf(k);
    const h = 1.2 + 3.1 * where.at(k, 2) ** 1.4 * (0.45 + 0.75 * grove);
    const kind = where.at(k, 3);
    const foot: V3 = [x, y, z];
    if (kind < 0.72) spruce(p, dice, foot, h, 5 + Math.floor(h * 0.6), 5);
    else if (kind < 0.86) scotsPine(p, dice, foot, h * 1.12);
    else if (kind < 0.97) broadleaf(p, dice, foot, h * 0.62);
    else snag(p, dice, foot, h * 0.7);
  }

  for (let k = 0; k < SLOPE_TREES; k += 1) {
    const turn = (k + where.at(k, 10)) / SLOPE_TREES;
    const up = where.at(k, 11);
    const [x, , z] = polar(land.radius + 13 + 24 * up, turn * TAU, 0);
    const { y, hollow } = land.at(x, z);
    const h = (y - water) / land.height;
    // Угору схилом ліс рідшає й закінчується не лінійкою, а язиками.
    const edge = TREE_LINE * (0.45 + 0.55 * where.ring(turn, 150, 502)) + 0.1 * (hollow - 0.5);
    if (h > Math.min(TREE_LINE, edge) || where.ring(turn, 90, 503 + up * 3) < 0.3) continue;
    spruce(wedges[wedgeOf(x, z)]!, diceOf(20_000 + k), [x, y, z], (0.85 + 1.05 * where.at(k, 12)) * (1 - 0.7 * h), 3, 2);
  }

  for (let k = 0; k < BOULDERS; k += 1) {
    const turn = (k + where.at(k, 20)) / BOULDERS;
    if (where.ring(turn, 64, 504) < 0.42) continue;
    const [x, , z] = polar(land.radius + 2.5 + 5 * where.at(k, 21), turn * TAU, 0);
    const { y } = land.at(x, z);
    if (y < water - 0.35 || y > water + 0.7) continue;
    const size = 0.2 + 0.55 * where.at(k, 22) ** 2;
    tuft(wedges[wedgeOf(x, z)]!, diceOf(40_000 + k), 0, [x, Math.max(y, water - 0.05), z], size, size * 1.15, LAKE_PAINT.stone, 0.85);
  }
  return wedges.map((p) => p.build());
}
