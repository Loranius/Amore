import { expect, it } from 'vitest';
import { COMMON } from './shaders';

const body = (name: string) => new RegExp(`float ${name}\\(vec2 \\w+\\) \\{([\\s\\S]*?)\\n\\}`).exec(COMMON)?.[1] ?? '';

it('вузли сітки шуму рахуються цілими: дробовий хеш рве його лініями на частині телефонів', () => {
  expect(body('vnoise').match(/knot\(/g)).toHaveLength(4);
  expect(body('vnoise')).not.toContain('hash21');
  expect(body('knot')).toContain('uvec2(ivec2(cell))');
  expect(body('knot')).not.toMatch(/fract|sin/);
});
