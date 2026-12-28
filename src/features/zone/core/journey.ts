// Дорога між справами. Справи йдуть по черзі: відкрита перша незакрита, а до
// закритих можна повертатись. Черга своя в кожному етапі дня: хто не закінчив
// ранок, а вже має перепустку на фотосесію, їде туди, а ранок лишається відкритим.
// Чисті функції — жодної сцени й жодного сховища.
import type { Stage } from '../content/vault';
import type { Progress } from './save';

export interface Stop {
  readonly id: string;
  /** Усе, що треба зняти, щоб закрити справу. */
  readonly targets: readonly string[];
  readonly points: readonly string[];
  /** З якого етапу дня сюди пускають. */
  readonly stage: Stage;
}

const found = (stop: Stop, progress: Progress): number => stop.targets.filter((id) => progress.memories.includes(id)).length;

export function isClosed(stop: Stop, progress: Progress): boolean {
  return found(stop, progress) === stop.targets.length;
}

/** Перша незакрита справа етапу. */
function firstOf<S extends Stop>(stage: Stage, stops: readonly S[], progress: Progress): S | null {
  return stops.find((stop) => stop.stage === stage && !isClosed(stop, progress)) ?? null;
}

/** Куди вже можна з відкритих етапів: закриті, розпочаті й перша незакрита кожного. */
export function isReachable(stop: Stop, stops: readonly Stop[], progress: Progress, opened: Stage): boolean {
  return stop.stage <= opened && (found(stop, progress) > 0 || firstOf(stop.stage, stops, progress)?.id === stop.id);
}

/** Куди далі: спершу вперед від місця, де стоїмо, тоді — до пропущеного; null — у відкритому все закрито. */
export function nextOpen<S extends Stop>(stops: readonly S[], progress: Progress, opened: Stage, from?: Stop): S | null {
  const waiting = stops.filter((stop) => !isClosed(stop, progress) && isReachable(stop, stops, progress, opened));
  const here = stops.findIndex(({ id }) => id === from?.id);
  return waiting.find((stop) => stops.indexOf(stop) > here) ?? waiting[0] ?? null;
}

/**
 * Де починати. Прогрес, записаний, поки локація була одна, місця не називає:
 * хто справу там не закінчив, тому стояти там же, решті — до наступної.
 * `arrived` — етап щойно зісканованої перепустки: вона веде одразу до нього.
 */
export function placeOf<S extends Stop>(stops: readonly S[], progress: Progress, opened: Stage, arrived: Stage = 0): S {
  const open = stops.filter(({ stage }) => stage <= opened);
  const place = savedPlace(open, progress, opened);
  return (place.stage < arrived ? firstOf(arrived, open, progress) : null) ?? place;
}

function savedPlace<S extends Stop>(open: readonly S[], progress: Progress, opened: Stage): S {
  const saved = open.find(({ id }) => id === progress.place);
  if (saved) return saved;
  const begun = progress.point === null ? undefined : open.find(({ points }) => points.includes(progress.point!));
  if (begun && !isClosed(begun, progress)) return begun;
  return nextOpen(open, progress, opened) ?? begun ?? open[0]!;
}
