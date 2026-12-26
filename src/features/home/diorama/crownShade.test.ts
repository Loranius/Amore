import { describe, expect, it } from 'vitest';
import { CROWN_SPHERES, crownUniform, type CrownSphere } from './crownShade';

describe('тінь крони (ADR-0289)', () => {
  it('бере найбільші кулі, порожні місця не кидають тіні', () => {
    const few = crownUniform([[0, 1, 0, 0.2], [1, 1, 0, 0.6]]);
    expect(few).toHaveLength(CROWN_SPHERES);
    expect(few[0]!.w).toBe(0.6);
    expect(few.slice(2).every((s) => s.w === 0)).toBe(true);
    const many = Array.from({ length: 40 }, (_, i): CrownSphere => [i, 1, 0, i + 1]);
    expect(crownUniform(many).every((s) => s.w > 40 - CROWN_SPHERES)).toBe(true);
  });
});
