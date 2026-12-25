// ============================================================
// Сторінка плану (ADR-0256, вигляд — ADR-0279): дата, підготовка, пов'язане.
// ============================================================
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const page = readFileSync(join(__dirname, 'PlanDetailsPage.tsx'), 'utf8');

describe('сторінка плану', () => {
  it('розділів два під датою; прожитий замість підготовки показує спогади', () => {
    expect(page).toMatch(/stage === 'lived'\s*\?\s*\(?\s*<PlanMemoriesBlock/);
    expect(page).toContain('<PlanTasks');
    expect(page).toContain('<PlanLinksBlock');
  });

  it('кроки й пов’язане лежать на сторінці, а не в аркушах', () => {
    const sheets = /type Sheet = ([^;]+);/.exec(page)?.[1] ?? '';
    expect(sheets).toContain("'date'");
    expect(sheets).not.toContain('tasks');
    expect(sheets).not.toContain('links');
    expect(sheets).not.toContain('memories');
  });
});
