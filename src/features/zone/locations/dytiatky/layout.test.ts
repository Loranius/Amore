// Чи проходиться КПП. Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { guideSpot, routeTo } from '../../core/route';
import { readPack } from '../../render/assets';
import { buildFoliage, LOW } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import { GROUND, KIT, POINTS, TARGETS } from './layout';
import places from './places.json';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/dytiatky/assets`;
const raw = gunzipSync(readFileSync(`${ASSETS}/dyt.bin`));
const pack = readPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const names = Object.keys(pack.header.kinds);
const EPOCHS = ['now', 'then'] as const;
type Epoch = (typeof EPOCHS)[number];
const trees = (epoch: Epoch) => pack.header.plants[epoch].filter(([kind]) => !LOW.has(names[kind]!));

/** Усе, що стоїть на висоті колін і грудей: вершини й середини граней предметів. */
function solids(epoch: Epoch): (readonly [x: number, z: number])[] {
  const out: (readonly [number, number])[] = [];
  for (const { name } of pack.header.meshes.filter((mesh) => mesh.name.startsWith(`${epoch}/`))) {
    const geometry = pack.geometry(name);
    const at = geometry.getAttribute('position');
    const index = geometry.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const low = Math.min(at.getY(a), at.getY(b), at.getY(c)), high = Math.max(at.getY(a), at.getY(b), at.getY(c));
      if (high < 0.25 || low > 1.7) continue;
      // Довгу грань ділимо на пів метра: інакше крізь паркан можна «пройти» між його стовпчиками.
      for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
        const n = Math.ceil(Math.hypot(at.getX(q) - at.getX(p), at.getZ(q) - at.getZ(p)) / 0.5) || 1;
        for (let k = 0; k <= n; k += 1) out.push([at.getX(p) + ((at.getX(q) - at.getX(p)) * k) / n, at.getZ(p) + ((at.getZ(q) - at.getZ(p)) * k) / n]);
      }
    }
  }
  return out;
}

describe('КПП проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const target of TARGETS) expect(() => routeTo(POINTS, point.id, target.at, target.reach)).not.toThrow();
    }
    for (const target of TARGETS) expect(routeTo(POINTS, POINTS[0]!.id, target.at, target.reach).next, target.id).not.toBeNull();
  });

  it.each(EPOCHS)('%s: ніщо не стоїть ні на точках, ні на переходах, ні на провідниці', (epoch) => {
    const things = [...solids(epoch), ...trees(epoch).map(([, x, , z]) => [x, z] as const)];
    const nearest = (x: number, z: number) => things.reduce((best, [tx, tz]) => Math.min(best, Math.hypot(tx - x, tz - z)), Infinity);
    for (const from of POINTS) {
      expect(nearest(from.at.x, from.at.z), from.id).toBeGreaterThan(0.9);
      for (const link of from.links) {
        const to = byId.get(link)!;
        const length = Math.hypot(to.at.x - from.at.x, to.at.z - from.at.z);
        for (let d = 0; d <= length; d += 1) {
          expect(nearest(from.at.x + ((to.at.x - from.at.x) * d) / length, from.at.z + ((to.at.z - from.at.z) * d) / length), `${from.id} → ${link}, ${d} м`).toBeGreaterThan(0.5);
        }
        const dog = guideSpot(from.at, to.at);
        expect(nearest(dog.x, dog.z), `провідниця: ${from.id} → ${link}`).toBeGreaterThan(0.45);
      }
    }
  });

  it('кожну знахідку видно з точки, а точки — у межах намальованої землі', () => {
    for (const { id, at, reach } of TARGETS) {
      const near = Math.min(...POINTS.map((point) => Math.hypot(point.at.x - at.x, point.at.z - at.z)));
      expect(near, id).toBeLessThan(reach);
      expect(near, id).toBeGreaterThan(2.2);
    }
    for (const { at } of POINTS) expect(Math.max(Math.abs(at.x - GROUND.x), Math.abs(at.z - GROUND.z))).toBeLessThan(GROUND.size * 0.46);
  });
});

describe('справа про набір слідчої', () => {
  it('два докази ведуть до одного артефакта, і їхні острівці одне одного не чіпають', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    const [a, b] = TARGETS;
    expect(Math.hypot(a!.origin.x - b!.origin.x, a!.origin.z - b!.origin.z)).toBeGreaterThan(a!.spread + b!.spread);
  });

  it('хвиля від артефакта дістає до найдальшої точки й далі, ніж видно', () => {
    const kit = TARGETS.find(({ id }) => id === KIT)!;
    for (const { id, at } of POINTS) expect(kit.spread - Math.hypot(at.x - kit.origin.x, at.z - kit.origin.z), id).toBeGreaterThan(300);
  });

  it.each(EPOCHS)('%s: папери й набір мають на чому триматись, інакше вони висять у повітрі', (epoch) => {
    const things = solids(epoch);
    for (const [name, [x, y]] of Object.entries({ стенд: places.stand, стовп: places.sheet, стіл: places.kit }) as [string, [number, number]][]) {
      expect(things.some(([tx, tz]) => Math.hypot(tx - x, tz + y) < 1.6), name).toBe(true);
    }
  });
});

describe('ресурси КПП', () => {
  it('локація важить менше за 10 МБ разом із позиченим у міста й лісу', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...readFileSync(`${LOCATIONS}/dytiatky/index.ts`, 'utf8').matchAll(/'\.\.\/(\w+\/assets\/\w+\.webp)\?url'/g)].map(([, path]) => path!);
    expect(borrowed.length).toBeGreaterThan(5);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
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
    expect(size(`${epoch}/`) + size('props/') + geometry.getIndex()!.count / 3).toBeLessThan(125_000);
  });

  it('липи вздовж дороги ті самі в обох часах: міняється лише пора', () => {
    const at = (epoch: Epoch, kind: string) => pack.header.plants[epoch].filter(([k]) => names[k] === kind).map(([, x, , z]) => [x, z] as const);
    const now = at('now', 'lindengold');
    const alley = at('then', 'linden').filter(([x, z]) => Math.abs(x) < 16 && z < -66 && z > -150);
    expect(alley.length).toBeGreaterThan(12);
    for (const [x, z] of alley) expect(now.some(([nx, nz]) => Math.hypot(nx - x, nz - z) < 0.05), `${x}, ${z}`).toBe(true);
  });

  it('тепер — осінь і суха трава, тоді — літо й соняхи', () => {
    const grows = (epoch: Epoch) => new Set(pack.header.plants[epoch].map(([kind]) => names[kind]!));
    for (const autumn of ['lindengold', 'birchgold', 'straw']) expect([grows('now').has(autumn), grows('then').has(autumn)], autumn).toEqual([true, false]);
    for (const summer of ['linden', 'sunflower', 'wheat', 'mallow']) expect([grows('now').has(summer), grows('then').has(summer)], summer).toEqual([false, true]);
  });
});
