import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// ВИМОГА (ADR-0269): постер, що не завантажився, лягає тією ж заглушкою, що й
// фільм без постера. На живому порталі картка з битим постером показувала
// значок «битої картинки» браузера й назву вдруге — підписом `alt`.
describe('картка вотчліста без постера', () => {
  const src = readFileSync(join(__dirname, 'MediaCard.tsx'), 'utf8');

  it('ловить помилку завантаження й показує заглушку', () => {
    expect(src).toMatch(/onError=\{\(\) => setPosterFailed\(item\.poster_url\)\}/);
    expect(src).toMatch(/showPoster \? \(/);
    expect(src).toContain('media-poster-placeholder');
  });

  it('не дублює назву підписом alt — вона вже стоїть під постером', () => {
    const img = src.match(/<StoredImage\s+className="media-poster"[\s\S]*?\/>/)?.[0] ?? '';
    expect(img).toContain('alt=""');
  });
});
