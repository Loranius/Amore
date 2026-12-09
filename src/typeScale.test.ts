import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

// ============================================================
// ВИМОГА (ADR-0266, DESIGN.md «Typography»): найдрібніша роль порталу —
// Label, 12 px. Аудит 2026-12-09 знайшов 100 оголошень від 9 до 11,5 px
// і ще 39 дробових (12,5 / 13,5), що лише на піксель відрізнялись від
// сусідньої ролі й тому не несли жодної ролі. На телефоні в магазині
// 9 px не прочитати.
//
// Поза правилом — названі виняткові світи зі своєю шкалою: піксельна гра
// (`features/game/`) і лабораторії 3D (`*lab*`, `evolutionPreview`).
// ============================================================

const SRC = __dirname;
const EXEMPT = /\/game\/|[Ll]ab|evolutionPreview/;

function cssFiles(root: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (statSync(path).isDirectory()) out.push(...cssFiles(path));
    else if (entry.endsWith('.css')) out.push(path);
  }
  return out;
}

const files = cssFiles(SRC)
  .map((path) => relative(SRC, path).split(sep).join('/'))
  .filter((path) => !EXEMPT.test(`/${path}`));

describe('шкала кеглів порталу', () => {
  it('у :root оголошено ролі DESIGN.md', () => {
    const css = readFileSync(join(SRC, 'index.css'), 'utf8');
    for (const [token, px] of [['label', 12], ['body', 14], ['title', 16], ['headline', 20], ['display', 25]] as const) {
      expect(css).toContain(`--fs-${token}: ${px}px;`);
    }
  });

  it.each(files)('%s: нічого дрібнішого за 12 px і жодних півпікселів', (path) => {
    const css = readFileSync(join(SRC, path), 'utf8');
    const offenders = [...css.matchAll(/font-size:\s*([0-9]+(?:\.[0-9]+)?)px/g)]
      .map((match) => Number(match[1]))
      .filter((px) => px < 12 || !Number.isInteger(px));
    expect(offenders).toEqual([]);
  });

  // ADR-0270: кожен кегль тексту — одна з п'яти ролей. Поза шкалою дозволені
  // лише ГЛІФИ (значок, стрілка, літера в клітинці, заглушка постера), які
  // шрифт малює як картинку, і дисплейні числа від 30 px (лічильник днів).
  const GLYPH = /icon|chevron|glyph|emoji|arrow|pin-key|letter|verdict|close|exit|placeholder|-ph\b|initial|preview|empty span|number/i;
  const ROLES = new Set([12, 14, 16, 20, 25]);

  it.each(files)('%s: текст — лише ролі Label/Body/Title/Headline/Display', (path) => {
    const css = readFileSync(join(SRC, path), 'utf8');
    const offenders: string[] = [];
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = (rule[1] ?? '').trim().split('\n').pop() ?? '';
      for (const size of (rule[2] ?? '').matchAll(/font-size:\s*(\d+)px/g)) {
        const px = Number(size[1]);
        if (ROLES.has(px) || px >= 30 || GLYPH.test(selector)) continue;
        offenders.push(`${selector} ${px}px`);
      }
    }
    expect(offenders).toEqual([]);
  });

  // ADR-0268: підпис первинної дії — 700 (DESIGN.md «Buttons», сайдкар
  // `button-primary`). Без явної ваги `font: inherit` давав 400 від тіла.
  it('спільна кнопка .btn набрана жирно (700)', () => {
    const css = readFileSync(join(SRC, 'index.css'), 'utf8');
    const rule = css.match(/\n\.btn \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('font-weight: 700;');
  });
});
