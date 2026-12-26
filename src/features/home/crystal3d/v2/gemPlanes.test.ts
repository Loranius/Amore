import { describe, expect, it } from 'vitest';
import { CRYSTAL_FORMS, buildCrystalV2Geometry } from '@/engine/species/crystalV2/geometry';
import { buildCrystalV2Model } from '@/engine/species/crystalV2/model';
import { labSnapshot } from '@/labs/labSnapshot';
import { GEM_COLUMNS, NO_PLANE, buildGemPlanes, gemBounces } from './gemPlanes';

// ADR-0283: промінь усередині самоцвіту шукає вихід серед площин СВОГО тіла.
// Площина, що ріже видиму поверхню, або тіло без дна дали б чорні дірки.
const cases = CRYSTAL_FORMS.flatMap((form) => [0, 1, 4, 12, 40].map((years) => ({ form, years })));

describe.each(cases)('площини самоцвіту: $form, $years р.', ({ form, years }) => {
  const model = buildCrystalV2Model(labSnapshot(years, 6));
  const { crystals } = buildCrystalV2Geometry(model, form);
  const gem = buildGemPlanes(model.startDate, crystals);
  const plane = (body: number, k: number) => [...gem.data.slice((body * GEM_COLUMNS + k) * 4, (body * GEM_COLUMNS + k) * 4 + 4)] as [number, number, number, number];
  const planesOf = (body: number) => {
    const out: [number, number, number, number][] = [];
    for (let k = 1; k < GEM_COLUMNS && plane(body, k)[3] < NO_PLANE; k += 1) out.push(plane(body, k));
    return out;
  };

  it('у кожного тіла свій рядок, товщина й скінченні числа', () => {
    expect(gem.bodies).toBe(model.children.length + 1 + (form === 'druse' ? model.rosette.length : 0));
    expect(gem.data).toHaveLength(gem.bodies * GEM_COLUMNS * 4);
    expect(gem.data.every(Number.isFinite)).toBe(true);
    for (let b = 0; b < gem.bodies; b += 1) {
      expect(plane(b, 0)[0]).toBeGreaterThan(0);
      expect(planesOf(b).length).toBeGreaterThan(6);
    }
  });

  it('зовнішні площини не ріжуть тіло: уся поверхня — по один бік', () => {
    const outer = Array.from({ length: gem.bodies }, (_, body) => planesOf(body).slice(0, plane(body, 0)[1]));
    let out = -Infinity;
    crystals.owner.forEach((body, v) => {
      const p = crystals.positions.subarray(v * 3, v * 3 + 3);
      for (const [x, y, z, w] of outer[body]!) out = Math.max(out, p[0]! * x + p[1]! * y + p[2]! * z - w);
    });
    expect(out).toBeLessThan(1e-5);
  });

  it('із середини тіла вихід є в кожен бік', () => {
    for (let b = 0; b < gem.bodies; b += 1) {
      const mid = [0, 0, 0];
      let n = 0;
      crystals.owner.forEach((o, v) => { if (o === b) { for (let c = 0; c < 3; c += 1) mid[c]! += crystals.positions[v * 3 + c]!; n += 1; } });
      const all = planesOf(b);
      for (let k = 0; k < 60; k += 1) {
        const y = 1 - (2 * (k + 0.5)) / 60;
        const r = Math.sqrt(1 - y * y);
        const d = [Math.cos(k * 2.4) * r, y, Math.sin(k * 2.4) * r];
        const exits = all.some(([x, yy, z, w]) => {
          const along = x * d[0]! + yy * d[1]! + z * d[2]!;
          return along > 1e-4 && (w - (x * mid[0]! + yy * mid[1]! + z * mid[2]!) / n) / along > 0;
        });
        expect(exits).toBe(true);
      }
    }
  });

  it('те саме зерно — ті самі площини', () => {
    expect(buildGemPlanes(model.startDate, crystals).data).toEqual(gem.data);
  });
});

it('слабший пристрій ламає промінь менше разів, а відбиття у воді — ще менше', () => {
  expect(gemBounces('high').direct).toBeGreaterThan(gemBounces('low').direct);
  for (const quality of ['high', 'balanced', 'low', 'fallback'] as const) {
    const { direct, mirror } = gemBounces(quality);
    expect(mirror).toBeLessThanOrEqual(direct);
    expect(mirror).toBeGreaterThanOrEqual(2);
  }
});
