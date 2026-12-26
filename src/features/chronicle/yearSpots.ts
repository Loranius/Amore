// ============================================================
// Де на об'єкті стоїть кожен рік (ADR-0299).
// ------------------------------------------------------------
// Точки беруться з тієї самої геометрії, що малює об'єкт, а не вгадуються:
// вістря кристала року — найвища вершина його тіла, листя гілки — її купки.
// Одиниці — моделі, від землі під об'єктом; у сцену їх переводить сцена.
// ============================================================
import type { CrystalV2Geometry } from '@/engine/species/crystalV2/geometry';
import type { CrystalV2Model } from '@/engine/species/crystalV2/model';
import { treeYearLimb } from '@/engine/species/grammar/yearStory';
import { treeV2Skeleton, type TreeForm } from '@/engine/species/treeV2/geometry';
import type { TreeV2Model } from '@/engine/species/treeV2/model';

export type V3 = [number, number, number];

export interface YearSpot {
  year: number;
  /** Звідки росте й де закінчується: на кінці стоїть позначка року. */
  root: V3;
  tip: V3;
  /** Середина — туди дивиться камера. */
  centre: V3;
  /** Наскільки широкий елемент навколо своєї осі. */
  radius: number;
}

const middle = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function crystalYearSpots(model: CrystalV2Model, geometry: CrystalV2Geometry): YearSpot[] {
  const { positions, owner } = geometry.crystals;
  return model.children.map((child, i) => {
    let tip: V3 = [0, -Infinity, 0];
    // Тіло 0 — головний кристал, далі роки в порядку моделі.
    for (let v = 0; v < owner.length; v += 1) {
      if (owner[v] === i + 1 && positions[v * 3 + 1]! > tip[1]) tip = [positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!];
    }
    const az = (child.azimuth * Math.PI) / 180;
    const root: V3 = [Math.cos(az) * child.distance, 0, Math.sin(az) * child.distance];
    return { year: child.year, root, tip, centre: middle(root, tip, 0.55), radius: child.radius };
  });
}

export function treeYearSpots(model: TreeV2Model, form: TreeForm): YearSpot[] {
  const skeleton = treeV2Skeleton(model, form);
  return model.yearBranches.map(({ year }) => {
    const { start, end, tufts } = treeYearLimb(skeleton, year);
    // Листя йде далі за дерево гілки: кінчик — найдальша її купка.
    const far = tufts.reduce<V3>((best, { centre }) => (Math.hypot(centre[0] - start[0], centre[1] - start[1], centre[2] - start[2])
      > Math.hypot(best[0] - start[0], best[1] - start[1], best[2] - start[2]) ? centre : best), end);
    const radius = Math.max(0, ...tufts.map((t) => t.radius));
    return { year, root: start, tip: far, centre: middle(start, far, 0.7), radius };
  });
}

/** Кути від напрямку елемента, з яких його видно збоку, а не в лоб. */
const SIDE_VIEWS = [55, -55, 75, -75, 35, -35].map((deg) => (deg * Math.PI) / 180);

/**
 * Звідки дивитись на рік: збоку, щоб було видно весь зріст, і з того боку, де
 * його не заступають сусіди.
 */
export function yearAzimuth(spots: readonly YearSpot[], year: number): number {
  const spot = spots.find((s) => s.year === year);
  if (!spot) return 0;
  const bearing = Math.atan2(spot.centre[0], spot.centre[2]);
  const hidden = (azimuth: number): number => {
    const view = [Math.sin(azimuth), Math.cos(azimuth)] as const;
    return spots.reduce((sum, other) => {
      if (other === spot) return sum;
      const dx = other.centre[0] - spot.centre[0];
      const dz = other.centre[2] - spot.centre[2];
      const ahead = dx * view[0] + dz * view[1];
      const aside = Math.abs(dx * view[1] - dz * view[0]);
      return sum + (Math.max(0, ahead) * other.tip[1]) / (0.15 + aside);
    }, 0);
  };
  let best = bearing + SIDE_VIEWS[0]!;
  for (const turn of SIDE_VIEWS) if (hidden(bearing + turn) < hidden(best) - 1e-9) best = bearing + turn;
  return best;
}
