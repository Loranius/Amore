import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

// Рядок щільний, а квадрат «куплено» й видалення ловлять палець (ADR-0272,
// вигляд — ADR-0279).

const sheets = readdirSync(__dirname).filter((name) => name.endsWith('.css'));

function values(file: string, selector: string, property: string): string[] {
  const found: string[] = [];
  postcss.parse(readFileSync(join(__dirname, file), 'utf8')).walkRules((rule) => {
    if (rule.selectors.includes(selector)) rule.walkDecls(property, (d) => { found.push(d.value); });
  });
  return found;
}

describe('щільний список «Покупок»', () => {
  it.each(['.shopping-check', '.shopping-delete'])('%s ловить рівно 44×44', (selector) => {
    expect(values('shopping.css', selector, 'width')).toEqual(['44px']);
    expect(values('shopping.css', selector, 'height')).toEqual(['44px']);
  });

  it('рядок щільний, але дві сусідні цілі не зливаються', () => {
    expect(values('shopping.css', '.shopping-item', 'min-height')).toEqual(['48px']);
  });

  it('назва товару переноситься, а не ріжеться', () => {
    for (const selector of ['.shopping-item-info', '.shopping-item-info strong']) {
      for (const property of ['text-overflow', 'white-space', '-webkit-line-clamp']) {
        expect(values('shopping.css', selector, property), selector).toEqual([]);
      }
    }
  });

  it('«Повернути» ловить палець і не зсуває список', () => {
    expect(values('shopping.css', '.shopping-undo button', 'min-height')).toEqual(['48px']);
    expect(values('shopping.css', '.shopping-undo-slot', 'position')).toEqual(['absolute']);
  });

  it('рядок і групу описує один файл', () => {
    const owners = sheets.filter((file) => {
      let hit = false;
      postcss.parse(readFileSync(join(__dirname, file), 'utf8')).walkRules((rule) => {
        if (/\.shopping-(item|group|check|delete|list)\b/.test(rule.selector)) hit = true;
      });
      return hit;
    });
    expect(owners).toEqual(['shopping.css']);
  });
});
