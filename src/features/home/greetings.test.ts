import { describe, expect, it } from 'vitest';
import { greetingsFor } from './greetings';

/** Слова пари власника — жодна інша пара не має їх почути (ADR-0300). */
const HOME_WORDS = /бубос|бубк|пупс|крошк|лєн(ок|усі|чик)|леноч|дімасі|дімонич/i;

describe('привітання на Головній', () => {
  it('пара власника лишається зі своїми словами', () => {
    const lena = greetingsFor(1, 'Лєна').join('\n');
    expect(lena).toContain('бубос');
    expect(lena).toContain('Лєнусік');
    expect(lena).not.toContain('Діма');
    expect(greetingsFor(1, 'Діма').join('\n')).toContain('Дімасік');
  });

  it('інші пари не чують чужих домашніх слів — навіть тезки', () => {
    for (const name of ['Ольга', 'Кирило', 'Лєна', 'Діма', 'Sam']) {
      for (const line of greetingsFor(10, name)) expect(line).not.toMatch(HOME_WORDS);
    }
  });

  it('ім’я — рівно таке, як записане при реєстрації, і є пестливі без імені', () => {
    const lines = greetingsFor(12, 'Ольга');
    expect(lines.filter((line) => line.includes('Ольга')).length).toBeGreaterThan(2);
    expect(lines.join('\n')).toContain('кошеня');
    expect(lines.join('\n')).toContain('зайчику');
  });

  it('поки пара невідома — мовчить', () => {
    expect(greetingsFor(null, 'Лєна')).toEqual([]);
  });
});
