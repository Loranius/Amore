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

// Колір за роками (ADR-0281, вибір власника: «Кожен кристал свого кольору»).
describe('кожен кристал свого кольору', () => {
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

  it('кристал року має колір того, хто того року виконував бажання', () => {
    const model = colours(history);
    expect(model.children.map((child) => child.colour.channel)).toEqual(['red', 'blue', 'green', null]);
    expect(new Set(model.children.map((child) => child.colour.rgb.join())).size).toBe(4);
  });

  it('два нові бажання перефарбовують головний кристал, одне — робить його блідішим', () => {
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

  it('спогад, план і місце змінюють колір свого року — і лише свого', () => {
    const before = colours(history);
    for (const extra of [
      { memories: [{ id: 1, date: '2026-07-01' }] },
      { plans: [{ id: 1, date: '2026-07-01' }] },
      { places: [{ id: 1, date: '2026-07-01' }] },
    ]) {
      const after = colours(history, extra);
      expect(after.children[3]!.colour.rgb).not.toEqual(before.children[3]!.colour.rgb);
      expect(after.children.slice(0, 3).map((c) => c.colour)).toEqual(before.children.slice(0, 3).map((c) => c.colour));
    }
  });

  it('рік без жодного запису — майже прозорий кварц', () => {
    const { saturation } = colours([]).children[1]!.colour;
    expect(saturation).toBeLessThan(0.1);
  });

  it('нічия року дістається тому, чиє бажання новіше, а не сірому посередині', () => {
    expect(colours([wish('2023-03-01', 'red'), wish('2023-05-01', 'blue')]).children[0]!.colour.channel).toBe('blue');
    expect(colours([wish('2023-05-01', 'red'), wish('2023-03-01', 'blue')]).children[0]!.colour.channel).toBe('red');
  });

  it('ніде немає ні цитрину, ні фіолетового', () => {
    const kinds = ['red', 'blue', 'green'] as const;
    for (let n = 0; n < 27; n += 1) {
      const wishes = [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)].flatMap((k, i) => many(i + 1, `202${3 + i}-06-01`, kinds[k]!));
      for (const memories of [[], [{ id: 1, date: '2024-01-01' }]]) {
        const model = colours(n === 0 ? [] : wishes, { memories });
        for (const { hue } of [model.colour, ...model.children.map((c) => c.colour)]) {
          expect(hue >= 40 && hue <= 80, `жовтий ${hue}`).toBe(false);
          expect(hue >= 230 && hue <= 335, `фіолетовий ${hue}`).toBe(false);
        }
      }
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

  it('кристал року не вищий за дві третини головного', () => {
    for (const year of [2005, 2008, 2014, 2024, 2044]) {
      const m = at(`${year}-12-20`, rows(Array.from({ length: 40 }, () => 200)));
      for (const c of m.children) expect(c.height / m.monarch.height).toBeLessThanOrEqual(2 / 3);
    }
  });

  it('жоден рік не схований усередині іншого: тонка голка тихого року не тоне в товстому самоцвіті (регресія)', () => {
    const histories = [YEARS, [...YEARS].reverse(), YEARS.map((_, k) => (k < 4 ? 150 : 0)), YEARS.map(() => 60), YEARS.map(() => 0)];
    for (const history of histories) {
      for (const seedYear of [2004, 2003, 2002]) {
        const m = buildCrystalV2Model({
          startDate: `${seedYear}-11-0${(seedYear % 7) + 1}`, asOf: '2023-10-30', partners: {},
          memories: rows(history).filter((r) => r.date < '2023-10-30'),
        });
        const feet = m.children.map((c) => {
          const a = (c.azimuth * Math.PI) / 180;
          return { x: Math.cos(a) * c.distance, z: Math.sin(a) * c.distance, r: c.radius };
        });
        feet.forEach((a, i) => feet.slice(0, i).forEach((b) => {
          // Осі двох кристалів — не ближче, ніж дві третини товщого: у друзі
          // сусіди врізаються один в одного, але не зникають один в одному.
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(Math.max(a.r, b.r) * 0.66);
        }));
      }
    }
  });

  it('новий рік і записи в ньому не зсувають кристалів минулих років', () => {
    const step = (m: ReturnType<typeof at>, k: number) => m.children[k]!.distance - 0.66 * m.monarch.radius - 0.85 * m.children[k]!.radius;
    const before = at('2015-06-01');
    const after = at('2023-06-01');
    for (let k = 0; k < before.children.length - 1; k += 1) {
      expect(after.children[k]!.azimuth).toBe(before.children[k]!.azimuth);
      expect(step(after, k)).toBeCloseTo(step(before, k), 4);
    }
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
