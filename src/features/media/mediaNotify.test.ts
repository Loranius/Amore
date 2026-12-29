import { describe, expect, it } from 'vitest';
import { mediaAddedText } from '../../../supabase/functions/db-notify/mediaRules';

const row = { type: 'movie', status: 'want', title: 'Дюна' };

describe('сповіщення про фільм із пошуку', () => {
  it('називає, хто додав і що', () => {
    expect(mediaAddedText(row, { name: 'Діма', gender: 'male' }))
      .toBe('🎬 <b>Діма</b> додав новий фільм до перегляду:\n<b>Дюна</b>');
    expect(mediaAddedText({ ...row, status: 'watching' }, { name: 'Лєна', gender: 'female' }))
      .toContain('додала');
  });

  it('серіал називає серіалом', () => {
    expect(mediaAddedText({ ...row, type: 'series' }, { name: 'Діма' }))
      .toContain('новий серіал до перегляду');
  });

  it('додає короткий опис, екранований і обрізаний по слову', () => {
    expect(mediaAddedText(row, { name: 'Діма' }, ' Пустеля <і> прянощі. '))
      .toBe('🎬 <b>Діма</b> додав(ла) новий фільм до перегляду:\n<b>Дюна</b>\n\nПустеля &lt;і&gt; прянощі.');
    const long = mediaAddedText(row, { name: 'Діма' }, 'слово '.repeat(100))!;
    const description = long.split('\n\n')[1] ?? '';
    expect(description.length).toBeLessThanOrEqual(301);
    expect(description.endsWith('слово…')).toBe(true);
  });

  it('без опису не лишає порожнього хвоста', () => {
    for (const overview of ['', '   ', undefined, 42]) {
      expect(mediaAddedText(row, { name: 'Діма' }, overview)?.endsWith('<b>Дюна</b>')).toBe(true);
    }
  });

  it('мовчить про переглянуте, кинуте й книги', () => {
    for (const patch of [{ status: 'done' }, { status: 'dropped' }, { type: 'book' }]) {
      expect(mediaAddedText({ ...row, ...patch }, { name: 'Діма' })).toBeNull();
    }
  });

  it('екранує назву для HTML', () => {
    expect(mediaAddedText({ ...row, title: 'A <3 & B' }, { name: 'Діма' }))
      .toContain('A &lt;3 &amp; B');
  });
});
