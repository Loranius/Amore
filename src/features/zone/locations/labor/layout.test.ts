// Чи проходиться фотоательє. Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routeTo } from '../../core/route';
import { buildFoliage } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import { along, blocked, clearance, insideOut, packFrom, triangles, type Flat } from '../testkit';
import type { LaborHeader } from './index';
import { roomsOf } from '../rooms';
import { DEVELOPER, doorways, POINTS, SUN, TARGETS } from './layout';
import places from './places.json';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/labor/assets`;
const pack = packFrom<LaborHeader>(`${ASSETS}/lab.bin`);
const { roomAt } = roomsOf(places);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const EPOCHS = ['now', 'then'] as const;
const flat = { now: triangles(pack, 'now/'), then: triangles(pack, 'then/') };

describe('ательє проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const { at, reach, sees } of TARGETS) expect(() => routeTo(POINTS, point.id, at, reach, sees)).not.toThrow();
    }
    // Бланк видно від входу; до контактного аркуша й кювет треба йти.
    expect(TARGETS.map(({ at, reach, sees }) => routeTo(POINTS, 'salon', at, reach, sees).next?.id ?? null)).toEqual([null, 'studio', 'studio']);
  });

  it.each(EPOCHS)('%s: голова й плечі не чіпляють ні стін, ні меблів — ні в точках, ні дорогою', (epoch) => {
    const near = clearance(flat[epoch], 0.35, 2);
    for (const from of POINTS) {
      expect(near(from.at), from.id).toBeGreaterThan(0.55);
      // Кут ближньої площини камери — за 15 см від ока: ближчий одвірок просвічував би наскрізь.
      for (const link of from.links) {
        for (const at of along([from.at, byId.get(link)!.at])) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.18);
      }
    }
  });

  it.each(EPOCHS)('%s: провідниця сидить на вільному місці, а з кімнати в кімнату ходить дверима', (epoch) => {
    const near = clearance(flat[epoch], 0.1, 0.6);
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

  it('у темну кімнату одна дорога — дверима з приймальні', () => {
    const way = doorways(byId.get('studio')!.at, byId.get('enlarger')!.at);
    expect(way.map(({ x, z }) => [x, -z])).toEqual([[3.05, 4.55]]);
  });

  it.each(EPOCHS)('%s: кожну знахідку видно з її точки й ні з якої іншої', (epoch) => {
    for (const { id, at, reach, sees } of TARGETS) {
      for (const point of POINTS) {
        const inside = sees!.includes(point.id);
        const distance = Math.hypot(point.at.x - at.x, point.at.z - at.z);
        if (inside) expect(distance, id).toBeLessThan(reach);
        // Темна кімната тісна: до аркуша на стіні два метри, а проявник стоїть на столі просто перед нею.
        if (inside) expect(Math.hypot(distance, point.at.y - at.y), id).toBeGreaterThan(id === DEVELOPER ? 1.4 : 2);
        const hidden = blocked(flat[epoch], [point.at.x, point.at.y, point.at.z], [at.x, at.y, at.z]);
        // Крізь прохід кювету видно й від входу, та знімати звідти задалеко.
        if (inside) expect(hidden, `${id} із ${point.id}`).toBe(false);
        else expect(hidden || distance > reach, `${id} із ${point.id}`).toBe(true);
      }
    }
  });
});

describe('справа про останній кадр', () => {
  it('два докази ведуть до одного артефакта, і їхні острівці не чіпають ні одне одного, ні кювет', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    // Межа острівця рвана: шейдер відступає 3,5 м і додає щонайбільше 1,95 м, поділені на `uSeam` (тут 3,5).
    const edge = (spread: number) => spread - 3.5 + 1.95 / 3.5;
    const [a, b, c] = TARGETS;
    const apart = (p: Flat, q: Flat) => Math.hypot(p.x - q.x, p.z - q.z);
    expect(apart(a!.origin, b!.origin)).toBeGreaterThan(edge(a!.spread) + edge(b!.spread));
    for (const clue of [a!, b!]) expect(apart(clue.origin, c!.origin)).toBeGreaterThan(edge(clue.spread) + 0.6);
  });

  it('хвиля від кювет накриває ательє й вулицю за вітриною', () => {
    const { origin, spread } = TARGETS.find(({ id }) => id === DEVELOPER)!;
    for (const { id, at } of POINTS) expect(spread - Math.hypot(at.x - origin.x, at.z - origin.z), id).toBeGreaterThan(300);
  });
});

describe('стіни й меблі цілі', () => {
  it.each(EPOCHS)('%s: з жодної точки не видно виворот грані', { timeout: 30_000 }, (epoch) => {
    for (const { id, at } of POINTS) {
      const holes = insideOut(flat[epoch], [at.x, at.y, at.z]).map((hole) => hole.map((v) => v.toFixed(1)).join(', '));
      expect(holes.length ? [id, ...holes].join(' | ') : '').toBe('');
    }
  });
});

describe('ресурси ательє', () => {
  it('локація важить менше за 10 МБ разом із позиченим у міста', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...readFileSync(`${LOCATIONS}/labor/index.ts`, 'utf8').matchAll(/'\.\.\/(\w+\/assets\/\w+\.webp)\?url'/g)].map(([, path]) => path!);
    expect(borrowed.length).toBeGreaterThan(5);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
  });

  it('кожен файл теки справді комусь потрібен', () => {
    const code = readFileSync(`${LOCATIONS}/labor/index.ts`, 'utf8');
    for (const name of readdirSync(ASSETS)) expect(code, name).toContain(`./assets/${name}?url`);
  });

  it('сітки розпаковуються цілими', () => {
    for (const { name } of pack.header.meshes) {
      const geometry = pack.geometry(name);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite), name).toBe(true);
      expect(Array.from(geometry.getIndex()!.array).reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(geometry.getAttribute('position').count);
    }
  });

  it('сонце світить у вітрину, а не в глуху стіну', () => {
    expect(SUN.z).toBeGreaterThan(0.5);
    expect(SUN.y).toBeGreaterThan(0.3);
  });

  it.each(EPOCHS)('%s уміщається в бюджет проходу', (epoch) => {
    const size = (prefix: string) => pack.header.meshes.filter(({ name }) => name.startsWith(prefix)).reduce((sum, { indices }) => sum + indices / 3, 0);
    const { geometry } = buildFoliage(pack.header.plants[epoch], pack.header.kinds);
    expect(size(`${epoch}/`) + size('far/') + size('props/') + geometry.getIndex()!.count / 3).toBeLessThan(125_000);
  });
});
