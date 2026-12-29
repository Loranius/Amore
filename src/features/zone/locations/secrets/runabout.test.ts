import { describe, expect, it } from 'vitest';
import { flight } from './runabout';

describe('політ авто агента', () => {
  it('до знімка, після сценки й на старому знімку авто стоїть на землі', () => {
    for (const since of [-1, 0, 0.5, 14, 60, Infinity]) {
      const { height, round, fold, bank, nose } = flight(since);
      expect(height, `${since}`).toBeCloseTo(0, 6);
      expect(Math.sin(round), `${since}`).toBeCloseTo(0, 6);
      expect(Math.cos(round), `${since}`).toBeCloseTo(1, 6);
      for (const value of [fold, bank, nose]) expect(value, `${since}`).toBeCloseTo(0, 6);
    }
  });

  it('колеса складає лише в повітрі, коло робить над дахом зупинки й без стрибків', () => {
    let last = flight(0);
    for (let since = 0; since < 15; since += 1 / 60) {
      const now = flight(since);
      if (now.fold > 0.2) expect(now.height, `${since}`).toBeGreaterThan(0.3);
      if (Math.abs(Math.cos(now.round) + 1) < 0.5) expect(now.height, `${since}`).toBeGreaterThan(4);
      expect(Math.abs(now.height - last.height), `${since}`).toBeLessThan(0.08);
      const turned = Math.abs(now.round - last.round);
      expect(Math.min(turned, Math.PI * 2 - turned), `${since}`).toBeLessThan(0.05);
      last = now;
    }
  });
});
