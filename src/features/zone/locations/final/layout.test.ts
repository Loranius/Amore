// Вечір на площі: чи видно кожен кадр, чи лишається відкритим колесо й чи
// вміщається все в телефон. Місто перевіряє `pripyat/layout.test.ts`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OWN_FRAME } from '../../core/darkroom';
import { placeholderContent } from '../../content/source';
import { buildFoliage, LOW } from '../../render/foliage';
import { MAX_ZONES } from '../../render/shaders';
import type { CityHeader } from '../pripyat';
import { packFrom } from '../testkit';
import { cornersOf, FRAME, hangings, LAST, POINTS, ROOM, type Hanging } from './layout';
import places from './places.json';
import { buildCards, buildRigging, SHEET } from './rigging';

const LOCATIONS = 'src/features/zone/locations';
const ASSETS = `${LOCATIONS}/final/assets`;
const pack = packFrom<CityHeader>(`${LOCATIONS}/pripyat/assets/city.bin`);
const byId = new Map(POINTS.map((point) => [point.id, point]));
const some = (count: number) => Array.from({ length: count }, (_, i) => `frame-${i}`);
const COUNTS = [1, 2, 5, 14, 17, ROOM];

/** Куди дивиться око: кут по горизонту й по вертикалі, радіани. */
function seen(hanging: Hanging) {
  const { at } = byId.get(hanging.point)!;
  const ways = cornersOf(hanging).map(({ x, y, z }) => [Math.atan2(x - at.x, -(z - at.z)), Math.atan2(y - at.y, Math.hypot(x - at.x, z - at.z))] as const);
  const [[left, top], [right, bottom]] = ways as [readonly [number, number], readonly [number, number]];
  return { left, right, top, bottom };
}

describe('дорога до колеса', () => {
  it('переходи двобічні, точка запалює свою зону, і кожен крок наближає до колеса', () => {
    for (const point of POINTS) for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
    expect(POINTS.length).toBeLessThanOrEqual(MAX_ZONES);
    expect(POINTS.at(-1)!.id).toBe(LAST);
    const ways = POINTS.map(({ at }) => Math.hypot(at.x, at.z));
    expect(ways).toEqual([...ways].sort((a, b) => b - a));
  });

  it('ні стовпчики, ні мотузки, ні дерева не стоять на дорозі', () => {
    const names = Object.keys(pack.header.kinds);
    const things = [
      ...places.poles.flat().map(([x, y]) => [x!, -y!] as const),
      ...places.ropes.flat().map(([x, y]) => [x!, -y!] as const),
      ...pack.header.plants.then.filter(([kind]) => !LOW.has(names[kind]!)).map(([, x, , z]) => [x, z] as const),
    ];
    let closest = Infinity;
    for (const [i, { at }] of POINTS.entries()) {
      const to = POINTS[i + 1]?.at ?? at;
      const length = Math.hypot(to.x - at.x, to.z - at.z) || 1;
      for (let d = 0; d <= length; d += 0.25) {
        const x = at.x + ((to.x - at.x) * d) / length, z = at.z + ((to.z - at.z) * d) / length;
        closest = Math.min(closest, ...things.map(([px, pz]) => Math.hypot(px - x, pz - z)));
      }
    }
    expect(closest).toBeGreaterThan(0.9);
  });
});

describe('кадри на мотузках', () => {
  it.each(COUNTS)('%i кадрів: кожен має своє місце в аркуші й висить лицем до точки', (count) => {
    const hung = hangings(some(count));
    expect(hung.map(({ id }) => id)).toEqual(some(count));
    expect(new Set(hung.map(({ cell }) => cell)).size).toBe(count);
    expect(Math.max(...hung.map(({ cell }) => cell))).toBeLessThan(SHEET.columns * SHEET.rows);
    for (const { point, at, yaw } of hung) {
      const eye = byId.get(point)!.at;
      const distance = Math.hypot(eye.x - at.x, eye.z - at.z);
      expect(distance).toBeGreaterThan(2.3);
      expect(distance).toBeLessThan(3.2);
      expect((Math.sin(yaw) * (eye.x - at.x) + Math.cos(yaw) * (eye.z - at.z)) / distance).toBeGreaterThan(0.999);
    }
  });

  it.each(COUNTS)('%i кадрів: читаються зліва направо й не налазять один на одного', (count) => {
    const hung = hangings(some(count));
    for (const point of ['early', 'late']) {
      const frames = hung.filter((one) => one.point === point).map(seen);
      for (const frame of frames) {
        expect(frame.right).toBeGreaterThan(frame.left);
        expect(frame.top).toBeGreaterThan(frame.bottom);
      }
      for (const [i, a] of frames.entries()) {
        for (const b of frames.slice(i + 1)) {
          expect(a.right < b.left || b.right < a.left || a.bottom > b.top || b.bottom > a.top).toBe(true);
          // Наступний — праворуч у тому ж ряду або в нижчому.
          expect(b.left > a.right || b.top < a.bottom).toBe(true);
        }
      }
    }
  });

  it('пальцеві є куди влучити: найменший кадр на екрані — понад 44 пікселі завширшки', () => {
    // Екран iPhone 15 заввишки 852, поле зору по вертикалі — щонайбільше 70°.
    const perRadian = 852 / 2 / Math.tan((35 * Math.PI) / 180);
    for (const frame of hangings(some(ROOM)).map(seen)) expect((frame.right - frame.left) * perRadian).toBeGreaterThan(44);
  });

  it('уміщаються всі спогади, вся плівка і її кадр', async () => {
    const { memories, roll } = await placeholderContent.load();
    expect(() => hangings([...memories.keys(), ...roll.map(({ id }) => id), OWN_FRAME])).not.toThrow();
    expect(() => hangings(some(ROOM + 1))).toThrow();
  });
});

describe('ресурси вечора', () => {
  it('разом із позиченим у міста — менше за 10 МБ, і нічого зайвого', () => {
    const code = readFileSync(`${LOCATIONS}/final/index.ts`, 'utf8');
    for (const name of readdirSync(ASSETS)) expect(code, name).toContain(`./assets/${name}?url`);
    const own = readdirSync(ASSETS).reduce((sum, name) => sum + statSync(`${ASSETS}/${name}`).size, 0);
    const borrowed = [...code.matchAll(/'\.\.\/(\w+\/assets\/[\w-]+\.\w+)\?url'/g)].map(([, path]) => path!);
    expect(borrowed.length).toBeGreaterThan(10);
    expect(own + borrowed.reduce((sum, path) => sum + statSync(`${LOCATIONS}/${path}`).size, 0)).toBeLessThan(10 * 1024 * 1024);
  });

  it('уміщається в бюджет проходу', () => {
    const size = (prefix: string) => pack.header.meshes.filter(({ name }) => name.startsWith(prefix)).reduce((sum, { indices }) => sum + indices / 3, 0);
    const { geometry } = buildFoliage(pack.header.plants.then, pack.header.kinds);
    const rigging = buildRigging(places.poles, places.ropes);
    const { photos, rims } = buildCards(hangings(some(ROOM)));
    const own = [rigging.geometry, photos, rims].reduce((sum, one) => sum + one.getAttribute('position').count / 3, 0);
    expect(own + rigging.halos.length * 2 + size('then/') + size('far/') + size('wheel/frame') + size('wheel/rotor') + size('wheel/cabin') * 20 + geometry.getIndex()!.count / 3).toBeLessThan(125_000);
  });

  it('картка в аркуші й на мотузці має ту саму форму', () => {
    expect(FRAME.width / FRAME.height).toBeCloseTo(SHEET.width / SHEET.height, 3);
  });
});
