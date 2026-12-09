import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// ВИМОГА (ADR-0267): сітку календаря «Планів» малює чорнило теми (`--text`),
// а не білий. Білі 3–5 % на світлій темі не давали жодної сітки — комірки
// днів зливались із рожевим тлом. Регресійний тест на цю ваду.
describe('календар «Планів» видно в обох темах', () => {
  const css = readFileSync(join(__dirname, 'plansModule.css'), 'utf8');

  it('комірки не мають білої рамки чи заливки', () => {
    const cells = css.match(/\.plans-module \.cal-cell(--has)? \{[^}]*\}/g) ?? [];
    expect(cells).toHaveLength(2);
    for (const rule of cells) {
      expect(rule).not.toMatch(/rgba\(255,\s*255,\s*255/);
      expect(rule).toContain('var(--text)');
    }
  });
});
