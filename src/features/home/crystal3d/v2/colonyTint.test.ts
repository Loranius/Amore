import { describe, expect, it } from 'vitest';
import { buildCrystalV2Geometry } from '@/engine/species/crystalV2/geometry';
import { buildCrystalV2Model } from '@/engine/species/crystalV2/model';
import { colonyTint, linearColour } from './crystalV2Material';

// ADR-0281: на екран виходить колір СВОГО кристала, а не один на колонію.
describe('колір колонії по кристалах', () => {
  it('червоний рік малюється червоним, хоч монарх уже синій', () => {
    const model = buildCrystalV2Model({
      startDate: '2023-01-01',
      asOf: '2024-12-01',
      partners: { red: 2, blue: 1 },
      wishes: [
        { id: 1, date: '2023-05-01', ownerId: 1, fulfilledById: 2 },
        { id: 2, date: '2024-05-01', ownerId: 2, fulfilledById: 1 },
        { id: 3, date: '2024-06-01', ownerId: 2, fulfilledById: 1 },
      ],
    });
    const { owner } = buildCrystalV2Geometry(model).crystals;
    const tint = colonyTint(model, owner);
    const at = (body: number) => { const v = owner.indexOf(body); return [...tint.slice(v * 3, v * 3 + 3)]; };
    expect(tint).toHaveLength(owner.length * 3);
    const [monarch, first] = [at(0), at(1)];
    expect(monarch[2]).toBeGreaterThan(monarch[0]!);
    expect(first[0]).toBeGreaterThan(first[2]!);
    linearColour(model.children[0]!.colour.rgb).toArray().forEach((c, k) => expect(first[k]).toBeCloseTo(c, 5));
  });
});
