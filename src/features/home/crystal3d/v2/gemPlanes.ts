// ============================================================
// Самоцвіт: площини кожного тіла колонії (ADR-0283).
// ------------------------------------------------------------
// Кожен кристал — опуклий многогранник, тож шлях світла всередині рахується
// точно: промінь виходить крізь найближчу площину попереду. Площини лежать у
// текстурі, рядок на тіло; шейдер (`crystalV2Material.ts`) ходить по рядку.
// Справжньої прозорості (`transmission`), карт оточення й HalfFloat-цілей
// тут немає навмисно — ADR-0007, ADR-0178.
//
// Модуль чистий: лише числа, без three.
// ============================================================
import type { CrystalMaterialQuality } from '@/engine/material/types';
import type { CrystalV2Mesh } from '@/engine/species/crystalV2/geometry';
import { unit } from '@/engine/species/crystalV2/hash';

type V3 = [number, number, number];

/** Зовнішніх площин у рядку щонайбільше: більших граней вистачає замкнути тіло. */
const OUTER = 42;
/**
 * Внутрішні грані. Призма має паралельні стінки, тож промінь у ній майже не
 * ламається, і камінь читається рівною товщею. Ці площини лежать трохи
 * всередині — світло дробиться, як в огранованому камені.
 */
const INNER = 20;
/** Стовпчик 0: [товщина тіла, скільки площин зовнішні]; далі площини (n, w). */
export const GEM_COLUMNS = 1 + OUTER + INNER + 1;
/** `w` порожньої комірки: шейдер на ній зупиняється. */
export const NO_PLANE = 1e3;
/** Грані, нахилені одна до одної менше ніж на ~4°, — одна площина. */
const SAME = 0.9975;
/** Дно тіла сховане в породі: у сітці його немає, а променеві воно потрібне. */
const FLOOR = 0.06;

export interface GemPlanes { data: Float32Array; bodies: number }

export interface GemBounces { direct: number; mirror: number }

const BOUNCES: Record<CrystalMaterialQuality, GemBounces> = {
  high: { direct: 4, mirror: 2 },
  balanced: { direct: 3, mirror: 2 },
  low: { direct: 2, mirror: 2 },
  fallback: { direct: 2, mirror: 2 },
};

/** Скільки разів промінь ламається в камені: на екрані й у дзеркалі води. */
export const gemBounces = (quality: CrystalMaterialQuality): GemBounces => BOUNCES[quality];

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function writeBody(data: Float32Array, row: number, seed: string, pts: readonly V3[]): void {
  const mid = pts.reduce<V3>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((x) => x / pts.length) as V3;
  const support = (n: V3) => pts.reduce((w, p) => Math.max(w, dot(p, n)), -Infinity);

  const faces: { n: V3; area: number }[] = [];
  for (let t = 0; t < pts.length; t += 3) {
    const raw = cross(sub(pts[t + 1]!, pts[t]!), sub(pts[t + 2]!, pts[t]!));
    const area = Math.hypot(...raw);
    if (area < 1e-8) continue;
    const sign = dot(raw, sub(pts[t]!, mid)) < 0 ? -1 / area : 1 / area;
    const n: V3 = [raw[0] * sign, raw[1] * sign, raw[2] * sign];
    const same = faces.find((f) => dot(f.n, n) > SAME);
    if (same) same.area += area;
    else faces.push({ n, area });
  }
  faces.sort((a, b) => b.area - a.area);
  const planes = faces.slice(0, OUTER).map(({ n }) => ({ n, w: support(n) }));
  planes.push({ n: [0, -1, 0], w: Math.max(FLOOR, support([0, -1, 0])) });
  const outer = planes.length;

  let radius = Infinity;
  for (let k = 0; k < 12; k += 1) {
    const n: V3 = [Math.cos((k / 12) * Math.PI), 0, Math.sin((k / 12) * Math.PI)];
    radius = Math.min(radius, (support(n) + support([-n[0], 0, -n[2]])) / 2);
  }
  for (let k = 0; k < INNER; k += 1) {
    const u = (tag: string) => unit(seed, `gem:${row}:${k}:${tag}`);
    // Золотий кут: грані розходяться навколо осі рівно, а не купою в один бік.
    const a = k * 2.39996 + u('a') * 0.8;
    const y = (u('y') - 0.35) * 1.1;
    const length = Math.hypot(1, y);
    const n: V3 = [Math.cos(a) / length, y / length, Math.sin(a) / length];
    const inside = dot(mid, n);
    planes.push({ n, w: inside + (support(n) - inside) * (0.62 + 0.3 * u('w')) });
  }

  const at = row * GEM_COLUMNS * 4;
  data.set([radius, outer, 0, 0], at);
  planes.forEach(({ n, w }, k) => data.set([n[0], n[1], n[2], w], at + (k + 1) * 4));
}

export function buildGemPlanes(seed: string, mesh: Pick<CrystalV2Mesh, 'positions' | 'owner'>): GemPlanes {
  const bodies: V3[][] = [];
  mesh.owner.forEach((body, v) => {
    (bodies[body] ??= []).push([mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!]);
  });
  const data = new Float32Array(bodies.length * GEM_COLUMNS * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = NO_PLANE;
  bodies.forEach((pts, row) => writeBody(data, row, seed, pts));
  return { data, bodies: bodies.length };
}
