import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

// Кружечок «куплено» був 28×28 без зони довкола — головний жест модуля нижче
// порога дотику 44px (ADR-0271).

function px(file: string, selector: string, property: string): number[] {
  const values: number[] = [];
  postcss.parse(readFileSync(join(__dirname, file), 'utf8')).walkRules((rule) => {
    if (rule.selectors.includes(selector)) rule.walkDecls(property, (d) => { values.push(parseFloat(d.value)); });
  });
  return values;
}

describe('цілі дотику в «Покупках»', () => {
  it.each(['width', 'height'])('кружечок і дії рядка ловлять 44px: %s', (side) => {
    for (const [file, selector] of [
      ['shopping.css', '.shopping-check::after'],
      ['shoppingWorld.css', ".shopping[data-world='true'] .shopping-item-actions button"],
    ] as const) {
      const values = px(file, selector, side);
      expect(values.length, selector).toBeGreaterThan(0);
      for (const value of values) expect(value, selector).toBeGreaterThanOrEqual(44);
    }
  });
});
