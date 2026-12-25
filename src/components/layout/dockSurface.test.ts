import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

// Док непрозорий і закриває низ на всю ширину, тож вміст мусить лишити йому
// рівно його висоту, а колода свайпу — рахуватись від екрана (ADR-0279).

const SRC = join(__dirname, '../..');
function decls(file: string, selector: string): Record<string, string> {
  const found: Record<string, string> = {};
  postcss.parse(readFileSync(join(SRC, file), 'utf8')).walkRules((rule) => {
    if (rule.parent?.type === 'root' && rule.selectors.includes(selector)) {
      rule.walkDecls((decl) => { found[decl.prop] = decl.value; });
    }
  });
  return found;
}

describe('док', () => {
  it('непрозорий: фон — рівний токен поверхні', () => {
    expect(decls('index.css', '.bottom-nav')['background']).toMatch(/^var\(--(bg|surface)\)$/);
  });

  it('вміст сторінки лишає йому місце одним числом', () => {
    expect(decls('index.css', '.app-shell')['--dock-h']).toContain('safe-area-inset-bottom');
    expect(decls('index.css', '.content')['padding']).toContain('var(--dock-h)');
  });

  it('колода свайпу міряється екраном: з фіксованою висотою кнопки ховались під док', () => {
    expect(decls('features/swipe/swipe.css', '.swipe-stack')['height']).toMatch(/clamp\(.*dvh/);
  });
});
