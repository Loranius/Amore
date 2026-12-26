import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { CrystalV2Snapshot } from '@/engine/species/crystalV2/model';
import { TREE_FORMS, buildTreeV2Geometry, treeV2Skeleton } from '@/engine/species/treeV2/geometry';
import { buildTreeV2Model } from '@/engine/species/treeV2/model';
import { faceOwners, leafOwner, pointOwners, woodOwner } from './yearOwner';

const TWIN = fileURLToPath(new URL('../../../../../tools/crystal_twin/', import.meta.url));
const BUSY = JSON.parse(readFileSync(`${TWIN}fixtures/busy.json`, 'utf8')) as CrystalV2Snapshot;

describe.each(TREE_FORMS)('чия грань дерева: %s', (form) => {
  const model = buildTreeV2Model(BUSY);
  const skeleton = treeV2Skeleton(model, form);
  const geometry = buildTreeV2Geometry(model, form);

  it('листя має кожен рік, і грань не ділять двоє', () => {
    const owners = faceOwners(geometry.leaves.positions, leafOwner(skeleton));
    for (const { year } of model.yearBranches) expect(owners).toContain(year + 1);
    for (let i = 0; i < owners.length; i += 3) expect(new Set(owners.slice(i, i + 3)).size).toBe(1);
  });

  it('середина гілки року — його, низ стовбура — спільний', () => {
    const own = woodOwner(skeleton);
    // В ялини гілки сховані під хвоєю: деревини, крім стовбура, не намальовано.
    if (form !== 'spruce') for (const { year } of model.yearBranches) {
      const { start, end } = skeleton.branches.find((b) => b.key === `y${year}`)!;
      expect(pointOwners(new Float32Array([0, 1, 2].map((k) => (start[k]! + end[k]!) / 2)), own)[0]).toBe(year + 1);
    }
    expect(own(0, 0, 0)).toBe(0);
  });
});
