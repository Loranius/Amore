import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// ============================================================
// Сховища фото закриті, і жодна пізніша міграція їх не відкриває (ADR-0277).
// ------------------------------------------------------------
// Відкритий кошик нічим себе не видає: портал показує фото так само. Видно це
// лише тому, хто знайшов чуже посилання.
// ============================================================
const DIR = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const CLOSING = '20261225160000_close_photo_buckets.sql';
const code = (file: string) => readFileSync(DIR + file, 'utf8').replace(/--.*$/gm, '');
const migrations = readdirSync(DIR).filter((file) => file.endsWith('.sql')).sort();

/** Кошик, який міграція робить публічним: у `update` чи у `values (…, true, …)`. */
const opensBucket = (sql: string) =>
  sql.split(';').some((one) => /storage\.buckets/i.test(one) && /\btrue\b/i.test(one));

describe('сховища фото', () => {
  it('закрито кожен кошик, який відкривали раніші міграції', () => {
    const closed = code(CLOSING);
    expect(closed).toMatch(/set public = false/);
    for (const bucket of ['plan-covers', 'media-posters', 'wishlist-photos', 'map-photos', 'photo-calendar', 'family_photos']) {
      expect(closed).toContain(`'${bucket}'`);
    }
  });

  it('після цього жодна міграція кошика не відкриває', () => {
    // Сам шукач бачить те, що має ловити: старі міграції кошики відкривали.
    expect(migrations.filter((file) => file < CLOSING).some((file) => opensBucket(code(file)))).toBe(true);
    expect(migrations.filter((file) => file > CLOSING).filter((file) => opensBucket(code(file)))).toEqual([]);
  });
});
