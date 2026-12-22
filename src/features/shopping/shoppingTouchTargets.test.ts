import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

// Щільність списку впирається в поріг дотику 44px: рядок не вищий за нього, а
// кружечок і дії — не менші (ADR-0271, ADR-0272).

const sheets = readdirSync(__dirname).filter((name) => name.endsWith('.css'));

function values(file: string, selector: string, property: string): string[] {
  const found: string[] = [];
  postcss.parse(readFileSync(join(__dirname, file), 'utf8')).walkRules((rule) => {
    if (rule.selectors.includes(selector)) rule.walkDecls(property, (d) => { found.push(d.value); });
  });
  return found;
}

describe('щільний список «Покупок»', () => {
  it.each(['.shopping-check', '.shopping-item-actions button'])('%s ловить рівно 44×44', (selector) => {
    expect(values('shoppingList.css', selector, 'width')).toEqual(['44px']);
    expect(values('shoppingList.css', selector, 'height')).toEqual(['44px']);
  });

  it('рядок не вищий за поріг дотику', () => {
    expect(values('shoppingList.css', '.shopping-list', '--shopping-row')).toEqual(['44px']);
    expect(values('shoppingList.css', '.shopping-item', 'min-height')).toEqual(['var(--shopping-row)']);
  });

  it('назва товару переноситься, а не ріжеться', () => {
    const css = readFileSync(join(__dirname, 'shoppingList.css'), 'utf8');
    expect(css).not.toMatch(/text-overflow|white-space:\s*nowrap|line-clamp/);
  });

  it('рядок і групу описує один файл', () => {
    const owners = sheets.filter((file) => {
      let hit = false;
      postcss.parse(readFileSync(join(__dirname, file), 'utf8')).walkRules((rule) => {
        if (/\.shopping-(item|group|check|delete|list)\b/.test(rule.selector)) hit = true;
      });
      return hit;
    });
    expect(owners).toEqual(['shoppingList.css']);
  });
});
