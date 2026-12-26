import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AppUser } from '@/types';
import { ScheduleDayMarks } from './ScheduleDayMarks';

// Вихідний міняється в картці дня, окремо для кожного (власник, 2026-12-25);
// робочого стану вручну нема (2026-12-26, ADR-0285).

const USERS = [{ id: 1, name: 'Олег' }, { id: 2, name: 'Марта' }] as AppUser[];
const DATE = '2026-12-28';
type Button = ReactElement<{ onClick: () => void }>;

function buttons(node: ReactNode): Button[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  return node.type === 'button' ? [node as Button] : buttons(node.props.children);
}

const view = (onMark = vi.fn(), ready = true) => ({
  onMark,
  props: { users: USERS, date: DATE, ready, onMark, marks: { 1: { [DATE]: 'Х' }, 2: { [DATE]: 'Р' } } },
});

describe('вихідний у картці дня', () => {
  it('вихідний увімкнений, решта — робочі, стара позначка зміни теж', () => {
    const html = renderToStaticMarkup(<ScheduleDayMarks {...view().props} />);
    expect(html).toMatch(/aria-checked="true" aria-label="Олег: вихідний"/);
    expect(html).toMatch(/aria-checked="false" aria-label="Марта: вихідний"/);
    expect(html).toContain('працює');
  });

  it('дотик перемикає саме ту людину', () => {
    const { onMark, props } = view();
    const all = buttons(ScheduleDayMarks(props));
    expect(all).toHaveLength(2);
    for (const button of all) button.props.onClick();
    expect(onMark.mock.calls).toEqual([[1, ''], [2, 'Х']]);
  });

  it('поки місяць не завантажився, перемикачі недоступні й нічого не стверджують', () => {
    const html = renderToStaticMarkup(<ScheduleDayMarks {...view(vi.fn(), false).props} />);
    expect(html.match(/disabled=""/g)).toHaveLength(2);
    expect(html).not.toContain('працює');
  });
});
