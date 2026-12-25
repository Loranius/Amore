// ============================================================
// Кора дерева — гранчасті пластини (ADR-0284).
// ------------------------------------------------------------
// Гладкий стовбур з одним тоном читався пластмасою поруч із листками,
// скелями й горами: у сцені все складене з пласких граней. Кора складена так
// само: пластини лежать уздовж волокна на деревині з моделі, а сама деревина
// темніє між ними борознами. Сітка одна на всіх, малюється екземплярами.
//
// Кора — зображення, а не ріст: двійник і голдени про неї не знають. Модуль
// чистий: лише числа, без three.
// ============================================================
import type { CrystalMaterialQuality } from '@/engine/material/types';
import type { TreeForm, TreeV2Geometry } from '@/engine/species/treeV2/geometry';
import { stream } from './leafCards';

type V3 = [number, number, number];

export const BARK_BUDGET: Record<CrystalMaterialQuality, number> = { high: 2200, balanced: 1500, low: 900, fallback: 500 };

/**
 * Пластина за формою дерева: пів довжини й пів ширини в товщинах стовбура.
 * Усюди це смуги вздовж волокна, щонайменше втричі довші за ширину: коротші
 * читались бруківкою, а не корою. У дуба найдовші, в ялини найдрібніші.
 */
const PLATE: Record<TreeForm, { long: number; wide: number }> = {
  oak: { long: 1.05, wide: 0.19 },
  sakura: { long: 0.8, wide: 0.2 },
  spruce: { long: 0.6, wide: 0.17 },
};
/** Довша за цю частку висоти пластина на товстому стовбурі — уже дошка. */
const LONGEST = 0.052;
/** Ширша за цю частку товщини пластина стирчала б краями над гілкою. */
const WIDEST = 0.42;

/** Тонша за це деревина — гладка: на гілочці пластина більша за саму гілку. */
export const minBarkRadius = (geometry: Pick<TreeV2Geometry, 'height'>): number => geometry.height * 0.012;

export interface BarkPlates {
  count: number;
  centre: Float32Array;
  along: Float32Array;
  outward: Float32Array;
  /** [пів довжини, пів ширини, тон 0…1, мох 0…1]. */
  look: Float32Array;
  /** Товщина деревини під пластиною. */
  radius: Float32Array;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

interface Face { p: Float32Array; n: V3; along: V3; radius: number; area: number; long: number; wide: number }

function barkFaces({ wood, height }: TreeV2Geometry, form: TreeForm): Face[] {
  const faces: Face[] = [];
  const thin = minBarkRadius({ height });
  for (let t = 0; t * 9 < wood.positions.length; t += 1) {
    const radius = wood.grain[t * 4 + 3]!;
    if (radius < thin) continue;
    const p = wood.positions.subarray(t * 9, t * 9 + 9);
    const e: V3 = [p[3]! - p[0]!, p[4]! - p[1]!, p[5]! - p[2]!];
    const f: V3 = [p[6]! - p[0]!, p[7]! - p[1]!, p[8]! - p[2]!];
    const area = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
    const m = wood.normal.subarray(t * 9, t * 9 + 9);
    const n = norm([m[0]! + m[3]! + m[6]!, m[1]! + m[4]! + m[7]!, m[2]! + m[5]! + m[8]!]);
    const grain: V3 = [wood.grain[t * 4]!, wood.grain[t * 4 + 1]!, wood.grain[t * 4 + 2]!];
    const lean = dot(grain, n);
    // Торець гілки: волокно дивиться крізь нього, кори там немає.
    if (area < 1e-10 || Math.abs(lean) > 0.75) continue;
    const long = Math.min(PLATE[form].long * radius, LONGEST * height);
    faces.push({
      p, n, radius, area, long,
      along: norm([grain[0] - n[0] * lean, grain[1] - n[1] * lean, grain[2] - n[2] * lean]),
      wide: Math.min((long * PLATE[form].wide) / PLATE[form].long, WIDEST * radius),
    });
  }
  return faces;
}

/**
 * Чи видно тут кору: не під землею, не в глибині купки листя і не всередині
 * іншої деревини. Останнє — головне: гілка року виростає з осі стовбура й
 * довго йде під самою його поверхнею.
 */
function visibleAt({ height, crown, wood }: TreeV2Geometry): (at: V3) => boolean {
  // Пласка таблиця, а не об'єкти: цей перебір — найгарячіше місце кори.
  const COLS = 13;
  const cores = new Float64Array(wood.cores.length * COLS);
  wood.cores.forEach(({ start: s, end: e, r0, r1 }, i) => {
    const axis: V3 = [e[0] - s[0], e[1] - s[1], e[2] - s[2]];
    const len2 = Math.max(1e-12, dot(axis, axis));
    const reach = Math.sqrt(len2) / 2 + Math.max(r0, r1);
    cores.set([(s[0] + e[0]) / 2, (s[1] + e[1]) / 2, (s[2] + e[2]) / 2, reach * reach, ...s, ...axis, len2, r0, r1], i * COLS);
  });
  const masses = crown.map((m) => ({ m, c: Math.cos(m.turn), s: Math.sin(m.turn) }));
  return (at) => {
    if (at[1] < -0.005 * height) return false;
    for (let i = 0; i < cores.length; i += COLS) {
      const mx = at[0] - cores[i]!;
      const my = at[1] - cores[i + 1]!;
      const mz = at[2] - cores[i + 2]!;
      if (mx * mx + my * my + mz * mz > cores[i + 3]!) continue;
      const x = at[0] - cores[i + 4]!;
      const y = at[1] - cores[i + 5]!;
      const z = at[2] - cores[i + 6]!;
      const len2 = cores[i + 10]!;
      const t = (x * cores[i + 7]! + y * cores[i + 8]! + z * cores[i + 9]!) / len2;
      if (t < 0 || t > 1) continue;
      const r = (cores[i + 11]! + (cores[i + 12]! - cores[i + 11]!) * t) * INSIDE;
      if (x * x + y * y + z * z - t * t * len2 < r * r) return false;
    }
    for (const { m, c, s } of masses) {
      const dx = at[0] - m.centre[0];
      const dz = at[2] - m.centre[2];
      const x = (dx * c + dz * s) / m.scale[0];
      const y = (at[1] - m.centre[1]) / m.scale[1];
      const z = (dz * c - dx * s) / m.scale[2];
      if (x * x + y * y + z * z < 0.49) return false;
    }
    return true;
  };
}

/** Грань восьмикутної труби лежить на 0.92 радіуса; глибше — вже нутро. */
const INSIDE = 0.89;
/** Скільки разів пробуємо покласти пластину на кожне місце. */
const TRIES = 5;
const MOST_TRIES = 9000;
/** Площа шестикутника в добутках пів довжини на пів ширини. */
const HEX = 2.6;

interface Plate { at: V3; f: Face; long: number; wide: number; tone: number; moss: number }

export function buildBarkPlates(seed: string, geometry: TreeV2Geometry, form: TreeForm, quality: CrystalMaterialQuality): BarkPlates {
  const { height } = geometry;
  const budget = BARK_BUDGET[quality];
  const next = stream(`${seed}|bark`);
  const visible = visibleAt(geometry);

  const faces = barkFaces(geometry, form);
  // Стеля проб: у старого дерева сотні гілок, а повзунок хроніки перебудовує
  // його щокроку. Проб менше — пластин стільки ж, лиш трохи вільніше.
  const all = faces.reduce((sum, f) => sum + (TRIES * f.area) / (f.long * f.wide * HEX), 0);
  const tries = TRIES * Math.min(1, MOST_TRIES / Math.max(1, all));
  const spots: { f: Face; at: V3 }[] = [];
  let carry = 0;
  for (const f of faces) {
    carry += (tries * f.area) / (f.long * f.wide * HEX);
    for (; carry >= 1; carry -= 1) {
      let [u, v] = [next(), next()];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const w = 1 - u - v;
      const at: V3 = [f.p[0]! * w + f.p[3]! * u + f.p[6]! * v, f.p[1]! * w + f.p[4]! * u + f.p[7]! * v, f.p[2]! * w + f.p[5]! * u + f.p[8]! * v];
      if (visible(at)) spots.push({ f, at });
    }
  }
  // Перемішати: інакше перші грані дерева забрали б увесь бюджет.
  for (let k = spots.length - 1; k > 0; k -= 1) {
    const j = Math.floor(next() * (k + 1));
    [spots[k], spots[j]] = [spots[j]!, spots[k]!];
  }
  // Понад бюджет — не рідші пластини, а більші.
  const grow = Math.sqrt(Math.max(1, spots.length / tries / budget));

  // Кладемо по одній і відкидаємо ті, що лягають на вже покладену: так вони
  // тісняться рівно, без цегляних рядів і без купок.
  const cell = LONGEST * height * 2.4 * grow;
  const key = (i: number, j: number, k: number) => (i + 512) * 1048576 + (j + 512) * 1024 + k + 512;
  const taken = new Map<number, Plate[]>();
  const kept: Plate[] = [];
  for (const { f, at } of spots) {
    if (kept.length >= budget) break;
    const [size, tone, patch] = [0.8 + 0.4 * next(), next(), next()];
    const long = f.long * grow * size;
    const wide = Math.min(f.wide * grow * size, WIDEST * f.radius);
    const [i, j, k] = [Math.floor(at[0] / cell), Math.floor(at[1] / cell), Math.floor(at[2] / cell)];
    let clash = false;
    for (let c = 0; c < 27 && !clash; c += 1) {
      const near = taken.get(key(i + (c % 3) - 1, j + (Math.floor(c / 3) % 3) - 1, k + Math.floor(c / 9) - 1));
      if (!near) continue;
      for (const o of near) {
        const x = at[0] - o.at[0];
        const y = at[1] - o.at[1];
        const z = at[2] - o.at[2];
        const far2 = x * x + y * y + z * z;
        const reach = long + o.long;
        if (far2 > reach * reach) continue;
        const run = x * f.along[0] + y * f.along[1] + z * f.along[2];
        const side = wide + o.wide;
        if ((run * run) / (reach * reach) + (far2 - run * run) / (side * side) < 0.5 && dot(o.f.n, f.n) > 0.2) { clash = true; break; }
      }
    }
    if (clash) continue;
    // Мох: біля трави, густіше знизу й на гранях, що дивляться вгору.
    const damp = 1 - at[1] / (0.15 * height) + 0.35 * f.n[1];
    const plate: Plate = { at, f, long, wide, tone, moss: at[1] < 0.15 * height && patch < damp * 0.45 ? 0.25 + 0.5 * tone : 0 };
    const home = key(i, j, k);
    const list = taken.get(home);
    if (list) list.push(plate); else taken.set(home, [plate]);
    kept.push(plate);
  }

  const count = kept.length;
  const plates: BarkPlates = {
    count,
    centre: new Float32Array(count * 3),
    along: new Float32Array(count * 3),
    outward: new Float32Array(count * 3),
    look: new Float32Array(count * 4),
    radius: new Float32Array(count),
  };
  kept.forEach(({ at, f, long, wide, tone, moss }, k) => {
    plates.centre.set(at, k * 3);
    plates.along.set(f.along, k * 3);
    plates.outward.set(f.n, k * 3);
    plates.look.set([long, wide, tone, moss], k * 4);
    plates.radius[k] = f.radius;
  });
  return plates;
}
