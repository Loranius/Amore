// Детермінований генератор для сцени: та сама площа щоразу, на кожному телефоні.
// Справжньої випадковості грі не треба — інакше після перезавантаження вкладки
// дерева стояли б в іншому місці.

export type Rng = () => number;

/** mulberry32: 32-бітний стан, рівномірно в [0, 1). */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function between(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}
