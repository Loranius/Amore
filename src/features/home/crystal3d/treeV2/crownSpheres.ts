import type { TreeV2Geometry } from '@/engine/species/treeV2/geometry';
import type { CrownSphere } from '@/features/home/diorama/crownShade';

const SPRUCE_LEVELS = 6;

/**
 * Крона як кілька куль сцени — для її тіні на траві (ADR-0289). Дуб і сакура
 * мають маси з моделі; ялина їх не має, тож її конус — кулі ярусами.
 */
export function crownSpheres({ crown, leaves, height }: TreeV2Geometry, scale: number, lift: number): CrownSphere[] {
  if (crown.length > 0) {
    return crown.map((m) => [m.centre[0] * scale, m.centre[1] * scale + lift, m.centre[2] * scale, ((m.scale[0] + m.scale[2]) / 2) * scale]);
  }
  const reach = new Array<number>(SPRUCE_LEVELS).fill(0);
  const p = leaves.positions;
  for (let i = 0; i < p.length; i += 3) {
    const level = Math.min(SPRUCE_LEVELS - 1, Math.max(0, Math.floor((p[i + 1]! / height) * SPRUCE_LEVELS)));
    reach[level] = Math.max(reach[level]!, Math.hypot(p[i]!, p[i + 2]!));
  }
  return reach.flatMap((r, level): CrownSphere[] => (r > 0 ? [[0, ((level + 0.5) / SPRUCE_LEVELS) * height * scale + lift, 0, r * 0.85 * scale]] : []));
}
