// Чи проходиться квартира. Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { routeTo } from '../../core/route';
import { readPack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import type { FlatHeader } from './index';
import { doorways, DRESSER, POINTS, roomAt, TARGETS } from './layout';
import places from './places.json';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/kvartyra/assets`;
const raw = gunzipSync(readFileSync(`${ASSETS}/kva.bin`));
const pack = readPack<FlatHeader>(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const EPOCHS = ['now', 'then'] as const;
type Epoch = (typeof EPOCHS)[number];
type Flat = { readonly x: number; readonly z: number };
type Point = readonly [x: number, y: number, z: number];
type Triangle = readonly [Point, Point, Point];

function triangles(epoch: Epoch): Triangle[] {
  const out: Triangle[] = [];
  for (const { name } of pack.header.meshes.filter((mesh) => mesh.name.startsWith(`${epoch}/`))) {
    const geometry = pack.geometry(name);
    const at = geometry.getAttribute('position');
    const index = geometry.getIndex()!;
    const corner = (i: number): Point => [at.getX(index.getX(i)), at.getY(index.getX(i)), at.getZ(index.getX(i))];
    for (let i = 0; i < index.count; i += 3) out.push([corner(i), corner(i + 1), corner(i + 2)]);
  }
  return out;
}
const flat = { now: triangles('now'), then: triangles('then') };

/** Відстань по плану до всього, що стоїть між низом і верхом. Довгі грані поділено, щоб крізь стіну не «пройти». */
function clearance(epoch: Epoch, low: number, high: number): (at: Flat) => number {
  const spots: Flat[] = [];
  for (const triangle of flat[epoch]) {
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
function blocked(epoch: Epoch, eye: Point, at: Point): boolean {
  const dir = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]] as const;
  const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const less = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return flat[epoch].some(([a, b, c]) => {
    const e = less(b, a), f = less(c, a), p = cross(dir, f), det = dot(e, p);
    if (Math.abs(det) < 1e-9) return false;
    const t = less(eye, a), u = dot(t, p) / det, q = cross(t, e), v = dot(dir, q) / det, s = dot(f, q) / det;
    return u >= 0 && v >= 0 && u + v <= 1 && s > 0.02 && s < 0.95;
  });
}

function* along(path: readonly Flat[], step = 0.1): Generator<Flat> {
  for (const [i, to] of path.slice(1).entries()) {
    const from = path[i]!;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    for (let d = 0; d <= length; d += step) yield { x: from.x + ((to.x - from.x) * d) / length, z: from.z + ((to.z - from.z) * d) / length };
  }
}

describe('квартира проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const { at, reach, sees } of TARGETS) expect(() => routeTo(POINTS, point.id, at, reach, sees)).not.toThrow();
    }
    // Оголошення видно від дверей; на кухню й до трюмо треба йти.
    expect(TARGETS.map(({ at, reach, sees }) => routeTo(POINTS, 'entry', at, reach, sees).next?.id ?? null)).toEqual([null, 'kitchen', 'living']);
  });

  it.each(EPOCHS)('%s: голова й плечі не чіпляють ні стін, ні меблів — ні в точках, ні дорогою', (epoch) => {
    const near = clearance(epoch, 0.35, 2);
    for (const from of POINTS) {
      expect(near(from.at), from.id).toBeGreaterThan(0.55);
      // Кут ближньої площини камери — за 15 см від ока: ближчий одвірок просвічував би наскрізь.
      for (const link of from.links) {
        for (const at of along([from.at, byId.get(link)!.at])) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.18);
      }
    }
  });

  it.each(EPOCHS)('%s: провідниця сидить на вільному місці, а з кімнати в кімнату ходить дверима', (epoch) => {
    const near = clearance(epoch, 0.1, 0.6);
    for (const from of POINTS) {
      const post = from.post!;
      expect(roomAt(post), from.id).toBe(roomAt(from.at));
      expect(near(post), from.id).toBeGreaterThan(0.3);
      expect(Math.hypot(post.x - from.at.x, post.z - from.at.z), from.id).toBeGreaterThan(1);
      for (const link of from.links) {
        const to = byId.get(link)!.post!;
        for (const at of along([post, ...doorways(post, to), to])) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.12);
      }
    }
  });

  it('дорога дверима: з кухні до спальні — крізь коридор, передпокій і вітальню', () => {
    const way = doorways(byId.get('kitchen')!.at, byId.get('bedroom')!.at);
    expect(way.map(({ x, z }) => [x, -z])).toEqual([[2.62, 3.35], [2.54, 5.22], [1.35, 5.22], [-1.92, 3.3]]);
    expect(doorways(byId.get('living')!.at, places.posts.living as unknown as Flat)).toBeDefined();
  });

  it.each(EPOCHS)('%s: кожну знахідку видно з її точки й ні з якої іншої', (epoch) => {
    for (const { id, at, reach, sees } of TARGETS) {
      for (const point of POINTS) {
        const inside = sees!.includes(point.id);
        const distance = Math.hypot(point.at.x - at.x, point.at.z - at.z);
        if (inside) expect(distance, id).toBeLessThan(reach);
        if (inside) expect(distance, id).toBeGreaterThan(2.2);
        // Аркуш прикладено до стіни, тож дивимось на крок перед ним.
        expect(blocked(epoch, [point.at.x, point.at.y, point.at.z], [at.x, at.y, at.z]), `${id} із ${point.id}`).toBe(!inside);
      }
    }
  });
});

describe('справа про рецепт', () => {
  it('два докази ведуть до одного артефакта, і їхні острівці не чіпають ні одне одного, ні трюмо', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    // Межа острівця рвана: шейдер відступає 3,5 м і додає щонайбільше 1,95 м, поділені на `uSeam` (тут 3,5).
    const edge = (spread: number) => spread - 3.5 + 1.95 / 3.5;
    const [a, b, c] = TARGETS;
    const apart = (p: Flat, q: Flat) => Math.hypot(p.x - q.x, p.z - q.z);
    expect(apart(a!.origin, b!.origin)).toBeGreaterThan(edge(a!.spread) + edge(b!.spread));
    for (const clue of [a!, b!]) expect(apart(clue.origin, c!.origin)).toBeGreaterThan(edge(clue.spread) + 0.6);
  });

  it('хвиля від трюмо накриває квартиру, двір і ліс на обрії', () => {
    const { origin, spread } = TARGETS.find(({ id }) => id === DRESSER)!;
    for (const { id, at } of POINTS) expect(spread - Math.hypot(at.x - origin.x, at.z - origin.z), id).toBeGreaterThan(300);
  });
});

describe('ресурси квартири', () => {
  it('локація важить менше за 10 МБ разом із позиченим у міста', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...readFileSync(`${LOCATIONS}/kvartyra/index.ts`, 'utf8').matchAll(/'\.\.\/(\w+\/assets\/\w+\.webp)\?url'/g)].map(([, path]) => path!);
    expect(borrowed.length).toBeGreaterThan(5);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
  });

  it('кожен файл теки справді комусь потрібен', () => {
    const code = readFileSync(`${LOCATIONS}/kvartyra/index.ts`, 'utf8');
    for (const name of readdirSync(ASSETS)) expect(code, name).toContain(`./assets/${name}?url`);
  });

  it('сітки розпаковуються цілими', () => {
    for (const { name } of pack.header.meshes) {
      const geometry = pack.geometry(name);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite), name).toBe(true);
      expect(Array.from(geometry.getIndex()!.array).reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(geometry.getAttribute('position').count);
    }
  });

  it.each(EPOCHS)('%s уміщається в бюджет проходу', (epoch) => {
    const size = (prefix: string) => pack.header.meshes.filter(({ name }) => name.startsWith(prefix)).reduce((sum, { indices }) => sum + indices / 3, 0);
    const { geometry } = buildFoliage(pack.header.plants[epoch], pack.header.kinds);
    expect(size(`${epoch}/`) + size('far/') + size('props/') + geometry.getIndex()!.count / 3).toBeLessThan(125_000);
  });
});

describe('трюмо', () => {
  it('дзеркал три, і всі дивляться в кімнату, на точку перед ними', () => {
    const { at } = byId.get('bedroom')!;
    expect(pack.header.mirrors).toHaveLength(3);
    for (const [a, b, , d] of pack.header.mirrors) {
      const right = b!.map((v, i) => v - a![i]!), up = d!.map((v, i) => v - a![i]!);
      const face = [right[1]! * up[2]! - right[2]! * up[1]!, right[2]! * up[0]! - right[0]! * up[2]!, right[0]! * up[1]! - right[1]! * up[0]!];
      expect(face[0]! * (at.x - a![0]) + face[1]! * (at.y - a![1]) + face[2]! * (at.z - a![2])).toBeGreaterThan(0);
    }
  });

  it('косметика стоїть на стільниці, а не висить над нею', () => {
    const at = pack.geometry('props/beauty').getAttribute('position');
    const [x, y, height] = places.dresser as [number, number, number];
    const near = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)] as const).filter(([px, , pz]) => Math.hypot(px - x, pz + y) < 0.6);
    expect(Math.min(...near.filter(([, h]) => h > 0.1).map(([, h]) => h))).toBeCloseTo(height, 1);
  });

  it('кіт спить на підвіконні й лише в цілому часі', () => {
    const at = pack.geometry('then/cat').getAttribute('position');
    const heights = Array.from({ length: at.count }, (_, i) => at.getY(i));
    expect(Math.min(...heights)).toBeCloseTo(places.cat[2]!, 1);
    expect(pack.header.meshes.some(({ name }) => name === 'now/cat')).toBe(false);
  });
});
