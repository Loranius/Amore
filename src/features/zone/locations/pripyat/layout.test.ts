// Чи проходиться центр Прип'яті. Ресурси читаються справжні — ті самі файли,
// що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildScore, BEATS_PER_BAR, SCORE_BEATS } from '../../audio/score';
import { placeholders } from '../../content/source';
import { guideSpot, routeTo } from '../../core/route';
import { readPack } from '../../render/assets';
import { buildFoliage, LOW } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import type { CityHeader } from './index';
import { GROUND, POINTS, SUN, TARGETS } from './layout';

const ASSETS = 'src/features/zone/locations/pripyat/assets';
const raw = gunzipSync(readFileSync(`${ASSETS}/city.bin`));
const pack = readPack<CityHeader>(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const byId = new Map(POINTS.map((point) => [point.id, point]));

function inside(x: number, z: number, outline: readonly (readonly [number, number])[]): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i, i += 1) {
    const [ax, ay] = outline[i]!, [bx, by] = outline[j]!;
    if (ay > -z !== by > -z && x < ((bx - ax) * (-z - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
/** Колонада — теж контур, але крізь неї ходять: стоїмо під нею навмисно. */
const walls = pack.header.obstacles.filter((outline) => !inside(byId.get('arcade')!.at.x, byId.get('arcade')!.at.z, outline));
const blocked = (x: number, z: number) => walls.some((outline) => inside(x, z, outline));

describe('центр Прип’яті проходиться', () => {
  it('переходи двобічні й ведуть до справжніх точок', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
    }
  });

  it('до кожної знахідки є дорога з кожної точки, а зі старту — є куди йти', () => {
    for (const target of TARGETS) {
      for (const point of POINTS) expect(() => routeTo(POINTS, point.id, target.at, target.reach)).not.toThrow();
      expect(routeTo(POINTS, POINTS[0]!.id, target.at, target.reach).next, target.id).not.toBeNull();
    }
  });

  it('видимі частини переходів не йдуть крізь стіни', () => {
    for (const from of POINTS) {
      for (const link of from.links) {
        const to = byId.get(link)!;
        const length = Math.hypot(to.at.x - from.at.x, to.at.z - from.at.z);
        for (let d = 0; d <= Math.min(9, length); d += 0.25) {
          const x = from.at.x + ((to.at.x - from.at.x) * d) / length, z = from.at.z + ((to.at.z - from.at.z) * d) / length;
          expect(blocked(x, z), `${from.id} → ${link}, ${d} м`).toBe(false);
        }
      }
    }
  });

  it('провідниця теж стоїть не в стіні', () => {
    for (const point of POINTS) {
      for (const link of point.links) {
        const dog = guideSpot(point.at, byId.get(link)!.at);
        expect(blocked(dog.x, dog.z), `${point.id} → ${link}`).toBe(false);
      }
    }
  });

  it('дерева й кущі не ростуть там, де стоять ноги', () => {
    const names = Object.keys(pack.header.kinds);
    for (const [kind, x, , z] of [...pack.header.plants.now, ...pack.header.plants.then]) {
      if (LOW.has(names[kind]!)) continue;
      for (const { id, at } of POINTS) expect(Math.hypot(x - at.x, z - at.z), id).toBeGreaterThan(2);
    }
  });
});

describe('справа', () => {
  it('два докази ведуть до одного артефакта', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
  });

  it('острівці доказів не сягають колеса: до артефакта воно ціле у своєму часі', () => {
    const { hub, radius } = pack.header.wheel;
    for (const { id, origin, spread, kind } of TARGETS) {
      if (kind === 'clue') expect(Math.hypot(origin.x, origin.y - hub, origin.z) - spread, id).toBeGreaterThan(radius + 1);
    }
  });

  it('спогад відкриває лише артефакт', async () => {
    const { memories } = placeholders();
    for (const target of TARGETS) expect(memories.has(target.id), target.id).toBe(target.kind === 'artefact');
  });
});

describe('ресурси', () => {
  it('кабіна колеса ціла: жодна її частина не відлітає від підвісу', () => {
    const cabin = pack.geometry('wheel/cabin');
    cabin.computeBoundingBox();
    const { min, max } = cabin.boundingBox!;
    // Сусідня кабіна за три з половиною метри: чужа деталь одразу розтягла б межі.
    expect([max.x - min.x, max.y - min.y, max.z - min.z].every((size) => size < 2.2)).toBe(true);
    expect(Math.abs(max.x + min.x)).toBeLessThan(0.1);
  });

  it('локація важить менше за 10 МБ', () => {
    const total = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    expect(total).toBeLessThan(10 * 1024 * 1024);
  });

  it('сітки розпаковуються цілими: числа скінченні, індекси в межах', () => {
    for (const { name } of pack.header.meshes) {
      const geometry = pack.geometry(name);
      const position = geometry.getAttribute('position');
      const index = geometry.getIndex()!;
      expect(Array.from(position.array).every(Number.isFinite), name).toBe(true);
      expect(Array.from(index.array).reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(position.count);
    }
  });

  it('кожна епоха — своє місто, і кожна вміщається в бюджет проходу', () => {
    const size = (prefix: string) => pack.header.meshes
      .filter(({ name }) => name.startsWith(prefix)).reduce((sum, { indices }) => sum + indices / 3, 0);
    const shared = size('far/') + size('wheel/frame') + size('wheel/rotor') + size('wheel/cabin') * 20;
    for (const epoch of ['now', 'then'] as const) {
      expect(size(`${epoch}/`), epoch).toBeGreaterThan(20_000);
      const { geometry } = buildFoliage(pack.header.plants[epoch], pack.header.kinds);
      expect(size(`${epoch}/`) + shared + geometry.getIndex()!.count / 3, epoch).toBeLessThan(125_000);
    }
  });

  it('шибки є лише в цілому місті, хащі — лише в занедбаному, клумби — лише в цілому', () => {
    const names = Object.keys(pack.header.kinds);
    const grows = (epoch: 'now' | 'then') => new Set(pack.header.plants[epoch].map(([kind]) => names[kind]!));
    const meshes = pack.header.meshes.map(({ name }) => name);
    expect(meshes).toContain('then/glass');
    expect(meshes).not.toContain('now/glass');
    for (const wild of ['weeds', 'dry', 'sapling']) expect([grows('now').has(wild), grows('then').has(wild)], wild).toEqual([true, false]);
    for (const tended of ['roses', 'tulips', 'hedge']) expect([grows('now').has(tended), grows('then').has(tended)], tended).toEqual([false, true]);
  });

  it('знак «Енергетика» стоїть над площею, а колесо — у початку координат', () => {
    expect(pack.header.wheel.hub).toBeGreaterThan(14);
    expect(Math.hypot(SUN.x, SUN.y, SUN.z)).toBeGreaterThan(0.9);
    for (const { at } of POINTS) {
      expect(Math.max(Math.abs(at.x - GROUND.x), Math.abs(at.z - GROUND.z))).toBeLessThan(GROUND.size * 0.46);
    }
  });

  it('трава йде останньою: її можна не домальовувати', () => {
    const names = Object.keys(pack.header.kinds);
    for (const plants of [pack.header.plants.now, pack.header.plants.then]) {
      const { geometry, woody } = buildFoliage(plants, pack.header.kinds);
      const low = plants.filter(([kind]) => LOW.has(names[kind]!)).length;
      // Три картки на дерево, дві на травинку, по шість індексів кожна.
      expect(woody).toBe((plants.length - low) * 3 * 6);
      expect(geometry.getIndex()!.count - woody).toBe(low * 2 * 6);
    }
  });
});

it('вальс тримає розмір три чверті', () => {
  const score = buildScore();
  expect(SCORE_BEATS % BEATS_PER_BAR).toBe(0);
  for (const event of score) {
    expect(event.beat).toBeGreaterThanOrEqual(0);
    expect(event.beat).toBeLessThan(SCORE_BEATS);
  }
  expect(score.map((e) => e.beat)).toEqual([...score.map((e) => e.beat)].sort((a, b) => a - b));
});
