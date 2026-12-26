import { describe, expect, it } from 'vitest';
import { buildFallingLeaves } from './fallingLeaves';
import { crownSpheres } from './crownSpheres';

const cards = { count: 3, centre: new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]) };

describe('листки, що падають', () => {
  it('зриваються зі справжніх листків і щоразу однаково', () => {
    const a = buildFallingLeaves('2022-12-26', cards, 'high');
    for (let k = 0; k < a.count; k += 1) expect([1, 4, 7]).toContain(a.from[k * 3]);
    expect(buildFallingLeaves('2022-12-26', cards, 'high')).toEqual(a);
  });

  it('слабший пристрій — менше, голе дерево — жодного', () => {
    expect(buildFallingLeaves('s', cards, 'low').count).toBeLessThan(buildFallingLeaves('s', cards, 'high').count);
    expect(buildFallingLeaves('s', cards, 'fallback').count).toBe(0);
    expect(buildFallingLeaves('s', { count: 0, centre: new Float32Array() }, 'high').count).toBe(0);
  });
});

describe('кулі крони для тіні', () => {
  it('ялина без мас — яруси, ширші донизу', () => {
    const leaves = { positions: new Float32Array([2, 1, 0, 1, 5, 0, 0.3, 9, 0]) };
    const spheres = crownSpheres({ crown: [], leaves, height: 10 } as unknown as Parameters<typeof crownSpheres>[0], 0.5, 1);
    expect(spheres.map((s) => Number(s[3].toFixed(4)))).toEqual([0.85, 0.425, 0.1275]);
    expect(spheres[0]![1]).toBeLessThan(spheres[2]![1]);
  });
});
