import { describe, expect, it } from 'vitest';
import type { PlanRow } from '@/types';
import { summariseGrowth } from './growthSinceLastVisit';
import { homeNews, newMemoryIds } from './homeNews';

const TODAY = new Date(2026, 11, 25);
const plan = (over: Partial<PlanRow>): PlanRow => ({
  id: 7, title: 'Поїздка до Львова', status: 'planning', category: 'trip', confirmed: true,
  date_precision: 'range', start_date: '2026-12-26', end_date: '2026-12-28', ...over,
} as PlanRow);
const growth = (ids: string[], actor: number | null = null) => summariseGrowth(
  ids.map((id) => ({ id, actorId: actor })), new Set(),
);
const base = { growth: null, memory: null, partner: { id: 2, displayName: 'Марта' }, plans: [], days: 2051, today: TODAY };

describe('новина Головної', () => {
  it('нове з минулого візиту стоїть попереду плану й лічильника', () => {
    const news = homeNews({ ...base, growth: growth(['memory:1:preserved', 'memory:2:preserved', 'memory:3:preserved']), plans: [plan({})] });
    expect(news).toMatchObject({ kind: 'growth', title: '3 нові фото', to: '/memories' });
  });

  it('каже, хто приніс фото і з якого спогаду, але лише коли це знає', () => {
    const g = growth(['memory:1:preserved']);
    expect(homeNews({ ...base, growth: g }).detail).toBeNull();
    expect(homeNews({ ...base, growth: g, memory: { authorIds: [2], title: 'Кіно просто неба', date: '2026-07-19', to: '/memories/12' } }))
      .toMatchObject({ detail: 'Марта, «Кіно просто неба», 19 липня', to: '/memories/12' });
  });

  it('не приписує партнерові того, що додали обоє або сама людина', () => {
    const g = growth(['memory:1:preserved', 'memory:2:preserved']);
    const memory = { title: null, date: '2026-07-19', to: '/memories/12' };
    expect(homeNews({ ...base, growth: g, memory: { ...memory, authorIds: [1, 2] } }).detail).toBe('19 липня');
    expect(homeNews({ ...base, growth: g, memory: { ...memory, authorIds: [1] } }).detail).toBe('19 липня');
  });

  it('із кількох видів називає головний і рахує решту', () => {
    const news = homeNews({ ...base, growth: growth(['wish:1:fulfilled', 'media:1:finished', 'media:2:finished']) });
    expect(news.title).toBe('Здійснене бажання');
    expect(news.detail).toBe('і ще 2 нові миті');
  });

  it('перший візит — не новина: інакше новим було б геть усе', () => {
    const first = summariseGrowth([{ id: 'memory:1:preserved', actorId: null }], null);
    expect(homeNews({ ...base, growth: first, plans: [plan({})] }).kind).toBe('plan');
  });

  it('без новин показує найближчий план із днем', () => {
    expect(homeNews({ ...base, plans: [plan({})] })).toMatchObject({
      kind: 'plan', title: 'Поїздка до Львова', detail: 'Завтра, 26–28 грудня', to: '/plans/7',
    });
    expect(homeNews({ ...base, plans: [plan({ date_precision: 'day', start_date: '2026-12-25', end_date: null })] }).detail).toBe('Сьогодні, 25 грудня');
  });

  it('без новин і планів лишає дні разом, узгоджені за числом', () => {
    expect(homeNews(base)).toMatchObject({ kind: 'days', title: '2\u00a0051 день разом', to: '/journey' });
    expect(homeNews({ ...base, days: 2052 }).title).toBe('2\u00a0052 дні разом');
  });

  it('порожній портал без дати старту запрошує почати', () => {
    expect(homeNews({ ...base, days: null })).toMatchObject({ kind: 'start', to: '/memories' });
  });

  it('дістає номери нових фото з подій', () => {
    expect(newMemoryIds(growth(['memory:4:preserved', 'wish:1:fulfilled', 'memory:9:preserved']))).toEqual([4, 9]);
    expect(newMemoryIds(null)).toEqual([]);
  });
});
