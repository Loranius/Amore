import { mulberry32 } from '@/features/home/mulberry32';

// ============================================================
// Сузір'я бажань — просторова композиція вішліста.
// ------------------------------------------------------------
// **Чому не сітка.** Попередня редакція розкладала бажання рядами й колонками
// і власник попросив це прибрати повністю. Вішліст має власну просторову мову — сфери
// висять сузір'ям, а не стоять шеренгою.
//
// **Чому не справжній random.** Позиція мусить бути стабільною між
// перемальовуваннями: сфера, що стрибає на кожен rerender, — це не сузір'я, а
// шум. Тут усе виводиться з id бажання, тож те саме бажання щоразу приходить
// на те саме місце.
// ============================================================

type WishSphereLayer = 'far' | 'mid' | 'near';

interface WishSphereSubject {
  id: number;
  /**
   * Вага мрії. Вона й вирішує розмір кулі.
   *
   * Власник сформулював прямо: приємне — маленька куля, бажане — середня,
   * жадане — велика. Шар глибини лишається, але тепер він лише відтінок:
   * коли розмір означає дві різні речі одночасно, він не означає жодної.
   */
  priority?: 'high' | 'medium' | 'low' | null;
}

/** Розмір області, у якій живе сузір'я, у пікселях. */
export interface WishSphereFieldSize {
  width: number;
  height: number;
}

export interface WishSpherePlacement {
  id: number;
  /** Частка ширини поля, 0..1. */
  x: number;
  /** Частка висоти поля, 0..1. */
  y: number;
  layer: WishSphereLayer;
  /** Видимий діаметр у пікселях. */
  diameter: number;
  /** Розмах повільного дрейфу, пікселі. */
  driftX: number;
  driftY: number;
  /** Період дихання, секунди. */
  period: number;
  /** Зсув фази, секунди: сусіди не гойдаються в такт. */
  phase: number;
}

export type WishSphereQuality = 'high' | 'balanced' | 'low' | 'fallback';

/**
 * Скільки сфер показувати.
 *
 * Стеля лишається, хоч сфери й дешевші за тіла: два десятки прозорих кіл із
 * власним світінням — це вже помітна робота композитора на телефоні, а сотня
 * бажань в одному кадрі не читається за жодної ціни.
 */
export function wishSphereCapacity(quality: WishSphereQuality): number {
  if (quality === 'high') return 16;
  if (quality === 'balanced') return 13;
  return 10;
}

/** Місце під кулею на дві стрічки назви (ADR-0279), пікселі. */
export const WISH_CAPTION_HEIGHT = 42;
/** Скільки площі поля можуть зайняти кулі з підписами. */
const FILL = 0.52;
const DIAMETER_MIN = 70;
const DIAMETER_MAX = 112;

/**
 * Вага мрії — головний множник розміру.
 *
 * Розкид 0.85 / 1.0 / 1.18 дає між крайніми відношення 1.39: різницю видно з
 * першого погляду, але найлегше бажання не стає крихтою.
 */
const PRIORITY_SCALE: Readonly<Record<string, number>> = {
  high: 1.18,
  medium: 1,
  low: 0.85,
};
const PRIORITY_DEFAULT = 1;

/**
 * Глибина трьома шарами — тепер справді делікатно.
 *
 * Було 0.86 / 1 / 1.12, і шар важив майже стільки ж, скільки має важити вага
 * мрії. Відтоді як розмір означає пріоритет, глибина лишає собі ±5%: цього
 * досить, щоб дальня куля читалась дальшою, і замало, щоб переплутати її з
 * легшим бажанням.
 */
const LAYER_SCALE: Readonly<Record<WishSphereLayer, number>> = {
  far: 0.95,
  mid: 1,
  near: 1.05,
};

/** Скільки місця сфера лишає навколо себе, у власних діаметрах. */
const SPACING = 1.1;
/** Скільки детермінованих спроб дає кожній сфері розкладка. */
const ATTEMPTS = 160;
/** Скільки разів розкладка пробує трохи менші кулі, якщо не стала. */
const REFITS = 6;
const REFIT_STEP = 0.93;

function finite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function layerOf(unit: number): WishSphereLayer {
  if (unit < 0.34) return 'far';
  if (unit < 0.72) return 'mid';
  return 'near';
}

/**
 * Базовий діаметр — розмір «бажаного» на середньому шарі.
 *
 * Рахується від кількості: три бажання заповнюють екран великими кулями, а
 * дюжина меншими, щоб кожна назва лишалась читабельною. Стала шкала 70…79 px
 * трималась на тому, що позаду стояв кристал; тепер поле належить бажанням.
 */
export function wishSphereBaseDiameter(field: WishSphereFieldSize, count: number): number {
  const area = Math.max(1, finite(field.width, 360)) * Math.max(1, finite(field.height, 640));
  const each = (area * FILL) / Math.max(1, finite(count, 1));
  // Площа однієї кулі з підписом: (k·d)·(k·d + підпис) = each.
  const side = (Math.sqrt(WISH_CAPTION_HEIGHT ** 2 + 4 * each) - WISH_CAPTION_HEIGHT) / 2;
  return Math.min(DIAMETER_MAX, Math.max(DIAMETER_MIN, side / SPACING));
}

export interface WishSphereFieldInput {
  subjects: readonly WishSphereSubject[];
  field: WishSphereFieldSize;
  quality: WishSphereQuality;
}

interface Spot { x: number; y: number; diameter: number }

/** Відстань від точки до підпису під кулею (0 — точка на підписі). */
function captionDistance(owner: Spot, x: number, y: number): number {
  const left = owner.x - owner.diameter / 2;
  const top = owner.y + owner.diameter / 2;
  const dx = Math.max(left - x, 0, x - (left + owner.diameter));
  const dy = Math.max(top - y, 0, y - (top + WISH_CAPTION_HEIGHT));
  return Math.hypot(dx, dy);
}

/** Скільки вільного місця між двома бажаннями: мінус — налягають. */
function clearance(a: Spot, b: Spot): number {
  const balls = Math.hypot(a.x - b.x, a.y - b.y) - ((a.diameter + b.diameter) / 2) * SPACING;
  const captionOfA = captionDistance(a, b.x, b.y) - b.diameter / 2;
  const captionOfB = captionDistance(b, a.x, a.y) - a.diameter / 2;
  const captions = Math.max(
    Math.abs(a.x - b.x) - (a.diameter + b.diameter) / 2,
    Math.abs((a.y + a.diameter / 2) - (b.y + b.diameter / 2)) - WISH_CAPTION_HEIGHT,
  );
  return Math.min(balls, captionOfA, captionOfB, captions);
}

/**
 * Розкладає бажання сузір'ям.
 *
 * Кожна сфера отримує власний детермінований генератор, засіяний її id: місце,
 * шар, розмір і фаза дрейфу виводяться звідти. Береться перше місце, де ані
 * куля, ані її назва не налягли на сусіда; якщо комусь місця не лишилось,
 * уся розкладка пробує трохи менші кулі. Перебір скінченний, тож результат
 * той самий за тих самих вхідних даних.
 */
export function buildWishSphereField(
  input: WishSphereFieldInput,
): readonly WishSpherePlacement[] {
  const subjects = input.subjects.slice(0, wishSphereCapacity(input.quality));
  if (subjects.length === 0) return [];

  let base = wishSphereBaseDiameter(input.field, subjects.length);
  let layout = placeAll(subjects, input.field, base);
  for (let refit = 0; refit < REFITS && !layout.fits && base > DIAMETER_MIN; refit += 1) {
    base = Math.max(DIAMETER_MIN, base * REFIT_STEP);
    layout = placeAll(subjects, input.field, base);
  }
  return layout.placed;
}

function placeAll(
  subjects: readonly WishSphereSubject[],
  field: WishSphereFieldSize,
  base: number,
): { placed: WishSpherePlacement[]; fits: boolean } {
  const width = Math.max(1, finite(field.width, 360));
  const height = Math.max(1, finite(field.height, 640));
  const placed: WishSpherePlacement[] = [];
  const spots: Spot[] = [];
  let fits = true;

  for (const subject of subjects) {
    const random = mulberry32((Math.floor(finite(subject.id, 0)) >>> 0) ^ 0x9e3779b9);
    const layer = layerOf(random());
    const weight = subject.priority ? (PRIORITY_SCALE[subject.priority] ?? PRIORITY_DEFAULT) : PRIORITY_DEFAULT;
    const diameter = base * weight * LAYER_SCALE[layer];
    const radius = diameter / 2;

    let best: { spot: Spot; score: number } | null = null;
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const spot: Spot = {
        x: radius + random() * Math.max(0, width - diameter),
        y: radius + random() * Math.max(0, height - diameter - WISH_CAPTION_HEIGHT),
        diameter,
      };
      const score = spots.reduce((least, other) => Math.min(least, clearance(spot, other)), width);
      if (best === null || score > best.score) best = { spot, score };
      if (score > 0) break;
    }

    const { spot, score } = best!;
    if (score <= 0) fits = false;
    spots.push(spot);
    placed.push({
      id: subject.id,
      x: spot.x / width,
      y: spot.y / height,
      layer,
      diameter,
      // §11: дуже повільно й майже непомітно. Це не орбіта і не пульс.
      driftY: 3 + random() * 4,
      driftX: 1 + random() * 3,
      period: 5 + random() * 4,
      phase: random() * 9,
    });
  }

  return { placed, fits };
}
