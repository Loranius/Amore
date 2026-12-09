import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nextTrapTarget, topEntry, type SheetLike } from './useModal';

// ============================================================
// ВИМОГА (ADR-0265): кожна модалка порталу поводиться однаково —
// Escape закриває верхню, фокус тримається в аркуші й повертається
// назад, вікно має назву для зчитувача екрана. Аудит 2026-12-09 знайшов
// 17 модалок, з яких десять не реагували на Escape і жодна не тримала
// фокус: поведінка розповзлась, бо кожну писали окремо. Тест не дає
// новій модалці знову стати «своєю».
// ============================================================

const SRC = join(__dirname, '..', '..');

function tsxFiles(root: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (statSync(path).isDirectory()) out.push(...tsxFiles(path));
    else if (entry.endsWith('.tsx') && !entry.includes('.test.')) out.push(path);
  }
  return out;
}

const modalFiles = tsxFiles(SRC)
  .map((path) => ({ path: relative(SRC, path).split(sep).join('/'), source: readFileSync(path, 'utf8') }))
  .filter(({ source }) => source.includes('className="modal-overlay'));

/** Відкривальний тег, що починається з цієї позиції (атрибути можуть мати `>` у фігурних дужках). */
function openingTag(source: string, from: number): string {
  const start = source.lastIndexOf('<', from);
  let depth = 0;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    else if (ch === '>' && depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start);
}

function tagsWith(source: string, needle: string): string[] {
  const tags: string[] = [];
  let index = source.indexOf(needle);
  while (index !== -1) {
    tags.push(openingTag(source, index));
    index = source.indexOf(needle, index + 1);
  }
  return tags;
}

describe('усі модалки — на useModal', () => {
  it('знайдено всі модалки, а не жодної', () => {
    // 17 на день аудиту; менше — означає, що пошук зламався, а не що
    // модалки зникли.
    expect(modalFiles.length).toBeGreaterThanOrEqual(15);
  });

  it.each(modalFiles.map((file) => [file.path, file.source] as const))('%s', (_path, source) => {
    expect(source).toContain("from '@/components/ui/useModal'");

    for (const tag of tagsWith(source, 'className="modal-overlay')) {
      // Вуаль закривається через хук (натиснули й відпустили на вуалі),
      // а не власним onClick, який закривав і після виділення тексту.
      expect(tag).toContain('{...overlayProps}');
      expect(tag).not.toMatch(/onClick=/);
    }

    const dialogs = [
      ...tagsWith(source, 'role="dialog"'),
      ...tagsWith(source, 'role="alertdialog"'),
    ];
    expect(dialogs.length).toBeGreaterThan(0);
    for (const tag of dialogs) {
      expect(tag).toContain('ref={sheetRef}');
      expect(tag).toContain('aria-modal="true"');
      expect(tag).toMatch(/aria-label(ledby)?=/);
    }

    // Свій обробник Escape поруч із хуком закрив би модалку двічі або
    // закрив би не ту.
    expect(source).not.toMatch(/key\s*[!=]==\s*'Escape'/);
  });
});

/* ── Чиста логіка хука ─────────────────────────────────────── */

/** Аркуш на позиції `order` у документі. */
function sheetAt(order: number, connected = true): SheetLike {
  return {
    isConnected: connected,
    compareDocumentPosition: (other: Node) =>
      (other as unknown as { order: number }).order > order ? 4 : 2,
    order,
  } as unknown as SheetLike;
}

describe('topEntry: Escape належить верхній модалці', () => {
  it('верхня — остання в документі, а не остання змонтована', () => {
    // Вкладена модалка монтується раніше за батьківську, тож у наборі
    // вона ПЕРША — і все одно має бути верхньою, бо стоїть нижче в DOM.
    const nested = { sheet: () => sheetAt(2), name: 'nested' };
    const parent = { sheet: () => sheetAt(1), name: 'parent' };
    expect(topEntry([nested, parent])?.name).toBe('nested');
  });

  it('пропускає аркуш, якого вже нема в документі', () => {
    const gone = { sheet: () => sheetAt(5, false), name: 'gone' };
    const shown = { sheet: () => sheetAt(1), name: 'shown' };
    expect(topEntry([gone, shown])?.name).toBe('shown');
    expect(topEntry([])).toBeNull();
  });
});

describe('nextTrapTarget: Tab ходить колом усередині аркуша', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id }) as unknown as HTMLElement);
  const items = [a!, b!, c!];

  it('з останнього Tab — на перший, з першого Shift+Tab — на останній', () => {
    expect(nextTrapTarget(items, c!, false, true)).toBe(a);
    expect(nextTrapTarget(items, a!, true, true)).toBe(c);
  });

  it('усередині — не заважає браузеру', () => {
    expect(nextTrapTarget(items, a!, false, true)).toBeNull();
    expect(nextTrapTarget(items, c!, true, true)).toBeNull();
  });

  it('фокус поза аркушем повертається в аркуш', () => {
    expect(nextTrapTarget(items, null, false, false)).toBe(a);
    expect(nextTrapTarget(items, null, true, false)).toBe(c);
  });

  it('без жодного поля — нічого не вибирає', () => {
    expect(nextTrapTarget([], null, false, false)).toBeNull();
  });
});
