import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { ThemeProvider, useTheme } from '@/providers/ThemeProvider';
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

});

/** Що ставить скрипт першого кадру о цій годині на цій адресі. */
function firstFrame(hour: number, hash: string): 'light' | 'dark' {
  const script = /<script>([\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))![1]!;
  let theme = 'dark';
  const document = {
    documentElement: { setAttribute: (_: string, value: string) => { theme = value; } },
    querySelector: () => ({ setAttribute: () => undefined }),
  };
  class Clock extends Date { override getHours() { return hour; } }
  new Function('document', 'Date', 'location', script)(document, Clock, { hash });
  return theme as 'light' | 'dark';
}

describe('тему вибирає годинник (ADR-0302)', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it.each([
    ['Головна', '#/', 24],
    ['Головна без адреси', '', 24],
    ['розділ', '#/plans', 18],
    ['вхід', '#/login', 18],
  ])('%s: перший кадр і портал згодні щогодини', (_, hash, darkFrom) => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { location: { hash } });
    const Probe = () => createElement('i', null, useTheme().theme);
    for (let hour = 0; hour < 24; hour += 1) {
      vi.setSystemTime(at(hour, 30));
      const portal = renderToStaticMarkup(createElement(ThemeProvider, null, createElement(Probe)));
      const theme = hour < 6 || hour >= darkFrom ? 'dark' : 'light';
      expect(portal, `${hour}:30`).toBe(`<i>${theme}</i>`);
      expect(firstFrame(hour, hash), `${hour}:30`).toBe(theme);
    }
  });

  it('вибору теми не лишилось: ні кнопки, ні пам’яті', () => {
    for (const file of ['src/features/settings/SettingsModal.tsx', 'src/providers/ThemeProvider.tsx', 'index.html']) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/setTheme|localStorage|amore:theme/);
    }
  });
});
