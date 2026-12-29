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

  it('мовчить про переглянуте, кинуте, серіали й книги', () => {
    for (const patch of [{ status: 'done' }, { status: 'dropped' }, { type: 'series' }, { type: 'book' }]) {
      expect(mediaAddedText({ ...row, ...patch }, { name: 'Діма' })).toBeNull();
    }
  });

  it('екранує назву для HTML', () => {
    expect(mediaAddedText({ ...row, title: 'A <3 & B' }, { name: 'Діма' }))
      .toContain('A &lt;3 &amp; B');
  });
});
