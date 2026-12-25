// ============================================================
// Листя дерева — окремі листки (ADR-0283).
// ------------------------------------------------------------
// Модель росту дає крону масами (`geometry.crown`), ялині — «спідничками»
// хвої. Тут на них сідають листки: місце, напрям, розмір і тон кожного. Сітка
// одна на всіх (`TreeV2World` малює екземплярами), тож листок коштує 16
// чисел, а не чотири трикутники в пам'яті.
//
// Листя — зображення, а не ріст: Python-двійник і голдени про нього не
// знають. Модуль чистий: лише числа, без three.
// ============================================================
import type { CrystalMaterialQuality } from '@/engine/material/types';
import { hash32 } from '@/engine/species/crystalV2/hash';
import type { TreeForm, TreeV2Geometry } from '@/engine/species/treeV2/geometry';

type V3 = [number, number, number];

/** Стеля листків на дерево — від пристрою: озеро малює їх двічі. */
export const LEAF_BUDGET: Record<CrystalMaterialQuality, number> = { high: 11000, balanced: 7500, low: 4500, fallback: 3000 };

/** Довжина листка на повному бюджеті — частка висоти дерева. */
const LEAF_LENGTH: Record<TreeForm, number> = { oak: 0.0165, sakura: 0.0165, spruce: 0.02 };
/** Ширина листка відносно довжини: дубовий, пелюстка сакури, голка. */
export const LEAF_WIDTH: Record<TreeForm, number> = { oak: 0.56, sakura: 0.8, spruce: 0.2 };
/** Скільки площі крони припадає на листок (у квадратах його довжини). */
const LEAF_SPREAD: Record<TreeForm, number> = { oak: 1.05, sakura: 1.05, spruce: 0.62 };

/** Глибше за цю частку сусідньої купки листка не видно — його й не саджаємо. */
const BURIED = 0.72;

export interface LeafCards {
  count: number;
  centre: Float32Array;
  /** Нормаль самого листка. */
  facing: Float32Array;
  /** Уздовж жилки, від черешка до вістря. */
  along: Float32Array;
  /** Назовні від своєї купки: світло лягає на крону цілком. */
  outward: Float32Array;
  /** [довжина, тон 0…1, осінь 0…1, фаза тремтіння 0…1]. */
  look: Float32Array;
}

const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** Потік чисел 0…1 із зерна (mulberry32): хешувати рядок на кожен листок задорого. */
export function stream(seed: string): () => number {
  let s = hash32(seed);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface OrnamentSphere { centre: V3; radius: number }

/**
 * Де висить зароблене: плоди й квітки бажань, вогники віх. Листя розступається
 * навколо них — інакше пишна крона ховала б саме те, заради чого росте.
 */
export function ornamentSpheres(geometry: Pick<TreeV2Geometry, 'wishes' | 'fruits' | 'height'>): OrnamentSphere[] {
  const out: OrnamentSphere[] = [];
  const { positions: p, anchor: a } = geometry.wishes;
  for (let i = 0; i < p.length;) {
    let end = i;
    const sum: V3 = [0, 0, 0];
    while (end < p.length && a[end] === a[i] && a[end + 1] === a[i + 1] && a[end + 2] === a[i + 2]) {
      for (let c = 0; c < 3; c += 1) sum[c]! += p[end + c]!;
      end += 3;
    }
    const n = (end - i) / 3;
    const centre: V3 = [sum[0] / n, sum[1] / n, sum[2] / n];
    let radius = 0;
    for (let v = i; v < end; v += 3) radius = Math.max(radius, Math.hypot(p[v]! - centre[0], p[v + 1]! - centre[1], p[v + 2]! - centre[2]));
    out.push({ centre, radius });
    i = end;
  }
  const f = geometry.fruits;
  for (let i = 0; i < f.length; i += 3) out.push({ centre: [f[i]!, f[i + 1]!, f[i + 2]!], radius: geometry.height * 0.022 });
  return out;
}

interface Leaf { centre: V3; facing: V3; along: V3; outward: V3; tone: number; autumn: number; phase: number }

/** Листя купок (дуб, сакура): по еліпсоїду кожної маси, з хвилями й глибиною. */
function* crownLeaves(seed: string, geometry: TreeV2Geometry, total: number): Generator<Leaf> {
  const masses = geometry.crown;
  const area = ({ scale: [x, y, z] }: (typeof masses)[number]) => x * y + y * z + z * x;
  const all = masses.reduce((sum, m) => sum + area(m), 0);
  const low = Math.min(...masses.map((m) => m.centre[1] - m.scale[1]));
  const high = Math.max(...masses.map((m) => m.centre[1] + m.scale[1]));
  for (const m of masses) {
    const next = stream(`${seed}|leaf:${m.key}`);
    const [turn, wave, swell] = [next() * 6.28, next() * 6.28, next() * 6.28];
    const c = Math.cos(m.turn);
    const s = Math.sin(m.turn);
    // Лише купки, до яких листок цієї дістає: перевірка — найгарячіше місце.
    const span = Math.max(...m.scale) * 1.17;
    const others = masses
      .filter((o) => o !== m && Math.hypot(o.centre[0] - m.centre[0], o.centre[1] - m.centre[1], o.centre[2] - m.centre[2]) < span + Math.max(...o.scale) * BURIED)
      .map((o) => ({ at: o.centre, scale: o.scale, c: Math.cos(o.turn), s: Math.sin(o.turn) }));
    const count = Math.round((total * area(m)) / all);
    for (let k = 0; k < count; k += 1) {
      const y = 1 - (1.86 * (k + 0.5)) / count;
      const a = k * 2.39996 + turn;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const jitter = [next(), next(), next(), next(), next(), next(), next()] as const;
      const depth = (0.8 + 0.28 * jitter[0]) * (1 + 0.08 * Math.sin(a * 3 + wave) * Math.cos(y * 5 + swell));
      const [lx, ly, lz] = [Math.cos(a) * r * m.scale[0], y * m.scale[1] * (y < 0 ? 0.8 : 1), Math.sin(a) * r * m.scale[2]];
      const reach: V3 = [lx * c - lz * s, ly, lx * s + lz * c];
      const centre = add(m.centre, reach, depth);
      // Листок у глибині сусідньої купки ніхто не побачить.
      if (others.some((o) => {
        const dx = centre[0] - o.at[0];
        const dz = centre[2] - o.at[2];
        const x = (dx * o.c + dz * o.s) / o.scale[0];
        const up = (centre[1] - o.at[1]) / o.scale[1];
        const z = (dz * o.c - dx * o.s) / o.scale[2];
        return x * x + up * up + z * z < BURIED * BURIED;
      })) continue;
      const outward = norm(reach);
      const facing = norm([outward[0] * 0.8 + jitter[1] - 0.5, outward[1] * 0.8 + jitter[2] - 0.2, outward[2] * 0.8 + jitter[3] - 0.5]);
      const fall: V3 = [jitter[4] - 0.5 + outward[0] * 0.5, -0.45 + outward[1] * 0.5, jitter[5] - 0.5 + outward[2] * 0.5];
      const local = (centre[1] - (m.centre[1] - m.scale[1])) / (2 * m.scale[1]);
      yield {
        centre,
        facing,
        along: norm(add(fall, facing, -dot(fall, facing))),
        outward,
        // Низ купки й глибина — темні, верх і вінець — світлі.
        tone: clamp(0.14 + 0.5 * local + (0.14 * (m.centre[1] - low)) / Math.max(1e-6, high - low) + (depth - 0.93) * 0.9 + (jitter[6] - 0.5) * 0.34),
        autumn: m.autumn * (0.55 + 0.45 * jitter[0]),
        phase: jitter[4],
      };
    }
  }
}

/** Хвоя ялини: голки по верхніх гранях «спідничок», вістрям униз по схилу. */
function* needles(seed: string, geometry: TreeV2Geometry, total: number, length: number): Generator<Leaf> {
  const p = geometry.leaves.positions;
  const next = stream(`${seed}|needles`);
  const faces: { a: V3; b: V3; c: V3; n: V3; area: number }[] = [];
  for (let i = 0; i < p.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((o): V3 => [p[i + o]!, p[i + o + 1]!, p[i + o + 2]!]) as [V3, V3, V3];
    const [e, f] = [add(b, a, -1), add(c, a, -1)];
    const raw: V3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const area = Math.hypot(...raw) / 2;
    if (area > 1e-8 && raw[1] > 0) faces.push({ a, b, c, n: norm(raw), area });
  }
  const all = faces.reduce((sum, f) => sum + f.area, 0);
  let carry = 0;
  for (const { a, b, c, n, area } of faces) {
    carry += (total * area) / all;
    for (; carry >= 1; carry -= 1) {
      let [u, v] = [next(), next()];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const onFace = add(add(a, add(b, a, -1), u), add(c, a, -1), v);
      const jitter = [next(), next(), next(), next()] as const;
      const radial = norm([onFace[0], 0, onFace[2]]);
      const slope: V3 = [radial[0] + (jitter[0] - 0.5) * 0.9, -0.55, radial[2] + (jitter[1] - 0.5) * 0.9];
      const facing = norm([n[0] + (jitter[2] - 0.5) * 0.7, n[1], n[2] + (jitter[3] - 0.5) * 0.7]);
      yield {
        centre: add(onFace, n, length * 0.15 * jitter[2]),
        facing,
        along: norm(add(slope, facing, -dot(slope, facing))),
        outward: norm([radial[0], 0.7, radial[2]]),
        tone: clamp(0.2 + 0.3 * (onFace[1] / geometry.height) + 0.5 * (jitter[3] - 0.15)),
        autumn: 0,
        phase: jitter[0],
      };
    }
  }
}

export function buildLeafCards(seed: string, geometry: TreeV2Geometry, form: TreeForm, quality: CrystalMaterialQuality): LeafCards {
  const surface = form === 'spruce' ? spruceArea(geometry) : geometry.crown.reduce((sum, { scale: [x, y, z] }) => sum + (4 * Math.PI * (x * y + y * z + z * x)) / 3, 0);
  // Стільки листків, щоб крона була повна; понад бюджет — менше, але більших.
  const ideal = geometry.height * LEAF_LENGTH[form];
  const wanted = surface / (ideal * ideal * LEAF_SPREAD[form]);
  const total = Math.min(LEAF_BUDGET[quality], wanted);
  const length = ideal * Math.sqrt(wanted / Math.max(1, total));

  const spheres = ornamentSpheres(geometry);
  const kept: Leaf[] = [];
  for (const leaf of form === 'spruce' ? needles(seed, geometry, total, length) : crownLeaves(seed, geometry, total)) {
    if (kept.length >= LEAF_BUDGET[quality]) break;
    if (spheres.some(({ centre, radius }) => {
      const [x, y, z] = [leaf.centre[0] - centre[0], leaf.centre[1] - centre[1], leaf.centre[2] - centre[2]];
      return x * x + y * y + z * z < (radius + length * 0.5) ** 2;
    })) continue;
    kept.push(leaf);
  }

  const count = kept.length;
  const cards: LeafCards = {
    count,
    centre: new Float32Array(count * 3),
    facing: new Float32Array(count * 3),
    along: new Float32Array(count * 3),
    outward: new Float32Array(count * 3),
    look: new Float32Array(count * 4),
  };
  kept.forEach((leaf, k) => {
    cards.centre.set(leaf.centre, k * 3);
    cards.facing.set(leaf.facing, k * 3);
    cards.along.set(leaf.along, k * 3);
    cards.outward.set(leaf.outward, k * 3);
    cards.look.set([length * (0.75 + 0.6 * ((leaf.phase * 7.31) % 1)), leaf.tone, leaf.autumn, leaf.phase], k * 4);
  });
  return cards;
}

/** Площа верхніх граней хвої. */
function spruceArea(geometry: TreeV2Geometry): number {
  const p = geometry.leaves.positions;
  let sum = 0;
  for (let i = 0; i < p.length; i += 9) {
    const [ex, ey, ez] = [p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!];
    const [fx, fy, fz] = [p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!];
    const up = ez * fx - ex * fz;
    if (up > 0) sum += Math.hypot(ey * fz - ez * fy, up, ex * fy - ey * fx) / 2;
  }
  return sum;
}
