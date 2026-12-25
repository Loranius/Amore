import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// ============================================================
// Кулі вішлиста: вимоги, які тримає лише файл стилів (ADR-0279).
// ============================================================

const CSS = readFileSync(join(__dirname, 'wishlist.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function block(selector: string): string {
  const at = CSS.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return CSS.slice(CSS.indexOf('{', at), CSS.indexOf('}', at));
}

describe('куля', () => {
  it('ціла зайнята круглим фото', () => {
    // Слова власника: «фото розтягни рівномірно по кулі, щоб ціла куля
    // відображала своє фото».
    expect(block('.wl-sphere__image')).toMatch(/object-fit:\s*cover/);
    expect(block('.wl-sphere__body')).toMatch(/border-radius:\s*50%/);
    expect(block('.wl-sphere__body')).toMatch(/overflow:\s*hidden/);
  });

  it('показує фото таким, яким воно є: без фільтрів, скла й сяйва', () => {
    expect(CSS).not.toContain('backdrop-filter');
    expect(CSS).not.toMatch(/filter:/);
    expect(CSS).not.toMatch(/gradient\(/);
  });

  it('дрейфує обгорткою: `transform` самої кулі пише фізика', () => {
    expect(block('.wl-sphere')).not.toMatch(/animation|transform/);
    expect(block('.wl-sphere__drift')).toMatch(/animation:\s*wl-sphere-float/);
  });
});

describe('спокійний рух', () => {
  it('спиняє дрейф, але лишає сузір’я на екрані', () => {
    const calm = CSS.slice(CSS.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(calm).toMatch(/\.wl-sphere__drift[^{]*\{ animation: none; \}/);
    for (const [, selector] of calm.matchAll(/([^{}]+)\{ display: none; \}/g)) {
      expect(selector).toContain('farewell');
    }
  });
});
