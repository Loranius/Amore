import { describe, expect, it } from 'vitest';
import { LANDING_WEEKS, landingDays, stubPull, TEAR_PX } from './planLanding';
import type { PlanRow } from '@/types';

// Задум кладуть на день, а не вписують у поле (ADR-0287).

const TODAY = new Date(2026, 11, 26); // субота
const plan = (over: Partial<PlanRow>): PlanRow => ({
  id: 1, title: 'План', description: null, category: 'other', status: 'planning',
  cover_url: null, url: null, start_date: null, end_date: null, start_time: null,
  date_precision: 'none', location_name: null, place_id: null, budget: null, proposed_by: null,
  confirmed: true, created_by: 1, created_at: '2026-07-01T10:00:00Z',
  updated_at: '2026-07-01T10:00:00Z', completed_at: null, ...over,
});

describe('поле днів', () => {
  const days = landingDays([
    plan({ id: 1, start_date: '2026-12-31', date_precision: 'day' }),
    plan({ id: 2, status: 'done', start_date: '2026-12-29', date_precision: 'day' }),
  ], ['2026-12-27', '2027-01-04'], TODAY);

  it('п’ять тижнів із понеділка, через межу року', () => {
    expect(days).toHaveLength(LANDING_WEEKS * 7);
    expect(days[0]!.iso).toBe('2026-12-21');
    expect(days.at(-1)!.iso).toBe('2027-01-24');
  });

  it('минулі дні не приймають задум, сьогодні — приймає', () => {
    expect(days.filter((d) => d.past).map((d) => d.day)).toEqual([21, 22, 23, 24, 25]);
    expect(days.find((d) => d.isToday)?.iso).toBe('2026-12-26');
  });

  it('місяць підписано там, де він починається', () => {
    expect(days.filter((d) => d.month !== null).map((d) => d.iso)).toEqual(['2026-12-21', '2027-01-01']);
  });

  it('видно дні, коли обоє вільні, і зайняті живим планом', () => {
    expect(days.filter((d) => d.bothFree).map((d) => d.iso)).toEqual(['2026-12-27', '2027-01-04']);
    expect(days.filter((d) => d.hasPlan).map((d) => d.iso)).toEqual(['2026-12-31']);
  });
});

describe('корінець квитка', () => {
  it('рветься лише від квитка й лише далеким рухом', () => {
    expect(stubPull(-TEAR_PX, 0).torn).toBe(true);
    expect(stubPull(0, TEAR_PX).torn).toBe(true);
    expect(stubPull(-20, 10).torn).toBe(false);
    expect(stubPull(200, -200)).toEqual({ x: 0, y: 0, torn: false });
  });
});
