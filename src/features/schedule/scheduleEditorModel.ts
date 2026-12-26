// ============================================================
// Заповнення місяця: лише вихідні (ADR-0285).
// ------------------------------------------------------------
// Власник, 2026-12-26: «робочі зміни прибрати, залишити можливість додавати
// лише вихідні, а всі решта днів стають робочими автоматично».
// ============================================================
import { daysInMonth, ymd } from '@/features/_shared/month';
import type { ScheduleChange, ScheduleMark } from './useSchedule';

export type TemplateKind = 'two-two' | 'three-three' | 'weekend';

export const TEMPLATE_LABEL: Record<TemplateKind, string> = {
  weekend: 'Сб і нд',
  'two-two': '2 через 2',
  'three-three': '3 через 3',
};

function isTemplateOff(kind: TemplateKind, yr: number, mo: number, day: number): boolean {
  if (kind === 'weekend') {
    const weekDay = new Date(yr, mo - 1, day).getDay();
    return weekDay === 0 || weekDay === 6;
  }
  const blockSize = kind === 'two-two' ? 2 : 3;
  return Math.floor((day - 1) / blockSize) % 2 === 1;
}

function monthChanges(userId: number, yr: number, mo: number, isOff: (day: number) => boolean): ScheduleChange[] {
  return Array.from({ length: daysInMonth(yr, mo) }, (_, index) => {
    const mark: ScheduleMark = isOff(index + 1) ? 'Х' : '';
    return { userId, date: ymd(yr, mo, index + 1), mark };
  });
}

export function buildTemplateChanges(userId: number, yr: number, mo: number, kind: TemplateKind): ScheduleChange[] {
  return monthChanges(userId, yr, mo, (day) => isTemplateOff(kind, yr, mo, day));
}

export function buildClearChanges(userId: number, yr: number, mo: number): ScheduleChange[] {
  return monthChanges(userId, yr, mo, () => false);
}

/** Вихідні минулого місяця на ті самі числа; чисел, яких там не було, не вигадує. */
export function buildCopyChanges({ userId, yr, mo, previousYr, previousMo, previousMarks }: {
  userId: number;
  yr: number;
  mo: number;
  previousYr: number;
  previousMo: number;
  previousMarks: Record<string, string>;
}): ScheduleChange[] {
  const previousTotal = daysInMonth(previousYr, previousMo);
  return monthChanges(userId, yr, mo, (day) => (
    day <= previousTotal && previousMarks[ymd(previousYr, previousMo, day)] === 'Х'
  ));
}
