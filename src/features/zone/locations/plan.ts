// План дивиться на північ, гра — на −z. Спільне для всіх локацій: з метрів
// плану — у місце в грі, і куди повернути аркуш, щоб його було видно з точки.
import type { Spot } from '../core/look';

/** На якій висоті очі. */
export const EYE = 1.65;

export const spot = (at: readonly number[], y: number): Spot => ({ x: at[0]!, y, z: -at[1]! });

/** Поворот аркуша в точці `at`, щоб він дивився на `from`. */
export const facing = (at: readonly number[], from: readonly number[]): number => Math.atan2(from[0]! - at[0]!, -(from[1]! - at[1]!));

/** На крок попереду того, до чого приколото. */
export function ahead(at: readonly number[], yaw: number, y: number, step: number): Spot {
  const { x, z } = spot(at, y);
  return { x: x + Math.sin(yaw) * step, y, z: z + Math.cos(yaw) * step };
}
