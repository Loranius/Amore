import { describe, expect, it } from 'vitest';
import type { YearStory } from '@/engine/species/grammar/yearStory';
import { periodLabel, verdict, yearTitle, yearTraits } from './yearWords';

const story = (over: Partial<YearStory>): YearStory => ({
  year: 0, from: '2020-03-01', to: '2021-02-28', current: false, size: 1, rank: 1, of: 5, grown: 1, media: 0,
  parts: [{ cause: 'memories', count: 14, share: 0.4 }, { cause: 'plans', count: 2, share: 0.1 }, { cause: 'time', count: 0, share: 0.5 }],
  ...over,
});

describe('історія року словами', () => {
  it('рік названо порядковим числом', () => {
    expect([0, 2, 10].map(yearTitle)).toEqual(['Перший рік', 'Третій рік', '11-й рік']);
  });

  it('каже місце серед інших і головну причину', () => {
    expect(verdict('crystal', story({}), 50)).toBe('Найвищий з 5 кристалів. Записи дали 50% висоти, найбільше — спогади.');
    expect(verdict('tree', story({ rank: 2 }), 50)).toBe('Друга за довжиною з 5. Записи дали 50% довжини, найбільше — спогади.');
  });

  it('порожній рік — без вигаданих заслуг', () => {
    const empty = story({ parts: [{ cause: 'time', count: 0, share: 1 }] });
    expect(verdict('crystal', empty, 0)).toContain('Записів за цей рік немає');
    expect(yearTraits('crystal', empty, 'oak')).toEqual([]);
  });

  it('один вид записів не називають найбільшим', () => {
    const one = story({ parts: [{ cause: 'plans', count: 2, share: 0.1 }, { cause: 'time', count: 0, share: 0.9 }] });
    expect(verdict('crystal', one, 10)).toBe('Найвищий з 5 кристалів. Плани дали 10% висоти, решту — час.');
  });

  it('рік, що триває, так і підписаний', () => {
    expect(periodLabel(story({ current: true }))).toBe('від 1 березня 2020, ще триває');
    expect(periodLabel(story({}))).toBe('1 березня 2020 – 28 лютого 2021');
  });
});
