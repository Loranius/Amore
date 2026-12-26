import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildClearChanges, buildCopyChanges, buildTemplateChanges } from './scheduleEditorModel';

// Лише вихідні, решта днів робочі самі (власник, 2026-12-26; ADR-0285).

const off = (changes: { date: string; mark: string }[]) => changes.filter((c) => c.mark === 'Х').map((c) => Number(c.date.slice(8)));

describe('заповнення місяця вихідними', () => {
  it('шаблони ставлять лише вихідні, а решту днів звільняють від позначки', () => {
    const weekend = buildTemplateChanges(1, 2026, 12, 'weekend');
    expect(off(weekend)).toEqual([5, 6, 12, 13, 19, 20, 26, 27]);
    expect(weekend).toHaveLength(31);
    expect(new Set(weekend.map((c) => c.mark))).toEqual(new Set(['Х', '']));
    expect(off(buildTemplateChanges(1, 2026, 12, 'two-two')).slice(0, 4)).toEqual([3, 4, 7, 8]);
    expect(off(buildTemplateChanges(1, 2026, 12, 'three-three')).slice(0, 4)).toEqual([4, 5, 6, 10]);
  });

  it('копія бере з минулого місяця вихідні, а старі робочі зміни пропускає', () => {
    const copy = buildCopyChanges({
      userId: 1, yr: 2026, mo: 3, previousYr: 2026, previousMo: 2,
      previousMarks: { '2026-02-02': 'Х', '2026-02-03': 'Р', '2026-02-28': 'Х' },
    });
    expect(off(copy)).toEqual([2, 28]);
    expect(copy).toHaveLength(31);
  });

  it('очищення знімає кожен день', () => {
    expect(off(buildClearChanges(1, 2026, 2))).toEqual([]);
    expect(buildClearChanges(1, 2026, 2)).toHaveLength(28);
  });
});

describe('робочої зміни в модулі більше немає', () => {
  it('жоден файл не пише й не читає позначки «Р»', () => {
    for (const name of readdirSync(__dirname).filter((n) => /\.tsx?$/.test(n) && !n.includes('.test.'))) {
      expect(readFileSync(join(__dirname, name), 'utf8'), name).not.toMatch(/'Р'/);
    }
  });

  it('місяць просить у бази лише вихідні: старі робочі рядки лишаються там', () => {
    expect(readFileSync(join(__dirname, 'useSchedule.ts'), 'utf8')).toMatch(/\.eq\('mark', 'Х'\)/);
  });
});
