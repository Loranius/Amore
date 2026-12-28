// Спільне для тестів приміщень: де стоять стіни й меблі, чи пройти повз них і чи
// видно річ. Рахується за тими самими сітками, що їдуть на телефон.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readPack, type Pack } from '../render/assets';

export type Flat = { readonly x: number; readonly z: number };
export type Point = readonly [x: number, y: number, z: number];
export type Triangle = readonly [Point, Point, Point];

export function packFrom<Header>(file: string): Pack<Header> {
  const raw = gunzipSync(readFileSync(file));
  return readPack<Header>(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
}

/** Усі трикутники сіток, чия назва починається з `prefix`. */
export function triangles(pack: Pack<unknown>, prefix: string): readonly Triangle[] {
  const out: Triangle[] = [];
  for (const { name } of pack.header.meshes.filter((mesh) => mesh.name.startsWith(prefix))) {
    const geometry = pack.geometry(name);
    const at = geometry.getAttribute('position');
    const index = geometry.getIndex()!;
    const corner = (i: number): Point => [at.getX(index.getX(i)), at.getY(index.getX(i)), at.getZ(index.getX(i))];
    for (let i = 0; i < index.count; i += 3) out.push([corner(i), corner(i + 1), corner(i + 2)]);
  }
  return out;
}

/** Відстань по плану до всього, що стоїть між низом і верхом. Довгі грані поділено, щоб крізь стіну не «пройти». */
export function clearance(scene: readonly Triangle[], low: number, high: number): (at: Flat) => number {
  const spots: Flat[] = [];
  for (const triangle of scene) {
    const heights = triangle.map(([, y]) => y);
    if (Math.max(...heights) < low || Math.min(...heights) > high) continue;
    for (const [i, a] of triangle.entries()) {
      const b = triangle[(i + 1) % 3]!;
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.1) || 1;
      for (let k = 0; k <= n; k += 1) {
        const y = a[1] + ((b[1] - a[1]) * k) / n;
        if (y >= low && y <= high) spots.push({ x: a[0] + ((b[0] - a[0]) * k) / n, z: a[2] + ((b[2] - a[2]) * k) / n });
      }
    }
  }
  return ({ x, z }) => spots.reduce((best, spot) => Math.min(best, Math.hypot(spot.x - x, spot.z - z)), Infinity);
}

/** Чи затуляє щось промінь від ока до речі: перетин відрізка з трикутниками (Мьоллер — Трумбор). */
export function blocked(scene: readonly Triangle[], eye: Point, at: Point): boolean {
  const dir = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]] as const;
  const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const less = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return scene.some(([a, b, c]) => {
    const e = less(b, a), f = less(c, a), p = cross(dir, f), det = dot(e, p);
    if (Math.abs(det) < 1e-9) return false;
    const t = less(eye, a), u = dot(t, p) / det, q = cross(t, e), v = dot(dir, q) / det, s = dot(f, q) / det;
    return u >= 0 && v >= 0 && u + v <= 1 && s > 0.02 && s < 0.95;
  });
}

export function* along(path: readonly Flat[], step = 0.1): Generator<Flat> {
  for (const [i, to] of path.slice(1).entries()) {
    const from = path[i]!;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    for (let d = 0; d <= length; d += step) yield { x: from.x + ((to.x - from.x) * d) / length, z: from.z + ((to.z - from.z) * d) / length };
  }
}
