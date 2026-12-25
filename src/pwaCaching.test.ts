import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// ============================================================
// Кеш PWA (ADR-0212).
// ------------------------------------------------------------
// Регресії, знайдені аудитом:
//  1. Галерея показує мініатюри `render/image`, а service worker кешував
//     лише оригінали `object/public` — мініатюри йшли з мережі щоразу й
//     офлайн не показувались. Від ADR-0277 фото закриті, і їхню копію тримає
//     портал (`lib/photoStore.ts`), а не service worker: тоді її стирає вихід.
//  2. Шрифт Nunito з Google не кешувався — офлайн застосунок втрачав шрифт.
// Конфіг Vite не виконується в тестах, тож читається його текст.
// ============================================================

const config = readFileSync(fileURLToPath(new URL('../vite.config.ts', import.meta.url)), 'utf8');

describe('кеш PWA', () => {
  it('фото пари service worker не складає: вихід їх там не стер би', () => {
    expect(config).not.toContain('storage\\/v1');
  });

  it('кешує таблицю стилів і файли шрифту Google', () => {
    expect(config).toContain('fonts\\.googleapis\\.com');
    expect(config).toContain('fonts\\.gstatic\\.com');
  });
});
