import { expect, it } from 'vitest';
import { frameStep } from './clock';

it('час у грі не йде назад і не стрибає', () => {
  expect(frameStep(1016, 1000)).toEqual({ elapsed: 16, dt: 0.016 });
  // Кадр, датований раніше за старт циклу.
  expect(frameStep(400, 1000)).toEqual({ elapsed: 0, dt: 0 });
  // Повернення з іншої вкладки.
  expect(frameStep(61_000, 1000)).toEqual({ elapsed: 60_000, dt: 0.06 });
});
