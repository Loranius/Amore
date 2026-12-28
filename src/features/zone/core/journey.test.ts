import { describe, expect, it } from 'vitest';
import { isReachable, nextOpen, placeOf, type Stop } from './journey';
import { EMPTY_PROGRESS, parseProgress, type Progress } from './save';

const forest: Stop = { id: 'lis', stage: 1, targets: ['a', 'b'], points: ['road'] };
const city: Stop = { id: 'pripyat', stage: 1, targets: ['c', 'd'], points: ['square', 'wheel'] };
const stops = [forest, city];
const at = (change: Partial<Progress>): Progress => ({ ...EMPTY_PROGRESS, ...change });

describe('дорога між справами', () => {
  it('нова гра починається з першої справи, далі відкривається по одній', () => {
    expect(placeOf(stops, EMPTY_PROGRESS, 1)).toBe(forest);
    expect(isReachable(city, stops, EMPTY_PROGRESS, 1)).toBe(false);
    const closed = at({ place: 'lis', memories: ['a', 'b'] });
    expect(nextOpen(stops, closed, 1)).toBe(city);
    expect([isReachable(forest, stops, closed, 1), isReachable(city, stops, closed, 1)]).toEqual([true, true]);
  });

  it('збережене місце тримається, навіть коли його справу закрито', () => {
    expect(placeOf(stops, at({ place: 'lis', memories: ['a', 'b'] }), 1)).toBe(forest);
    expect(placeOf(stops, at({ place: 'nowhere' }), 1)).toBe(forest);
  });

  it('старий запис без місця: незакінчена Прип’ять лишається, закінчена веде до лісу', () => {
    const old = (point: string, memories: string[]) => parseProgress(JSON.stringify({ version: 1, met: true, point, memories, sound: true }));
    expect(placeOf(stops, old('wheel', ['c']), 1)).toBe(city);
    expect(isReachable(city, stops, old('wheel', ['c']), 1)).toBe(true);
    expect(placeOf(stops, old('wheel', ['c', 'd']), 1)).toBe(forest);
  });

  it('усе закрито — лишаємось, де були', () => {
    const all = at({ point: 'wheel', memories: ['a', 'b', 'c', 'd'] });
    expect(nextOpen(stops, all, 1)).toBeNull();
    expect(placeOf(stops, all, 1)).toBe(city);
  });
});

describe('етапи дня', () => {
  const morning = [forest, city];
  const flat: Stop = { id: 'kvartyra', stage: 2, targets: ['e'], points: ['door'] };
  const pool: Stop = { id: 'lazurnyi', stage: 2, targets: ['f'], points: ['side'] };
  const day = [...morning, flat, pool];

  it('невідкритий етап не пускає, навіть коли все перед ним закрито', () => {
    const closed = at({ place: 'pripyat', memories: ['a', 'b', 'c', 'd'] });
    expect([isReachable(flat, day, closed, 1), nextOpen(day, closed, 1)]).toEqual([false, null]);
    expect([isReachable(flat, day, closed, 2), isReachable(pool, day, closed, 2), nextOpen(day, closed, 2)]).toEqual([true, false, flat]);
  });

  it('нова перепустка веде до свого етапу, а незакінчений ранок лишається відкритим', () => {
    const early = at({ place: 'lis', memories: ['a'] });
    expect(placeOf(day, early, 2)).toBe(forest);
    expect(placeOf(day, early, 2, 2)).toBe(flat);
    expect(isReachable(forest, day, early, 2)).toBe(true);
    expect(isReachable(city, day, early, 2)).toBe(false);
  });

  it('перепустка пройденого етапу з місця не зриває', () => {
    const later = at({ place: 'lazurnyi', memories: ['a', 'b', 'c', 'd', 'e'] });
    expect(placeOf(day, later, 2, 1)).toBe(pool);
    expect(placeOf(day, at({ place: 'lis', memories: ['a', 'b', 'c', 'd', 'e', 'f'] }), 2, 2)).toBe(forest);
  });

  it('далі — вперед, а пропущене чекає наприкінці', () => {
    const skipped = at({ memories: ['a', 'e'] });
    expect(nextOpen(day, skipped, 2, flat)).toBe(pool);
    expect(nextOpen(day, at({ memories: ['a', 'e', 'f'] }), 2, pool)).toBe(forest);
  });

  it('збережене місце з етапу, який знову зачинили, поступається відкритому', () => {
    expect(placeOf(day, at({ place: 'kvartyra', memories: ['a', 'b'] }), 1)).toBe(city);
  });
});
