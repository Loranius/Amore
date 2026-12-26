// ============================================================
// Поле днів, на яке кладуть задум (ADR-0287).
// ============================================================
import { ymd } from '@/features/_shared/month';
import { planOccupiesDate } from '@/features/calendar/calendarPlans';
import { planStage } from './planStage';
import type { PlanRow } from '@/types';

/** П'ять тижнів: місяць наперед видно без гортання, а клітинка лишається під палець. */
export const LANDING_WEEKS = 5;

export interface LandingDay {
  iso: string;
  day: number;
  /** Місяць числом 0–11 — лише там, де він починається на полі. */
  month: number | null;
  past: boolean;
  isToday: boolean;
  /** Обоє мають вихідний у «Графіку». */
  bothFree: boolean;
  hasPlan: boolean;
}

export function landingDays(
  plans: readonly PlanRow[],
  daysOff: readonly string[],
  today = new Date(),
): LandingDay[] {
  const offset = (today.getDay() + 6) % 7;
  const free = new Set(daysOff);
  const live = plans.filter((plan) => planStage(plan) === 'scheduled');
  return Array.from({ length: LANDING_WEEKS * 7 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset + index);
    const iso = ymd(date.getFullYear(), date.getMonth() + 1, date.getDate());
    return {
      iso,
      day: date.getDate(),
      month: index === 0 || date.getDate() === 1 ? date.getMonth() : null,
      past: index < offset,
      isToday: index === offset,
      bothFree: free.has(iso),
      hasPlan: live.some((plan) => planOccupiesDate(plan, iso)),
    };
  });
}

/** Наскільки треба відтягнути корінець, щоб він відірвався. */
export const TEAR_PX = 56;

/** Корінець іде за пальцем лише від квитка: ліворуч і вниз. */
export function stubPull(dx: number, dy: number): { x: number; y: number; torn: boolean } {
  const x = Math.min(0, dx);
  const y = Math.max(0, dy);
  return { x, y, torn: Math.hypot(x, y) >= TEAR_PX };
}
