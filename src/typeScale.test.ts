import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// ============================================================
// Кегль береться зі шкали, а не з голови (ADR-0266, ADR-0270, ADR-0279).
// ------------------------------------------------------------
// Поза правилом — світи зі своєю шкалою: піксельна гра, лабораторії 3D і
// «Зона» — окрема сторінка, яка стилів порталу не вантажить (ADR-0303).
// ============================================================

const SRC = __dirname;
const files = globSync('**/*.css', { cwd: SRC })
  .map((file) => file.replaceAll('\\', '/'))
  .filter((file) => !/(^|\/)(game|zone)\/|[Ll]ab|evolutionPreview/.test(file))
  .sort();
const read = (file: string) => readFileSync(join(SRC, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('шкала кеглів порталу', () => {
  it('у :root оголошено всі ролі', () => {
    const roles = [...read('index.css').matchAll(/--fs-([a-z]+): (\d+)px;/g)].map(([, name, px]) => [name, Number(px)]);
    expect(roles).toEqual([
      ['caption', 13], ['label', 14], ['body', 16], ['title', 18],
      ['headline', 22], ['number', 26], ['page', 32], ['display', 36],
    ]);
  });

  it.each(files)('%s: кожен кегль — роль', (file) => {
    const raw = [...read(file).matchAll(/font-size:\s*([^;}]+)/g)]
      .map((match) => match[1]!.trim())
      .filter((value) => !/^var\(--fs-[a-z]+\)$|^inherit$/.test(value))
      // Головна новина росте з екраном; поля в iOS не менші за 16px.
      .filter((value) => !/^clamp\(var\(--fs-page\)|^max\(16px, 1em\) !important$/.test(value));
    expect(raw).toEqual([]);
  });

  it('підпис кнопки помітно важчий за текст', () => {
    expect(read('index.css').match(/\n\.btn \{[^}]*\}/)?.[0]).toContain('font-weight: 600;');
  });
});
