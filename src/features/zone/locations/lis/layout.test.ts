// Чи проходиться Рудий ліс. Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { placeholderContent } from '../../content/source';
import { guideSpot, routeTo } from '../../core/route';
import { readPack } from '../../render/assets';
import { buildFoliage, LOW } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import type { ForestHeader } from './index';
import { CREAM, GROUND, POINTS, TARGETS } from './layout';
import places from './places.json';
import { alongTrack, measureTrack } from './track';

const ASSETS = 'src/features/zone/locations/lis/assets';
const CITY = 'src/features/zone/locations/pripyat/assets';
const raw = gunzipSync(readFileSync(`${ASSETS}/lis.bin`));
const pack = readPack<ForestHeader>(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const names = Object.keys(pack.header.kinds);
const EPOCHS = ['now', 'then'] as const;
/** Дерева й кущі: те, у що можна вперти чоло. Трава не рахується. */
const woods = (epoch: 'now' | 'then') => pack.header.plants[epoch].filter(([kind]) => !LOW.has(names[kind]!));

describe('Рудий ліс проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const target of TARGETS) expect(() => routeTo(POINTS, point.id, target.at, target.reach)).not.toThrow();
    }
    for (const target of TARGETS) expect(routeTo(POINTS, POINTS[0]!.id, target.at, target.reach).next, target.id).not.toBeNull();
  });

  it.each(EPOCHS)('%s: дерева не стоять ні на точках, ні на видимих частинах переходів, ні на провідниці', (epoch) => {
    const trees = woods(epoch);
    const nearest = (x: number, z: number) => Math.min(...trees.map(([, tx, , tz]) => Math.hypot(tx - x, tz - z)));
    for (const from of POINTS) {
      expect(nearest(from.at.x, from.at.z), from.id).toBeGreaterThan(1.8);
      for (const link of from.links) {
        const to = byId.get(link)!;
        const length = Math.hypot(to.at.x - from.at.x, to.at.z - from.at.z);
        for (let d = 0; d <= length; d += 1) {
          expect(nearest(from.at.x + ((to.at.x - from.at.x) * d) / length, from.at.z + ((to.at.z - from.at.z) * d) / length), `${from.id} → ${link}, ${d} м`).toBeGreaterThan(0.8);
        }
        const dog = guideSpot(from.at, to.at);
        expect(nearest(dog.x, dog.z), `провідниця: ${from.id} → ${link}`).toBeGreaterThan(0.8);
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

  it('точки й провідниця — не на колії', () => {
    const track = measureTrack(pack.header.track);
    const toTrack = (x: number, z: number) => {
      let best = Infinity;
      for (let d = 0; d <= track.length; d += 1) { const p = alongTrack(track, d); best = Math.min(best, Math.hypot(p.x - x, p.z - z)); }
      return best;
    };
    for (const point of POINTS) {
      expect(toTrack(point.at.x, point.at.z), point.id).toBeGreaterThan(5);
      for (const link of point.links) {
        const dog = guideSpot(point.at, byId.get(link)!.at);
        expect(toTrack(dog.x, dog.z), `${point.id} → ${link}`).toBeGreaterThan(4);
      }
    }
  });
});

describe('справа про засмагу', () => {
  it('спогад відкриває лише артефакт', async () => {
    const { memories } = await placeholderContent.load();
    for (const target of TARGETS) expect(memories.has(target.id), target.id).toBe(target.kind === 'artefact');
  });

  it('два докази ведуть до одного артефакта, і їхні острівці одне одного не чіпають', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    const [a, b] = TARGETS;
    expect(Math.hypot(a!.origin.x - b!.origin.x, a!.origin.z - b!.origin.z)).toBeGreaterThan(a!.spread + b!.spread);
  });

  it('хвиля від артефакта дістає до найдальшої точки й далі, ніж видно', () => {
    const cream = TARGETS.find(({ id }) => id === CREAM)!;
    for (const { id, at } of POINTS) expect(cream.spread - Math.hypot(at.x - cream.origin.x, at.z - cream.origin.z), id).toBeGreaterThan(300);
  });

  it('долоні лежать на стовбурах, що стоять в обох часах', () => {
    for (const [x, y] of places.hands as unknown as readonly (readonly [number, number, string])[]) {
      for (const epoch of EPOCHS) {
        expect(woods(epoch).some(([, tx, , tz]) => Math.hypot(tx - x, tz + y) < 0.5), `${epoch}: ${x}, ${y}`).toBe(true);
      }
    }
  });
});

describe('ресурси лісу', () => {
  it('локація важить менше за 10 МБ разом із позиченим у міста', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = ['concrete', 'metal', 'metal2', 'sky'].reduce((sum, name) => sum + statSync(`${CITY}/${name}.webp`).size, 0);
    expect(own + borrowed).toBeLessThan(10 * 1024 * 1024);
  });

  it('сітки розпаковуються цілими', () => {
    for (const { name } of pack.header.meshes) {
      const geometry = pack.geometry(name);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite), name).toBe(true);
      expect(Array.from(geometry.getIndex()!.array).reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(geometry.getAttribute('position').count);
    }
  });

  it('кожна крона біля стежок сидить на своєму стовбурі: корені збігаються до сантиметра', () => {
    const stand = pack.geometry('then/bark').getAttribute('aStand');
    const trunks = new Set<string>();
    for (let i = 0; i < stand.count; i += 1) if (stand.getZ(i) > 0.5) trunks.add(`${stand.getX(i).toFixed(2)} ${stand.getY(i).toFixed(2)}`);
    const crowns = pack.header.plants.then.filter(([kind]) => names[kind]!.startsWith('crown'));
    expect(crowns.length).toBeGreaterThan(200);
    expect(trunks.size).toBe(crowns.length);
    for (const [, x, , z] of crowns) expect(trunks.has(`${x.toFixed(2)} ${z.toFixed(2)}`), `${x}, ${z}`).toBe(true);
  });

  it.each(EPOCHS)('%s уміщається в бюджет проходу', (epoch) => {
    const size = (prefix: string) => pack.header.meshes.filter(({ name }) => name.startsWith(prefix)).reduce((sum, { indices }) => sum + indices / 3, 0);
    const { geometry } = buildFoliage(pack.header.plants[epoch], pack.header.kinds);
    const train = epoch === 'then' ? size('train/') + size('train/head') : 0;
    expect(size(`${epoch}/`) + size('props/') + train + geometry.getIndex()!.count / 3).toBeLessThan(125_000);
  });

  it('тепер — берези й торішня трава, тоді — старий бір, верес і папороть', () => {
    const grows = (epoch: 'now' | 'then') => new Set(pack.header.plants[epoch].map(([kind]) => names[kind]!));
    for (const wild of ['birchbare', 'birchgold', 'straw', 'dock']) expect([grows('now').has(wild), grows('then').has(wild)], wild).toEqual([true, false]);
    for (const old of ['tallpine', 'crown', 'fern', 'heather']) expect([grows('now').has(old), grows('then').has(old)], old).toEqual([false, true]);
  });
});

describe('колія', () => {
  const track = measureTrack([[0, 0], [3, 4], [3, 14]]);

  it('міряє шлях уздовж згинів і йде далі прямо за краями', () => {
    expect(track.length).toBe(15);
    expect(alongTrack(track, 5)).toEqual({ x: 3, z: 4 });
    expect(alongTrack(track, 10)).toEqual({ x: 3, z: 9 });
    expect(alongTrack(track, 20)).toEqual({ x: 3, z: 19 });
    expect(alongTrack(track, -5).x).toBeCloseTo(-3);
  });

  it('одна точка — не колія', () => {
    expect(() => measureTrack([[0, 0]])).toThrow();
  });
});
