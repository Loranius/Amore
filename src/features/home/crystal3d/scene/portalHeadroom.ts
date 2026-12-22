// ============================================================
// Місце для шапки головної над артефактом (ADR-0271).
// ------------------------------------------------------------
// Шапка (привітання, лічильник, перемикач, назва світу) стоїть у пікселях
// від верху екрана, а сцена кадрується частками його висоти. Кристал і
// вулкан під неї вміщались самі, дерево — ні: воно МАЛЮЄТЬСЯ на чверть
// більшим за свій кадр (`TREE_EMPHASIS`, прохання власника), тож верхівка
// заходила на «Дерево Amore» вже на четвертий рік пари, а після восьмого
// піднімалась під лічильник.
//
// Тут лише арифметика: наскільки підняти ціль камери, щоб предмет опустився
// під шапку, і чи треба для цього відступити, щоб корінь острова не пішов
// за док. Розмір дерева зменшується тільки тоді, коли смуги між шапкою й
// доком справді бракує.
// ============================================================
import type { WorldCameraPose } from '@/features/world/crystalAtlas';
import type { PortalCameraFrame } from './portalScene';
import { portalTargetShareAt } from './portalScene';

/**
 * Низ шапки, CSS px. Виміряно на 412×915, 834×1112 і 1280×800: назва
 * закінчується на 268 всюди; рядок «що виросло» (12px × 1.3 + 6), коли він
 * є, опускає її до 290. Береться більше з двох: рядок з'являється ПІСЛЯ
 * сцени, і камера не мусить смикатись разом із ним.
 */
export const HOME_HEADER_BOTTOM_PX = 292;

/** Док знизу: 72px тіла + 14px відступу; від 900px замість нього бічна панель. */
const DOCK_PX = 86;
const DOCK_MAX_WIDTH = 900;

export interface PortalHeadroom {
  /** Верх намальованого предмета, y сцени. */
  top: number;
  /** Низ острова під ним, y сцени. */
  bottom: number;
}

const DEG = Math.PI / 180;

/**
 * Поза, у якій `headroom` лежить між шапкою й доком. Якщо вже лежить —
 * та сама поза, без жодної зміни.
 */
export function portalPoseUnderHeader(
  frame: PortalCameraFrame,
  pose: WorldCameraPose,
  headroom: PortalHeadroom,
  viewport: { width: number; height: number },
): WorldCameraPose {
  if (viewport.height <= 0) return pose;
  const tangent = Math.tan((frame.fov / 2) * DEG);
  const sin = pose.elevation;
  const cos = Math.sqrt(1 - sin * sin);
  /** На скільки над ціллю стоїть точка осі, яку видно на висоті `ndc`. */
  const above = (ndc: number, distance: number) => (ndc * tangent * distance) / (cos + ndc * tangent * sin);
  const ceiling = 1 - (2 * HOME_HEADER_BOTTOM_PX) / viewport.height;
  const dock = viewport.width < DOCK_MAX_WIDTH ? DOCK_PX : 0;
  const floor = -1 + (2 * dock) / viewport.height;
  // Вікно, у якому шапка з'їдає понад половину висоти (телефон лежачи):
  // під нею немає смуги, у яку щось можна вмістити.
  if (ceiling <= 0) return pose;

  const base = frame.distance * pose.distance;
  const targetNow = frame.target[1]
    + (pose.targetHeight - portalTargetShareAt(frame, frame.target[1])) * frame.artifactHeight;
  if (headroom.top - targetNow <= above(ceiling, base)) return pose;

  // `above` лінійна за відстанню, тож потрібна відстань — це частка.
  const span = above(ceiling, 1) - above(floor, 1);
  const distance = Math.max(base, (headroom.top - headroom.bottom) / span);
  const target = headroom.top - above(ceiling, distance);
  return {
    ...pose,
    distance: distance / frame.distance,
    targetHeight: portalTargetShareAt(frame, target),
  };
}
