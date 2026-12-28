// Чи проходиться двір біля четвертого блока. Ресурси — ті самі файли, що їдуть на телефон.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routeTo } from '../../core/route';
import { LOW } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import { along, blocked, clearance, insideOut, packFrom, triangles, type Flat, type Triangle } from '../testkit';
import type { ReactorHeader } from './index';
import { LOG, PASSPORT, PERFUME, POINTS, TARGETS } from './layout';
import places from './places.json';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/reaktor/assets`;
const pack = packFrom<ReactorHeader>(`${ASSETS}/rea.bin`);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const EPOCHS = ['now', 'then'] as const;
const things = triangles(pack, 'props/');
const yard = { now: [...triangles(pack, 'now/'), ...things], then: [...triangles(pack, 'then/'), ...things] };
const apart = (p: Flat, q: Flat) => Math.hypot(p.x - q.x, p.z - q.z);
const facingEye = ([x, , z, yaw]: readonly [number, number, number, number], eye: Flat) => Math.cos(Math.atan2(eye.x - x, eye.z - z) - yaw);
/** Наскільки високо стоїть світ у точці плану: найвище місце граней, що її накривають. */
function height(scene: readonly Triangle[], x: number, north: number): number {
  let top = 0;
  for (const [a, b, c] of scene) {
    const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(area) < 1e-6) continue;
    const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (-north - a[2])) / area;
    const v = ((b[0] - a[0]) * (-north - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
    if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
  }
  return top;
}

describe('двір проходиться', () => {
  it('переходи двобічні, і до кожної знахідки є дорога з кожної точки', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
      for (const { at, reach, sees } of TARGETS) expect(() => routeTo(POINTS, point.id, at, reach, sees)).not.toThrow();
    }
    expect(TARGETS.map(({ at, reach, sees }) => routeTo(POINTS, 'plaza', at, reach, sees).next?.id ?? null)).toEqual([null, 'annex', 'buttress']);
  });

  it.each(EPOCHS)('%s: голова й плечі нічого не чіпляють — ні в точках, ні дорогою', (epoch) => {
    const near = clearance(yard[epoch], 0.45, 2);
    for (const from of POINTS) {
      expect(near(from.at), from.id).toBeGreaterThan(0.8);
      for (const link of from.links) {
        for (const at of along([from.at, byId.get(link)!.at], 0.4)) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.4);
      }
    }
  });

  it.each(EPOCHS)('%s: провідниці вільно і сидіти, і йти навпростець', (epoch) => {
    const near = clearance(yard[epoch], 0.2, 0.6);
    for (const from of POINTS) {
      const post = from.post!;
      expect(near(post), from.id).toBeGreaterThan(0.4);
      expect(apart(post, from.at), from.id).toBeGreaterThan(1.4);
      for (const link of from.links) {
        for (const at of along([post, byId.get(link)!.post!], 0.4)) expect(near(at), `${from.id} → ${link}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeGreaterThan(0.25);
      }
    }
  });

  it('дерева не стоять ні на дорозі, ні перед блоком із воріт', () => {
    const names = Object.keys(pack.header.kinds);
    const trees = pack.header.plants.then.filter(([kind]) => !LOW.has(names[kind]!) && names[kind] !== 'hedge').map(([, x, , z]) => ({ x, z }));
    expect(trees.length).toBeGreaterThan(40);
    const near = (at: Flat) => Math.min(...trees.map((tree) => apart(tree, at)));
    for (const from of POINTS) {
      for (const link of from.links) for (const at of along([from.at, byId.get(link)!.at], 1)) expect(near(at), `${from.id} → ${link}`).toBeGreaterThan(2);
    }
    for (const at of along([byId.get('vault')!.at, { x: places.block.x, z: -places.block.y1 }], 1)) expect(near(at)).toBeGreaterThan(4);
  });

  it.each(EPOCHS)('%s: кожну знахідку видно з її точки, і до неї можна дотягтись', (epoch) => {
    const scene = triangles(pack, `${epoch}/`);
    for (const { id, at, reach, sees } of TARGETS) {
      for (const point of sees!.map((name) => byId.get(name)!)) {
        expect(apart(point.at, at), id).toBeLessThan(reach);
        expect(apart(point.at, at), id).toBeGreaterThan(3);
        expect(blocked(scene, [point.at.x, point.at.y, point.at.z], [at.x, at.y, at.z]), id).toBe(false);
      }
    }
  });
});

describe('справа про парфум', () => {
  it('два докази ведуть до одного артефакта, і їхні острівці не чіпають ні одне одного, ні парфуму, ні самого блока', () => {
    expect(TARGETS.map((t) => [t.id, t.kind])).toEqual([[LOG, 'clue'], [PASSPORT, 'clue'], [PERFUME, 'artefact']]);
    expect(TARGETS.length).toBeLessThanOrEqual(MAX_ZONES);
    // Те саме, що в шейдері: 3,5 м відступу й щонайбільше 1,95 м рваного краю.
    const edge = (spread: number) => spread - 3.5 + 1.95;
    const [a, b, c] = TARGETS;
    expect(apart(a!.origin, b!.origin)).toBeGreaterThan(edge(a!.spread) + edge(b!.spread));
    for (const clue of [a!, b!]) {
      expect(apart(clue.origin, c!.origin)).toBeGreaterThan(edge(clue.spread) + 3);
      expect(places.wall.x - clue.origin.x).toBeGreaterThan(edge(clue.spread));
    }
  });

  it('хвиля від флакона накриває все, що є в обох світах', () => {
    const { origin, spread } = TARGETS.find(({ id }) => id === PERFUME)!;
    const far = Math.max(...yard.now.flat().map(([x, y, z]) => Math.hypot(x - origin.x, y - origin.y, z - origin.z)));
    expect(spread - 3.5 - 1.95).toBeGreaterThan(far);
  });

  it('флакон стоїть на столі, а папери дивляться на того, хто їх знімає', () => {
    const at = pack.geometry('props/perfume').getAttribute('position');
    const heights = Array.from({ length: at.count }, (_, i) => at.getY(i));
    expect(Math.min(...heights)).toBeCloseTo(places.top, 2);
    expect(Math.max(...heights) - places.top).toBeGreaterThan(0.5);
    const { jar, card, sheet } = pack.header.labels;
    for (const [label, point] of [[jar, 'buttress'], [card, 'plaza'], [sheet, 'annex']] as const) expect(facingEye(label, byId.get(point)!.at), point).toBeGreaterThan(0.95);
  });
});

describe('блок — той самий, що й насправді', () => {
  const { arch, wall, block, stack } = places;

  it('сьогодні: стіна саркофага нижча за опору, опора — за арку, а від воріт до стіни — вільна зала', () => {
    const { now } = yard;
    const west = height(now, wall.x + 1, 60);
    expect(west).toBeGreaterThan(wall.top);
    expect(height(now, (arch.x0 + arch.x1) / 2 - 20, arch.y)).toBeGreaterThan(90);
    const steps = [102, 113, 125].map((north) => Math.max(...now.flat().filter(([x, , z]) => x > 60 && x < 80 && Math.abs(-z - north) < 7).map(([, y]) => y)));
    expect(steps[0]!).toBeGreaterThan(steps[2]!);
  });

  it('тоді: дах блока, реакторна зала й труба — на висотах із моделі', () => {
    const { then } = yard;
    expect(height(then, block.x + 3, 60)).toBeCloseTo(block.top, 0);
    expect(height(then, 80, 57)).toBeCloseTo(71.5, 0);
    expect(height(then, stack[0]!, stack[1]!)).toBeCloseTo(150.4, 0);
    expect(pack.header.meshes.some(({ name }) => name === 'then/form' || name === 'then/rust')).toBe(false);
  });

  it('стіна машзалу на місці в обох часах: у видошукачі вона не стрибає', () => {
    for (const epoch of EPOCHS) {
      for (const [x, height, north] of [[-30, 20, places.south], [10, 15, 24]] as const) {
        expect(blocked(yard[epoch], [x, height, -north - 6], [x, height, -north - 0.6]), `${epoch}: перед стіною, ${x}`).toBe(false);
        expect(blocked(yard[epoch], [x, height, -north - 0.6], [x, height, -north + 0.6]), `${epoch}: стіна, ${x}`).toBe(true);
      }
    }
  });
});

describe('поверхні цілі', () => {
  it.each(EPOCHS)('%s: з жодної точки не видно виворот грані', { timeout: 60_000 }, (epoch) => {
    for (const { id, at } of POINTS) {
      const holes = insideOut(yard[epoch], [at.x, at.y, at.z]).map((hole) => hole.map((v) => v.toFixed(1)).join(', '));
      expect(holes.length ? [id, ...holes].join(' | ') : '').toBe('');
    }
  });
});

describe('ресурси двору', () => {
  it('локація важить менше за 10 МБ разом із позиченим в інших місць', () => {
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...readFileSync(`${LOCATIONS}/reaktor/index.ts`, 'utf8').matchAll(/'\.\.\/(\w+\/assets\/\w+\.webp)\?url'/g)].map(([, path]) => path!);
    expect(borrowed).toHaveLength(7);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
  });

  it('кожен файл теки справді комусь потрібен', () => {
    const code = readFileSync(`${LOCATIONS}/reaktor/index.ts`, 'utf8');
    for (const name of readdirSync(ASSETS)) expect(code, name).toContain(`./assets/${name}?url`);
  });

  it('сітки розпаковуються цілими, і кожну вбрано', () => {
    const code = readFileSync(`${LOCATIONS}/reaktor/index.ts`, 'utf8');
    for (const { name } of pack.header.meshes) {
      const geometry = pack.geometry(name);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite), name).toBe(true);
      expect(Array.from(geometry.getIndex()!.array).reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(geometry.getAttribute('position').count);
      if (!name.startsWith('props/')) expect(code, name).toMatch(new RegExp(`\\b${name.split('/')[1]}: \\[`));
    }
  });

  it.each(EPOCHS)('%s: трикутників не більше, ніж тягне телефон за один прохід', (epoch) => {
    const solid = pack.header.meshes.filter(({ name }) => name.startsWith(`${epoch}/`) || name.startsWith('props/')).reduce((sum, { indices }) => sum + indices / 3, 0);
    const names = Object.keys(pack.header.kinds);
    const green = epoch === 'then' ? pack.header.plants.then.reduce((sum, [kind]) => sum + (LOW.has(names[kind]!) ? 4 : 6), 0) : 0;
    expect(solid + green).toBeLessThan(125_000);
  });
});
