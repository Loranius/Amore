// ============================================================
// Кравецький манекен «Замірів» (ADR-0290): де на ньому лежить стрічка.
// ------------------------------------------------------------
// Манекен, а не тіло: обриси сталі й нічого не кажуть про людину — числа
// пари не роблять його ширшим чи вужчим. Полотно 360 × 300, вісь — x = 128.
// ============================================================
import type { SizeKey } from './sizesModel';

export const FIGURE = { width: 360, height: 300, axis: 128 } as const;

/** Праве півколо обрису: [відступ від осі, висота] згори донизу. */
type Outline = readonly (readonly [number, number])[];

const OUTLINES: Record<'female' | 'male', Outline> = {
  female: [[13, 30], [14, 50], [30, 60], [55, 70], [49, 96], [57, 120], [44, 146], [35, 168], [50, 198], [59, 222], [55, 250]],
  male: [[15, 30], [16, 50], [36, 60], [68, 72], [58, 98], [61, 122], [55, 148], [51, 172], [54, 200], [56, 222], [52, 250]],
};

/** Плавна лінія через точки: криві Безьє з дотичними Катмулла — Рома. */
function curve(points: readonly (readonly [number, number])[]): string {
  let d = '';
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(points.length - 1, i + 2)]!];
    const at = (n: number) => n.toFixed(1);
    d += ` C${at(p1[0] + (p2[0] - p0[0]) / 6)} ${at(p1[1] + (p2[1] - p0[1]) / 6)} ${at(p2[0] - (p3[0] - p1[0]) / 6)} ${at(p2[1] - (p3[1] - p1[1]) / 6)} ${at(p2[0])} ${at(p2[1])}`;
  }
  return d;
}

/** Половина манекена: `side` 1 — права (у тіні), −1 — ліва (на світлі). */
export function halfPath(kind: 'female' | 'male', side: 1 | -1): string {
  const points = OUTLINES[kind].map(([dx, y]) => [FIGURE.axis + dx * side, y] as const);
  const last = points[points.length - 1]!;
  return `M${FIGURE.axis} 30 L${points[0]![0]} ${points[0]![1]}${curve(points)} Q${FIGURE.axis + 30 * side} ${last[1] + 9} ${FIGURE.axis} ${last[1] + 9} Z`;
}

/** Піввідстань від осі до краю на висоті `y`. */
export function halfWidth(kind: 'female' | 'male', y: number): number {
  const outline = OUTLINES[kind];
  const next = Math.max(1, outline.findIndex(([, at]) => at >= y));
  const [[x0, y0], [x1, y1]] = [outline[next - 1]!, outline[next]!];
  return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
}

/** На якій висоті стрічка обіймає манекен. Зріст — окремо, уздовж усього. */
export const TAPE_HEIGHT: Partial<Record<SizeKey, number>> = { chest: 118, waist: 168, hips: 218 };

export function tapePath(kind: 'female' | 'male', y: number): string {
  const w = halfWidth(kind, y);
  return `M${FIGURE.axis - w} ${y} Q${FIGURE.axis} ${y + 15} ${FIGURE.axis + w} ${y}`;
}

/** Діаметр каблучки на екрані: розмір і є внутрішнім діаметром у міліметрах. */
export function ringDiameter(value: string): number {
  const size = Number.parseFloat(value.replace(',', '.'));
  return Math.round((Number.isFinite(size) ? Math.min(24, Math.max(13, size)) : 17) * 3.6);
}
