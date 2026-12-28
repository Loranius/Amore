import { describe, expect, it } from 'vitest';
import { guideSpot, routeTo, strideAt, strideOf } from './route';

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

describe('довгий перехід', () => {
  it('короткий видно весь', () => {
    const stride = strideOf(12);
    expect(stride).toEqual({ length: 12, cut: false });
    expect(strideAt(stride, 12, 6)).toEqual({ share: 0.5, dark: 0 });
  });

  it('у довгому стрибок ховає темрява, а кінці світлі', () => {
    const stride = strideOf(90);
    expect(strideAt(stride, 90, 0)).toEqual({ share: 0, dark: 0 });
    expect(strideAt(stride, 90, stride.length)).toEqual({ share: 1, dark: 0 });
    let last = strideAt(stride, 90, 0);
    for (let walked = 0.05; walked <= stride.length; walked += 0.05) {
      const now = strideAt(stride, 90, walked);
      expect(now.share).toBeGreaterThan(last.share);
      if (now.share - last.share > 0.01) expect(Math.min(now.dark, last.dark)).toBe(1);
      last = now;
    }
  });
});
