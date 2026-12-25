import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AppUser } from '@/types';
import { ScheduleDayMarks } from './ScheduleDayMarks';

// Вихідний міняється в картці дня, окремо для кожного (власник, 2026-12-25).

const USERS = [{ id: 1, name: 'Олег' }, { id: 2, name: 'Марта' }] as AppUser[];
const DATE = '2026-12-28';

function buttons(node: ReactNode): ReactElement<{ onClick: () => void; children: string }>[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  if (node.type === 'button') return [node as ReactElement<{ onClick: () => void; children: string }>];
  return buttons(node.props.children);
}

const view = (onMark = vi.fn(), ready = true) => ({
  onMark,
  props: { users: USERS, date: DATE, ready, onMark, marks: { 1: { [DATE]: 'Х' } } },
});

describe('вихідний у картці дня', () => {
  it('показує стан кожного, а незаповнений день не видає за робочий', () => {
    const html = renderToStaticMarkup(<ScheduleDayMarks {...view().props} />);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-label="Олег"[^]*?aria-checked="true"[^>]*>Вихідний/);
  });

  it('дотик пише позначку саме тієї людини й саме того стану', () => {
    const { onMark, props } = view();
    const all = buttons(ScheduleDayMarks(props));
    expect(all).toHaveLength(4);
    all[1]!.props.onClick();
    all[2]!.props.onClick();
    expect(onMark.mock.calls).toEqual([[1, 'Р'], [2, 'Х']]);
  });

  it('дотик по вже обраному стану нічого не пише', () => {
    const { onMark, props } = view();
    buttons(ScheduleDayMarks(props))[0]!.props.onClick();
    expect(onMark).not.toHaveBeenCalled();
  });

  it('поки місяць не завантажився, кнопки недоступні', () => {
    const html = renderToStaticMarkup(<ScheduleDayMarks {...view(vi.fn(), false).props} />);
    expect(html.match(/disabled=""/g)).toHaveLength(4);
  });
});
