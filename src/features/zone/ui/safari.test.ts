// Що рушій Safari малює не так, як Chromium: знайдено прогоном у WebKit і назад не повертаємо.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('..', import.meta.url);
const files = (kind: string) => readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith(kind) && !name.endsWith(`.test${kind}`))
  .map((name) => [name, readFileSync(new URL(name, ROOT), 'utf8')] as const);

describe('рушій Safari', () => {
  it('шари сторінки не змішуються: картка проявки ставала суцільним червоним аркушем', () => {
    const sheets = files('.css');
    expect(sheets.length).toBeGreaterThan(3);
    for (const [name, css] of sheets) expect(/(mix|background)-blend-mode\s*:/.test(css), name).toBe(false);
  });

  it('полотно не просять записати webp: Safari мовчки віддає png', () => {
    for (const [name, code] of files('.ts')) expect(/to(Blob|DataURL)\([^)]*image\/webp/.test(code), name).toBe(false);
  });
});
