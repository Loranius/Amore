import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MORE_PREFIXES } from '@/app/nav';
import { crystalPoseForRegion, shorePose } from './crystalAtlas';
import { CROSSING_MS, SHORE_ARRIVAL_MS, crossing, worldStageForRoute } from './worldStage';
import { WORLD_REGIONS } from './worldRegions';

// ============================================================
// Берег: розділи стоять на тому самому озері, що й герой (ADR-0297).
// ============================================================

const css = (file: string) => readFileSync(join(__dirname, '../../..', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('де стоїть пара', () => {
  it('кожен розділ навігації стоїть на березі, крім тих, що мають власний екран', () => {
    const ownScreen = new Set(['/memories', '/game']);
    for (const route of ['/wishlist', '/plans', '/shopping', ...MORE_PREFIXES]) {
      if (ownScreen.has(route)) continue;
      expect(worldStageForRoute(route), route).toBe('shore');
    }
  });

  it('Головна — герой, глибша сторінка — аркуш до верху, свій світ — поза озером', () => {
    expect(worldStageForRoute('/')).toBe('hero');
    expect(worldStageForRoute('/memories')).toBe('ground');
    expect(worldStageForRoute('/plans/42')).toBe('ground');
    expect(worldStageForRoute('/journey')).toBe('outside');
    expect(worldStageForRoute('/game')).toBe('outside');
  });

  it('пряме посилання дає те саме, що й дотик по доку', () => {
    expect(worldStageForRoute('#/plans/?view=calendar')).toBe('shore');
  });
});

describe('перехід', () => {
  it('від героя аркуш піднімається, до героя тоне', () => {
    expect(crossing('hero', 'shore')).toBe('rise');
    expect(crossing('hero', 'ground')).toBe('rise');
    expect(crossing('shore', 'hero')).toBe('sink');
    expect(crossing('ground', 'hero')).toBe('sink');
  });

  it('сторінка всередині розділу накриває смугу й відкриває її назад', () => {
    expect(crossing('shore', 'ground')).toBe('climb');
    expect(crossing('ground', 'shore')).toBe('settle');
  });

  it('між розділами й у чужий світ аркуш не рухається', () => {
    expect(crossing('shore', 'shore')).toBeNull();
    expect(crossing('hero', 'outside')).toBeNull();
    expect(crossing('outside', 'hero')).toBeNull();
  });

  it('стара сторінка живе рівно стільки, скільки тривають її анімації', () => {
    const sheet = css('src/components/layout/pageStage.css');
    expect(sheet).toContain(`page-rise ${CROSSING_MS.rise}ms`);
    expect(sheet).toContain(`page-sink ${CROSSING_MS.sink}ms`);
    // Світ ховається, коли аркуш до верху вже накрив його, і не раніше.
    expect(css('src/features/world/artifactWorld.css')).toContain(`visibility 0s ${CROSSING_MS.rise}ms`);
    expect(css('src/index.css')).toContain(`background-color 0s ${CROSSING_MS.rise}ms`);
  });

  it('рухає лише те, що веде композитор', () => {
    const frames = css('src/components/layout/pageStage.css').match(/@keyframes [\w-]+ \{(?:[^{}]*\{[^}]*\})*\s*\}/g) ?? [];
    expect(frames.length).toBe(5);
    for (const frame of frames) {
      for (const [, property] of frame.matchAll(/([a-z-]+):/g)) expect(['transform', 'opacity']).toContain(property);
    }
  });
});

describe('герой у смузі', () => {
  it('кожен розділ дивиться на героя зі свого боку, але однаково здалеку', () => {
    for (const region of WORLD_REGIONS) {
      const route = crystalPoseForRegion(region);
      const shore = shorePose(route);
      expect(shore.azimuth, region).toBe(route.azimuth);
      expect(shore.distance, region).toBe(shorePose(crystalPoseForRegion('centre')).distance);
      expect(shore.distance).toBeGreaterThan(2);
    }
  });

  it('камера встигає доїхати, перш ніж кадр завмирає', () => {
    // Режисер скорочує відстань удвічі за 0.22 с (`TRAVEL_HALF_LIFE`): лишок
    // має бути меншим за один піксель смуги.
    expect(2 ** (-SHORE_ARRIVAL_MS / 220)).toBeLessThan(0.01);
  });
});
