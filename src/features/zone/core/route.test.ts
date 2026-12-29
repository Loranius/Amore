import { describe, expect, it } from 'vitest';
import { along, guideSpot, pathOf, routeTo, walkSeconds } from './route';

const at = (x: number, z: number) => ({ x, y: 1.6, z });
const stops = [
  { id: 'a', at: at(0, 0), links: ['b', 'c'] },
  { id: 'b', at: at(10, 0), links: ['a', 'd'] },
  { id: 'c', at: at(0, 40), links: ['a', 'd'] },
  { id: 'd', at: at(20, 0), links: ['b', 'c'] },
];

describe('дорога до кадру', () => {
  it('веде коротшим шляхом і рахує метри дорогою, а не навпростець', () => {
    const route = routeTo(stops, 'a', at(23, 0), 5);
    expect(route.next?.id).toBe('b');
    expect(route.distance).toBeCloseTo(23);
    expect(routeTo(stops, 'c', at(23, 0), 5).next?.id).toBe('d');
  });

  it('на місці йти нікуди', () => {
    expect(routeTo(stops, 'd', at(23, 0), 5)).toEqual({ next: null, distance: 3 });
  });

  it('крізь стіну не знімають: ближча точка не рахується, якщо кадру з неї не видно', () => {
    expect(routeTo(stops, 'b', at(23, 0), 15).next).toBeNull();
    expect(routeTo(stops, 'b', at(23, 0), 15, ['d']).next?.id).toBe('d');
  });

  it('недосяжна ціль — помилка, а не тиша', () => {
    expect(() => routeTo(stops, 'a', at(500, 0), 5)).toThrow(/no way/);
  });

  it('провідниця чекає попереду, але не на кільці переходу', () => {
    const dog = guideSpot(at(0, 0), at(0, -30));
    expect(dog.z).toBeCloseTo(-4.6);
    expect(Math.abs(dog.x)).toBeCloseTo(1.25);
  });
});

describe('хода', () => {
  it('пряма дорога рівна, а з обходом ніде не зрізає', () => {
    expect(along(pathOf(at(0, 0), at(10, 0)), 0.5)).toEqual({ x: 5, z: 0 });
    const path = pathOf(at(0, 0), at(10, 10), [{ x: 10, z: 0 }]);
    expect(path.length).toBe(20);
    expect(along(path, 0.25)).toEqual({ x: 5, z: 0 });
    expect(along(path, 0.75)).toEqual({ x: 10, z: 5 });
    expect(along(path, 1)).toEqual({ x: 10, z: 10 });
  });

  it('далека дорога довша, але не нудна', () => {
    expect(walkSeconds(3)).toBe(1.8);
    expect(walkSeconds(22)).toBeCloseTo(5);
    expect(walkSeconds(102)).toBeLessThan(10);
  });
});
