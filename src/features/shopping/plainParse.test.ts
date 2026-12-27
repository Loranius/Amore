import { describe, expect, it } from 'vitest';
import { parseInputFallback } from './useShoppingItems';

// Парам без ШІ (ADR-0301) список ділить сам портал.
describe('розбір покупок без ШІ', () => {
  it('ділить за комою й рядком, бере кількість і полицю знайомого товару', () => {
    expect(parseInputFallback('молоко 2 л, Картопля 1,5 кг\nзубна паста,, ')).toEqual([
      { title: 'молоко', qty: '2 л', category: 'Інше' },
      { title: 'Картопля', qty: '1,5 кг', category: 'Овочі' },
      { title: 'зубна паста', qty: null, category: 'Гігієна' },
    ]);
  });

  it('число без міри — частина назви, а не кількість', () => {
    expect(parseInputFallback('Кола 0, батарейки 2032, 5 яблук')).toEqual([
      { title: 'Кола 0', qty: null, category: 'Інше' },
      { title: 'батарейки 2032', qty: null, category: 'Інше' },
      { title: '5 яблук', qty: null, category: 'Інше' },
    ]);
  });
});
