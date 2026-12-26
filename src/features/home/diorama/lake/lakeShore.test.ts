import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildCrystalGround } from '@/features/home/crystal3d/v2/sanctuary/crystalGround';
import { portalCameraFrame } from '@/features/home/crystal3d/scene/portalScene';
import { DIORAMA_FRAME_HEIGHT } from '../dioramaStyle';
import { TREE_LINE, buildLakeShore } from './lakeForest';
import { buildLakeFog } from './lakeMaterials';
import { LAKE_CLEAR, LAKE_DEPTH, LAKE_DRAW_CALLS, LAKE_TRIANGLES, buildLakeIsle } from './lakeGeometry';
import { LAKE_PAINT } from './lakePalette';
import { LAKE_WEDGES, buildMountains, lakeShoreLand, wedgeOf } from './lakeRange';

// ============================================================
// Гори й ліс довкола озера (ADR-0282, ADR-0292). Власник, 2026-12-26:
// «хочеться більш деталізовий фон, гори і дерева». Тести тримають те, що
// робить берег справжнім: гребені, сніг у кулуарах, ліс на схилі, — і те,
// чого це коштує телефонові.
// ============================================================

const SEED = '2022-12-26';
const SEEDS = [SEED, '1990-03-14', '2019-07-01'];
const R = 1.3;
const WATER = -R * LAKE_DEPTH;

type Mesh = { positions: Float32Array };
const each = (wedges: readonly Mesh[], see: (x: number, y: number, z: number, wedge: number, v: number) => void) => {
  wedges.forEach(({ positions }, w) => {
    for (let v = 0; v < positions.length / 3; v += 1) see(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!, w, v);
  });
};

const mountains = buildMountains(SEED, WATER);
const forest = buildLakeShore(SEED, WATER);
const land = lakeShoreLand(SEED, WATER);
const layers = [['гори', mountains.near.wedges], ['хребет', mountains.far.wedges], ['ліс', forest]] as const;

describe('далекий берег', () => {
  it.each(layers)('%s — з усіх боків: жоден клин не порожній і кожен лежить у своєму секторі', (_, wedges) => {
    expect(wedges).toHaveLength(LAKE_WEDGES);
    for (const { positions } of wedges) expect(positions.length).toBeGreaterThan(0);
    each(wedges, (x, _y, z, w) => {
      const middle = ((w + 0.5) / LAKE_WEDGES) * Math.PI * 2;
      const away = Math.acos(Math.min(1, (x * Math.cos(middle) + z * Math.sin(middle)) / Math.hypot(x, z)));
      // Гілка чи зсунута вершина сітки може трохи заступити за межу.
      expect(away).toBeLessThan(Math.PI / LAKE_WEDGES + 0.03);
    });
  });

  it.each(layers)('%s — далі за найдальшу камеру: між нею й островом лише вода', (_, wedges) => {
    let nearest = Infinity;
    each(wedges, (x, _y, z) => { nearest = Math.min(nearest, Math.hypot(x, z)); });
    expect(nearest).toBeGreaterThan(LAKE_CLEAR);
  });

  it('вершини не сягають лічильника: у кадрі головної над ними лишається небо', () => {
    // Обрій головної — на 24% висоти, низ лічильника — на 7%: між ними
    // 0.17 висоти кадру, тобто 0.13 тангенса кута над обрієм (fov 42°).
    for (const seed of SEEDS) {
      const { near, far } = buildMountains(seed, WATER);
      let top = 0;
      each([...near.wedges, ...far.wedges, ...buildLakeShore(seed, WATER)], (x, y, z) => { top = Math.max(top, (y - WATER) / Math.hypot(x, z)); });
      expect(top, seed).toBeLessThan(0.135);
      expect(top, seed).toBeGreaterThan(0.09);
    }
  });

  it('підніжжя гір — під водою: берег без щілини', () => {
    let edge = Infinity;
    each(mountains.near.wedges, (x, y, z) => { if (Math.hypot(x, z) < mountains.near.radius + 0.5) edge = Math.min(edge, WATER - y); });
    expect(edge).toBeGreaterThan(0);
  });

  it('детермінований: та сама дата — той самий берег, інша — інший', () => {
    expect(buildMountains(SEED, WATER).near.wedges[3]!.positions).toEqual(mountains.near.wedges[3]!.positions);
    expect(buildLakeShore(SEED, WATER)[3]!.positions).toEqual(forest[3]!.positions);
    expect(buildLakeShore('1990-03-14', WATER)[3]!.positions).not.toEqual(forest[3]!.positions);
    for (const [, wedges] of layers) for (const { positions } of wedges) expect(positions.every(Number.isFinite)).toBe(true);
  });
});

describe('гори деталізовані (ADR-0292)', () => {
  const BINS = 1440;
  /** Обрис проти неба: найвищий кут у кожній чверті градуса, по ребрах граней. */
  const skyline = (wedges: readonly Mesh[]) => {
    const line = new Float64Array(BINS);
    for (const { positions } of wedges) {
      for (let t = 0; t < positions.length; t += 9) {
        const corner = [0, 3, 6].map((k) => {
          const [x, y, z] = [positions[t + k]!, positions[t + k + 1]!, positions[t + k + 2]!];
          return [(Math.atan2(z, x) / (Math.PI * 2) + 1) * BINS, (y - WATER) / Math.hypot(x, z)] as const;
        });
        for (let k = 0; k < 3; k += 1) {
          let [from, to] = [corner[k]!, corner[(k + 1) % 3]!];
          if (from[0] > to[0]) [from, to] = [to, from];
          if (to[0] - from[0] > BINS / 2) continue;
          for (let bin = Math.ceil(from[0]); bin <= to[0]; bin += 1) {
            const at = from[1] + ((to[1] - from[1]) * (bin - from[0])) / (to[0] - from[0] || 1);
            line[bin % BINS] = Math.max(line[bin % BINS]!, at);
          }
        }
      }
    }
    return line;
  };
  /** Скільки разів обрис помітно (≥ 2–3 пікселі телефона) міняє напрям. */
  const turns = (line: Float64Array) => {
    let count = 0;
    let way = 1;
    let peak = line[0]!;
    for (const y of line) {
      if ((y - peak) * way > 0) peak = y;
      else if (Math.abs(y - peak) > 0.0022) { count += 1; way = -way; peak = y; }
    }
    return count;
  };

  it('обрис гір ламається гребенями, а не тягнеться двома-трьома схилами', () => {
    // Телефон бачить близько 20°, вісімнадцяту частку кола. До ADR-0292 на
    // неї припадало 5 зламів у ближчого ряду й 4 у хребта; тепер по 14.
    expect(turns(skyline(mountains.near.wedges)) / 18).toBeGreaterThan(10);
    expect(turns(skyline(mountains.far.wedges)) / 18).toBeGreaterThan(10);
  });

  it('сніг лежить цілими гранями', () => {
    for (const { wedges } of [mountains.near, mountains.far]) {
      const kinds = new Set<number>();
      for (const { snow } of wedges) {
        for (let t = 0; t < snow.length; t += 3) {
          kinds.add(snow[t]!);
          if (snow[t + 1] !== snow[t] || snow[t + 2] !== snow[t]) throw new Error('грань зафарбовано наполовину');
        }
      }
      expect([...kinds].sort()).toEqual([0, 1]);
    }
  });

  it('на одній висоті сніг лежить у кулуарах, а гребені голі', () => {
    const deep = { snow: [0, 0], bare: [0, 0] };
    for (const { positions, snow } of mountains.near.wedges) {
      for (let t = 0; t < snow.length / 3; t += 1) {
        const at = (c: number) => (positions[t * 9 + c]! + positions[t * 9 + 3 + c]! + positions[t * 9 + 6 + c]!) / 3;
        const h = (at(1) - mountains.near.base) / mountains.near.height;
        if (h < 0.35 || h > 0.5) continue;
        const side = snow[t * 3] === 1 ? deep.snow : deep.bare;
        side[0]! += land.at(at(0), at(2)).hollow;
        side[1]! += 1;
      }
    }
    expect(deep.snow[1]).toBeGreaterThan(200);
    expect(deep.bare[1]).toBeGreaterThan(200);
    expect(deep.snow[0]! / deep.snow[1]! - deep.bare[0]! / deep.bare[1]!).toBeGreaterThan(0.12);
  });
});

describe('ліс (ADR-0292)', () => {
  /** Стовбури: найнижча точка кожного — корінь дерева. */
  const roots: { x: number; y: number; z: number }[] = [];
  for (const { positions, paint } of forest) {
    // Стовбур ялини й сосни — трикутна призма: шість граней поспіль.
    for (let t = 0; t < paint.length / 3; t += 1) {
      if (paint[t * 3] !== LAKE_PAINT.trunk || (t > 0 && paint[t * 3 - 3] === LAKE_PAINT.trunk)) continue;
      const of = (c: number) => Array.from({ length: 18 }, (_, v) => positions[t * 9 + v * 3 + c]!);
      roots.push({ x: of(0)[0]!, y: Math.min(...of(1)), z: of(2)[0]! });
    }
  }

  it('кожне дерево стоїть на своїй землі: не висить і не тоне', () => {
    expect(roots.length).toBeGreaterThan(1200);
    for (const { x, y, z } of roots) {
      const ground = land.at(x, z).y;
      expect(ground).toBeGreaterThan(WATER);
      expect(ground - y).toBeGreaterThan(-0.05);
      expect(ground - y).toBeLessThan(0.75);
    }
  });

  it('піднімається схилом до межі лісу, а не стоїть рядком при воді', () => {
    const up = roots.map(({ y }) => (y - WATER) / land.height);
    expect(up.filter((h) => h > 0.15).length).toBeGreaterThan(250);
    expect(Math.max(...up)).toBeLessThan(TREE_LINE + 0.05);
  });

  it('біля води ростуть різні породи, лежать валуни, і купки чергуються з прогалинами', () => {
    const paints = new Set(forest.flatMap(({ paint }) => [...paint]));
    for (const slot of [LAKE_PAINT.pine, LAKE_PAINT.trunk, LAKE_PAINT.grass, LAKE_PAINT.stone]) expect(paints.has(slot)).toBe(true);
    // Лише при воді: скільки дерев на кожні 2°.
    const bank = new Array<number>(180).fill(0);
    for (const { x, z } of roots) if (Math.hypot(x, z) < land.radius + 13) bank[Math.floor(((Math.atan2(z, x) / (Math.PI * 2) + 1) % 1) * 180) % 180]! += 1;
    expect(bank.filter((n) => n <= 1).length).toBeGreaterThan(8);
    expect(bank.filter((n) => n >= 4).length).toBeGreaterThan(20);
  });

  it('клин дерева — той, у якому воно стоїть', () => {
    expect(wedgeOf(90, 1)).toBe(0);
    expect(wedgeOf(90, -1)).toBe(LAKE_WEDGES - 1);
    expect(wedgeOf(-90, 1)).toBe(LAKE_WEDGES / 2 - 1);
  });
});

describe('вартість', () => {
  const spheres = new Map(SEEDS.map((seed) => {
    const { near, far } = buildMountains(seed, WATER);
    return [seed, [...near.wedges, ...far.wedges, ...buildLakeShore(seed, WATER)].map(({ positions }) => {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3));
      g.computeBoundingSphere();
      return { sphere: g.boundingSphere!, triangles: positions.length / 9 };
    })] as const;
  }));
  /** Що справді малюється з такого погляду: ті самі сфери й піраміда, що в three. */
  const inFrame = (seed: string, aspect: number, turn: number) => {
    const frame = portalCameraFrame(aspect, R, DIORAMA_FRAME_HEIGHT);
    const camera = new THREE.PerspectiveCamera(frame.fov, aspect, 0.1, 400);
    const target = new THREE.Vector3(...frame.target);
    camera.position.set(...frame.position).sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const pyramid = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const all = spheres.get(seed)!;
    return { all, seen: all.filter(({ sphere }) => pyramid.intersectsSphere(sphere)) };
  };
  const sum = (list: { triangles: number }[]) => list.reduce((n, { triangles }) => n + triangles, 0);
  /** Купол неба 48×32, коло води 96, площина тіні, ранковий туман, острів і друзи. */
  const fixed = (seed: string) => 48 * 2 * 31 + 96 + 2 + buildLakeFog(R).getAttribute('position').count / 3 + buildLakeIsle('crystal', seed, R, 'winter').positions.length / 9 + buildCrystalGround(seed, R, 24).positions.length / 9;

  it('телефон малює лише клини в кадрі й укладається в оголошений бюджет', () => {
    let most = 0;
    let calls = 0;
    for (const seed of SEEDS) {
      const rest = fixed(seed);
      for (let k = 0; k < 24; k += 1) {
        const { all, seen } = inFrame(seed, 412 / 915, (k / 24) * Math.PI * 2);
        most = Math.max(most, sum(seen) + rest);
        calls = Math.max(calls, seen.length + 7);
        expect(sum(seen)).toBeLessThan(sum(all) * 0.3);
      }
    }
    expect(most).toBeLessThanOrEqual(LAKE_TRIANGLES);
    expect(most).toBeGreaterThan(LAKE_TRIANGLES * 0.8);
    expect(calls).toBe(LAKE_DRAW_CALLS);
  });

  it('широкий екран — не більш як удвічі дорожчий', () => {
    for (let k = 0; k < 12; k += 1) {
      const { seen } = inFrame(SEED, 1.8, (k / 12) * Math.PI * 2);
      expect(sum(seen) + fixed(SEED)).toBeLessThan(LAKE_TRIANGLES * 2);
    }
  });
});
