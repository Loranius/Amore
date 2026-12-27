// Дозиметр: веде до кадру. Чиста функція — стрілка, сила й частота клацань
// завжди з тих самих чисел, тож звук і картинка не розходяться.
import { aim, shortestAngle, type LookState, type Spot } from './look';

export interface Reading {
  /** Куди повернути стрілку на приладі, радіани; 0 — просто вперед, плюс — праворуч. */
  readonly needle: number;
  /** 0…1: наскільки ми близько до кадру. */
  readonly strength: number;
  /** Клацань за секунду. */
  readonly ticksPerSecond: number;
  /** Чи варто підказати край екрана, до якого повернутись. */
  readonly edge: 'left' | 'right' | null;
}

export const SILENT: Reading = { needle: 0, strength: 0, ticksPerSecond: 0, edge: null };

const EDGE_ANGLE = 0.38;

/**
 * `heading` — куди йти: найближча точка дороги або сам кадр, якщо він уже
 * поруч. Навпростець стрілка вела б крізь будинки. `distance` — скільки ще.
 */
export function readDosimeter(
  look: LookState,
  from: Spot,
  heading: Spot,
  reach: number,
  distance = Math.hypot(heading.x - from.x, heading.z - from.z),
): Reading {
  const direction = aim(from, heading);
  // Поворот ліворуч — додатний, а стрілка приладу дивиться праворуч за плюсом.
  const needle = -shortestAngle(look.yaw, direction.yaw);
  const facing = (1 + Math.cos(needle)) / 2;
  const nearness = Math.min(1, reach / Math.max(distance, 0.001));
  const strength = Math.min(1, facing ** 3 * nearness ** 1.5);
  return {
    needle,
    strength,
    ticksPerSecond: 0.7 + strength * strength * 13,
    edge: Math.abs(needle) < EDGE_ANGLE ? null : needle > 0 ? 'right' : 'left',
  };
}

export type Framing = 'locked' | 'far' | 'off';

/** Знахідка має бути у внутрішній частині рамки — інакше на відбитку її зріже край. */
const FRAME_SHARE = 0.55;

/**
 * Чи в кадрі те, що треба. `look` — напрямок крізь центр рамки, а не екрана.
 * Допуск щедрий, але знахідка на відбитку мусить бути цілою.
 */
export function frameTarget(
  look: LookState,
  from: Spot,
  target: Spot,
  reach: number,
  halfWidth: number,
  halfHeight: number,
): Framing {
  const direction = aim(from, target);
  const horizontal = Math.abs(shortestAngle(look.yaw, direction.yaw));
  const vertical = Math.abs(look.pitch - direction.pitch);
  if (horizontal > halfWidth * FRAME_SHARE || vertical > halfHeight * FRAME_SHARE) return 'off';
  return Math.hypot(target.x - from.x, target.z - from.z) <= reach ? 'locked' : 'far';
}
