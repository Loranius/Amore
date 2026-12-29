// Що означають виміри: чисті функції, без екрана й без телефона.
import { HALF_PACE } from '../core/pace';

export interface PlaceMeasure {
  readonly name: string;
  /** Кадрів за секунду: пішки, з піднятим фотоапаратом і коли йде хвиля; null — такого тут нема. */
  readonly plain: number;
  readonly lens: number;
  readonly wave: number | null;
  /** Скільки мілісекунд коштує найважчий кадр, якщо телефон нічого не стримує. */
  readonly cost: number;
  /** Найдовша зупинка, мс. */
  readonly hitch: number;
  /** Скільки їхало, секунди. */
  readonly load: number;
}

export interface Trouble {
  readonly what: string;
  readonly ok: boolean;
  readonly note?: string;
}

export interface CheckResult {
  readonly pace: number;
  readonly places: readonly PlaceMeasure[];
  readonly parts: readonly Trouble[];
}

/** Нижче цього око вже бачить: 54 з 60. */
export const SMOOTH = 54;
/** Стільки має коштувати кадр, щоб у 16.7 мс лишався запас на саму сторінку. */
export const AFFORDABLE = 13;

/** Довший проміжок — це вже зупинка, а не повільний кадр: міряємо її окремо. */
export const STOP = 100;

/** Рівний хід. Одна зупинка на 0,4 с інакше виглядала б як «49 кадрів». */
export function fpsOf(gaps: readonly number[]): number {
  const even = gaps.filter((gap) => gap <= STOP);
  // Самі лише «зупинки» — це справді повільно, а не порожньо.
  const counted = even.length > gaps.length / 2 ? even : gaps;
  const spent = counted.reduce((sum, gap) => sum + gap, 0);
  return spent > 0 ? Math.round((counted.length * 1000) / spent) : 0;
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? 0 : sorted[Math.floor(sorted.length / 2)]!;
}

export const slowest = ({ plain, lens, wave }: PlaceMeasure): number => Math.min(plain, lens, wave ?? plain);

export interface Verdict {
  readonly good: boolean;
  readonly title: string;
  readonly advice: string;
}

const list = (places: readonly PlaceMeasure[]) => places.map(({ name }) => name).join(', ');

export function verdict({ pace, places, parts }: CheckResult): Verdict {
  const broken = parts.filter(({ ok }) => !ok).map(({ what }) => what);
  const also = broken.length > 0 ? ` Не працює: ${broken.join(', ')}.` : '';
  if (pace >= HALF_PACE) {
    const heavy = places.filter(({ cost }) => cost > AFFORDABLE);
    return {
      good: false,
      title: 'Телефон сам тримає 30 кадрів',
      advice: `Так він робить у режимі економії заряду або коли перегрівся. Вимкни економію, дай охолонути й перевір ще раз. ${
        heavy.length === 0 ? 'Самій грі потужності вистачає.' : `Запасу може забракнути тут: ${list(heavy)}.`}${also}`,
    };
  }
  const slow = places.filter((place) => slowest(place) < SMOOTH);
  if (slow.length > 0) return { good: false, title: `Повільно: ${slow.length} з ${places.length}`, advice: `Найвища якість важкувата тут: ${list(slow)}. У грі вона знизиться сама.${also}` };
  const stops = places.filter(({ hitch }) => hitch > STOP);
  if (stops.length > 0) return { good: false, title: 'Кадри рівні, але є зупинки', advice: `Гра на мить завмирає тут: ${list(stops)}.${also}` };
  return broken.length > 0
    ? { good: false, title: 'Швидкість гарна, але є збій', advice: also.trim() }
    : { good: true, title: 'Усе гаразд', advice: `Кадри рівні в усіх місцях, найменше ${Math.min(...places.map(slowest))} за секунду.` };
}

/** Те саме словами, щоб скопіювати. */
export function asText(result: CheckResult, about: readonly string[]): string {
  const { title, advice } = verdict(result);
  return [
    title, advice, '',
    'місце · пішки / фото / хвиля · мс · зупинка · завантаження',
    ...result.places.map((p) => `${p.name} · ${p.plain} / ${p.lens} / ${p.wave ?? '–'} · ${p.cost.toFixed(1)} · ${Math.round(p.hitch)} · ${p.load.toFixed(1)} с`),
    '', ...result.parts.map(({ what, ok, note }) => `${ok ? 'так' : 'НІ'} · ${what}${note ? ` · ${note}` : ''}`), '', ...about,
  ].join('\n');
}
