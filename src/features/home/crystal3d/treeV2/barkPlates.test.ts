import { describe, expect, it } from 'vitest';
import { TREE_FORMS, buildTreeV2Geometry, treeV2Skeleton } from '@/engine/species/treeV2/geometry';
import { buildTreeV2Model } from '@/engine/species/treeV2/model';
import { labSnapshot } from '@/labs/labSnapshot';
import { BARK_BUDGET, buildBarkPlates, minBarkRadius } from './barkPlates';

// ADR-0284: кора — гранчасті пластини на деревині, яку дала модель. Вона не
// змінює росту: лише сидить на стовбурі, гілках і коренях.
const cases = TREE_FORMS.flatMap((form) => [1, 4, 8, 30].map((years) => ({ form, years })));

describe.each(cases)('кора: $form, $years р.', ({ form, years }) => {
  const geometry = buildTreeV2Geometry(buildTreeV2Model(labSnapshot(years, 8)), form);
  const { wood } = geometry;
  const bark = buildBarkPlates('s', geometry, form, 'high');
  const at = (a: Float32Array, k: number) => [a[k * 3]!, a[k * 3 + 1]!, a[k * 3 + 2]!] as const;

  it('у кожної грані деревини є напрям волокна й товщина', () => {
    expect(wood.grain).toHaveLength((wood.positions.length / 9) * 4);
    let worst = 0;
    let thin = Infinity;
    for (let t = 0; t < wood.grain.length; t += 4) {
      worst = Math.max(worst, Math.abs(Math.hypot(wood.grain[t]!, wood.grain[t + 1]!, wood.grain[t + 2]!) - 1));
      thin = Math.min(thin, wood.grain[t + 3]!);
    }
    expect(worst).toBeLessThan(1e-5);
    expect(thin).toBeGreaterThan(0);
  });

  it('пластини є, у межах бюджету, скінченні й повторюються слово в слово', () => {
    expect(bark.count).toBeGreaterThan(20);
    expect(bark.count).toBeLessThanOrEqual(BARK_BUDGET.high);
    for (const a of [bark.centre, bark.along, bark.outward, bark.look]) expect(a.every(Number.isFinite)).toBe(true);
    expect(buildBarkPlates('s', geometry, form, 'high')).toEqual(bark);
  });

  it('пластина лежить на поверхні: волокно й нормаль перпендикулярні, під землею нічого', () => {
    let skew = 0;
    let low = Infinity;
    for (let k = 0; k < bark.count; k += 1) {
      const [a, n] = [at(bark.along, k), at(bark.outward, k)];
      skew = Math.max(skew, Math.abs(a[0] * n[0] + a[1] * n[1] + a[2] * n[2]));
      low = Math.min(low, bark.centre[k * 3 + 1]!);
    }
    expect(skew).toBeLessThan(1e-5);
    expect(low).toBeGreaterThan(-0.01 * geometry.height);
  });

  it('жодна пластина не схована всередині іншої деревини', () => {
    let deepest = Infinity;
    for (const { start, end, r0, r1 } of wood.cores) {
      const axis = [end[0] - start[0], end[1] - start[1], end[2] - start[2]] as const;
      const len2 = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2;
      for (let k = 0; k < bark.count; k += 1) {
        const d = [bark.centre[k * 3]! - start[0], bark.centre[k * 3 + 1]! - start[1], bark.centre[k * 3 + 2]! - start[2]] as const;
        const t = (d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]) / len2;
        if (t < 0 || t > 1) continue;
        deepest = Math.min(deepest, Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - t * t * len2)) / (r0 + (r1 - r0) * t));
      }
    }
    expect(deepest).toBeGreaterThan(0.85);
  });

  it('пластина не ширша за гілку, а тонкі гілочки лишаються без кори', () => {
    let wide = 0;
    for (let k = 0; k < bark.count; k += 1) wide = Math.max(wide, bark.look[k * 4 + 1]! / bark.radius[k]!);
    expect(wide).toBeLessThanOrEqual(0.5);
    expect(bark.radius.every((r) => r >= minBarkRadius(geometry))).toBe(true);
  });
});

// Гілка росте з осі стовбура, тож її початок лежить усередині нього. Її
// невидима кора відганяла кору стовбура, і під розвилкою той лишався голим.
it.each(['oak', 'sakura'] as const)('%s: голих місць на видимому стовбурі немає', (form) => {
  const model = buildTreeV2Model(labSnapshot(8, 8));
  const g = buildTreeV2Geometry(model, form);
  const b = buildBarkPlates('s', g, form, 'high');
  const trunk = treeV2Skeleton(model, form).branches.filter((x) => x.order === 0);
  const bands = 3;
  const top = trunk.at(-1)!.end[1];
  const [from, to] = [0.2 * top, 0.8 * top];
  const covered = Array.from({ length: bands }, () => 0);
  for (let k = 0; k < b.count; k += 1) {
    const y = b.centre[k * 3 + 1]!;
    const seg = trunk.find((x) => y >= x.start[1] && y <= x.end[1]);
    if (!seg || y < from || y >= to) continue;
    const t = (y - seg.start[1]) / (seg.end[1] - seg.start[1]);
    const off = Math.hypot(b.centre[k * 3]! - seg.start[0] - (seg.end[0] - seg.start[0]) * t, b.centre[k * 3 + 2]! - seg.start[2] - (seg.end[2] - seg.start[2]) * t);
    const r = seg.r0 + (seg.r1 - seg.r0) * t;
    if (Math.abs(off - r) > 0.12 * r || Math.abs(b.along[k * 3 + 1]!) < 0.8) continue;
    covered[Math.floor(((y - from) / (to - from)) * bands)]! += (b.look[k * 4]! * b.look[k * 4 + 1]! * 2.6) / (2 * Math.PI * r * ((to - from) / bands));
  }
  expect(Math.min(...covered)).toBeGreaterThan(0.4);
});

it('слабший пристрій — менше пластин, але більших', () => {
  const g = buildTreeV2Geometry(buildTreeV2Model(labSnapshot(8, 8)), 'oak');
  const [high, low] = [buildBarkPlates('s', g, 'oak', 'high'), buildBarkPlates('s', g, 'oak', 'fallback')];
  const mean = (b: typeof high) => { let s = 0; for (let k = 0; k < b.count; k += 1) s += b.look[k * 4]!; return s / b.count; };
  expect(low.count).toBeLessThan(high.count);
  expect(mean(low)).toBeGreaterThan(mean(high));
});

it('мох — лише внизу, біля трави', () => {
  const g = buildTreeV2Geometry(buildTreeV2Model(labSnapshot(8, 8)), 'oak');
  const b = buildBarkPlates('s', g, 'oak', 'high');
  const mossy = Array.from({ length: b.count }, (_, k) => k).filter((k) => b.look[k * 4 + 3]! > 0);
  expect(mossy.length).toBeGreaterThan(0);
  for (const k of mossy) expect(b.centre[k * 3 + 1]!).toBeLessThan(0.16 * g.height);
});
