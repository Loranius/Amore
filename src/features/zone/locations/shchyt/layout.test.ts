// Чи проходиться щит керування. Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routeTo } from '../../core/route';
import { MAX_ZONES } from '../../render/shaders';
import { along, blocked, clearance, insideOut, packFrom, triangles, type Flat } from '../testkit';
import { CELLS, type BoardHeader } from './index';
import { journal, onArc, POINTS, REMOTE, TARGETS } from './layout';
import places from './places.json';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/shchyt/assets`;
const pack = packFrom<BoardHeader>(`${ASSETS}/shc.bin`);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const EPOCHS = ['now', 'then'] as const;
const hall = { now: triangles(pack, 'now/'), then: triangles(pack, 'then/') };
const apart = (p: Flat, q: Flat) => Math.hypot(p.x - q.x, p.z - q.z);
const corners = (name: string) => {
  const at = pack.geometry(name).getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), y: at.getY(i), z: at.getZ(i) }));
};

describe('щит проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const { at, reach, sees } of TARGETS) expect(() => routeTo(POINTS, point.id, at, reach, sees)).not.toThrow();
    }
    expect(TARGETS.map(({ at, reach, sees }) => routeTo(POINTS, 'door', at, reach, sees).next?.id ?? null)).toEqual([null, 'map', 'map']);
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

describe('справа про пульт', () => {
  it('два докази ведуть до одного артефакта, і їхні острівці не чіпають ні одне одного, ні пульта', () => {
    expect(TARGETS.map((t) => t.kind)).toEqual(['clue', 'clue', 'artefact']);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    // Те саме, що в шейдері: 3,5 м відступу й щонайбільше 1,95 м рваного краю, поділені на `uSeam` (тут 3).
    const edge = (spread: number) => spread - 3.5 + 1.95 / 3;
    const [a, b, c] = TARGETS;
    expect(apart(a!.origin, b!.origin)).toBeGreaterThan(edge(a!.spread) + edge(b!.spread));
    for (const clue of [a!, b!]) expect(apart(clue.origin, c!.origin)).toBeGreaterThan(edge(clue.spread) + 0.6);
  });

  it('хвиля від пульта накриває всю залу', () => {
    const { origin, spread } = TARGETS.find(({ id }) => id === REMOTE)!;
    const [x0, y0, x1, y1] = places.hall as [number, number, number, number];
    for (const x of [x0, x1]) for (const y of [y0, y1]) expect(spread - 3.5 - 1.95 / 3 - apart({ x, z: -y }, origin)).toBeGreaterThan(20);
  });

  it('пульт стоїть на третьому пульті, а журнал спирається на другий', () => {
    const remote = corners('props/remote').filter(({ y }) => y > 0.1);
    const [from, to, front] = places.consoles[2] as [number, number, number];
    for (const { x, z } of remote) {
      const angle = (Math.atan2(x, -z) * 180) / Math.PI;
      expect(angle > from && angle < to).toBe(true);
      expect(Math.hypot(x, z)).toBeGreaterThan(front);
      expect(Math.hypot(x, z)).toBeLessThan(front + places.desk.deep);
    }
    const low = Math.min(...remote.map(({ y }) => y));
    expect(low).toBeGreaterThan(places.desk.front);
    expect(low).toBeLessThan(places.desk.back);
    const [left, right, edge] = places.consoles[1] as [number, number, number];
    expect(places.journal > left && places.journal < right).toBe(true);
    expect(Math.hypot(journal.at.x, journal.at.z)).toBeGreaterThan(edge + places.desk.deep);
    expect(journal.at.y).toBeGreaterThan(places.desk.back);
  });

  it('сліди ведуть від журналу до пульта і не лежать під ногами в точках', () => {
    const drops = corners('props/remote').filter(({ y }) => y < 0.05);
    const closest = (to: Flat) => Math.min(...drops.map((drop) => apart(drop, to)));
    expect(closest(journal.at)).toBeLessThan(2.6);
    expect(closest(TARGETS[2]!.at)).toBeLessThan(1.5);
    for (const { id, at } of POINTS) expect(closest(at), id).toBeGreaterThan(0.1);
    // Не під пультами: перед стільницею.
    for (const drop of drops) expect(Math.hypot(drop.x, drop.z)).toBeLessThan(places.consoles[2]![2]! + 0.1);
  });
});

describe('щит — той самий у двох часах', () => {
  it('пульти й панелі на місці: у видошукачі нічого не стрибає', () => {
    const spots = [...[-33, 0, 30].map((angle) => onArc(angle, places.arc.r - 0.1, 0)), onArc(-30, 14.2, 0), onArc(0, 13.95, 0), onArc(30, 13.7, 0)];
    const [now, then] = EPOCHS.map((epoch) => clearance(hall[epoch], 0.7, 2));
    for (const at of spots) expect([now!(at), then!(at)].every((d) => d < 0.2), `${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBe(true);
  });

  it('лампочки мнемотабло блимають по тих самих клітинках, що намальовані', () => {
    expect(readFileSync('tools/zone_assets/textures_shchyt.py', 'utf8')).toContain(`return board(new, ${CELLS}, draw)`);
  });
});

describe('пульти й панелі цілі', () => {
  it.each(EPOCHS)('%s: з жодної точки не видно виворот грані', { timeout: 30_000 }, (epoch) => {
    for (const { id, at } of POINTS) {
      const holes = insideOut(hall[epoch], [at.x, at.y, at.z]).map((hole) => hole.map((v) => v.toFixed(1)).join(', '));
      expect(holes.length ? [id, ...holes].join(' | ') : '').toBe('');
    }
  });
});

describe('ресурси щита', () => {
  it('локація важить менше за 10 МБ разом із позиченим в інших місць', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...readFileSync(`${LOCATIONS}/shchyt/index.ts`, 'utf8').matchAll(/'\.\.\/(\w+\/assets\/\w+\.webp)\?url'/g)].map(([, path]) => path!);
    expect(borrowed).toHaveLength(4);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
  });

  it('кожен файл теки справді комусь потрібен', () => {
    const code = readFileSync(`${LOCATIONS}/shchyt/index.ts`, 'utf8');
    for (const name of readdirSync(ASSETS)) expect(code, name).toContain(`./assets/${name}?url`);
  });

  it('сітки розпаковуються цілими, і кожну вбрано', () => {
    const code = readFileSync(`${LOCATIONS}/shchyt/index.ts`, 'utf8');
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
