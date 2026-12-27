/** Довшого кроку світ не робить: після паузи все продовжується, а не стрибає. */
const LONGEST = 0.06;

/**
 * Скільки минуло між кадрами, мс, і на скільки секунд посунути світ.
 * Перший кадр після завантаження браузер інколи датує раніше за старт циклу;
 * від'ємний крок розганяє кожне згладжування замість гасити.
 */
export function frameStep(now: number, last: number): { readonly elapsed: number; readonly dt: number } {
  const elapsed = Math.max(0, now - last);
  return { elapsed, dt: Math.min(elapsed / 1000, LONGEST) };
}
