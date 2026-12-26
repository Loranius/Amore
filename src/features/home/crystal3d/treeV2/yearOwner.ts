// ============================================================
// Чия ця грань дерева: рік + 1, або 0 — стовбур, верхівка й коріння.
// ------------------------------------------------------------
// Геометрія дерева років не підписує, але стоїть на кістяку, де кожна гілка
// й кожна купка має ключ. Тож власник — найближча частина кістяка (ADR-0299).
// ============================================================
import { treeV2Skeleton } from '@/engine/species/treeV2/geometry';

type Skeleton = ReturnType<typeof treeV2Skeleton>;

const ownerOf = (key: string): number => {
  const year = /^y(\d+)/.exec(key)?.[1];
  return year === undefined ? 0 : Number(year) + 1;
};

/** Власник точки листя: чия купка найближча, рахуючи від її краю. */
export function leafOwner({ clusters }: Skeleton): (x: number, y: number, z: number) => number {
  const parts = clusters.map((c) => ({ c: c.centre, r: c.radius, owner: ownerOf(c.key) }));
  return (x, y, z) => {
    let best = Infinity;
    let owner = 0;
    for (const p of parts) {
      const d = Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.r;
      if (d < best) { best = d; owner = p.owner; }
    }
    return owner;
  };
}

/** Власник точки деревини: чия гілка найближча, рахуючи від її поверхні. */
export function woodOwner({ branches }: Skeleton): (x: number, y: number, z: number) => number {
  const parts = branches.map((b) => {
    const [dx, dy, dz] = [b.end[0] - b.start[0], b.end[1] - b.start[1], b.end[2] - b.start[2]];
    return { b, dx, dy, dz, ll: Math.max(1e-9, dx * dx + dy * dy + dz * dz), owner: ownerOf(b.key) };
  });
  return (x, y, z) => {
    let best = Infinity;
    let owner = 0;
    for (const { b, dx, dy, dz, ll, owner: mine } of parts) {
      const [px, py, pz] = [x - b.start[0], y - b.start[1], z - b.start[2]];
      const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / ll));
      const d = Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (b.r0 + (b.r1 - b.r0) * t);
      if (d < best) { best = d; owner = mine; }
    }
    return owner;
  };
}

/** Власник на кожну вершину; грань (три вершини) завжди має одного. */
export function faceOwners(positions: Float32Array, owner: (x: number, y: number, z: number) => number): Float32Array {
  const out = new Float32Array(positions.length / 3);
  for (let i = 0; i < positions.length; i += 9) {
    const at = (k: number) => (positions[i + k]! + positions[i + 3 + k]! + positions[i + 6 + k]!) / 3;
    out.fill(owner(at(0), at(1), at(2)), i / 3, i / 3 + 3);
  }
  return out;
}

/** Власник на кожну точку — для листків і пластин кори екземплярами. */
export function pointOwners(points: Float32Array, owner: (x: number, y: number, z: number) => number): Float32Array {
  return new Float32Array(points.length / 3).map((_, i) => owner(points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!));
}
