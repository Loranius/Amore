import { describe, expect, it } from 'vitest';
import { CUL_SENTENCE, CUL_STEPS, inSentence } from './culinaryConstants';

describe('замовлення страви реченням (ADR-0290)', () => {
  it('кожне запитання має пропуск у реченні', () => {
    expect(Object.keys(CUL_SENTENCE)).toEqual(CUL_STEPS.map((step) => step.key));
  });

  it('кілька варіантів з’єднуються, як у мові; власні назви не ламаються', () => {
    expect(inSentence([])).toBe('');
    expect(inSentence(['Курка'])).toBe('курка');
    expect(inSentence(['Курка', 'Гриби', 'Сир'])).toBe('курка, гриби й сир');
    expect(inSentence(['Авторська вигадка Клода'])).toBe('вигадка Клода');
  });

  it('жодне слово в реченні не починається з великої: воно стоїть посередині', () => {
    for (const step of CUL_STEPS) {
      for (const option of step.options) expect(inSentence([option])).toMatch(/^[^А-ЯҐЄІЇ]/);
    }
  });
});
