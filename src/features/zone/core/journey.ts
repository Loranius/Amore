// Дорога між справами. Справи йдуть по черзі: відкрита перша незакрита, а до
// закритих можна повертатись. Чисті функції — жодної сцени й жодного сховища.
import type { Progress } from './save';

export interface Stop {
  readonly id: string;
  /** Усе, що треба зняти, щоб закрити справу. */
  readonly targets: readonly string[];
  readonly points: readonly string[];
}

const found = (stop: Stop, progress: Progress): number => stop.targets.filter((id) => progress.memories.includes(id)).length;

export function isClosed(stop: Stop, progress: Progress): boolean {
  return found(stop, progress) === stop.targets.length;
}

export function nextOpen<S extends Stop>(stops: readonly S[], progress: Progress): S | null {
  return stops.find((stop) => !isClosed(stop, progress)) ?? null;
}

/** Куди вже можна: закриті, розпочаті й перша незакрита. */
export function isReachable(stop: Stop, stops: readonly Stop[], progress: Progress): boolean {
  return found(stop, progress) > 0 || nextOpen(stops, progress)?.id === stop.id;
}

/**
 * Де починати. Прогрес, записаний, поки локація була одна, місця не називає:
 * хто справу там не закінчив, тому стояти там же, решті — до наступної.
 */
export function placeOf<S extends Stop>(stops: readonly S[], progress: Progress): S {
  const saved = stops.find(({ id }) => id === progress.place);
  if (saved) return saved;
  const begun = progress.point === null ? undefined : stops.find(({ points }) => points.includes(progress.point!));
  if (begun && !isClosed(begun, progress)) return begun;
  return nextOpen(stops, progress) ?? begun ?? stops[0]!;
}
