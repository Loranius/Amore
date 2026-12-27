import { describe, expect, it } from 'vitest';
import { buildScore, BEATS_PER_BAR, SCORE_BEATS } from '../../audio/score';
import { placeholderContent } from '../../content/source';
import { aim, shortestAngle } from '../../core/look';
import { LAMPS, POINTS, TARGETS, TREES, WHEEL, WHEEL_MEMORY } from './layout';

const byId = new Map(POINTS.map((point) => [point.id, point]));

describe('площа проходиться', () => {
  it('переходи двобічні й ведуть до справжніх точок', () => {
    for (const point of POINTS) {
      for (const link of point.links) expect(byId.get(link)?.links, `${point.id} → ${link}`).toContain(point.id);
    }
  });

  it('кожен кадр можна зняти, не відкривши нічого наперед', () => {
    const reachable = new Set([POINTS[0]!.id]);
    for (const id of reachable) {
      for (const link of byId.get(id)!.links) if (!byId.get(link)!.after) reachable.add(link);
    }
    for (const target of TARGETS) {
      const near = POINTS.filter((p) => reachable.has(p.id) && Math.hypot(target.at.x - p.at.x, target.at.z - p.at.z) <= target.reach);
      expect(near.length, target.id).toBeGreaterThan(0);
    }
  });

  it('зі старту колесо задалеко: до нього є куди йти', () => {
    const start = POINTS[0]!.at;
    expect(Math.hypot(WHEEL.x - start.x, WHEEL.z - start.z)).toBeGreaterThan(TARGETS[0]!.reach);
  });

  it('наступна точка й пес видні одразу, щойно дійшли (iPhone, вертикально)', () => {
    const halfWidth = Math.atan(Math.tan((33 * Math.PI) / 180) * (393 / 745));
    for (const point of POINTS.filter((p) => p.id !== 'under')) {
      const facing = aim(point.at, point.facing).yaw;
      const offset = (x: number, z: number) => Math.abs(shortestAngle(facing, aim(point.at, { x, y: 1, z }).yaw));
      expect(offset(point.guide.x, point.guide.z), `пес, ${point.id}`).toBeLessThan(halfWidth);
      const next = byId.get(point.links.at(-1)!)!;
      expect(offset(next.at.x, next.at.z), `перехід, ${point.id}`).toBeLessThan(halfWidth);
    }
  });

  it('кільце переходу не лягає на пса', () => {
    for (const point of POINTS) {
      const dog = aim(point.at, { ...point.guide, y: 0.5 }).yaw;
      const dogDistance = Math.hypot(point.guide.x - point.at.x, point.guide.z - point.at.z);
      for (const link of point.links) {
        const to = byId.get(link)!.at;
        // Половина пса й половина найширшого кільця (84px × 1,25 на екрані 393px).
        const apart = Math.abs(shortestAngle(dog, aim(point.at, to).yaw));
        expect(apart, `${point.id} → ${link}`).toBeGreaterThan(Math.atan(0.3 / dogDistance) + 0.07);
      }
    }
  });

  it('ніхто не стоїть у дереві чи ліхтарі', () => {
    const places = POINTS.flatMap((p) => [p.at, p.guide]);
    for (const place of places) {
      for (const solid of [...TREES, ...LAMPS]) expect(Math.hypot(solid.x - place.x, solid.z - place.z)).toBeGreaterThan(1.5);
    }
  });
});

it('на кожен кадр є спогад', async () => {
  const content = await placeholderContent.load();
  for (const target of TARGETS) expect(content.memories.get(target.id)?.id).toBe(target.id);
  expect(TARGETS.map((t) => t.id)).toContain(WHEEL_MEMORY);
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
