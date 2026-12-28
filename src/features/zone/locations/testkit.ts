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
  // Крапки розкладено по метрових клітинках: шукаємо кільцями від себе, а не по всій залі.
  const cells = new Map<string, Flat[]>();
  let widest = 0;
  const put = (spot: Flat) => {
    const [i, j] = [Math.floor(spot.x), Math.floor(spot.z)];
    widest = Math.max(widest, Math.abs(i), Math.abs(j));
    const cell = cells.get(`${i},${j}`);
    if (cell) cell.push(spot);
    else cells.set(`${i},${j}`, [spot]);
  };
  for (const triangle of scene) {
    const heights = triangle.map(([, y]) => y);
    if (Math.max(...heights) < low || Math.min(...heights) > high) continue;
    for (const [i, a] of triangle.entries()) {
      const b = triangle[(i + 1) % 3]!;
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.1) || 1;
      for (let k = 0; k <= n; k += 1) {
        const y = a[1] + ((b[1] - a[1]) * k) / n;
        if (y >= low && y <= high) put({ x: a[0] + ((b[0] - a[0]) * k) / n, z: a[2] + ((b[2] - a[2]) * k) / n });
      }
    }
  }
  return ({ x, z }) => {
    const [i, j] = [Math.floor(x), Math.floor(z)];
    let best = Infinity;
    // Кільце `ring` не ближче ніж за `ring - 1` метрів, тож далі за знайдене дивитись нема сенсу.
    for (let ring = 0; ring - 1 < best && ring <= widest + Math.max(Math.abs(i), Math.abs(j)) + 1; ring += 1) {
      for (let di = -ring; di <= ring; di += 1) {
        for (let dj = -ring; dj <= ring; dj += Math.abs(di) === ring ? 1 : Math.max(1, ring * 2)) {
          for (const spot of cells.get(`${i + di},${j + dj}`) ?? []) best = Math.min(best, Math.hypot(spot.x - x, spot.z - z));
        }
      }
    }
    return best;
  };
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

/**
 * Куди з ока видно виворіт: грань, повернуту спиною, рушій не малює, тож на її місці діра. Промені — рівномірно
 * по сфері; повертає місця, де перше на шляху — саме спина грані.
 */
export function insideOut(scene: readonly Triangle[], eye: Point, rays = 2500): readonly Point[] {
  const found: Point[] = [];
  // Кожен трикутник відносно ока: далі для променя лишаються самі скалярні добутки.
  const near = scene.map(([a, b, c]) => {
    const [ax, ay, az] = [a[0] - eye[0], a[1] - eye[1], a[2] - eye[2]];
    const [bx, by, bz] = [b[0] - eye[0], b[1] - eye[1], b[2] - eye[2]];
    const [cx, cy, cz] = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]];
    const n = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)] as const;
    return [
      ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx,
      by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx,
      cy * az - cz * ay, cz * ax - cx * az, cx * ay - cy * ax,
      ...n, n[0] * ax + n[1] * ay + n[2] * az,
    ] as const;
  });
  for (let i = 0; i < rays; i += 1) {
    const y = 1 - (2 * i + 1) / rays, r = Math.sqrt(1 - y * y), turn = i * Math.PI * (3 - Math.sqrt(5));
    const x = Math.cos(turn) * r, z = Math.sin(turn) * r;
    let front = Infinity, back = Infinity;
    for (const t of near) {
      const u = t[0] * x + t[1] * y + t[2] * z, v = t[3] * x + t[4] * y + t[5] * z, w = t[6] * x + t[7] * y + t[8] * z;
      if (!((u > 0 && v > 0 && w > 0) || (u < 0 && v < 0 && w < 0))) continue;
      const facing = t[9] * x + t[10] * y + t[11] * z, far = t[12] / facing;
      if (far <= 0.02) continue;
      if (facing < 0) front = Math.min(front, far);
      else back = Math.min(back, far);
    }
    // Листок із двох граней спина до спини лежить на одній відстані: лицьову там видно.
    if (back < front - 1e-3) found.push([eye[0] + x * back, eye[1] + y * back, eye[2] + z * back]);
  }
  return found;
}
