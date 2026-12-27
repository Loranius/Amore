import { describe, expect, it } from 'vitest';
import { routeErrorText } from './routeErrorText';

describe('помилка розділу словами', () => {
  it('технічна англійська на екран не потрапляє', () => {
    for (const message of [
      'Error creating WebGL context.',
      'Failed to fetch dynamically imported module: https://x/assets/a.js',
      "Cannot read properties of undefined (reading 'id')",
    ]) {
      expect(routeErrorText(new Error(message))).not.toMatch(/[a-z]{4,}/i);
    }
  });

  it('каже, що робити, коли браузер не дав полотна', () => {
    expect(routeErrorText(new Error('Error creating WebGL context.'))).toContain('Закрийте зайві вкладки');
  });

  it('власні українські повідомлення лишає', () => {
    expect(routeErrorText(new Error('Немає зв’язку з базою.'))).toBe('Немає зв’язку з базою.');
    expect(routeErrorText('рядок')).toContain('Решта порталу працює');
  });
});
