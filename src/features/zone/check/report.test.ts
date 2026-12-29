import { describe, expect, it } from 'vitest';
import { FULL_PACE, HALF_PACE } from '../core/pace';
import { asText, fpsOf, median, verdict, type PlaceMeasure } from './report';

const place = (name: string, more: Partial<PlaceMeasure> = {}): PlaceMeasure => ({ name, plain: 60, lens: 60, wave: 60, cost: 6, hitch: 18, load: 1.2, ...more });
const fine = [{ what: 'Пам’ять прогресу', ok: true }];

describe('висновок перевірки', () => {
  it('рівні 60 — гаразд', () => {
    expect(verdict({ pace: FULL_PACE, places: [place('Ківш'), place('Площа', { wave: null, plain: 59 })], parts: fine })).toMatchObject({ good: true, advice: expect.stringContaining('59') as string });
  });

  it('половинний ритм — це телефон, і гра про себе каже окремо', () => {
    const places = [place('Ківш', { plain: 30, lens: 30, wave: 30 })];
    const light = verdict({ pace: HALF_PACE, places, parts: fine });
    expect(light.title).toContain('Телефон сам');
    expect(light.advice).toContain('вистачає');
    expect(verdict({ pace: HALF_PACE, places: [place('Ківш', { cost: 19 })], parts: fine }).advice).toContain('забракнути тут: Ківш');
  });

  it('називає повільні місця, а не всі', () => {
    const { title, advice } = verdict({ pace: FULL_PACE, places: [place('Ківш'), place('Квартира', { lens: 41 })], parts: fine });
    expect(title).toBe('Повільно: 1 з 2');
    expect(advice).toContain('Квартира');
    expect(advice).not.toContain('Ківш');
  });

  it('збій видно і за гарної швидкості', () => {
    const result = { pace: FULL_PACE, places: [place('Ківш')], parts: [{ what: 'Звук', ok: false }] };
    expect(verdict(result)).toMatchObject({ good: false, advice: 'Не працює: Звук.' });
    expect(asText(result, ['Safari 26'])).toContain('НІ · Звук');
  });

  it('одна зупинка — не повільність: названо окремо', () => {
    const gaps = [...Array<number>(96).fill(16.67), 400];
    expect(fpsOf(gaps)).toBe(60);
    expect(fpsOf(Array<number>(8).fill(250))).toBe(4);
    const { title, advice } = verdict({ pace: FULL_PACE, places: [place('Ківш'), place('Квартира', { hitch: 400 })], parts: fine });
    expect([title, advice]).toEqual(['Кадри рівні, але є зупинки', 'Гра на мить завмирає тут: Квартира.']);
  });

  it('рахує кадри й середину', () => {
    expect([fpsOf([16.7, 16.7, 16.6]), fpsOf([]), median([9, 1, 5])]).toEqual([60, 0, 5]);
  });
});
