import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { unit } from '@/engine/species/crystalV2/hash';
import { treePaletteAt } from '@/features/home/crystal3d/treeV2/treeV2Materials';
import { treeIslandGround } from '@/features/home/crystal3d/treeV2/treeIsland';
import { buildCrystalGround, druseAt } from '@/features/home/crystal3d/v2/sanctuary/crystalGround';
import { PORTAL_GROUND_Y, portalCameraFrame } from '@/features/home/crystal3d/scene/portalScene';
import { DIORAMA_PALETTES } from '../dioramaStyle';
import { LAKE_DEPTH, buildLakeIsle, type LakeSpecies } from './lakeGeometry';
import { cut } from './lakeIsle';
import { buildLakeFog, createFogMaterial, createLakeSkyMaterial, createLakeWater } from './lakeMaterials';
import { lakeMirrorOf } from './lakeMirror';
import { LAKE_LAND, LAKE_PAINT, LAKE_PAINTS, LAKE_SKY, LAKE_LOOK, lakeBackdrop, sunAt, underSun } from './lakePalette';

// ============================================================
// Гірське озеро навколо кристала й дерева (ADR-0282). Тести тримають те,
// що видно оком: острів справді стоїть у воді, герой — на землі, а не в
// ній, і жодного фіолетового в сцені. Гори й ліс — у `lakeShore.test.ts`.
// ============================================================

const SEED = '2022-12-26';
const SEEDS = [SEED, '1990-03-14', '2019-07-01'];
const R = 1.3;
const WATER = -R * LAKE_DEPTH;
const PARTS = ['night', 'morning', 'day', 'evening'] as const;
const SPECIES: LakeSpecies[] = ['crystal', 'tree'];

const each = (positions: Float32Array, see: (x: number, y: number, z: number, v: number) => void) => {
  for (let v = 0; v < positions.length / 3; v += 1) see(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!, v);
};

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
    // Острів кристала дорожчий: брили, сніг із товщиною, крига (ADR-0294).
    expect(isle.positions.length / 9).toBeLessThan(species === 'crystal' ? 8000 : 6000);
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

  it('сніг тане біля кристала й лежить латками, а не скибками від нього (ADR-0294)', () => {
    for (const seed of SEEDS) {
      const { positions, paint } = buildLakeIsle('crystal', seed, R, 'winter');
      // Довгі клини від центру — те, чим острів виглядав порізаним: сторона
      // латки не довша за чверть радіуса.
      let snow = 0;
      for (let t = 0; t < paint.length; t += 3) {
        const at = (k: number) => [positions[(t + k) * 3]!, positions[(t + k) * 3 + 1]!, positions[(t + k) * 3 + 2]!] as const;
        const [a, b, c] = [at(0), at(1), at(2)];
        if (Math.min(a[1], b[1], c[1]) < -0.05 * R || Math.max(...[a, b, c].map(([x, , z]) => Math.hypot(x, z))) > 0.8 * R) continue;
        if (paint[t] === LAKE_PAINT.snow) {
          snow += 1;
          for (const [x, , z] of [a, b, c]) expect(Math.hypot(x, z)).toBeGreaterThan(R * 0.2);
          for (const [m, n] of [[a, b], [b, c], [c, a]] as const) expect(Math.hypot(m[0] - n[0], m[2] - n[2])).toBeLessThan(R * 0.25);
        }
      }
      expect(snow).toBeGreaterThan(40);
    }
  });

  it('сніг має товщину: лежить на землі, а не намальований на ній (ADR-0294)', () => {
    const { positions, paint } = buildLakeIsle('crystal', SEED, R, 'winter');
    let highest = 0;
    each(positions, (x, y, z, v) => {
      if (paint[v] === LAKE_PAINT.snow && Math.hypot(x, z) < R * 0.6) highest = Math.max(highest, y);
    });
    expect(highest).toBeGreaterThan(R * 0.012);
    expect(highest).toBeLessThan(R * 0.05);
  });

  it.each(SPECIES)('скеля — брили різної ширини й висоти, а не рівні яруси кладки (ADR-0294, ADR-0296): %s', (species) => {
    const { positions, paint } = buildLakeIsle(species, SEED, R);
    const levels = new Set<number>();
    each(positions, (x, y, z, v) => {
      const rock = paint[v] === LAKE_PAINT.stone || paint[v] === LAKE_PAINT.cliff;
      if (rock && Math.hypot(x, z) > R * 0.85 && y < -0.03 * R && y > WATER + 0.03 * R) levels.add(Math.round((y / R) * 200));
    });
    // Три яруси давали б три смуги; тут уступи — на всіх висотах скелі.
    expect(levels.size).toBeGreaterThan(18);
  });

  it('тріщини від кореня лежать на рівній землі (ADR-0294)', () => {
    for (const seed of SEEDS) {
      const { positions } = buildCrystalGround(seed, R, 0);
      expect(positions.length).toBeGreaterThan(0);
      each(positions, (x, y, z) => {
        expect(Math.hypot(x, z)).toBeLessThan(R * 0.63);
        expect(y).toBeLessThan(R * 0.01);
      });
    }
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

describe('острів дерева — луг на тій самій скелі (ADR-0296)', () => {
  it('земля є всюди, де ростуть трава й квіти (до 0.92 радіуса), і гладка: латки не вище й не нижче за луг', () => {
    for (const seed of SEEDS) {
      const { positions, paint } = buildLakeIsle('tree', seed, R);
      const reach = new Array<number>(48).fill(0);
      for (let t = 0; t < paint.length; t += 3) {
        const ys = [0, 1, 2].map((k) => positions[(t + k) * 3 + 1]!);
        if (Math.min(...ys) < -0.03 * R || (paint[t] !== LAKE_PAINT.grass && paint[t] !== LAKE_PAINT.scree)) continue;
        for (let k = 0; k < 3; k += 1) {
          const [x, z] = [positions[(t + k) * 3]!, positions[(t + k) * 3 + 2]!];
          const s = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 48) % 48;
          reach[s] = Math.max(reach[s]!, Math.hypot(x, z));
        }
      }
      expect(Math.min(...reach)).toBeGreaterThan(R * 0.92);
    }
  });

  it('біля дерева — сама трава, камінь визирає лише ближче до краю; снігу й ялинок немає в жодну пору', () => {
    for (const season of ['winter', 'spring', 'summer', 'autumn'] as const) {
      const { positions, paint } = buildLakeIsle('tree', SEED, R, season);
      const seen = new Set<number>();
      each(positions, (x, y, z, v) => {
        seen.add(paint[v]!);
        if (y > 0 && Math.hypot(x, z) < R * 0.55) expect(paint[v]).toBe(LAKE_PAINT.grass);
      });
      for (const none of [LAKE_PAINT.snow, LAKE_PAINT.pine, LAKE_PAINT.trunk]) expect(seen.has(none)).toBe(false);
      expect(seen.has(LAKE_PAINT.scree)).toBe(true);
    }
  });
});

describe('поле латок ріже землю лінією (ADR-0294)', () => {
  const spot = (x: number, z: number, field: number) => ({ at: [x, 0, z] as [number, number, number], field });
  it('трикутник ділиться навпіл, і обидві частини спираються на той самий розріз', () => {
    const { over, under, seam } = cut([spot(0, 0, 1), spot(2, 0, -1), spot(0, 2, -1)]);
    expect(over).toHaveLength(3);
    expect(under).toHaveLength(4);
    expect(seam.map((s) => s.at)).toEqual([[1, 0, 0], [0, 0, 1]]);
  });
  it('без зміни знака нічого не ріже', () => {
    const whole = cut([spot(0, 0, 1), spot(2, 0, 1), spot(0, 2, 1)]);
    expect([whole.over.length, whole.under.length, whole.seam.length]).toEqual([3, 0, 0]);
  });
});

describe('сяйво над озером (ADR-0289)', () => {
  const colour = new THREE.Color('#e04040');

  it('тримає сам колір кристала, а не копію: змінився кристал — змінилось небо', () => {
    const sky = createLakeSkyMaterial('night', { colour, strength: 1 });
    expect(sky.uniforms.uAurora!.value).toBe(colour);
  });

  it('удень і без профілю пристрою сяйва немає', () => {
    for (const part of ['morning', 'day', 'evening'] as const) expect(createLakeSkyMaterial(part, { colour, strength: 1 }).defines).not.toHaveProperty('AURORA');
    expect(createLakeSkyMaterial('night').defines).not.toHaveProperty('AURORA');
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
    for (const part of PARTS) {
      const { zenith, mid, horizon, warm, orb } = LAKE_SKY[part];
      const leaves = [treePaletteAt(part, 'spruce'), treePaletteAt(part, 'sakura')].flatMap((l) => [l.leafDeep, l.leaf, l.leafLit, l.leafAutumn]);
      const { barkDeep, bark, barkLit, moss, leafDeep, leaf, leafLit, leafAutumn, grass, key } = treePaletteAt(part, 'oak');
      const palettes = SPECIES.flatMap((s) => [DIORAMA_PALETTES[s][part].ground, DIORAMA_PALETTES[s][part].mote]);
      for (const hex of [zenith, mid, horizon, warm, orb, ...Object.values(LAKE_LAND[part]), ...LAKE_PAINTS[part], barkDeep, bark, barkLit, moss, leafDeep, leaf, leafLit, leafAutumn, grass, key, ...leaves, ...palettes]) {
        expect(violet(hex), `${part} ${hex}`).toBe(false);
      }
    }
  });

  it('поки сцена вантажиться, під нею те саме озеро (ADR-0224)', () => {
    for (const part of PARTS) {
      const lake = lakeBackdrop(part);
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
    for (const part of PARTS) {
      for (const progress of [0, 0.5, 1]) {
        const [x, , z] = sunAt({ part, progress });
        const px = (0.5 + (0.5 * (x / -z)) / half) * 412;
        expect(px).toBeGreaterThan(97 + 40);
        expect(px).toBeLessThan(302 - 40);
      }
    }
  });
});

describe('пора доби (ADR-0295)', () => {
  it('сонце сходить увесь ранок, стоїть удень і сідає ввечері — без стрибків між порами', () => {
    const height = (part: (typeof PARTS)[number], progress: number) => sunAt({ part, progress })[1];
    expect(height('morning', 0)).toBeLessThan(height('morning', 0.5));
    expect(height('morning', 1)).toBeCloseTo(height('day', 0), 9);
    expect(height('day', 0)).toBe(height('day', 1));
    expect(height('evening', 0)).toBeCloseTo(height('day', 1), 9);
    expect(height('evening', 1)).toBeLessThan(height('evening', 0.5));
  });

  it('туман над водою лише вранці, а ввечері його немає й під горами', () => {
    expect(PARTS.filter((part) => LAKE_LOOK[part].fog > 0)).toEqual(['morning']);
    expect(LAKE_LOOK.evening.footMist).toBeLessThan(0.2);
    const water = (part: (typeof PARTS)[number]) => (createLakeWater({ part, mirror: null, isle: 1, level: 0, glow: new THREE.Color(), glowStrength: 0, everyFrame: false }).mesh.material as THREE.ShaderMaterial).defines;
    expect(water('morning')).toHaveProperty('FOG');
    expect(water('evening')).not.toHaveProperty('FOG');
  });

  it('туман не стає між камерою й героєм: видно лише дальню стінку, і вона нижча за героя', () => {
    expect(createFogMaterial('morning').side).toBe(THREE.BackSide);
    const { array } = buildLakeFog(R).getAttribute('position') as THREE.BufferAttribute;
    // Намотка дивиться назовні, тож BackSide — це стінка за островом.
    for (let t = 0; t < array.length; t += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => new THREE.Vector3(array[t + k], array[t + k + 1], array[t + k + 2])) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      expect(n.x * a.x + n.z * a.z).toBeGreaterThan(0);
      if (Math.hypot(a.x, a.z) < R * 4) expect(Math.max(a.y, b.y, c.y)).toBeLessThan(R * LAKE_DEPTH);
    }
  });

  it('ранок жовтіший за день, вечір тепліший за ранок, день і ніч — ті самі, що були темами', () => {
    const warmth = (hex: string) => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16);
    for (const slot of [LAKE_PAINT.stone, LAKE_PAINT.snow, LAKE_PAINT.grass]) {
      const [day, morning, evening] = (['day', 'morning', 'evening'] as const).map((part) => warmth(LAKE_PAINTS[part][slot]!)) as [number, number, number];
      expect(morning).toBeGreaterThan(day);
      expect(evening).toBeGreaterThan(morning);
    }
    expect(underSun('#779c54', 'day')).toBe('#779c54');
    expect(underSun('#4b6b4a', 'night')).toBe('#4b6b4a');
  });
});

it('зерно випадковості — лише дата пари', () => {
  expect(unit(SEED, 'lake')).toBe(unit(SEED, 'lake'));
  expect(Array.from(buildLakeIsle('tree', '1990-03-14', R).positions)).not.toEqual(Array.from(buildLakeIsle('tree', SEED, R).positions));
});
