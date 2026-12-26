import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * `show()` без другого аргументу — червоне сповіщення про помилку. Дев'ять
 * місць забули назвати тон, і «Профіль збережено» спливало червоним
 * (ADR-0290). Тест читає слова: успіх мусить казати, що він успіх.
 */
const SRC = join(__dirname, '..');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'));

describe('тон сповіщень', () => {
  it('добра новина не червона', () => {
    const loud: string[] = [];
    for (const name of files) {
      const source = readFileSync(join(SRC, name), 'utf8');
      for (const [call] of source.matchAll(/toast\.show\((['`])[^'`]*?\1\)/g)) {
        if (/(?<!не )(збережено|додано|скопійовано|оновлено|надіслано|вручено)/i.test(call) && !/Не вда/.test(call)) loud.push(`${name}: ${call}`);
      }
    }
    expect(loud).toEqual([]);
  });
});
