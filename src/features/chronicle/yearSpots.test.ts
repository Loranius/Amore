import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildCrystalV2Geometry, CRYSTAL_FORMS } from '@/engine/species/crystalV2/geometry';
import { buildCrystalV2Model, type CrystalV2Snapshot } from '@/engine/species/crystalV2/model';
import { TREE_FORMS } from '@/engine/species/treeV2/geometry';
import { buildTreeV2Model } from '@/engine/species/treeV2/model';
import { MARK_GAP, spreadMarks } from './yearMarks';
import { crystalYearSpots, treeYearSpots, yearAzimuth, type YearSpot } from './yearSpots';

const TWIN = fileURLToPath(new URL('../../../tools/crystal_twin/', import.meta.url));
const BUSY = JSON.parse(readFileSync(`${TWIN}fixtures/busy.json`, 'utf8')) as CrystalV2Snapshot;

const model = buildCrystalV2Model(BUSY);
const tree = buildTreeV2Model(BUSY);
const every: [string, YearSpot[], number][] = [
  ...CRYSTAL_FORMS.map((form): [string, YearSpot[], number] => [form, crystalYearSpots(model, buildCrystalV2Geometry(model, form)), model.children.length]),
  ...TREE_FORMS.map((form): [string, YearSpot[], number] => [form, treeYearSpots(tree, form), tree.yearBranches.length]),
];

describe.each(every)('місця років: %s', (_, spots, years) => {
  it('кожен рік має своє вістря над корінням, і камера йде до нього збоку', () => {
    expect(spots).toHaveLength(years);
    for (const spot of spots) {
      for (const v of [...spot.root, ...spot.tip, ...spot.centre, spot.radius]) expect(Number.isFinite(v)).toBe(true);
      expect(spot.tip[1]).toBeGreaterThan(spot.root[1]);
      const bearing = Math.atan2(spot.centre[0], spot.centre[2]);
      const turn = Math.abs(Math.atan2(Math.sin(yearAzimuth(spots, spot.year) - bearing), Math.cos(yearAzimuth(spots, spot.year) - bearing)));
      expect(turn).toBeGreaterThan(0.6);
      expect(turn).toBeLessThan(1.32);
    }
  });
});

describe('позначки років', () => {
  it('ті, що налізли, розходяться; решта стоїть на місці', () => {
    const out = spreadMarks([{ year: 0, x: 100, y: 100 }, { year: 1, x: 104, y: 102 }, { year: 2, x: 300, y: 100 }]);
    expect(Math.hypot(out[0]!.x - out[1]!.x, out[0]!.y - out[1]!.y)).toBeGreaterThanOrEqual(MARK_GAP - 0.1);
    expect(out[2]).toEqual({ year: 2, x: 300, y: 100 });
  });

  it('дві в одній точці теж розходяться', () => {
    const [a, b] = spreadMarks([{ year: 0, x: 50, y: 50 }, { year: 1, x: 50, y: 50 }]);
    expect(Math.abs(a!.x - b!.x)).toBeGreaterThanOrEqual(MARK_GAP - 0.1);
  });
});
