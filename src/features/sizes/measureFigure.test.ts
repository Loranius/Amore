import { describe, expect, it } from 'vitest';
import { FIGURE, TAPE_HEIGHT, halfPath, halfWidth, ringDiameter, tapePath } from './measureFigure';
import { SIZE_GROUPS } from './sizesModel';

describe('манекен «Замірів» (ADR-0290)', () => {
  it('кожен обхват має місце на манекені: забутий замір був би невидимим', () => {
    const girths = SIZE_GROUPS[0]!.fields.map((field) => field.key).filter((key) => key !== 'height');
    expect(Object.keys(TAPE_HEIGHT).sort()).toEqual([...girths].sort());
  });

  it.each(['female', 'male'] as const)('%s: талія вужча за груди й стегна, стрічка тримається обрису', (kind) => {
    const at = (key: 'chest' | 'waist' | 'hips') => halfWidth(kind, TAPE_HEIGHT[key]!);
    expect(at('waist')).toBeLessThan(at('chest'));
    expect(at('waist')).toBeLessThan(at('hips'));
    expect(tapePath(kind, 168)).toContain(`${FIGURE.axis - at('waist')} 168`);
    expect(halfPath(kind, 1)).not.toMatch(/NaN|undefined/);
  });

  it('каблучка більшого розміру більша й на екрані; дивне значення не ламає екран', () => {
    expect(ringDiameter('18')).toBeGreaterThan(ringDiameter('16,5'));
    expect(ringDiameter('S')).toBe(ringDiameter('17'));
  });
});
