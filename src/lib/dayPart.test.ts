import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DAY_STEP_MIN, dayTimeOf, msToNextStep, partOfTheme, themeOfPart } from './dayPart';

const at = (h: number, m = 0, s = 0) => new Date(2026, 11, 26, h, m, s);

describe('пора доби (ADR-0295)', () => {
  it('межі — рівно ті, що назвав власник', () => {
    expect([0, 5, 6, 11, 12, 17, 18, 23].map((h) => dayTimeOf(at(h, 59)).part))
      .toEqual(['night', 'night', 'morning', 'morning', 'day', 'day', 'evening', 'evening']);
    expect([0, 6, 12, 18].map((h) => dayTimeOf(at(h)))).toEqual(
      [{ part: 'night', progress: 0 }, { part: 'morning', progress: 0 }, { part: 'day', progress: 0 }, { part: 'evening', progress: 0 }],
    );
  });

  it('сонце йде вперед увесь ранок і не перескакує за край пори', () => {
    let before = -1;
    for (let m = 0; m < 360; m += DAY_STEP_MIN) {
      const { progress } = dayTimeOf(at(6 + Math.floor(m / 60), m % 60));
      expect(progress).toBeGreaterThan(before);
      expect(progress).toBeLessThan(1);
      before = progress;
    }
  });

  it('наступний крок — на межі п’яти хвилин', () => {
    expect(msToNextStep(at(11, 59, 30))).toBe(30_000);
    expect(msToNextStep(at(12, 0, 0))).toBe(DAY_STEP_MIN * 60_000);
  });

  it('темне чорнило вдень, світле вночі', () => {
    expect((['morning', 'day', 'evening', 'night'] as const).map(themeOfPart)).toEqual(['light', 'light', 'light', 'dark']);
    expect(themeOfPart(partOfTheme('dark'))).toBe('dark');
    expect(themeOfPart(partOfTheme('light'))).toBe('light');
  });

  it('перший кадр в index.html бере ту саму межу ночі', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('new Date().getHours() >= 6');
  });
});
