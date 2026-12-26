import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hash32 } from './hash';
import { buildCrystalV2Model, yearRichness, type CrystalV2Snapshot } from './model';

// ============================================================
// Звірка з Python-двійником (ADR-0217).
// ------------------------------------------------------------
// Два незалежні записи одного правила: TypeScript тут і Python у
// `tools/crystal_twin`. Python записує еталон (`golden/*.json`) для кожного
// знімка з `fixtures/`; цей тест вимагає, щоб портал порахував те саме.
// Розбіжність — це помилка в одному з записів, і тест не каже в якому:
// саме тому їх два.
// ============================================================

const TWIN = fileURLToPath(new URL('../../../../tools/crystal_twin/', import.meta.url));
const read = (path: string) => JSON.parse(readFileSync(`${TWIN}${path}`, 'utf8'));

/** Рівність із допуском на останній біт log/exp у двох рантаймах. */
function close(actual: unknown, expected: unknown, path = '$'): void {
  if (typeof expected === 'number') {
    expect(typeof actual, path).toBe('number');
    expect(Math.abs((actual as number) - expected), path).toBeLessThanOrEqual(2e-6);
    return;
  }
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual), path).toBe(true);
    expect((actual as unknown[]).length, path).toBe(expected.length);
    expected.forEach((item, index) => close((actual as unknown[])[index], item, `${path}[${index}]`));
    return;
  }
  if (expected !== null && typeof expected === 'object') {
    const keys = Object.keys(expected).sort();
    expect(Object.keys(actual as object).sort(), path).toEqual(keys);
    for (const key of keys) close((actual as Record<string, unknown>)[key], (expected as Record<string, unknown>)[key], `${path}.${key}`);
    return;
  }
  expect(actual, path).toEqual(expected);
}

describe('кристал v2 = Python-двійник', () => {
  const fixtures = readdirSync(`${TWIN}fixtures`).filter((name) => name.endsWith('.json')).sort();

  it('знімків для звірки досить, щоб вона щось означала', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(4);
  });

  it.each(fixtures)('%s: та сама модель, що в Python', (name) => {
    const snapshot = read(`fixtures/${name}`) as CrystalV2Snapshot;
    const golden = read(`golden/${name}`);
    close(JSON.parse(JSON.stringify(buildCrystalV2Model(snapshot))), golden);
  });

  it('хеш побітово той самий (еталонні значення — ті самі, що в Python-тесті)', () => {
    expect(hash32('')).toBe(2872998923);
    expect(hash32('amore')).toBe(1425516499);
    // UTF-8, а не UTF-16: кирилиця дала б інше число.
    expect(hash32('Кристал')).toBe(3800902002);
  });
});

describe('догми власника — і в порталі теж', () => {
  const empty = read('fixtures/empty.json') as CrystalV2Snapshot;

  it('час — головна валюта: порожня історія росте щороку й нічого не меншає', () => {
    let previous: { h: number; r: number; n: number } | null = null;
    for (let year = 2023; year < 2045; year += 1) {
      const model = buildCrystalV2Model({ ...empty, asOf: `${year}-12-27` });
      const now = { h: model.monarch.height, r: model.monarch.radius, n: model.children.length };
      if (previous) {
        expect(now.h).toBeGreaterThan(previous.h);
        expect(now.r).toBeGreaterThan(previous.r);
        expect(now.n).toBeGreaterThan(previous.n);
      }
      previous = now;
    }
  });

  it('детермінований: той самий знімок — та сама модель', () => {
    const busy = read('fixtures/busy.json') as CrystalV2Snapshot;
    expect(JSON.stringify(buildCrystalV2Model(busy))).toBe(JSON.stringify(buildCrystalV2Model(busy)));
  });
});

// Один колір на всю колонію (ADR-0293, власник: «всі кристали мають бути одного спільного кольору»).
describe('колонія одного кольору', () => {
  const RED = 2;
  const BLUE = 1;
  const base: CrystalV2Snapshot = { startDate: '2022-12-26', asOf: '2026-12-20', partners: { red: RED, blue: BLUE } };
  type Wish = NonNullable<CrystalV2Snapshot['wishes']>[number];
  let id = 0;
  const wish = (date: string, by: 'red' | 'blue' | 'green'): Wish => ({
    id: (id += 1), date, isShared: by === 'green', ownerId: by === 'red' ? BLUE : RED, fulfilledById: by === 'red' ? RED : BLUE,
  });
  const many = (n: number, date: string, by: 'red' | 'blue' | 'green') => Array.from({ length: n }, () => wish(date, by));
  const history = [...many(3, '2023-06-01', 'red'), ...many(3, '2024-06-01', 'blue'), ...many(4, '2025-06-01', 'green')];
  const colours = (wishes: readonly Wish[], extra: Partial<CrystalV2Snapshot> = {}) => buildCrystalV2Model({ ...base, wishes, ...extra });

  it('колір один на модель: у кристала року й у вінчика свого немає', () => {
    const model = colours(history);
    expect(model.colour.channel).toBe('green');
    for (const body of [...model.children, ...model.rosette]) expect(body).not.toHaveProperty('colour');
  });

  it('два нові бажання перефарбовують колонію, одне — робить її блідішою', () => {
    const before = colours(history).colour;
    const one = colours([...history, wish('2026-07-01', 'red')]).colour;
    const two = colours([...history, wish('2026-07-01', 'red'), wish('2026-08-01', 'red')]).colour;
    expect(before.channel).toBe('green');
    expect(one.channel).toBe('green');
    expect(before.saturation - one.saturation).toBeGreaterThan(0.05);
    expect(two.channel).toBe('red');
  });

  it('відгук не слабне з роками: за сотні бажань два нові так само міняють колір', () => {
    const long = [...many(100, '2023-06-01', 'red'), ...many(100, '2024-06-01', 'blue'), ...many(100, '2025-06-01', 'green')];
    expect(colours(long).colour.channel).toBe('green');
    expect(colours([...long, ...many(2, '2026-08-01', 'blue')]).colour.channel).toBe('blue');
  });

  it('порядок рядків у відповіді бази кольору не міняє', () => {
    const mixed = [...history, wish('2026-07-01', 'red'), wish('2026-07-01', 'blue')];
    expect(colours([...mixed].reverse())).toEqual(colours(mixed));
  });

  it('без бажань — майже прозорий кварц', () => {
    expect(colours([]).colour.saturation).toBeLessThan(0.1);
  });

  it('ніде немає ні цитрину, ні фіолетового', () => {
    const kinds = ['red', 'blue', 'green'] as const;
    for (let n = 0; n < 27; n += 1) {
      const wishes = [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)].flatMap((k, i) => many(i + 1, `202${3 + i}-06-01`, kinds[k]!));
      const { hue } = colours(n === 0 ? [] : wishes).colour;
      expect(hue >= 40 && hue <= 80, `жовтий ${hue}`).toBe(false);
      expect(hue >= 230 && hue <= 335, `фіолетовий ${hue}`).toBe(false);
    }
  });
});

describe('один рік — один самоцвіт (ADR-0291, вибір власника)', () => {
  const START = '2004-12-26';
  /** Двадцять років різної насиченості: скільки спогадів у якому році. */
  const YEARS = [12, 60, 0, 30, 110, 4, 0, 45, 2, 80, 0, 15, 0, 70, 6, 33, 0, 0, 90, 8];
  const rows = (perYear: readonly number[], firstId = 1) => {
    let id = firstId;
    return perYear.flatMap((n, k) => Array.from({ length: n }, () => ({ id: id++, date: `${2005 + k}-05-10` })));
  };
  const at = (asOf: string, memories = rows(YEARS)) => buildCrystalV2Model({ startDate: START, asOf, partners: {}, memories });

  it('насичений рік і вищий, і товщий за тихий; кожен запис щось додає — навіть сотий', () => {
    const quiet = at('2024-12-25').children[2]!;
    const rich = at('2024-12-25').children[4]!;
    expect(rich.height).toBeGreaterThan(quiet.height * 1.7);
    expect(rich.radius).toBeGreaterThan(quiet.radius * 2.2);
    for (const n of [0, 1, 10, 100, 400]) expect(yearRichness(n + 1)).toBeGreaterThan(yearRichness(n));
    expect(yearRichness(1e9)).toBeLessThanOrEqual(1);
  });

  it('кристал року не довший за чотири п’ятих головного: лідер один, а другий — справжній суперник (ADR-0293)', () => {
    for (const year of [2005, 2008, 2014, 2024, 2044]) {
      const m = at(`${year}-12-20`, rows(Array.from({ length: 40 }, () => 200)));
      for (const c of m.children) expect(c.height / m.monarch.height).toBeLessThanOrEqual(0.8);
    }
    const now = at('2024-12-25');
    expect(Math.max(...now.children.map((c) => c.height)) / now.monarch.height).toBeGreaterThan(0.6);
  });

  const ray = (c: { azimuth: number; lean: number }) => {
    const [a, l] = [(c.azimuth * Math.PI) / 180, (c.lean * Math.PI) / 180];
    return [Math.sin(l) * Math.cos(a), Math.cos(l), Math.sin(l) * Math.sin(a)] as const;
  };
  const gap = (a: Parameters<typeof ray>[0], b: Parameters<typeof ray>[0]) => {
    const [p, q] = [ray(a), ray(b)];
    return (Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) * 180) / Math.PI;
  };
  const PAIRS = ['2004-11-01', '2003-02-14', '2002-06-30', '2001-09-09'];

  it('усі роки ростуть променями з одного кореня (ADR-0293): стопи — під головним кристалом', () => {
    for (const startDate of PAIRS) {
      const m = buildCrystalV2Model({ startDate, asOf: '2026-10-30', partners: {}, memories: rows(YEARS) });
      for (const c of m.children) {
        expect(c.distance - c.radius * 0.6).toBeLessThan(m.monarch.radius * 0.7);
        expect(c.lean).toBeGreaterThanOrEqual(20);
        expect(c.lean).toBeLessThanOrEqual(75);
      }
    }
  });

  it('жоден рік не схований усередині іншого: промені розходяться (регресія)', () => {
    for (const startDate of PAIRS) {
      for (const [asOf, apart] of [['2012-10-30', 20], ['2024-10-30', 14]] as const) {
        const { children } = buildCrystalV2Model({ startDate, asOf, partners: {} });
        children.forEach((a, i) => children.slice(0, i).forEach((b) => expect(gap(a, b)).toBeGreaterThan(apart)));
      }
    }
  });

  it('новий рік і записи в ньому не зсувають кристалів минулих років', () => {
    const before = at('2015-06-01');
    const after = at('2023-06-01');
    for (let k = 0; k < before.children.length - 1; k += 1) {
      expect(after.children[k]!.azimuth).toBe(before.children[k]!.azimuth);
      expect(after.children[k]!.lean).toBe(before.children[k]!.lean);
    }
  });

  it('вінчик біля підніжжя є завжди, спогади його густішають, а наявні самоцвіти не переїжджають', () => {
    const sizes = [0, 1, 5, 30, 200, 5000].map((n) => at('2024-12-25', rows([n])).rosette);
    expect(sizes[0]!.length).toBeGreaterThanOrEqual(4);
    expect(sizes.at(-1)!.length).toBeLessThanOrEqual(9);
    for (let k = 1; k < sizes.length; k += 1) {
      const [less, more] = [sizes[k - 1]!, sizes[k]!];
      expect(more.length).toBeGreaterThanOrEqual(less.length);
      less.forEach((gem, i) => expect([more[i]!.azimuth, more[i]!.lean, more[i]!.height]).toEqual([gem.azimuth, gem.lean, gem.height]));
    }
    expect(sizes[4]!.length).toBeGreaterThan(sizes[0]!.length);
    const young = at('2006-12-25', []).rosette;
    at('2024-12-25', []).rosette.forEach((gem, i) => expect(gem.height).toBeGreaterThan(young[i]!.height));
    for (const gem of sizes[3]!) expect(gem.lean).toBeGreaterThan(50);
  });

  it('головний кристал — не стовп: висота до товщини тримається від 2.2 до 4 за будь-якого віку', () => {
    for (const memories of [rows(YEARS), []]) {
      for (const year of [2005, 2008, 2014, 2024, 2044]) {
        const { height, radius } = at(`${year}-12-20`, memories).monarch;
        expect(height / (2 * radius)).toBeGreaterThan(2.2);
        expect(height / (2 * radius)).toBeLessThan(4);
      }
    }
  });
});
