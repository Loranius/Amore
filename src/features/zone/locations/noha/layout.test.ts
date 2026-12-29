// Чи проходиться коридор зі «слоновою ногою». Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routeTo } from '../../core/route';
import { MAX_ZONES } from '../../render/shaders';
import { along, blocked, clearance, insideOut, packFrom, triangles, type Flat } from '../testkit';
import type { FootHeader } from './index';
import { CREAM, POINTS, TARGETS } from './layout';
import places from './places.json';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/noha/assets`;
const pack = packFrom<FootHeader>(`${ASSETS}/noh.bin`);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const EPOCHS = ['now', 'then'] as const;
const hall = { now: triangles(pack, 'now/'), then: triangles(pack, 'then/') };
const apart = (p: Flat, q: Flat) => Math.hypot(p.x - q.x, p.z - q.z);
const corners = (name: string) => {
  const at = pack.geometry(name).getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), y: at.getY(i), z: at.getZ(i) }));
};

describe('коридор проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const { at, reach, sees } of TARGETS) expect(() => routeTo(POINTS, point.id, at, reach, sees)).not.toThrow();
    }
    expect(TARGETS.map(({ at, reach, sees }) => routeTo(POINTS, 'mouth', at, reach, sees).next?.id ?? null)).toEqual([null, 'pipes', 'pipes']);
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

  it.each(EPOCHS)('%s: провідниці вільно і сидіти, і йти навпростець', (epoch) => {
    const near = clearance(hall[epoch], 0.1, 0.6);
    for (const from of POINTS) {
      const post = from.post!;
      expect(near(post), from.id).toBeGreaterThan(0.3);
      expect(apart(post, from.at), from.id).toBeGreaterThan(1);
      for (const link of from.links) {
        for (const at of along([post, byId.get(link)!.post!])) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.12);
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

describe('справа про крем', () => {
  it('два докази ведуть до одного артефакта, і їхні острівці не чіпають ні одне одного, ні баночки', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    // Те саме, що в шейдері: 3,5 м відступу й щонайбільше 1,95 м рваного краю, поділені на `uSeam` (тут 3).
    const edge = (spread: number) => spread - 3.5 + 1.95 / 3;
    const [a, b, c] = TARGETS;
    expect(apart(a!.origin, b!.origin)).toBeGreaterThan(edge(a!.spread) + edge(b!.spread));
    for (const clue of [a!, b!]) expect(apart(clue.origin, c!.origin)).toBeGreaterThan(edge(clue.spread) + 0.6);
  });

  it('хвиля від баночки накриває весь коридор', () => {
    const { origin, spread } = TARGETS.find(({ id }) => id === CREAM)!;
    const [x0, y0, x1, y1] = places.hall as [number, number, number, number];
    for (const x of [x0, x1]) for (const y of [y0, y1]) expect(spread - 3.5 - 1.95 / 3 - apart({ x, z: -y }, origin)).toBeGreaterThan(20);
  });

  it('баночка стоїть на ящику, а напис і нігтики дивляться на гравця', () => {
    const jar = corners('props/jar').filter(({ y }) => y > 0.1);
    expect(Math.min(...jar.map(({ y }) => y))).toBeCloseTo(places.jar, 1);
    expect(Math.max(...corners('props/box').map(({ y }) => y))).toBeCloseTo(places.jar, 2);
    const [x, , z, yaw] = pack.header.labels.jar;
    const { at } = byId.get('foot')!;
    const towards = Math.atan2(at.x - x, at.z - z);
    expect(Math.cos(towards - yaw)).toBeGreaterThan(0.85);
  });

  it('сліди ведуть до баночки і не лежать під ногами в точках', () => {
    const steps = corners('props/jar').filter(({ y }) => y < 0.05);
    const closest = (to: Flat) => Math.min(...steps.map((step) => apart(step, to)));
    expect(closest(TARGETS[2]!.at)).toBeLessThan(1);
    expect(closest(byId.get('foot')!.at)).toBeLessThan(2);
    for (const { id, at } of POINTS) expect(closest(at), id).toBeGreaterThan(0.1);
  });
});

describe('коридор — той самий у двох часах', () => {
  it('стіни, колони й труби на місці: у видошукачі нічого не стрибає', () => {
    const spots = [...places.columns.map(([x, y]) => ({ x: x! - places.column / 2, z: -y! })), { x: 0, z: -12 }, { x: 6, z: -16 }, { x: 1, z: -places.nose[1]! }, ...places.valves.map((y) => ({ x: 0.55, z: -y }))];
    const [now, then] = EPOCHS.map((epoch) => clearance(hall[epoch], 0.7, 2));
    for (const at of spots) expect([now!(at), then!(at)].every((d) => d < 0.2), `${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBe(true);
  });

  it('на місці маси росте рослина в діжці, а самої маси там нема', () => {
    const { at, h } = places.foot;
    const [x, y] = at as [number, number];
    expect(pack.header.meshes.some(({ name }) => name === 'then/corium')).toBe(false);
    for (const epoch of EPOCHS) expect(clearance(hall[epoch], 0.2, h * 0.7)({ x, z: -y }), epoch).toBeLessThan(1.5);
    // Обриси маси з фотографії: широка й низька, не стовп посеред кімнати.
    const mass = corners('now/corium').filter((p) => p.y < 1 && apart(p, { x, z: -y }) < 1.6);
    const wide = Math.max(...mass.map((p) => p.x)) - Math.min(...mass.map((p) => p.x));
    expect(wide / h).toBeGreaterThan(1.8);
  });
});

describe('поверхні цілі', () => {
  it.each(EPOCHS)('%s: з жодної точки не видно виворот грані', { timeout: 30_000 }, (epoch) => {
    for (const { id, at } of POINTS) {
      const holes = insideOut(hall[epoch], [at.x, at.y, at.z]).map((hole) => hole.map((v) => v.toFixed(1)).join(', '));
      expect(holes.length ? [id, ...holes].join(' | ') : '').toBe('');
    }
  });
});

describe('ресурси коридору', () => {
  it('локація важить менше за 10 МБ разом із позиченим в інших місць', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...readFileSync(`${LOCATIONS}/noha/index.ts`, 'utf8').matchAll(/'\.\.\/(\w+\/assets\/\w+\.webp)\?url'/g)].map(([, path]) => path!);
    expect(borrowed).toHaveLength(8);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
  });

  it('кожен файл теки справді комусь потрібен', () => {
    const code = readFileSync(`${LOCATIONS}/noha/index.ts`, 'utf8');
    for (const name of readdirSync(ASSETS)) expect(code, name).toContain(`./assets/${name}?url`);
  });

  it('сітки розпаковуються цілими, і кожну вбрано', () => {
    const code = readFileSync(`${LOCATIONS}/noha/index.ts`, 'utf8');
    for (const { name } of pack.header.meshes) {
      const geometry = pack.geometry(name);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite), name).toBe(true);
      expect(Array.from(geometry.getIndex()!.array).reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(geometry.getAttribute('position').count);
      if (!name.startsWith('props/')) expect(code, name).toMatch(new RegExp(`\\b${name.split('/')[1]}: \\[`));
    }
  });

  it.each(EPOCHS)('%s уміщається в бюджет проходу', (epoch) => {
    const size = (prefix: string) => pack.header.meshes.filter(({ name }) => name.startsWith(prefix)).reduce((sum, { indices }) => sum + indices / 3, 0);
    expect(size(`${epoch}/`) + size('props/')).toBeLessThan(125_000);
  });
});
