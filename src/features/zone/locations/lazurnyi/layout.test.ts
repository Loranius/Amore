// Чи проходиться басейн. Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routeTo } from '../../core/route';
import { buildFoliage } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import { along, blocked, clearance, packFrom, triangles, type Flat } from '../testkit';
import type { PoolHeader } from './index';
import { around, crossesPool, MASK, POINTS, SUN, TARGETS } from './layout';
import places from './places.json';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/lazurnyi/assets`;
const pack = packFrom<PoolHeader>(`${ASSETS}/laz.bin`);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const EPOCHS = ['now', 'then'] as const;
const hall = { now: triangles(pack, 'now/'), then: triangles(pack, 'then/') };
const apart = (p: Flat, q: Flat) => Math.hypot(p.x - q.x, p.z - q.z);

describe('басейн проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const { at, reach, sees } of TARGETS) expect(() => routeTo(POINTS, point.id, at, reach, sees)).not.toThrow();
    }
    expect(TARGETS.map(({ at, reach, sees }) => routeTo(POINTS, 'foyer', at, reach, sees).next?.id ?? null)).toEqual([null, 'balcony', 'balcony']);
  });

  it('ніхто не йде крізь ванну: ні гравець, ні провідниця', () => {
    for (const from of POINTS) {
      for (const link of from.links) {
        const to = byId.get(link)!;
        expect(crossesPool(from.at, to.at), `${from.id} → ${link}`).toBe(false);
        const path = [from.post!, ...around(from.post!, to.post!), to.post!];
        for (const [i, next] of path.slice(1).entries()) expect(crossesPool(path[i]!, next), `провідниця: ${from.id} → ${link}`).toBe(false);
      }
    }
  });

  it.each(EPOCHS)('%s: голова й плечі нічого не чіпляють — ні в точках, ні дорогою', (epoch) => {
    const near = clearance(hall[epoch], 0.35, 2);
    for (const from of POINTS) {
      expect(near(from.at), from.id).toBeGreaterThan(0.45);
      for (const link of from.links) {
        for (const at of along([from.at, byId.get(link)!.at])) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.18);
      }
    }
  });

  it.each(EPOCHS)('%s: провідниці вільно і сидіти, і йти', (epoch) => {
    const near = clearance(hall[epoch], 0.1, 0.6);
    for (const from of POINTS) {
      const post = from.post!;
      expect(near(post), from.id).toBeGreaterThan(0.3);
      expect(apart(post, from.at), from.id).toBeGreaterThan(1);
      for (const link of from.links) {
        const to = byId.get(link)!.post!;
        for (const at of along([post, ...around(post, to), to])) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.12);
      }
    }
  });

  it.each(EPOCHS)('%s: кожну знахідку видно з її точки, і до неї можна дотягтись', (epoch) => {
    for (const { id, at, reach, sees } of TARGETS) {
      for (const point of sees!.map((name) => byId.get(name)!)) {
        expect(apart(point.at, at), id).toBeLessThan(reach);
        expect(apart(point.at, at), id).toBeGreaterThan(2.2);
        expect(blocked(hall[epoch], [point.at.x, point.at.y, point.at.z], [at.x, at.y, at.z]), id).toBe(false);
      }
    }
  });
});

describe('справа про маску', () => {
  it('два докази ведуть до одного артефакта, і їхні острівці не чіпають ні одне одного, ні вишки', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    // Те саме, що в шейдері: 3,5 м відступу й щонайбільше 1,95 м рваного краю, поділені на `uSeam` (тут 2,2).
    const edge = (spread: number) => spread - 3.5 + 1.95 / 2.2;
    const [a, b, c] = TARGETS;
    expect(apart(a!.origin, b!.origin)).toBeGreaterThan(edge(a!.spread) + edge(b!.spread));
    for (const clue of [a!, b!]) expect(apart(clue.origin, c!.origin)).toBeGreaterThan(edge(clue.spread) + 0.6);
  });

  it('хвиля від маски накриває залу, двір і ліс на обрії', () => {
    const { origin, spread } = TARGETS.find(({ id }) => id === MASK)!;
    for (const { id, at } of POINTS) expect(spread - apart(at, origin), id).toBeGreaterThan(300);
  });
});

describe('ресурси басейну', () => {
  it('локація важить менше за 10 МБ разом із позиченим в інших місць', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...readFileSync(`${LOCATIONS}/lazurnyi/index.ts`, 'utf8').matchAll(/'\.\.\/(\w+\/assets\/\w+\.webp)\?url'/g)].map(([, path]) => path!);
    expect(borrowed.length).toBeGreaterThan(5);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
  });

  it('кожен файл теки справді комусь потрібен', () => {
    const code = readFileSync(`${LOCATIONS}/lazurnyi/index.ts`, 'utf8');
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

describe('ванна', () => {
  const [x0, y0, x1, y1] = places.pool as [number, number, number, number];

  it('дно зламане там само, де його малює вода, і всюди нижче за неї', () => {
    expect([places.floor[0]![0], places.floor.at(-1)![0]]).toEqual([x0, x1]);
    // Рівно чотири зломи: стільки їх у шейдері води.
    expect(places.floor).toHaveLength(4);
    for (const [i, [x, y]] of places.floor.entries()) {
      expect(y).toBeLessThan(places.water - 1);
      if (i > 0) expect(x).toBeGreaterThan(places.floor[i - 1]![0]!);
    }
  });

  it('сьогодні в ній видно дно, тоді — ні: під водою його рахує сама вода', () => {
    const lowest = (epoch: 'now' | 'then') => {
      let low = Infinity;
      for (const triangle of hall[epoch]) for (const [x, y, z] of triangle) if (x > x0 && x < x1 && -z > y0 && -z < y1) low = Math.min(low, y);
      return low;
    };
    expect(lowest('now')).toBeCloseTo(-3.7, 0);
    expect(lowest('then')).toBeGreaterThan(-1.5);
  });

  it('сонце заходить скляною стіною й лягає на воду', () => {
    // Вікна дивляться в бік додатного z; промінь від верху вікна падає в залу.
    expect(SUN.z).toBeLessThan(0);
    const reach = ((places.roof[0]! - places.water) * -SUN.z) / SUN.y;
    expect(reach).toBeGreaterThan(-y1);
  });
});

describe('маска', () => {
  it('стоїть на нижньому майданчику вишки, а не висить над ним', () => {
    const [x, y, height] = places.mask as [number, number, number];
    const [left, back, right, front] = places.tower.low as [number, number, number, number, number];
    expect([x > left, x < right, y > back, y < front]).toEqual([true, true, true, true]);
    const at = pack.geometry('props/mask').getAttribute('position');
    const near = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)] as const).filter(([px, h, pz]) => Math.hypot(px - x, pz + y) < 0.6 && h > 0.1);
    expect(Math.min(...near.map(([, h]) => h))).toBeCloseTo(height, 1);
  });

  it('сліди глини ведуть від картки до вишки і не лежать під ногами в точках', () => {
    const at = pack.geometry('props/mask').getAttribute('position');
    const drops = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)] as const).filter(([, h]) => h < 0.05).map(([x, , z]) => ({ x, z }));
    const closest = (to: Flat) => Math.min(...drops.map((drop) => apart(drop, to)));
    expect(closest({ x: places.recipe[0]!, z: -places.recipe[1]! })).toBeLessThan(1.5);
    expect(closest(TARGETS[2]!.at)).toBeLessThan(2.5);
    for (const { id, at: here } of POINTS) expect(closest(here), id).toBeGreaterThan(0.1);
    const [x0, y0, x1, y1] = places.pool as [number, number, number, number];
    expect(drops.some(({ x, z }) => x > x0 && x < x1 && -z > y0 && -z < y1)).toBe(false);
  });
});
