import { describe, expect, it } from 'vitest';
import {
  daysApart, durationLabel, landingLabel, threadFrameCssWidth, threadNeighbors, threadYears, unseenFromPartner,
  type ThreadMoment,
} from './memoryThread';

// Порядок спогадів у часі.

const m = (id: number, memory_date: string): ThreadMoment => ({ id, memory_date });

describe('роки каруселі', () => {
  it('кожен рік знає свій перший спогад і скільки їх', () => {
    expect(threadYears([m(1, '2026-03-01'), m(2, '2025-12-30'), m(3, '2025-06-01'), m(4, '2023-02-02')])).toEqual([
      { year: 2026, firstIndex: 0, count: 1 },
      { year: 2025, firstIndex: 1, count: 2 },
      { year: 2023, firstIndex: 3, count: 1 },
    ]);
    expect(threadYears([])).toEqual([]);
  });

  it('дні рахуються в UTC: перехід на літній час не з\'їдає дня', () => {
    expect(daysApart('2025-03-31', '2025-03-29')).toBe(2);
    expect(daysApart('2025-10-27', '2025-10-25')).toBe(2);
  });
});

// ── Сусіди й місце на нитці (ADR-0250) ─────────────────────

describe('скільки минуло — словами, як кажуть', () => {
  it('одиниця без числа, далі узгоджене число', () => {
    expect(durationLabel(0)).toBe('');
    expect(durationLabel(1)).toBe('день');
    expect(durationLabel(3)).toBe('3 дні');
    expect(durationLabel(5)).toBe('5 днів');
    expect(durationLabel(7)).toBe('тиждень');
    expect(durationLabel(21)).toBe('3 тижні');
    expect(durationLabel(31 * 2)).toBe('2 місяці');
    expect(durationLabel(30)).toBe('4 тижні');
  });
});

describe('сусіди на нитці', () => {
  const thread = [
    { id: 3, memory_date: '2025-09-12', title: 'Карпати' },
    { id: 2, memory_date: '2025-08-22', title: '' },
    { id: 1, memory_date: '2025-08-22', title: 'Львів' },
  ];

  it('новіший — «через», старіший — «за … до того»', () => {
    const { newer, older } = threadNeighbors(thread, 2);
    expect(newer?.moment.id).toBe(3);
    expect(newer?.label).toBe('через 3 тижні');
    expect(older?.moment.id).toBe(1);
    expect(older?.label).toBe('того ж дня');
  });

  it('на кінцях нитки сусід лише один', () => {
    expect(threadNeighbors(thread, 3).newer).toBeNull();
    expect(threadNeighbors(thread, 1).older).toBeNull();
  });

  it('чужий id — без сусідів', () => {
    expect(threadNeighbors(thread, 99)).toEqual({ newer: null, older: null });
  });
});

describe('де ляже новий спогад', () => {
  const thread = [
    { id: 3, memory_date: '2025-09-12', title: 'Карпати' },
    { id: 1, memory_date: '2024-05-01', title: '' },
  ];

  it('від найближчого старшого спогаду', () => {
    expect(landingLabel(thread, '2026-01-12')).toBe('Через 4 місяці після «Карпати»');
    expect(landingLabel(thread, '2025-09-12')).toBe('Того ж дня, що й «Карпати»');
  });

  it('спогад без назви названо датою', () => {
    expect(landingLabel(thread, '2024-05-15')).toBe('Через 2 тижні після 01.05.2024');
  });

  it('раніше за все — на початок нитки', () => {
    expect(landingLabel(thread, '2023-05-01')).toBe('За рік до 01.05.2024');
  });

  it('спогад, який редагують, сам собі не сусід', () => {
    expect(landingLabel([thread[0]!], '2025-09-12', 3)).toBe('Перший спогад');
  });
});

describe('акцент — нове від партнера (ADR-0251)', () => {
  const moments = [
    { id: 3, created_by: 2, created_at: '2026-10-12T09:00:00Z' },
    { id: 2, created_by: 1, created_at: '2026-10-12T08:00:00Z' },
    { id: 1, created_by: 2, created_at: '2026-10-01T08:00:00Z' },
  ];

  it('світиться лише складене партнером після останнього візиту', () => {
    expect([...unseenFromPartner(moments, 1, '2026-10-10T00:00:00Z')]).toEqual([3]);
  });

  it('свої спогади не світяться ніколи', () => {
    expect(unseenFromPartner(moments, 2, '2026-01-01T00:00:00Z').has(3)).toBe(false);
  });

  it('перший візит на пристрої — не світиться нічого, а не весь архів', () => {
    expect(unseenFromPartner(moments, 1, null).size).toBe(0);
  });
});

describe('мітка візиту в різних записах часу', () => {
  it('«+00:00» з бази й «Z» з браузера порівнюються як час, а не як рядки', () => {
    const moments = [{ id: 1, created_by: 2, created_at: '2026-10-12T09:00:00.500+00:00' }];
    expect(unseenFromPartner(moments, 1, '2026-10-12T09:00:00.000Z').has(1)).toBe(true);
    expect(unseenFromPartner(moments, 1, '2026-10-12T09:00:01.000Z').has(1)).toBe(false);
  });

  it('зіпсована мітка в сховищі — не світиться нічого', () => {
    const moments = [{ id: 1, created_by: 2, created_at: '2026-10-12T09:00:00Z' }];
    expect(unseenFromPartner(moments, 1, 'не дата').size).toBe(0);
  });
});

describe('ширина кадру від вікна (ADR-0254)', () => {
  it('телефон просить 152, широкий екран — 260, поріг 720 як в альбомі', () => {
    expect(threadFrameCssWidth(412)).toBe(152);
    expect(threadFrameCssWidth(719)).toBe(152);
    expect(threadFrameCssWidth(720)).toBe(260);
    expect(threadFrameCssWidth(1440)).toBe(260);
  });
});
