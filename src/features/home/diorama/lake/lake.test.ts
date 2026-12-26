import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { unit } from '@/engine/species/crystalV2/hash';
import { TREE_FORM_LEAVES, TREE_PALETTES } from '@/features/home/crystal3d/treeV2/treeV2Materials';
import { treeIslandGround } from '@/features/home/crystal3d/treeV2/treeIsland';
import { buildCrystalGround, druseAt } from '@/features/home/crystal3d/v2/sanctuary/crystalGround';
import { PORTAL_GROUND_Y, portalCameraFrame } from '@/features/home/crystal3d/scene/portalScene';
import { DIORAMA_PALETTES } from '../dioramaStyle';
import { LAKE_CLEAR, LAKE_DEPTH, LAKE_DRAW_CALLS, LAKE_TRIANGLES, buildLakeIsle, buildLakeShore, buildMountains, type LakeSpecies } from './lakeGeometry';
import { createLakeSkyMaterial } from './lakeMaterials';
import { lakeMirrorOf } from './lakeMirror';
import { LAKE_LAND, LAKE_PAINT, LAKE_PAINTS, LAKE_SKY, lakeBackdrop } from './lakePalette';

// ============================================================
// Гірське озеро навколо кристала й дерева (ADR-0282). Тести тримають те,
// що видно оком: гори з усіх боків, нічого між камерою й островом, острів
// справді стоїть у воді, герой — на землі, а не в ній, і жодного
// фіолетового в сцені.
// ============================================================

const SEED = '2022-12-26';
const SEEDS = [SEED, '1990-03-14', '2019-07-01'];
const R = 1.3;
const WATER = -R * LAKE_DEPTH;
const THEMES = ['dark', 'light'] as const;
const SPECIES: LakeSpecies[] = ['crystal', 'tree'];

const each = (positions: Float32Array, see: (x: number, y: number, z: number, v: number) => void) => {
  for (let v = 0; v < positions.length / 3; v += 1) see(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!, v);
};

describe('далекий берег', () => {
  const far = [
    ['гори', buildMountains(SEED, WATER).near.positions],
    ['хребет', buildMountains(SEED, WATER).far.positions],
    ['ліс', buildLakeShore(SEED, WATER).positions],
  ] as const;

  it.each(far)('%s — з усіх боків: кожен із 12 секторів зайнятий', (_, positions) => {
    const sectors = new Set<number>();
    each(positions, (x, _y, z) => sectors.add(Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 12) % 12));
    expect(sectors.size).toBe(12);
  });

  it.each(far)('%s — далі за найдальшу камеру: між нею й островом лише вода', (_, positions) => {
    each(positions, (x, _y, z) => expect(Math.hypot(x, z)).toBeGreaterThan(LAKE_CLEAR));
  });

  it('вершини не сягають лічильника: у кадрі головної над ними лишається небо', () => {
    // Обрій головної — на 24% висоти, низ лічильника — на 7%: між ними
    // 0.17 висоти кадру, тобто 0.13 тангенса кута над обрієм (fov 42°).
    const { near, far: ridge } = buildMountains(SEED, WATER);
    for (const seedRange of [near, ridge]) {
      each(seedRange.positions, (x, y, z) => expect((y - WATER) / Math.hypot(x, z)).toBeLessThan(0.135));
    }
  });

  it('підніжжя гір — під водою: берег без щілини', () => {
    const { near } = buildMountains(SEED, WATER);
    let edge = Infinity;
    each(near.positions, (x, y, z) => { if (Math.hypot(x, z) < near.radius + 0.5) edge = Math.min(edge, WATER - y); });
    expect(edge).toBeGreaterThan(0);
  });

  it('сніг лежить цілими гранями, а не розмитою смугою', () => {
    const { snow } = buildMountains(SEED, WATER).near;
    for (let t = 0; t < snow.length; t += 3) {
      expect([0, 1]).toContain(snow[t]);
      expect(snow[t + 1]).toBe(snow[t]);
      expect(snow[t + 2]).toBe(snow[t]);
    }
    expect(snow.some((s) => s === 1)).toBe(true);
    expect(snow.some((s) => s === 0)).toBe(true);
  });
});

describe.each(SPECIES)('острів: %s', (species) => {
  const isle = buildLakeIsle(species, SEED, R);
  const top = (r: number) => (species === 'tree' ? treeIslandGround(R, r) : 0);

  it('стоїть у воді: скеля йде нижче за її рівень по всьому колу', () => {
    const sectors = new Set<number>();
    each(isle.positions, (x, y, z) => { if (y < WATER - 0.05) sectors.add(Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 24) % 24); });
    expect(sectors.size).toBe(24);
  });

  it('земля під героєм не вища за його підошву — ні кристал, ні коріння не тонуть', () => {
    for (const seed of SEEDS) {
      const mesh = buildLakeIsle(species, seed, R);
      each(mesh.positions, (x, y, z, v) => {
        const r = Math.hypot(x, z);
        if (r > R * 0.6 || mesh.paint[v] === LAKE_PAINT.bloom || mesh.paint[v] === LAKE_PAINT.snow) return;
        expect(y).toBeLessThanOrEqual(top(r) + 1e-6);
        expect(y).toBeGreaterThan(top(r) - R * 0.06);
      });
    }
  });

  it('спереду нічого не затуляє героя: ялинки лише за ним', () => {
    each(isle.positions, (x, y, z, v) => {
      if (isle.paint[v] !== LAKE_PAINT.pine && isle.paint[v] !== LAKE_PAINT.trunk) return;
      expect(z).toBeLessThan(R * 0.35);
      expect(Math.hypot(x, z)).toBeGreaterThan(R * 0.6);
      expect(y).toBeLessThan(R * 0.5);
    });
  });

  it('детермінований, цілий, легкий', () => {
    expect(Array.from(buildLakeIsle(species, SEED, R).positions)).toEqual(Array.from(isle.positions));
    expect(isle.positions.every(Number.isFinite)).toBe(true);
    expect(isle.positions.length % 9).toBe(0);
    expect(isle.positions.length / 9).toBeLessThan(5000);
  });
});

describe('острів кристала пам’ятає пару й погоду', () => {
  const paints = (season: 'winter' | 'spring' | 'summer') => {
    const count = new Map<number, number>();
    for (const p of buildLakeIsle('crystal', SEED, R, season).paint) count.set(p, (count.get(p) ?? 0) + 1);
    return count;
  };

  it('узимку сніг, навесні квіти, улітку ні того, ні того (ADR-0237)', () => {
    expect(paints('winter').get(LAKE_PAINT.snow)).toBeGreaterThan(0);
    expect(paints('spring').get(LAKE_PAINT.bloom)).toBeGreaterThan(0);
    expect(paints('summer').has(LAKE_PAINT.snow)).toBe(false);
    expect(paints('summer').has(LAKE_PAINT.bloom)).toBe(false);
  });

  it('сніг і трава лежать латками, а не скибками від кристала', () => {
    // Сусідні грані здебільшого одного кольору; випадковий колір на грань
    // давав згори віяло, як нарізаний пиріг (збіг 0.28; латками — 0.54).
    const { paint } = buildLakeIsle('crystal', SEED, R, 'winter');
    let same = 0;
    let all = 0;
    for (let t = 0; t + 3 < paint.length && t < 40 * 3 * 13; t += 3) {
      const [a, b] = [paint[t]!, paint[t + 3]!];
      if (a !== LAKE_PAINT.snow && b !== LAKE_PAINT.snow) continue;
      all += 1;
      if (a === b) same += 1;
    }
    expect(all).toBeGreaterThan(40);
    expect(same / all).toBeGreaterThan(0.45);
  });

  it('друзи спільних вихідних мають місце на землі, а не під ялинкою', () => {
    for (const seed of SEEDS) {
      const isle = buildLakeIsle('crystal', seed, R);
      for (let k = 0; k < 8; k += 1) {
        const [x, , z] = druseAt(seed, R, k);
        each(isle.positions, (px, _y, pz, v) => {
          if (isle.paint[v] === LAKE_PAINT.trunk) expect(Math.hypot(px - x, pz - z)).toBeGreaterThan(R * 0.05);
        });
      }
    }
  });
});

describe('сяйво над озером (ADR-0289)', () => {
  const colour = new THREE.Color('#e04040');

  it('тримає сам колір кристала, а не копію: змінився кристал — змінилось небо', () => {
    const sky = createLakeSkyMaterial('dark', { colour, strength: 1 });
    expect(sky.uniforms.uAurora!.value).toBe(colour);
  });

  it('удень і без профілю пристрою сяйва немає', () => {
    expect(createLakeSkyMaterial('light', { colour, strength: 1 }).defines).not.toHaveProperty('AURORA');
    expect(createLakeSkyMaterial('dark').defines).not.toHaveProperty('AURORA');
  });
});

describe('дзеркало води', () => {
  it('слабший пристрій — менше дзеркало, без певності — жодного', () => {
    const high = lakeMirrorOf('high')!;
    const balanced = lakeMirrorOf('balanced')!;
    const low = lakeMirrorOf('low')!;
    expect(high.size).toBeGreaterThan(balanced.size);
    expect(balanced.size).toBeGreaterThan(low.size);
    expect(low.samples).toBe(0);
    expect(lakeMirrorOf('fallback')).toBeNull();
  });
});

describe('вартість', () => {
  it('кадр озера вкладається в оголошений бюджет', () => {
    const of = (positions: Float32Array) => positions.length / 9;
    for (const seed of SEEDS) {
      const { near, far } = buildMountains(seed, WATER);
      const cost = of(near.positions) + of(far.positions) + of(buildLakeShore(seed, WATER).positions)
        + of(buildLakeIsle('crystal', seed, R, 'winter').positions) + of(buildCrystalGround(seed, R, 24).positions)
        // Купол неба 48×32, коло води 96, площина тіні.
        + 48 * 2 * 31 + 96 + 2;
      expect(cost, seed).toBeLessThanOrEqual(LAKE_TRIANGLES);
      expect(cost, seed).toBeGreaterThan(LAKE_TRIANGLES * 0.7);
    }
    expect(LAKE_DRAW_CALLS).toBe(9);
  });
});

describe('камера', () => {
  it('ніколи не пірнає під воду: ціль вища за неї, а нижче за ціль орбіта не пускає', () => {
    for (const aspect of [0.3, 0.45, 1, 1.6, 3.2]) {
      for (const height of [0.4, 1.7, 3, 5]) {
        for (const radius of [1.3, 2, 3]) {
          const frame = portalCameraFrame(aspect, radius, height);
          expect(frame.target[1]).toBeGreaterThan(PORTAL_GROUND_Y - radius * LAKE_DEPTH);
        }
      }
    }
  });
});

describe('кольори', () => {
  /** Відтінок і насиченість (HSV) шістнадцяткового кольору. */
  const hsv = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { hue: h * 60, saturation: max === 0 ? 0 : d / max };
  };
  const violet = (hex: string) => {
    const { hue, saturation } = hsv(hex);
    return hue > 235 && hue < 325 && saturation > 0.08;
  };

  it('жодного фіолетового: небо, гори, вода, острів, дерево (власник, 2026-12-25)', () => {
    for (const theme of THEMES) {
      const { zenith, mid, horizon, warm, orb } = LAKE_SKY[theme];
      const leaves = [TREE_FORM_LEAVES.spruce[theme], TREE_FORM_LEAVES.sakura[theme]].flatMap((l) => [l.leafDeep, l.leaf, l.leafLit, l.leafAutumn]);
      const { barkDeep, bark, barkLit, moss, leafDeep, leaf, leafLit, leafAutumn, grass, key } = TREE_PALETTES[theme];
      const palettes = SPECIES.flatMap((s) => [DIORAMA_PALETTES[s][theme].ground, DIORAMA_PALETTES[s][theme].mote]);
      for (const hex of [zenith, mid, horizon, warm, orb, ...Object.values(LAKE_LAND[theme]), ...LAKE_PAINTS[theme], barkDeep, bark, barkLit, moss, leafDeep, leaf, leafLit, leafAutumn, grass, key, ...leaves, ...palettes]) {
        expect(violet(hex), `${theme} ${hex}`).toBe(false);
      }
    }
  });

  it('поки сцена вантажиться, під нею те саме озеро (ADR-0224)', () => {
    for (const theme of THEMES) {
      const lake = lakeBackdrop(theme);
      for (const hex of Object.values(lake)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
      // Горизонт світліший за небо над ним і за глибину: це й читається озером.
      const light = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0);
      expect(light(lake.horizon)).toBeGreaterThan(light(lake.sky));
      expect(light(lake.sky)).toBeGreaterThan(light(lake.deep));
    }
  });

  it('місяць стоїть між лічильником і «Історією росту», а не на написі', () => {
    // Напис «день разом» закінчується на 97px із 412, «Історія росту»
    // починається на 302px; місяць на горизонталі камери — це x/z напряму.
    const frame = portalCameraFrame(412 / 915, 1.3, 1.7);
    const half = Math.tan((frame.fov * Math.PI) / 360) * (412 / 915);
    for (const theme of THEMES) {
      const [x, , z] = LAKE_SKY[theme].sun;
      const px = (0.5 + (0.5 * (x / -z)) / half) * 412;
      expect(px).toBeGreaterThan(97 + 40);
      expect(px).toBeLessThan(302 - 40);
    }
  });
});

it('зерно випадковості — лише дата пари', () => {
  expect(unit(SEED, 'lake')).toBe(unit(SEED, 'lake'));
  expect(Array.from(buildLakeIsle('tree', '1990-03-14', R).positions)).not.toEqual(Array.from(buildLakeIsle('tree', SEED, R).positions));
});
