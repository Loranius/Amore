// ============================================================
// Порядок спогадів у часі: роки, сусіди, «скільки минуло», нове.
// ------------------------------------------------------------
// Чисті функції без React. Розкладку на екрані рахує `memoryFlight.ts`.
// ============================================================
import { pluralUA } from '@/lib/utils';

/** Порядок усюди один — найновіший перший. */
export interface ThreadMoment {
  id: number;
  /** YYYY-MM-DD — день самого спогаду. */
  memory_date: string;
}

const DAY_MS = 86_400_000;

/** Дні між двома датами YYYY-MM-DD. UTC, тож перехід на літній час не дає 0.96 дня. */
export function daysApart(newer: string, older: string): number {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.max(0, Math.round((toUtc(newer) - toUtc(older)) / DAY_MS));
}

/**
 * Скільки минуло, словами: «день», «5 днів», «тиждень», «7 тижнів»,
 * «місяць», «4 місяці», «рік», «2 роки й 3 місяці». Нуль днів — порожньо:
 * «того ж дня» каже викликач, бо це вже інше речення.
 *
 * Місяць тут — 30.44 дня, середній григоріанський. Підпис наближений
 * навмисно: пара читає «скільки минуло», а не рахує дні. Одиниця без
 * числа («тиждень», а не «1 тиждень») — бо так кажуть.
 */
export function durationLabel(days: number): string {
  const counted = (n: number, forms: readonly [string, string, string]) =>
    (n === 1 ? forms[0] : `${n} ${pluralUA(n, forms)}`);
  if (days <= 0) return '';
  if (days < 7) return counted(days, ['день', 'дні', 'днів']);
  if (days < 61) return counted(Math.round(days / 7), ['тиждень', 'тижні', 'тижнів']);
  const totalMonths = Math.round(days / 30.44);
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const monthsWord = counted(months, ['місяць', 'місяці', 'місяців']);
  if (years === 0) return monthsWord;
  const yearsWord = counted(years, ['рік', 'роки', 'років']);
  return months === 0 ? yearsWord : `${yearsWord} й ${monthsWord}`;
}

const yearOf = (iso: string) => Number(iso.slice(0, 4));

/** Роки каруселі: від найновішого, кожен зі своїм першим спогадом і числом спогадів. */
export interface ThreadYear {
  year: number;
  /** Індекс першого (найновішого) спогаду цього року в списку. */
  firstIndex: number;
  count: number;
}

export function threadYears(moments: readonly ThreadMoment[]): ThreadYear[] {
  const years: ThreadYear[] = [];
  moments.forEach((moment, index) => {
    const year = yearOf(moment.memory_date);
    const last = years[years.length - 1];
    if (last && last.year === year) last.count += 1;
    else years.push({ year, firstIndex: index, count: 1 });
  });
  return years;
}

/**
 * Ширина мініатюри, з якою фото просять у сховища: сусіди на сторінці
 * спогаду й підложка обкладинки беруть ту саму адресу.
 */
const THREAD_FRAME_CSS_WIDTH = 152;
const THREAD_FRAME_CSS_WIDTH_WIDE = 260;

export function threadFrameCssWidth(viewportWidth: number): number {
  return viewportWidth >= 720 ? THREAD_FRAME_CSS_WIDTH_WIDE : THREAD_FRAME_CSS_WIDTH;
}

/** Ширина вікна там, де вікно є; без нього — телефонна. */
export function currentFrameCssWidth(): number {
  return threadFrameCssWidth(typeof window === 'undefined' ? 0 : window.innerWidth);
}

// ── Сусіди на нитці ─────────────────────────────────────────

/** Те, що треба знати про спогад, щоб назвати його сусідом. */
export interface ThreadNamedMoment {
  id: number;
  memory_date: string;
  title: string;
}

/** Назва спогаду для речення: без назви — його дата цифрами. */
function spoken(moment: ThreadNamedMoment): string {
  const title = moment.title.trim();
  if (title) return `«${title}»`;
  const [y, m, d] = moment.memory_date.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

export interface ThreadNeighbor<T> {
  moment: T;
  /** «через 3 тижні», «за місяць до того», «того ж дня». */
  label: string;
}

/**
 * Попередній і наступний спогади на нитці — для сторінки спогаду (ADR-0250).
 *
 * `moments` — у порядку галереї, найновіший перший. «Новіший» стоїть на
 * нитці ВИЩЕ, тож у реченні він «через N», а старіший — «за N до того».
 */
export function threadNeighbors<T extends ThreadNamedMoment>(
  moments: readonly T[],
  id: number,
): { newer: ThreadNeighbor<T> | null; older: ThreadNeighbor<T> | null } {
  const index = moments.findIndex((m) => m.id === id);
  if (index < 0) return { newer: null, older: null };
  const here = moments[index]!;
  const newer = moments[index - 1];
  const older = moments[index + 1];
  const after = (days: number) => (days === 0 ? 'того ж дня' : `через ${durationLabel(days)}`);
  const before = (days: number) => (days === 0 ? 'того ж дня' : `за ${durationLabel(days)} до того`);
  return {
    newer: newer ? { moment: newer, label: after(daysApart(newer.memory_date, here.memory_date)) } : null,
    older: older ? { moment: older, label: before(daysApart(here.memory_date, older.memory_date)) } : null,
  };
}

/**
 * Де ляже спогад із цією датою — рядок у композері (ADR-0250).
 *
 * Найближчий СТАРШИЙ спогад кращий за молодший: нитка читається з
 * минулого, і «через 4 місяці після «Карпат»» каже про новий спогад
 * більше, ніж «за рік до «Львова»». Спогад, який редагують, сам собі не
 * сусід. Рівна дата рахується старшою: на нитці нове стає вище.
 */
export function landingLabel(
  moments: readonly ThreadNamedMoment[],
  memoryDate: string,
  excludeId?: number,
): string {
  const others = moments.filter((m) => m.id !== excludeId);
  if (others.length === 0) return 'Перший спогад';
  const date = memoryDate.slice(0, 10);
  const older = others
    .filter((m) => m.memory_date.slice(0, 10) <= date)
    .reduce<ThreadNamedMoment | null>((best, m) => (!best || m.memory_date > best.memory_date ? m : best), null);
  if (older) {
    const days = daysApart(date, older.memory_date);
    return days === 0
      ? `Того ж дня, що й ${spoken(older)}`
      : `Через ${durationLabel(days)} після ${spoken(older)}`;
  }
  const newer = others.reduce((best, m) => (m.memory_date < best.memory_date ? m : best));
  return `За ${durationLabel(daysApart(newer.memory_date, date))} до ${spoken(newer)}`;
}

// ── Нове від партнера ──────────────────────────────────────

export interface ThreadAuthoredMoment {
  id: number;
  created_by: number | null;
  /** ISO-мітка створення запису. */
  created_at: string;
}

/**
 * Спогади, які склав ПАРТНЕР після останнього візиту на галерею (ADR-0251).
 *
 * Це єдине, що на нитці світиться акцентом. «Найновіший» вузол світився
 * завжди й тому нічого не казав: він просто верхній. А пара заходить
 * асинхронно — один додає вдень, другий гортає ввечері, — і питання
 * вечора саме таке: «що новенького поклав він/вона?».
 *
 * Свої спогади не світяться: свій ти бачив, бо сам його склав. Без мітки
 * попереднього візиту (перший вхід на цьому пристрої) не світиться
 * нічого — інакше весь архів спалахнув би «новим».
 */
export function unseenFromPartner(
  moments: readonly ThreadAuthoredMoment[],
  meId: number,
  seenSince: string | null,
): Set<number> {
  // Порівнюються числа, а не рядки: база пише `+00:00`, браузер — `Z`, і
  // рядкове порівняння двох записів однієї миті збрехало б.
  const since = seenSince ? Date.parse(seenSince) : Number.NaN;
  if (!Number.isFinite(since)) return new Set();
  return new Set(
    moments
      .filter((m) => m.created_by !== null && m.created_by !== meId && Date.parse(m.created_at) > since)
      .map((m) => m.id),
  );
}
