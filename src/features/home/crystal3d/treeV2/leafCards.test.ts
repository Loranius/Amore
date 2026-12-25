import { describe, expect, it } from 'vitest';
import { TREE_FORMS, buildTreeV2Geometry } from '@/engine/species/treeV2/geometry';
import { buildTreeV2Model } from '@/engine/species/treeV2/model';
import { labSnapshot } from '@/labs/labSnapshot';
import { LEAF_BUDGET, buildLeafCards, ornamentSpheres } from './leafCards';

// ADR-0283: крона з окремих листків. Листя — зображення, а не ріст: воно
// тримається крони, яку дала модель, і не ховає того, що пара заробила.
const cases = TREE_FORMS.flatMap((form) => [1, 4, 8, 30].map((years) => ({ form, years })));

describe.each(cases)('листя: $form, $years р.', ({ form, years }) => {
  const seed = '2022-12-26';
  const geometry = buildTreeV2Geometry(buildTreeV2Model(labSnapshot(years, 8)), form);
  const leaves = buildLeafCards(seed, geometry, form, 'high');

  it('листя є, у межах бюджету, числа скінченні, повторюється слово в слово', () => {
    expect(leaves.count).toBeGreaterThan(300);
    expect(leaves.count).toBeLessThanOrEqual(LEAF_BUDGET.high);
    for (const array of [leaves.centre, leaves.facing, leaves.along, leaves.outward, leaves.look]) {
      expect(array.every(Number.isFinite)).toBe(true);
    }
    expect(buildLeafCards(seed, geometry, form, 'high')).toEqual(leaves);
  });

  it('листя не виходить за крону далі, ніж на листок: кадр і назва світу лишаються правильні', () => {
    const p = geometry.leaves.positions;
    let top = 0;
    let reach = 0;
    for (let i = 0; i < p.length; i += 3) { top = Math.max(top, p[i + 1]!); reach = Math.max(reach, Math.hypot(p[i]!, p[i + 2]!)); }
    let over = -Infinity;
    for (let k = 0; k < leaves.count; k += 1) {
      const size = leaves.look[k * 4]!;
      over = Math.max(over, leaves.centre[k * 3 + 1]! - top - size, Math.hypot(leaves.centre[k * 3]!, leaves.centre[k * 3 + 2]!) - reach - size);
    }
    expect(over).toBeLessThanOrEqual(0);
  });

  it('жоден листок не сидить на плоді, квітці чи віхі', () => {
    const spheres = ornamentSpheres(geometry);
    expect(spheres.length).toBeGreaterThan(0);
    let gap = Infinity;
    for (const { centre, radius } of spheres) {
      for (let k = 0; k < leaves.count; k += 1) {
        gap = Math.min(gap, Math.hypot(leaves.centre[k * 3]! - centre[0], leaves.centre[k * 3 + 1]! - centre[1], leaves.centre[k * 3 + 2]! - centre[2]) - radius);
      }
    }
    expect(gap).toBeGreaterThan(0);
  });
});

describe('листя за пристроєм і порою року', () => {
  const at = (asOf: string, form: 'oak' | 'spruce') => buildTreeV2Geometry(buildTreeV2Model({ ...labSnapshot(8, 8), asOf }), form);

  it('слабший пристрій — менше листків, але більших: крона не лисіє', () => {
    const g = at('2030-07-01', 'oak');
    const [high, low] = [buildLeafCards('s', g, 'oak', 'high'), buildLeafCards('s', g, 'oak', 'low')];
    expect(low.count).toBeLessThanOrEqual(LEAF_BUDGET.low);
    const cover = (l: typeof high) => { let sum = 0; for (let k = 0; k < l.count; k += 1) sum += l.look[k * 4]! ** 2; return sum; };
    expect(cover(low) / cover(high)).toBeGreaterThan(0.85);
    expect(cover(low) / cover(high)).toBeLessThan(1.15);
  });

  it('восени жовтіють цілі купки, а не все дерево; ялина вічнозелена; улітку жовтого нема', () => {
    const gold = (g: ReturnType<typeof at>, form: 'oak' | 'spruce') => {
      const l = buildLeafCards('s', g, form, 'high');
      return Array.from({ length: l.count }, (_, k) => l.look[k * 4 + 2]!).filter((a) => a > 0).length / l.count;
    };
    expect(gold(at('2040-10-15', 'oak'), 'oak')).toBeGreaterThan(0);
    expect(gold(at('2040-10-15', 'oak'), 'oak')).toBeLessThan(0.8);
    expect(gold(at('2040-07-01', 'oak'), 'oak')).toBe(0);
    expect(gold(at('2040-10-15', 'spruce'), 'spruce')).toBe(0);
  });
});
