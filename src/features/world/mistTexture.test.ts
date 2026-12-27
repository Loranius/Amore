import { describe, expect, it } from 'vitest';
import { MIST_HEIGHT, MIST_WIDTH, mistDensity, mistPixels } from './mistTexture';

const pixels = mistPixels([255, 255, 255], [10, 20, 30]);
const alpha = (x: number, y: number) => pixels[(y * MIST_WIDTH + x) * 4 + 3]!;

describe('смуга туману', () => {
  it('замкнена вздовж вітру: шва нема', () => {
    for (let y = 0; y < 1; y += 0.07) expect(mistDensity(1, y)).toBeCloseTo(mistDensity(0, y), 10);
  });

  it('згори й знизу сходить нанівець, а всередині має і гущавину, і прогалини', () => {
    const row = (y: number) => Array.from({ length: MIST_WIDTH }, (_, x) => alpha(x, y));
    expect(Math.max(...row(0), ...row(MIST_HEIGHT - 1))).toBeLessThan(6);
    const middle = Array.from({ length: 30 }, (_, i) => row(MIST_HEIGHT / 2 - 15 + i)).flat();
    expect(Math.max(...middle)).toBeGreaterThan(150);
    expect(Math.min(...middle)).toBeLessThan(10);
  });
});
