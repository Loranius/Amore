// Чи проходиться центр Прип'яті. Ресурси читаються справжні — ті самі файли,
// що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildScore, BEATS_PER_BAR, SCORE_BEATS } from '../../audio/score';
import { placeholderContent } from '../../content/source';
import { FINDINGS } from '../../content/texts';
import { guideSpot, routeTo } from '../../core/route';
import { readPack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import { GROUND, POINTS, SUN, TARGETS } from './layout';

const ASSETS = 'src/features/zone/locations/pripyat/assets';
const raw = gunzipSync(readFileSync(`${ASSETS}/city.bin`));
const pack = readPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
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

  it('пес теж стоїть не в стіні', () => {
    for (const point of POINTS) {
      for (const link of point.links) {
        const dog = guideSpot(point.at, byId.get(link)!.at);
        expect(blocked(dog.x, dog.z), `${point.id} → ${link}`).toBe(false);
      }
    }
  });

  it('дерева й кущі не ростуть там, де стоять ноги', () => {
    const low = ['grass', 'weeds', 'dry', 'flowers'];
    const names = Object.keys(pack.header.kinds);
    for (const [kind, x, , z] of pack.header.plants) {
      if (low.includes(names[kind]!)) continue;
      for (const { id, at } of POINTS) expect(Math.hypot(x - at.x, z - at.z), id).toBeGreaterThan(2);
    }
  });
});

describe('справа', () => {
  it('два докази ведуть до одного артефакта', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
  });

  it('спогад відкриває лише артефакт, а слова є в кожної знахідки', async () => {
    const { memories } = await placeholderContent.load();
    for (const target of TARGETS) {
      expect(memories.has(target.id), target.id).toBe(target.kind === 'artefact');
      expect(FINDINGS[target.id]?.after.length, target.id).toBeGreaterThan(0);
    }
  });
});

describe('ресурси', () => {
  it('локація важить менше за 10 МБ', () => {
    const total = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    expect(total).toBeLessThan(10 * 1024 * 1024);
  });

  it('сітки розпаковуються цілими: числа скінченні, індекси в межах', () => {
    let triangles = 0;
    for (const { name } of pack.header.meshes) {
      const geometry = pack.geometry(name);
      const position = geometry.getAttribute('position');
      const index = geometry.getIndex()!;
      expect(Array.from(position.array).every(Number.isFinite), name).toBe(true);
      expect(Array.from(index.array).reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(position.count);
      triangles += index.count / 3;
    }
    // Разом із двадцятьма кабінами це той бюджет, що телефон тримає двічі за кадр.
    expect(triangles).toBeLessThan(80_000);
  });

  it('знак «Енергетика» стоїть над площею, а колесо — у початку координат', () => {
    expect(pack.header.wheel.hub).toBeGreaterThan(14);
    expect(Math.hypot(SUN.x, SUN.y, SUN.z)).toBeGreaterThan(0.9);
    for (const { at } of POINTS) {
      expect(Math.max(Math.abs(at.x - GROUND.x), Math.abs(at.z - GROUND.z))).toBeLessThan(GROUND.size * 0.46);
    }
  });

  it('трава йде останньою: її можна не домальовувати', () => {
    const { geometry, woody } = buildFoliage(pack.header.plants, pack.header.kinds);
    const low = ['grass', 'weeds', 'dry', 'flowers'];
    const names = Object.keys(pack.header.kinds);
    const grass = pack.header.plants.filter(([kind]) => low.includes(names[kind]!)).length;
    // Три картки на дерево, дві на травинку, по шість індексів кожна.
    expect(woody).toBe((pack.header.plants.length - grass) * 3 * 6);
    expect(geometry.getIndex()!.count - woody).toBe(grass * 2 * 6);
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
