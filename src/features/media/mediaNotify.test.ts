import { describe, expect, it } from 'vitest';
import { STATUS_CONFIG } from './mediaConstants';
import { mediaAddedText } from '../../../supabase/functions/db-notify/mediaRules';

const row = { type: 'movie', status: 'want', title: 'Дюна' };

// Вимога власника 2026-12-29: пошук сповіщає пару — назва, статус, опис.
describe('сповіщення про фільм із пошуку', () => {
  it('називає, хто додав і що', () => {
    expect(mediaAddedText(row, { name: 'Діма', gender: 'male' }))
      .toBe('🎬 <b>Діма</b> додав новий фільм:\n<b>Дюна</b>\n📌 В планах');
    expect(mediaAddedText({ ...row, status: 'watching' }, { name: 'Лєна', gender: 'female' }))
      .toContain('додала');
  });

  it('серіал називає серіалом', () => {
    expect(mediaAddedText({ ...row, type: 'series' }, { name: 'Діма' }))
      .toContain('новий серіал:');
  });

  it('додає короткий опис, екранований і обрізаний по слову', () => {
    expect(mediaAddedText(row, { name: 'Діма' }, ' Пустеля <і> прянощі. '))
      .toBe('🎬 <b>Діма</b> додав(ла) новий фільм:\n<b>Дюна</b>\n📌 В планах\n\nПустеля &lt;і&gt; прянощі.');
    const long = mediaAddedText(row, { name: 'Діма' }, 'слово '.repeat(100))!;
    const description = long.split('\n\n')[1] ?? '';
    expect(description.length).toBeLessThanOrEqual(301);
    expect(description.endsWith('слово…')).toBe(true);
  });

  it('без опису не лишає порожнього хвоста', () => {
    for (const overview of ['', '   ', undefined, 42]) {
      expect(mediaAddedText(row, { name: 'Діма' }, overview)?.endsWith('📌 В планах')).toBe(true);
    }
  });

  it('пише статус, у який додали', () => {
    for (const [status, label] of Object.entries(STATUS_CONFIG.movie)) {
      expect(mediaAddedText({ ...row, status }, { name: 'Діма' })).toContain(`📌 ${label}`);
    }
  });

  it('мовчить про книги й невідомий статус', () => {
    for (const patch of [{ type: 'book' }, { status: 'щось' }]) {
      expect(mediaAddedText({ ...row, ...patch }, { name: 'Діма' })).toBeNull();
    }
  });

  it('екранує назву для HTML', () => {
    expect(mediaAddedText({ ...row, title: 'A <3 & B' }, { name: 'Діма' }))
      .toContain('A &lt;3 &amp; B');
  });
});
