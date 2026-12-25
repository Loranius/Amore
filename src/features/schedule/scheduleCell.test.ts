import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';

// Клітинка дня й легенда над сіткою (ADR-0271).

const CSS = postcss.parse(readFileSync(join(__dirname, 'schedule.css'), 'utf8'));
const TSX = readFileSync(join(__dirname, 'ScheduleMonthOverview.tsx'), 'utf8');

function rules(match: (selector: string) => boolean): Rule[] {
  const found: Rule[] = [];
  CSS.walkRules((rule) => { if (rule.selectors.some(match)) found.push(rule); });
  return found;
}

function background(selector: string): string | undefined {
  let value: string | undefined;
  for (const rule of rules((s) => s === selector)) rule.walkDecls('background', (d) => { value = d.value; });
  return value;
}

describe('клітинка дня', () => {
  it('число стоїть у потоці на кожній ширині екрана', () => {
    // Від 700px число їхало на 10px праворуч і 9px униз, на доріжки: відступи
    // лишились від кутової розкладки, а `.sched-cell-num` — `relative`.
    const cell = rules((s) => s.endsWith('.sched-cell-num'));
    expect(cell.length).toBeGreaterThan(0);
    for (const rule of cell) {
      rule.walkDecls(/^(top|left|right|bottom|inset.*|translate|transform)$/, (d) => {
        throw new Error(`${rule.selector}: ${d.toString()}`);
      });
    }
  });
});

describe('легенда планів', () => {
  it('кожен колір крапки в сітці має свій підпис того самого кольору', () => {
    expect(background('.sched-key-swatch--plan')).toBe(background('.sched-cell-plan-dot'));
    expect(background('.sched-key-swatch--plan.is-confirmed')).toBe(background('.sched-cell-plan-dot.is-confirmed'));
    expect(background('.sched-cell-plan-dot')).not.toBe(background('.sched-cell-plan-dot.is-confirmed'));
    expect(TSX).toMatch(/sched-key-swatch--plan is-confirmed" \/>\s*план підтверджено/);
    expect(TSX).toMatch(/sched-key-swatch--plan" \/>\s*план запропоновано/);
  });
});

describe('дотик по дню', () => {
  it('лише відкриває день: жоден запис графіка звідси не йде', () => {
    // Власник, 2026-12-25: «вихідний перенеси в картку дня».
    const page = readFileSync(join(__dirname, 'SchedulePage.tsx'), 'utf8');
    expect(page).toMatch(/onSelectDate=\{setSelectedDate\}[^>]*\/>\s*<ScheduleUpcoming/);
    expect(page).not.toMatch(/useScheduleMutation|toggleDay/);
    expect(TSX).not.toMatch(/Торкніться, щоб зробити/);
  });
  it('крапка запропонованого плану не бурштинова: бурштин уже означає спільний день', () => {
    expect(background('.sched-cell-plan-dot')).not.toMatch(/--(warn|select|sched-both)/);
  });
});
