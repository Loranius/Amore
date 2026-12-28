import { describe, expect, it } from 'vitest';
import { isReachable, nextOpen, placeOf, type Stop } from './journey';
import { EMPTY_PROGRESS, parseProgress, type Progress } from './save';

const forest: Stop = { id: 'lis', targets: ['a', 'b'], points: ['road'] };
const city: Stop = { id: 'pripyat', targets: ['c', 'd'], points: ['square', 'wheel'] };
const stops = [forest, city];
const at = (change: Partial<Progress>): Progress => ({ ...EMPTY_PROGRESS, ...change });

describe('дорога між справами', () => {
  it('нова гра починається з першої справи, далі відкривається по одній', () => {
    expect(placeOf(stops, EMPTY_PROGRESS)).toBe(forest);
    expect(isReachable(city, stops, EMPTY_PROGRESS)).toBe(false);
    const closed = at({ place: 'lis', memories: ['a', 'b'] });
    expect(nextOpen(stops, closed)).toBe(city);
    expect([isReachable(forest, stops, closed), isReachable(city, stops, closed)]).toEqual([true, true]);
  });

  it('збережене місце тримається, навіть коли його справу закрито', () => {
    expect(placeOf(stops, at({ place: 'lis', memories: ['a', 'b'] }))).toBe(forest);
    expect(placeOf(stops, at({ place: 'nowhere' }))).toBe(forest);
  });

  it('старий запис без місця: незакінчена Прип’ять лишається, закінчена веде до лісу', () => {
    const old = (point: string, memories: string[]) => parseProgress(JSON.stringify({ version: 1, met: true, point, memories, sound: true }));
    expect(placeOf(stops, old('wheel', ['c']))).toBe(city);
    expect(isReachable(city, stops, old('wheel', ['c']))).toBe(true);
    expect(placeOf(stops, old('wheel', ['c', 'd']))).toBe(forest);
  });

  it('усе закрито — лишаємось, де були', () => {
    const all = at({ point: 'wheel', memories: ['a', 'b', 'c', 'd'] });
    expect(nextOpen(stops, all)).toBeNull();
    expect(placeOf(stops, all)).toBe(city);
  });
});
